// Public repository reads only. Never navigate to a pasted URL, follow API links or execute source.
(() => {
'use strict';
const en=document.documentElement.lang==='en';
const t=(zh,eng)=>en?eng:zh;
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

async function read(url, limit, signal, timeout) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const timer=setTimeout(abort,timeout);
  signal.addEventListener('abort',abort,{once:true});
  try {
    if (signal.aborted) throw Error();
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    if (!response.ok) {
      if ([403,429].includes(response.status)) throw Error(t('GitHub 暂时限制了请求，请稍后再试。','GitHub is limiting requests. Please try again later.'));
      if (response.status===409) throw Error(t('这个仓库还是空的。','This repository is empty.'));
      if ([404,422].includes(response.status)) throw Error(unavailable);
      throw Error(t('GitHub 暂时不可用，请稍后重试。','GitHub is unavailable. Try again later.'));
    }
    if (Number(response.headers.get('content-length'))>limit) throw Error(tooLarge);
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let size=0, text='';
    for (;;) {
      const {done,value}=await reader.read();
      if (done) return text+decoder.decode();
      size+=value.byteLength;
      if (size>limit) throw Error(tooLarge);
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

async function load(text, eligible, {signal,progress}) {
  const {project,ref,prefix}=parse(text);
  const api='https://api.github.com/repos/'+project;
  async function json(path,limit) {
    const text=await read(api+path,limit,signal,20000);
    try { return JSON.parse(text); }
    catch { throw Error(t('GitHub 返回的目录无法解析，请稍后重试。','Invalid GitHub response. Try again later.')); }
  }
  progress(t('正在查找公开仓库 ','Finding public repository ')+project+'…');
  // Pin tree and contents to the same commit even if the branch moves during the scan.
  const heads=await json('/commits?per_page=1'+(ref?'&sha='+encodeURIComponent(ref):''),1024*1024);
  const head=heads?.[0], commit=head?.sha, tree=head?.commit?.tree?.sha;
  if (![commit,tree].every(id=>/^[a-f0-9]{40}$/.test(id))) throw Error(unavailable);
  progress(t('正在读取目录…','Reading the repository tree…'));
  const data=await json('/git/trees/'+tree+'?recursive=1',48*1024*1024);
  if (!Array.isArray(data?.tree)) throw Error(unavailable);
  const entries=[];
  let partial=data.truncated;
  for (const item of data.tree) {
    if (item?.type!=='blob' || !['100644','100755'].includes(item.mode) ||
        typeof item.path!=='string' || !item.path.startsWith(prefix)) continue;
    const path=item.path.slice(prefix.length);
    if (!eligible(path) || /[\x00-\x1f\x7f]/.test(path)) continue;
    if (entries.length===10000) { partial=true; break; }
    entries.push({path,size:item.size,original:item.path});
  }
  if (!entries.length) throw Error(partial?tooLarge:t('这个目录里没有可识别的源码，请检查链接或尝试仓库主页。','No supported source files here. Check the path or try the repository root.'));
  const title=project+(prefix?' / '+prefix.slice(0,-1):'')+' · '+commit.slice(0,7);
  const raw='https://raw.githubusercontent.com/'+project+'/'+commit+'/';
  // Give entry points a head start and spread the budget across modules.
  function priority(file) {
    const parts=file.path.split('/');
    const name=parts.pop();
    const entry=/^(?:main|app|index|cli|server|__init__|__main__)\./i.test(name) || name.split('.')[0]===project.split('/')[1];
    const auxiliary=/(?:^|\/)(?:__tests__|tests?|spec|fixtures?|examples?|docs|benchmarks?)(?:\/|$)|\.(?:spec|test)\./i.test(file.path);
    return {file,rank:parts.length*2-(entry?10:0)+(auxiliary?50:0)};
  }
  async function sample(candidates) {
    const queue=[];
    let remaining=3*1024*1024;
    const counts=new Map(), byRank=(a,b)=>a.rank-b.rank;
    const ranked=candidates.map(priority).sort(byRank);
    for (const item of ranked) {
      const group=item.file.group, count=counts.get(group)||0;
      item.rank+=count*5;
      counts.set(group,count+1);
    }
    for (const {file} of ranked.sort(byRank)) {
      if (!Number.isSafeInteger(file.size) || file.size<=0 || file.size>Math.min(remaining,256*1024)) continue;
      queue.push(file);
      remaining-=file.size;
      if (queue.length===32) break;
    }
    let cursor=0, completed=0, failed=0;
    const deadline=Date.now()+18000;
    const status=()=>progress(t('正在分析源码 ','Analysing sources ')+completed+' / '+queue.length+'…');
    async function worker() {
      while (cursor<queue.length && Date.now()<deadline) {
        const file=queue[cursor++];
        try {
          const url=raw+file.original.split('/').map(encodeURIComponent).join('/');
          const code=await read(url,file.size,signal,Math.min(8000,deadline-Date.now()));
          file.read=()=>code;
        } catch (error) {
          if (signal.aborted) throw error;
          failed++;
        }
        completed++;
        status();
      }
    }
    if (queue.length) status();
    await Promise.all(Array.from({length:Math.min(queue.length,6)},worker));
    let note='';
    if (partial) note+=t('目录不完整，仅分析已返回的部分。','Partial tree. ');
    if (failed || completed<queue.length) note+=t('部分源码未能读取，已保留目录结构。','Some sources were unavailable. Directory structure retained. ');
    if (queue.length<candidates.length) note+=t('已抽样分析各模块的入口等文件。','Source imports are sampled. ');
    return note;
  }
  return {entries,title,sample};
}
window.ArchitectureGitHub={example,looksLike,load};
})();
