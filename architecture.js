'use strict';
// Entry point for the two localised workbenches. Only an explicit repository submission can start a GitHub read.
window.ArchitectureTool = ({$,tr:t,crc32,message,complete}) => {
  const en=document.documentElement.lang==='en';
  const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
  const button=(label,onclick)=>Object.assign(el('button','',label),{type:'button',onclick});
  const github=window.ArchitectureGitHub;
  const modes={
    idea:[t('一句话','Idea'), t('网页和小程序调用订单服务，订单服务查询 Redis、写入 PostgreSQL，并通知仓库。','Web and Mobile call Orders. Orders checks Redis, writes to PostgreSQL and notifies Dispatch.'),
      t('用 A → B 表示方向，也可直接粘贴 GitHub 公开仓库链接。','Use A → B for direction or paste a public GitHub repository URL.')],
    plan:[t('分步计划','Plan'),t('确认需求 → 绘制原型 → 用户测试 → 调整设计 → 上线','Scope → Prototype → User tests → Refine → Launch'),
      t('用逗号、换行或箭头分隔步骤。','Separate steps with commas, line breaks or arrows.')],
    repo:[t('代码仓库','Repository'),github.example,
      t('粘贴 GitHub 公开仓库链接或目录树，也可选择本地代码。','Paste a public GitHub URL or a file tree, or choose local code.')]
  };
  const inputs=$('#inputs'), form=$('#workbench'), demo=$('#demo'), save=$('#save');
  const tabs=el('div','map-tabs'), source=el('textarea','map-source'), files=el('div','map-upload');
  const chosen=el('span','map-choice'), hint=el('div','map-hint'), controls=el('div','map-controls');
  const run=Object.assign(el('button','primary run ts-button',t('生成架构图','Generate diagram')),{type:'submit'});
  const area=el('div','map-compose');
  const linked=()=>!source.hidden && github.looksLike(source.value);
  const helpText=()=>{
    hint.textContent=linked()
      ? t('将读取 GitHub 上所有支持的源码。大仓库耗时、流量较多，可随时取消。','Reads all supported sources from GitHub. Large scans use more time and data. Cancel anytime.')
      : source.hidden ? t('本地文件只在浏览器里处理。','Local files stay in this browser.') : modes[mode][2];
  };
  let mode='idea', selection=[], dispose, busy=false, drafts={idea:modes.idea[1],plan:'',repo:''};
  const label=t('下载交互版 HTML','Save interactive HTML');
  save.textContent=label; save.download='diagram.html';
  tabs.setAttribute('role','group'); tabs.setAttribute('aria-label',t('输入类型','Input type'));
  source.value=drafts.idea; source.id='source'; source.spellcheck=false; source.rows=2;
  source.maxLength=16000;
  const dirty=()=>{
    helpText();
    const retry=$('.map-retry');
    if (retry) retry.hidden=!linked() || retry.forInput!==source.value;
    $('#notice').hidden=true;
    if (!$('#result').hidden) {
      $('#summary').textContent=t('上次生成的图 · 输入已变更','Previous diagram · input changed');
      $('#result').classList.add('map-stale');
    }
  };
  source.oninput=dirty;
  // A first paste should replace the example even when the caret is inside it.
  source.onpaste=event=>{
    const text=event.clipboardData?.getData('text/plain').trim();
    if (!text || !github.looksLike(text) || text.length>source.maxLength) return;
    if (source.value!==modes[mode][1] && source.value && source.selectionEnd-source.selectionStart!==source.value.length) return;
    event.preventDefault();
    if (mode!=='repo' && !selection.length) switchTo('repo');
    source.value=text;
    dirty();
  };
  source.onkeydown=e=>{
    if (e.key==='Enter' && (e.metaKey||e.ctrlKey||linked()&&!e.shiftKey) && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  };
  const folder=Object.assign(el('input'),{type:'file',id:'repoFolder',multiple:true,hidden:true});
  folder.setAttribute('webkitdirectory','');
  const zip=Object.assign(el('input'),{type:'file',accept:'.zip,application/zip',id:'repoZip',hidden:true});
  function choose(list) {
    selection=Array.from(list);
    chosen.textContent=selection.length ? selection[0].webkitRelativePath.split('/')[0]||selection[0].name : '';
    chosen.hidden=clear.hidden=!selection.length;
    source.hidden=mode==='repo' && !!selection.length;
    dirty();
  }
  for (const input of [folder,zip]) input.onchange=()=>{
    if (input.files.length) choose(input.files);
    input.value='';
  };
  const clear=button(t('移除','Remove'),()=>choose([]));
  const selectFolder=button(t('选择文件夹','Choose folder'),()=>folder.click());
  selectFolder.hidden=!('webkitdirectory' in folder);
  files.append(folder,zip,selectFolder,button(t('导入 ZIP','Import ZIP'),()=>zip.click()),chosen,clear);
  function switchTo(key) {
    drafts[mode]=source.value;
    mode=key;
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.dataset.mode===key));
    source.value=drafts[key]; source.placeholder=modes[key][1];
    source.setAttribute('aria-label',modes[key][0]+' · '+modes[key][2]);
    source.hidden=key==='repo' && !!selection.length;
    source.rows=2;
    files.hidden=key!=='repo';
    if (key==='repo') tabs.after(hint);
    else controls.prepend(hint);
    dirty();
  }
  for (const [key,[title]] of Object.entries(modes)) {
    const tab=button(title,()=>switchTo(key));
    tab.dataset.mode=key; tabs.append(tab);
  }
  const help=el('details','map-agent');
  const lead=el('summary','',t('配合 AI 助手','Use with an AI assistant'));
  const prompt=el('textarea','');
  prompt.readOnly=true;
  prompt.setAttribute('aria-label',t('读图指令','Mapping prompt'));
  prompt.value=t('根据我的描述或当前代码仓库，整理一份可核实的架构关系清单。仓库只查阅源码和配置，不执行命令，不泄露密钥。每行只给一条 “来源 --动作--> 目标”，同一组件使用相同短名称，保留依赖方向和分支。最多 36 个节点、72 条关系。不确定的依赖请省略。不要标题、解释或代码围栏。',
    'Map my description or the current repository using verified relationships. Read source and config only. Do not run commands or reveal secrets. Return only lines of “Source --action--> Target”. Use consistent short names, preserve direction and branches, and omit uncertain links. Limit to 36 nodes and 72 links. No commentary or code fences.');
  const copy=button(t('复制指令','Copy prompt'),async()=>{
    try { await navigator.clipboard.writeText(prompt.value); copy.textContent=t('已复制','Copied'); }
    catch { prompt.focus(); prompt.select(); }
  });
  help.append(lead,el('p','',t('在 Codex 等助手中发送这段指令和你的需求，把返回的关系列表粘贴到「一句话」。复制内容不含本站输入或文件。','Use this prompt with your request in an assistant such as Codex. Paste the resulting links under Idea. Copying includes no inputs or files.')),prompt,copy);
  controls.append(hint,files,run);
  area.append(tabs,source,controls);
  inputs.replaceChildren(area);
  $('#result').after(help);
  inputs.oninput=null;
  choose([]); switchTo('idea');
  function exampleFiles() {
    return [new File(["import './orders'"],'main.ts'),new File(["import './storage'"],'orders.ts'),new File(['export const store = {}'],'storage.ts')];
  }
  async function generate(example=false) {
    if (busy) return;
    busy=inputs.disabled=demo.disabled=true;
    const retryButton=$('.map-retry');
    if (retryButton) retryButton.disabled=true;
    const controller=new AbortController();
    const cancel=button(t('取消','Cancel'),()=>controller.abort());
    cancel.className='map-cancel';
    const progressText=el('span');
    function progress(text) {
      if (!cancel.isConnected) {
        message('');
        $('#notice').append(progressText,cancel);
      }
      progressText.textContent=text;
    }
    message(t('正在本机整理关系…','Mapping locally…'));
    try {
      const data=await window.ArchitectureModel.build(mode,source.value,selection,crc32,{signal:controller.signal,progress});
      const host=el('div','map-view');
      const result=$('#result');
      const old=$('#preview').firstChild;
      result.hidden=false;
      $('#preview').append(host);
      let next;
      try { next=window.ArchitectureView(host,data,en,$('#mapStyles').content.textContent,save); }
      catch (error) { host.remove(); result.hidden=!old; throw error; }
      dispose?.(); old?.remove(); dispose=next;
      if (data.repo?.missing.length && linked()) {
        const retry=button(t('重试未读文件','Retry unread files'),()=>generate());
        retry.className='map-retry';
        host.querySelector('.map-coverage').append(retry);
        retry.forInput=source.value;
      }
      result.classList.remove('map-stale');
      $('#summary').textContent=(example?t('示例 · ','Example · '):'')+data.title;
      $('#notice').hidden=true;
      if (!example) {
        complete('architecture');
        if (result.getBoundingClientRect().top>innerHeight*.55) result.scrollIntoView({block:'start'});
      }
    } catch (error) {
      message(error.message || t('无法解析，请检查输入。','Could not parse the input.'),!controller.signal.aborted);
    } finally {
      cancel.remove();
      if (retryButton) retryButton.disabled=false;
      busy=inputs.disabled=demo.disabled=false;
    }
  }
  form.onsubmit=event=>{ event.preventDefault(); generate(); };
  demo.onclick=()=>{
    source.value=mode==='repo'?'':modes[mode][1];
    if (mode==='repo') choose(exampleFiles());
    generate(true);
  };
  generate(true);
};
