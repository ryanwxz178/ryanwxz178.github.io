// Turn descriptions and static repository evidence into the same small directed graph.
// Names, evidence and relationship labels are always data, never markup or executable code.
(() => {
'use strict';
const en = document.documentElement.lang === 'en';
const t = (zh, eng) => en ? eng : zh;
function requireValue(ok, msg) { if (!ok) throw Error(msg); }
const clean = s => s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g,' ').trim();
const relationLimit = t('图太大，请聚焦一个流程或子目录，最多 36 个节点、72 条连线。',
                        'Focus on one flow or subfolder. The limit is 36 nodes and 72 connections.');
function kind(name) {
  if (/缓存|数据[库仓]|存储|数据库|索引|表格|(?:(?:postgre|my|no)?sql|sqlite|redis|mongo|elastic|database|storage|cache|bucket|store|\.db)\b/i.test(name)) return 'data';
  if (/用户|客户|访客|顾客|买家|商家|读者|管理员|团队|user|client|visitor|customer|admin|team/i.test(name)) return 'person';
  if (/网页|页面|前端|浏览器|手机|界面|客户端|终端|小程序|移动端|web|mobile|browser|frontend|\b(ui|app)\b|vue|react/i.test(name)) return 'screen';
  if (/消息|通知|队列|事件|短信|邮件|queue|kafka|message|notify|mail|event/i.test(name)) return 'event';
  return 'service';
}
function graph(title) {
  const g = {title, nodes:[], edges:[], info:''};
  const ids = new Map();
  function node(raw, type, detail = '') {
    const name = clean(raw);
    requireValue(name && name.length <= 220, t('节点名不能为空或超过 220 个字符，请拆分较长的句子。','Keep each node name between 1 and 220 characters. Split long sentences.'));
    if (ids.has(name)) return ids.get(name);
    requireValue(ids.size < 36, relationLimit);
    const id = g.nodes.length;
    g.nodes.push({name, kind:type || kind(name), detail});
    ids.set(name,id);
    return id;
  }
  function connect(a,b,label='',detail='') {
    if (a===b) return;
    const existing=g.edges.find(e=>e.a===a && e.b===b);
    if (existing) {
      if (label && !existing.label.split(' / ').includes(label))
        existing.label=[existing.label,label].filter(Boolean).join(' / ');
      return;
    }
    requireValue(g.edges.length < 72, relationLimit);
    g.edges.push({a,b,label,detail});
  }
  return {g,node,connect};
}
const bullet = /^(?:[-*•]\s+|\d+[.)、]\s*|\[\s*[xX]?\]\s*)/;
const arrow = /\s*(?:--\s*([^>\n]{1,40}?)\s*-->|(?:-{1,2}>|=>|→|⟶|➜|▶|➡️?)(?:\|([^|\n]{1,40})\|)?)\s*/g;
function path(line, model, type) {
  const {node, connect} = model;
  const parts = line.split(arrow);
  if (parts.length === 1) return false;
  let prev = node(parts[0],type);
  for (let i=1; i<parts.length; i+=3) {
    const next = node(parts[i+2],type);
    connect(prev, next, clean(parts[i] || parts[i+1] || ''));
    prev = next;
  }
  return true;
}
function plan(raw) {
  const model = graph(t('分步计划','Step-by-step plan'));
  const {g,node,connect} = model;
  const steps = raw.replace(/(?:\s+)(?=(?:\d+[.)、]|第[一二三四五六七八九十\d]+[天周阶段步]))/g,'\n')
    .split(/[\n，,。；;、]+|[.?!]\s+|然后|接着|再(?=[\u3400-\u9fff])|最后|\b(?:and then|then|finally|next)\b/gi)
    .map(s=>s.trim().replace(bullet,'').replace(/^(?:首先|先|first\b)\s*/i,'')).filter(Boolean);
  let prev;
  for (const step of steps) {
    if (path(step,model,'step')) { prev = undefined; continue; }
    // A repeated task can occur in more than one phase of a plan.
    let name = step, n=1;
    while (g.nodes.some(v=>v.name===name)) name=step+' ('+(++n)+')';
    const id = node(name,'step');
    if (prev!==undefined) connect(prev,id);
    prev=id;
  }
  requireValue(g.nodes.length>1,t('请用逗号、换行或箭头分出至少两个步骤。','Give at least two steps separated by commas, line breaks or arrows.'));
  g.info=t('步骤按输入顺序排列。','Steps follow the supplied order.');
  return g;
}

// A short idea without named components gets an explicitly marked proposal.
// Lists the author actually provided take priority over these suggestions.
const ideas = [
  [/商店|电商|购物|商城|买卖|二手|网店|marketplace|shop|e-?commerce|store/i,'商品目录|购物车|下单与支付|履约和售后','Catalogue|Cart|Checkout|Fulfilment'],
  [/订餐|点餐|外卖|餐厅|food delivery|restaurant/i,'菜单|下单与支付|厨房接单|配送跟踪','Menu|Checkout|Kitchen|Delivery'],
  [/预约|预订|挂号|订票|booking|appointment/i,'可用时段|预约登记|冲突检查|到期提醒','Time slots|Reservations|Availability|Reminders'],
  [/记账|财务|报销|账单|预算|budget|expenses?|accounting/i,'收支录入|分类账本|预算提醒|月度报表','Transactions|Ledger|Budget alerts|Reports'],
  [/学习|背单词|课程|教育|study|learning|course/i,'学习目标|课程内容|练习与反馈|进度记录','Goals|Lessons|Practice|Progress'],
  [/旅行|旅游|行程|出游|travel|trip/i,'目的地|交通住宿|每日路线|行程预算','Destinations|Bookings|Daily routes|Budget'],
  [/知识库|问答|检索|\bRAG\b|knowledge base/i,'文档导入|索引与检索|回答生成|引用核对','Ingestion|Retrieval|Answers|Citations'],
  [/聊天|通讯|消息|chat|messaging/i,'联系人|会话|消息投递|历史记录','Contacts|Conversations|Delivery|History'],
  [/任务|待办|日程|打卡|todo|to-do|task|habit/i,'任务清单|日程安排|提醒|完成记录','Tasks|Schedule|Reminders|History'],
  [/音乐|视频|播客|音频|music|video|podcast/i,'素材导入|媒体处理|内容库|播放和分享','Import|Processing|Library|Playback'],
  [/博客|社交|社区|论坛|blog|forum|social/i,'内容发布|动态列表|评论互动|内容管理','Publishing|Feed|Comments|Moderation']
];
function topic(raw) {
  return raw.replace(/^(?:我想|帮我|请)?(?:设计|开发|做|搭建|创建|构建)(?:一个|一款|个)?\s*|^(?:build|make|design|create)\s+(?:an?\s+)?/i,'').replace(/[.。!！]$/,'') || raw;
}
function propose(raw) {
  const name=topic(raw);
  const {g,node,connect} = graph(t('功能草图','Feature sketch'));
  const id=node(name,'service');
  const preset=ideas.find(([pattern])=>pattern.test(name));
  const features=preset ? preset[en ? 2 : 1] : t('使用入口|核心流程|数据记录|结果反馈','Entry point|Main workflow|Records|Feedback');
  features.split('|').forEach(s=>connect(id,node(s),t('建议','Suggested')));
  g.info=t('根据主题建议的功能，点击节点即可改名或删除。','Suggested features for this topic. Select a node to rename or remove it.');
  return g;
}

const verb = /(发送消息到|发送消息给|转发给|转发到|发送给|发送到|提交给|提交到|推送到|推送给|保存到|存储到|缓存到|路由到|分发给|同步到|写入到|写入|回填|读写|分享给|上报给|发布到|传递给|交给|流向|连接到|读取|调用|请求|查询|访问|连接|依赖于|依赖|通知|触发|检索|加载|推送|消费|订阅|更新|生成|接入|返回给|返回|检查|先查|使用|采用|包含|包括|分为|支持|\b(?:calls?|fills?|requests?|queries|reads?(?: from)?|writes?(?: to)?|sends? to|passes? to|depends? on|uses?|connects? to|publishes? to|stores? in|triggers?|notifies|checks?|includes?|contains?|feeds?|invokes?|routes? to|returns? to|forwards? to|supports?|loads?|updates?|creates?)\b)/i;
const names = s => s.replace(/^(?:了|的|the\s+|an?\s+)/i,'').split(/\s*(?:、|以及|和|与|及|\band\b|&|\+ )\s*/i)
  .map(x=>x.trim().replace(/^(?:the\s+|an?\s+)/i,'')).filter(Boolean);
function description(raw) {
  const text=raw.replace(/^(?:请|帮我)?(?:画出|画一个|画一张|绘制|生成)(?:交互式)?(?:架构图|流程图)?[：: ]*/,'')
    .replace(/\s*(?:的架构图|的流程图)$/,'').trim();
  if (/^(?:首先|先[^\n，,]+[，,]|第[一1]步|first\b|1[.)、]\s*)|然后|接着|最后|\bthen\b/i.test(text) && !/[-=]>|→/.test(text)) return plan(text);
  const model=graph(t('系统架构','System map'));
  const {g,node,connect}=model;
  const clauses=text.replace(/(?:、|并且|同时|并|和|\band\b)\s*/gi,(word,offset,input)=>{
    const after=input.slice(offset+word.length,offset+word.length+45);
    return after.search(verb)===0 ? ',' : word;
  }).split(/[，,。；;\n]+|[.!?](?:\s+|$)/).map(s=>s.trim().replace(bullet,'')).filter(Boolean);
  let subjects=[], previous=[], listSource, listLabel, inferred=false, project;
  // Resolve unambiguous shorthand only after its longer name appeared.
  function component(name) {
    const exact=g.nodes.findIndex(n=>n.name.toLowerCase()===name.toLowerCase());
    if (exact>=0) return exact;
    if (/^(?:网关|前端|后端|数据库|缓存|服务|系统|gateway|cache|database|server|service)$/i.test(name)) {
      const candidates=g.nodes.filter(n=>n.name.toLowerCase().endsWith(name.toLowerCase()) ||
        (/^(?:缓存|cache)$/i.test(name) && /^redis$/i.test(n.name)));
      if (candidates.length===1) return g.nodes.indexOf(candidates[0]);
    }
    return node(name);
  }
  const draw = (left,right,label) => {
    for (const a of left) for (const b of right) connect(a,b,label);
  };
  for (const [index,rawClause] of clauses.entries()) {
    const clause=rawClause.replace(/^(?:并且|同时|并|以及|and\b)\s*/i,'').trim();
    if (path(clause,model)) { previous=[]; subjects=[]; listSource=null; continue; }
    if (!index && clauses.length>1 && !verb.test(clause) && /^(?:设计|我想|帮我|做一个|开发|创建|一个|build |make |design )/i.test(clause)) {
      project=node(topic(clause));
      subjects=previous=[project];
      continue;
    }
    const via=clause.match(/^(.+?)(?:通过|经由|经过|在|\s+via\s+)(.+?)(?:向|来|进行|发起|(?=调用|请求|提交|查询|读取|访问|写入|发送|下单|付款|登录|支付|上传|打开))(.+)$/i);
    let sentence=clause;
    if (via) {
      subjects=names(via[2]).map(s=>node(s));
      const next=verb.test(via[3]);
      draw(names(via[1]).map(s=>node(s)),subjects,next ? t('通过','via') : via[3]);
      previous=subjects;
      if (!next) continue;
      sentence=via[3];
    }
    const condition=sentence.match(/^(?:(?:如果|当|若)?(?:缓存|Redis)?(?:未命中|失败|命中|超时)(?:时|后)?|(?:支付|付款|下单|登录|校验|验证)(?:成功|失败|完成)后|(?:on |a |if )?(?:a )?cache miss(?:,|\s+)?)(?=\s*\S)/i);
    if (condition && subjects.length) sentence=sentence.slice(condition[0].length).trim();
    sentence=sentence.replace(/^(\S{1,16})(?<!使|调|采|引|应)用\s+(?=[A-Z])/,'$1使用 ');
    const v=sentence.match(verb);
    const left = v ? topic(sentence.slice(0,v.index).trim().replace(/(?:并且|并|再|会|将|同时|也|先|分别|负责|把请求|将请求)$/,'').trim()) : '';
    const right = v ? sentence.slice(v.index+v[0].length).trim().replace(/^[：:]\s*/,'') : '';
    if (v && right && (left || subjects.length)) {
      const from=left ? names(left).map(component) : subjects;
      const to=names(right).map(component);
      if (project!==undefined && previous[0]===project && !from.includes(project)) {
        draw([project],from,t('包含','includes')); inferred=true;
      }
      draw(from,to,condition ? condition[0].trim()+' · '+v[0] : v[0]);
      subjects=from;
      previous=to;
      listSource=/包含|包括|分为|支持|includes?|contains?|supports?/i.test(v[0]) ? from : null;
      listLabel=v[0];
    } else if (listSource) {
      draw(listSource,names(clause).map(s=>node(s)),listLabel);
    } else {
      const parts=clause.split(/\s*(?:、|接下来|接到|再到|\s+to\s+)\s*/i);
      if (parts.length===1 && clauses.length===1) return propose(clause);
      for (const part of parts.filter(Boolean)) {
        const id=node(part);
        if (previous.length) { draw(previous,[id],''); inferred=true; }
        previous=subjects=[id];
      }
    }
  }
  requireValue(g.nodes.length,t('请写下一个想法，或试用样例。','Describe an idea or try the example.'));
  g.info=inferred ? t('部分关系按提及顺序推断，请核对箭头。','Some arrows follow mention order. Check their direction.') :
    t('根据描述中的动词和箭头连线，请核对结果。','Connections use verbs and arrows from your description. Check the result.');
  return g;
}

const skip = /^(?:\.|node_modules$|__pycache__$|vendor$|coverage$|dist$|build$|target$|out$|venv$|__MACOSX$|Pods$|DerivedData$)/i;
const sourceExt = /\.(?:[cm]?[jt]sx?|vue|svelte|py|go|java|kt|rs|php|swift|cs|rb|c|cc|h|cpp|hpp|html?|css|dart|scala|sql)$/i;
function directory(path) {
  return path.length<=4096 && !/[\\\x00-\x1f\x7f]/.test(path) && path.split('/').every(p=>p && !skip.test(p));
}
function eligible(path) {
  return directory(path) && !/\.min\.[cm]?js$/i.test(path) &&
    (sourceExt.test(path) || /(?:^|\/)(?:package\.json|README(?:\.md)?|go\.mod|Cargo\.toml|pyproject\.toml|Dockerfile)$/i.test(path));
}
function outline(raw) {
  const files=[], parents=[];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const branch=line.match(/^((?:[ │┃]|[+\x60|├└─-])*)(.*)$/);
    const indent=branch[1].length;
    const part=branch[2].trim().replace(/^\.\//,'').replace(/\/$/,'');
    if (!part || part==='.') continue;
    while (parents.length && parents.at(-1).indent>=indent) parents.pop();
    const path=[...parents.map(p=>p.part),part].join('/');
    parents.push({part,indent});
    if (eligible(path)) files.push({path});
  }
  return files;
}
// Convert literal imports to paths immediately. No file contents are retained in the graph.
function imports(path, code) {
  const refs=new Set();
  const add=ref=>{if (ref && ref.length<=4096) refs.add(ref);};
  if (/\.py$/i.test(path)) {
    for (const m of code.matchAll(/^[ \t]*(?:from\s+([\w.]+)\s+import\s+(\([^)]*\)|[^\n;#]+)|import[ \t]+([^\n;#]+))/gm)) {
      const list=(m[2]||m[3]).replace(/[()]/g,'').split(',').map(p=>p.trim().split(/\s/)[0]).filter(Boolean);
      if (!m[1]) { for (const mod of list) add('/'+mod.replaceAll('.','/')); continue; }
      const dots=m[1].match(/^\.+/)?.[0].length||0;
      const stem=(dots?'../'.repeat(dots-1)+'./':'/')+m[1].slice(dots).replaceAll('.','/');
      if (m[1].length>dots) add(stem);
      for (const name of list) if (name!=='*') add(stem.replace(/\/?$/,'/')+name);
    }
  } else if (/\.(?:[cm]?[jt]sx?|vue|svelte)$/i.test(path)) {
    const pattern=/(?:\b(?:import|export)\s+(?:[^'";]{1,8192}?\s+from\s*)?|\b(?:require|import)\s*\(\s*)['"]([./][^'"\n]+)['"]/g;
    for (const m of code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm,'').matchAll(pattern)) add(m[1].split(/[?#]/)[0]);
  } else if (/\.(?:css|html?)$/i.test(path)) {
    for (const m of code.matchAll(/(?:@import\s+(?:url\(\s*)?|<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*)["']([^"']+)["']/gi))
      if (!/^(?:\w+:|\/\/)/.test(m[1])) add(m[1].split(/[?#]/)[0]);
  } else if (/\.(?:c|cc|h|cpp|hpp)$/i.test(path)) {
    for (const m of code.matchAll(/^\s*#\s*include\s*"([^"\n]+)"/gm)) add(m[1]);
  } else if (/\.(?:java|kt|scala)$/i.test(path)) {
    for (const m of code.matchAll(/^\s*import\s+(?:static\s+)?([\w.]+)/gm))
      add('/'+m[1].replaceAll('.','/'));
  } else if (/\.rs$/i.test(path)) {
    const folder=/^(?:main|lib|mod)\.rs$/.test(path.split('/').pop())?'':path.split('/').pop().slice(0,-3)+'/';
    for (const m of code.matchAll(/^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm)) add(folder+m[1]);
  } else if (/\.(?:rb|php|dart)$/i.test(path)) {
    for (const m of code.matchAll(/\b(?:require_relative|require(?:_once)?|include(?:_once)?|import|export|part)\s*\(?\s*['"]([^'"\n]+)['"]/g)) add(m[1]);
  } else if (/\.go$/i.test(path)) {
    for (const block of code.matchAll(/^\s*import\s+(\([^)]*\)|[^\n]+)/gm))
      for (const m of block[1].matchAll(/"([^"]+)"/g)) add('go:'+m[1]);
  }
  return refs;
}
function resolve(path, ref, index) {
  if (ref.startsWith('go:')) {
    if (!index.module || !ref.startsWith('go:'+index.module+'/')) return;
    return index.packages.get(ref.slice(4+index.module.length));
  }
  const parts=ref.startsWith('/') ? [] : path.split('/').slice(0,-1);
  for (const p of ref.split('/')) {
    if (!p || p==='.') continue;
    if (p==='..') { if (!parts.length) return; parts.pop(); }
    else parts.push(p);
  }
  const stem=parts.join('/');
  function lookup(name) {
    return index.paths.get(name) ?? index.stems.get(name) ?? index.stems.get(name.replace(/\.[cm]?js$/,'')) ??
      index.stems.get(name+'/index') ?? index.stems.get(name+'/__init__') ?? index.stems.get(name+'/mod');
  }
  const found=lookup(stem);
  if (found!==undefined) return found;
  if (ref.startsWith('/')) return lookup('src/'+stem) ?? index.classes.get(stem);
}

let unfinished;
async function repository(files,title,{signal,progress},remote=false) {
  requireValue(files.length,t('没有找到支持的源码文件。','No supported source files found.'));
  const index={paths:new Map(),stems:new Map(),classes:new Map(),packages:new Map()};
  const sources=[], missing=new Set();
  for (const [id,f] of files.entries()) {
    const path=f.path;
    requireValue(!index.paths.has(path),t('文件路径重复，请检查内容。','Duplicate paths. Check your files.'));
    index.paths.set(path,id);
    if (sourceExt.test(path)) {
      const stem=path.replace(/\.\w+$/,'');
      index.stems.set(stem,id);
      if (/\.(?:java|kt|scala)$/.test(path)) {
        const name=stem.split(/(?:^|\/)src\/(?:main\/)?(?:java\/|kotlin\/|scala\/)?/).pop();
        index.classes.set(name,id);
      }
      if (/\.go$/.test(path)) {
        const dir=path.slice(0,path.lastIndexOf('/'));
        if (!index.packages.has(dir)) index.packages.set(dir,[]);
        index.packages.get(dir).push(id);
      }
    }
    if (f.read && (sourceExt.test(path) || path==='go.mod')) sources.push(id);
  }
  const total=sources.length, links=[];
  let completed=0, last=-Infinity;
  const report=(force=false)=>{
    if (!force && performance.now()-last<90) return;
    last=performance.now();
    progress(t('全量分析 · 已读取 ','Full scan · read ')+completed+' / '+total+
      (missing.size?t(' · 待重试 ',' · pending retry ')+missing.size:''));
  };
  const check=()=>requireValue(!signal.aborted,t('分析已取消。','Analysis cancelled.'));
  async function scan(id) {
    check();
    const f=files[id];
    if (!f.refs) {
      try {
        const code=await f.read(signal);
        check();
        f.refs=f.path==='go.mod' ? [] : [...imports(f.path,code)];
        if (f.path==='go.mod') f.module=code.match(/^\s*module\s+([^\s]+)/m)?.[1];
      } catch (error) {
        check();
        if (!remote) throw error;
        missing.add(id);
        report();
        return;
      }
    }
    if (f.module) index.module=f.module;
    missing.delete(id);
    completed++;
    report();
  }
  async function run(ids) {
    let cursor=0, yielded=performance.now();
    async function worker(){
      while (cursor<ids.length) {
        const id=ids[cursor++];
        await scan(id);
        if (performance.now()-yielded>35) {
          yielded=performance.now();
          await new Promise(resolve=>setTimeout(resolve,0));
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(remote?8:3,ids.length)},worker));
  }
  if (total) report(true);
  await run(sources);
  // A second pass only revisits failed reads. Complete requests survive cancellation and manual retry.
  if (missing.size && missing.size<total) await run([...missing]);
  check();
  for (const id of sources) {
    const f=files[id];
    const targets=new Set();
    for (const ref of f.refs||[]) {
      const target=resolve(f.path,ref,index);
      if (Array.isArray(target)) { for (const x of target) targets.add(x); }
      else if (target!==undefined) targets.add(target);
    }
    for (const target of targets) if (id!==target) links.push([id,target]);
  }
  const repo={paths:files.map(f=>f.path),links,total,missing:[...missing].sort((a,b)=>a-b)};
  const info=!total?t('目录树只显示结构。','A file tree shows structure only.'):t('箭头从引用文件指向依赖。点击实线或数字，查看对应的文件路径。','Follow arrows from files to dependencies. Click a solid line or count to see the file pairs.');
  return {repo,title:title||t('仓库结构','Repository'),info};
}

// Read the central directory separately, then inflate one entry at a time. Large
// archives never need to be held in memory alongside their decompressed contents.
async function zipFiles(file,crc32) {
  const bad=t('ZIP 损坏、加密或格式不支持，请解压后选择文件夹。','Invalid, encrypted or unsupported ZIP. Unzip and select the folder.');
  const check=ok=>requireValue(ok,bad);
  const slice=async (offset,length)=>new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
  const tail=Math.max(0,file.size-65557);
  let view=new DataView((await slice(tail,file.size-tail)).buffer);
  const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true);
  let at=view.byteLength-22;
  while (at>=0 && (u32(at)!==0x06054b50 || at+22+u16(at+20)!==view.byteLength)) at--;
  check(at>=0 && !u16(at+4) && !u16(at+6));
  const count=u16(at+10), end=u32(at+16), length=u32(at+12), list=[];
  check(count!==65535 && end+length===tail+at && length<=128*1024*1024);
  const data=await slice(end,length);
  view=new DataView(data.buffer);
  let pos=0;
  for (let i=0; i<count; i++) {
    check(pos+46<=data.length && u32(pos)===0x02014b50);
    const flags=u16(pos+8), method=u16(pos+10), crc=u32(pos+16), compressed=u32(pos+20), size=u32(pos+24);
    const start=u32(pos+42), n=u16(pos+28);
    const path=new TextDecoder().decode(data.subarray(pos+46,pos+46+n));
    const symlink=(u32(pos+38)>>>28)===10;
    pos+=46+n+u16(pos+30)+u16(pos+32);
    check(pos<=data.length);
    if (!eligible(path) || symlink) continue;
    check(!(flags&1) && (method===0 || method===8) && start+30<=end);
    list.push({path,size,async read(signal){
      const header=new DataView((await slice(start,30)).buffer);
      check(header.getUint32(0,true)===0x04034b50);
      const offset=start+30+header.getUint16(26,true)+header.getUint16(28,true);
      check(offset+compressed<=end && (method===8 || compressed===size));
      requireValue(size<=128*1024*1024,t('ZIP 中单份源码超过 128 MB，请改用本地文件夹。','A source exceeds 128 MB in this ZIP. Choose a folder instead.'));
      const blob=file.slice(offset,offset+compressed);
      let bytes;
      if (method===8) {
        let reader;
        try {
          reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
          bytes=new Uint8Array(size);
          let cursor=0;
          for (;;) {
            const {done,value}=await reader.read();
            if (done) break;
            check(!signal.aborted && cursor+value.length<=size);
            bytes.set(value,cursor);
            cursor+=value.length;
          }
          check(cursor===size);
        } catch { throw Error(bad); }
        finally { if (reader) await reader.cancel().catch(()=>{}); }
      } else bytes=new Uint8Array(await blob.arrayBuffer());
      check(bytes.length===size && parseInt(crc32(bytes),16)===crc);
      return new TextDecoder().decode(bytes);
    }});
  }
  return list;
}

function stripRoot(files) {
  const first=files[0]?.path.split('/')[0];
  if (!first || !files.every(f=>f.path.startsWith(first+'/'))) return '';
  for (const file of files) file.path=file.path.slice(first.length+1);
  return first;
}
async function build(mode,source,files,crc32,options={}) {
  const raw=source.trim();
  const settings={signal:new AbortController().signal,progress:()=>{},...options};
  requireValue(raw.length<=16000,t('一次最多 16000 个字符。','Use up to 16,000 characters.'));
  if (mode==='repo' && files?.length) {
    unfinished=null;
    const zip=files.length===1 && !files[0].webkitRelativePath && /\.zip$/i.test(files[0].name);
    const entries=zip ? await zipFiles(files[0],crc32) :
      Array.from(files,f=>({path:f.webkitRelativePath||f.name,size:f.size,read:()=>f.text()})).filter(f=>eligible(f.path));
    const root=stripRoot(entries);
    return repository(entries,zip?files[0].name.slice(0,-4):root,settings);
  }
  requireValue(raw,t('请填写内容或试用样例。','Enter some text or try the example.'));
  if (window.ArchitectureGitHub.looksLike(raw)) {
    const key=raw.split(/[?#]/,1)[0];
    if (unfinished?.key!==key) {
      unfinished=null;
      const repo=await window.ArchitectureGitHub.load(raw,eligible,settings,directory);
      unfinished={key,...repo};
    }
    const result=await repository(unfinished.entries,unfinished.title,settings,true);
    if (!result.repo.missing.length) unfinished=null;
    return result;
  }
  unfinished=null;
  if (mode==='repo' || (raw.includes('\n') && outline(raw).length>=2 && !/→|->/.test(raw))) {
    const entries=outline(raw);
    return repository(entries,stripRoot(entries),settings);
  }
  return mode==='plan' ? plan(raw) : description(raw);
}
window.ArchitectureModel={build};
})();
