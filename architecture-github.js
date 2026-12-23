// Public repository reads only. Never navigate to a pasted URL, follow API links or execute source.
(() => {
'use strict';
const en=document.documentElement.lang==='en';
const t=(zh,eng)=>en?eng:zh;
const MAX_FILE=128*1024*1024;
const example='https://github.com/tt-a1i/archify';
const invalid=t('请粘贴公开 GitHub 仓库主页或分支目录链接，例如 ','Paste a public GitHub repository or branch directory URL, e.g. ')+example;
const unavailable=t('未找到公开仓库或分支。请检查链接，私有仓库可选择本地文件夹。','Public repository or branch not found. Check the link or select a local folder for a private project.');
const tooLarge=t('仓库目录过大，请粘贴较小的 GitHub 目录链接或选择本地文件夹。','The tree is too large. Try a smaller GitHub directory or a local folder.');
const looksLike=text=>/^(?:(?:https?:\/\/|www\.)|github\.com(?:\/|$))\S*$/i.test(text.trim());

function parse(text) {
  // Ignore search parameters and fragments, including any pasted sharing tokens.
  const path=text.split(/[?#]/,1)[0];
  const match=path.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-z\d-]{1,39})\/([\w.-]{1,104})(?:\/tree\/([^/]+)(?:\/(.+?))?)?\/?$/i);
  if (!match) throw Error(invalid);
  const [,owner,slug,branch,folder]=match;
  const repo=slug.replace(/\.git$/i,'');
  if (!/[\w-]/.test(repo) || repo.length>100) throw Error(invalid);
  function decode(part) {
    let value;
    try { value=decodeURIComponent(part); } catch { throw Error(invalid); }
    if (!value || value.length>255 || /[\\/\x00-\x1f\x7f]/.test(value) || value==='.' || value==='..') throw Error(invalid);
    return value;
  }
  const ref=branch?branch.split(/%2f/i).map(decode).join('/'):'';
  const prefix=folder?folder.split('/').map(decode).join('/')+'/':'';
  if (ref.length>255 || prefix.length>360) throw Error(invalid);
  return {project:owner+'/'+repo,ref,prefix};
}

async function read(url, limit, signal, timeout, expected) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const timer=setTimeout(abort,timeout);
  signal.addEventListener('abort',abort,{once:true});
  try {
    if (signal.aborted) throw Error();
    if (expected>limit || expected<0) throw Error(tooLarge);
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    if (!response.ok) {
      if ([403,429].includes(response.status)) throw Error(t('GitHub 暂时限制了请求，请稍后再试。','GitHub is limiting requests. Please try again later.'));
      if (response.status===409) throw Error(t('这个仓库还是空的。','This repository is empty.'));
      if ([404,422].includes(response.status)) throw Error(unavailable);
      throw Error(t('GitHub 暂时不可用，请稍后重试。','GitHub is unavailable. Try again later.'));
    }
    // The compressed Content-Length can exceed a tiny blob's original size.
    // Bound the bytes delivered by the decoded stream, including across origins.
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let size=0, text='';
    for (;;) {
      const {done,value}=await reader.read();
      if (done) {
        if (expected!==undefined && size!==expected) throw Error(t('源码长度不符。','Incomplete source file.'));
        return text+decoder.decode();
      }
      size+=value.byteLength;
      if (size>(expected??limit)) throw Error(tooLarge);
      text+=decoder.decode(value,{stream:true});
    }
  } catch(error) {
    if (signal.aborted) throw Error(t('已取消读取仓库。','Repository import cancelled.'));
    if (controller.signal.aborted) throw Error(t('连接 GitHub 超时，请重试。','GitHub timed out. Try again.'));
    if (error instanceof TypeError) throw Error(t('无法连接 GitHub，请检查网络后重试。','Cannot reach GitHub. Check your connection and retry.'));
    throw error;
  } finally {
    controller.abort();
    clearTimeout(timer);
    signal.removeEventListener('abort',abort);
  }
}

async function load(text, eligible, {signal,progress}, directory) {
  const {project,ref,prefix}=parse(text);
  const api='https://api.github.com/repos/'+project;
  async function json(path,limit) {
    const text=await read(api+path,limit,signal,60000);
    try { return JSON.parse(text); }
    catch { throw Error(t('GitHub 返回的目录无法解析，请稍后重试。','Invalid GitHub response. Try again later.')); }
  }
  progress(t('正在查找公开仓库 ','Finding public repository ')+project+'…');
  // Pin tree and contents to the same commit even if the branch moves during the scan.
  const heads=await json('/commits?per_page=1'+(ref?'&sha='+encodeURIComponent(ref):''),1024*1024);
  const head=heads?.[0], commit=head?.sha, tree=head?.commit?.tree?.sha;
  if (![commit,tree].every(id=>/^[a-f0-9]{40}$/.test(id))) throw Error(unavailable);
  const raw='https://raw.githubusercontent.com/'+project+'/'+commit+'/';
  const title=project+(prefix?' / '+prefix.slice(0,-1):'')+' · '+commit.slice(0,7);
  const entries=[];
  function include(item, path) {
    if (item.type!=='blob' || !['100644','100755'].includes(item.mode) || !path.startsWith(prefix)) return;
    const name=path.slice(prefix.length);
    if (!eligible(name)) return;
    const size=item.size;
    entries.push({path:name,size,async read(currentSignal) {
      const url=raw+path.split('/').map(encodeURIComponent).join('/');
      return read(url, MAX_FILE, currentSignal, 60000, Number.isSafeInteger(size)?size:undefined);
    }});
  }
  // A truncated recursive response is not a page. Discard it and enumerate the
  // directory's immediate children, then query each pinned subtree in turn.
  const pending=[{id:tree,base:''}];
  while (pending.length) {
    const {id,base}=pending.pop();
    if (!/^[a-f0-9]{40}$/.test(id)) throw Error(unavailable);
    progress(t('正在读取目录 ','Reading tree ')+(base||project)+'…');
    const path='/git/trees/'+id;
    let data=await json(path+'?recursive=1',64*1024*1024);
    if (!Array.isArray(data?.tree)) throw Error(unavailable);
    const split=data.truncated;
    if (split) {
      data=await json(path,64*1024*1024);
      if (!Array.isArray(data?.tree) || data.truncated) throw Error(tooLarge);
    }
    for (const item of data.tree) {
      if (!item || typeof item.path!=='string') throw Error(unavailable);
      const full=base+item.path;
      if (split && item.type==='tree') {
        const next=full+'/';
        if ((prefix.startsWith(next) || next.startsWith(prefix)) && directory(full))
          pending.push({id:item.sha,base:next});
      } else include(item,full);
    }
  }
  if (!entries.length) throw Error(t('这个目录里没有可识别的源码，请检查链接或尝试仓库主页。','No supported source files here. Check the path or try the repository root.'));
  return {entries,title};
}
window.ArchitectureGitHub={example,looksLike,load};
})();
