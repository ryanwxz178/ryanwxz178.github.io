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
const readable = /\.(?:[cm]?[jt]sx?|vue|svelte|py)$/i;
function eligible(path) {
  return path.length<=360 && !path.includes('\\') && !path.includes('\0') &&
    path.split('/').every(p=>p && !skip.test(p)) && !/\.min\.[cm]?js$|\.d\.ts$/i.test(path) &&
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
function imports(path, code) {
  const refs = [];
  if (/\.py$/.test(path)) {
    for (const m of code.matchAll(/^[ \t]*(?:from\s+([\w.]+)\s+import\s+([\w*]+)|import\s+([\w.]+))/gm)) {
      const mod=m[1]||m[3], dots=mod.match(/^\.+/)?.[0].length||0;
      const stem=(dots ? '../'.repeat(dots-1)+'./' : '/')+mod.slice(dots).replaceAll('.','/');
      if (m[2]) refs.push(stem.replace(/\/?$/,'/')+m[2]);
      refs.push(stem);
    }
  } else {
    const pattern=/(?:\b(?:import|export)\s+(?:[^'";]{1,380}?\s+from\s*)?|\b(?:require|import)\s*\(\s*)['"]([.][^'"\n]+)['"]/g;
    for (const m of code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm,'').matchAll(pattern)) refs.push(m[1]);
  }
  return refs;
}
function resolve(path, ref, index) {
  const parts=ref.startsWith('/') ? [] : path.split('/').slice(0,-1);
  for (const p of ref.split('/')) {
    if (!p || p==='.') continue;
    if (p==='..') { if (!parts.length) return; parts.pop(); }
    else parts.push(p);
  }
  const stem=parts.join('/');
  return index.get(stem) || index.get(stem.replace(/\.[cm]?js$/,'')) ||
    index.get(stem+'/index') || index.get(stem+'/__init__') || (ref.startsWith('/') && index.get('src/'+stem));
}
async function repository(files, fallback, sample) {
  requireValue(files.length,t('没找到可识别的代码文件。请选择源码目录、ZIP 或粘贴包含文件名的目录树。','Choose a source folder or ZIP, or paste a tree including source filenames.'));
  requireValue(files.length<=10000,t('请选取不超过 1 万个源码文件的子目录。','Use a subfolder with at most 10,000 source files.'));
  const paths=files.map(f=>clean(f.path));
  requireValue(new Set(paths).size===files.length,t('文件路径重复，请检查内容。','Duplicate paths. Check your files.'));
  let title=fallback;
  while (files[0].path.includes('/')) {
    const prefix=files[0].path.split('/')[0]+'/';
    if (!files.every(f=>f.path.startsWith(prefix))) break;
    if (!title) title=clean(prefix.slice(0,-1));
    files.forEach(f=>f.path=f.path.slice(prefix.length));
  }
  const {g,node,connect}=graph(title||t('仓库结构','Repository'));
  const index=new Map();
  for (const f of files) {
    index.set(f.path,f);
    if (readable.test(f.path)) index.set(f.path.replace(/\.\w+$/,''),f);
  }
  // Group large trees by progressively deeper path prefixes, keeping small trees at file level.
  const roots=new Map();
  for (const f of files) {
    const root=f.path.split('/')[0];
    roots.set(root,(roots.get(root)||0)+1);
  }
  const groups = new Map();
  for (const f of files) {
    const path=f.path.split('/');
    let key=f.path;
    if (files.length>18) {
      const main=roots.get(path[0])>=files.length/4 && roots.get(path[0])>24 && !/^(tests?|docs|examples?|benchmarks?)$/i.test(path[0]);
      const depth=main || /^(src|lib|app|apps|packages|services|modules)$/i.test(path[0]) ? 2 : 1;
      if (path.length>depth) key=path.slice(0,depth).join('/')+'/';
    }
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(f);
    f.group=key;
  }
  const groupsBySize=[...groups].sort((a,b)=>b[1].length-a[1].length || a[0].localeCompare(b[0]));
  const chosen=groupsBySize.slice(0,24);
  const ids=new Map();
  for (const [key,members] of chosen) {
    const note=members.slice(0,5).map(f=>f.path).join('\n')+(members.length>5 ? '\n…' : '');
    ids.set(key,node(key,key.endsWith('/')?'folder':'file',members.length+(en ? members.length===1?' file':' files':' 个文件')+'\n'+note));
  }
  const sources=files.filter(f=>ids.has(f.group) && readable.test(f.path));
  const note=sample ? await sample(sources) : '';
  const unique=new Map();
  let bytes=0, scanned=0, skipped=0;
  for (const f of sources) {
    if (!f.read) continue;
    if (f.size>256*1024 || bytes+f.size>12*1024*1024 || scanned>=800) { skipped++; continue; }
    bytes+=f.size;
    const code=await f.read();
    scanned++;
    for (const ref of imports(f.path,code)) {
      const target=resolve(f.path,ref,index);
      if (!target || f.group===target.group || !ids.has(target.group)) continue;
      const a=ids.get(f.group), b=ids.get(target.group), key=a+'-'+b;
      if (!unique.has(key)) unique.set(key,{a,b,count:0,paths:[]});
      const item=unique.get(key);
      item.count++;
      if (item.paths.length<3) item.paths.push(f.path+' → '+target.path);
    }
  }
  const links=[...unique.values()].sort((a,b)=>b.count-a.count).slice(0,48);
  const joined=new Set();
  for (const link of links) {
    joined.add(link.a); joined.add(link.b);
    connect(link.a,link.b,t('导入','imports')+(link.count>1?' ×'+link.count:''),link.paths.join('\n'));
    g.edges.at(-1).imported=true;
  }
  // Never encode a directory relationship as an observed import.
  const folders=new Map();
  let root;
  for (const [key,id] of ids) {
    if (joined.has(id)) continue;
    if (root===undefined) root=node(t('项目根目录','Project root'),'folder');
    let parent=root;
    // A pasted tree provides containment evidence even without any source text.
    let prefix='';
    for (const part of key.replace(/\/$/,'').split('/').slice(0,-1)) {
      prefix+=part+'/';
      if (ids.has(prefix)) break;
      if (!folders.has(prefix)) {
        if (g.nodes.length>=36 || g.edges.length>=72-ids.size+joined.size) break;
        const folder=node(prefix,'folder');
        connect(parent,folder,t('包含','contains'));
        folders.set(prefix,folder);
      }
      parent=folders.get(prefix);
    }
    connect(parent,id,t('包含','contains'));
  }
  g.info=files.length+t(' 个文件，读取 ',' files, read ')+scanned+t(' 份源码，',' sources, ')+links.length+
    t(' 组静态导入。',' import links. ')+
    (groups.size>chosen.length||unique.size>links.length||skipped?t('仅显示主要模块，部分文件或关系已略过。','Showing main modules only. Some files or links omitted. '):'')+
    note+t('「包含」仅表示目录归属。','“Contains” marks structure only.');
  return g;
}

// Read the central directory first. No files are extracted to disk. Limit decompressed
// output while streaming, even when the ZIP entry supplies a misleading size.
async function zipFiles(file,crc32) {
  const bad=t('ZIP 损坏、加密或格式不支持，请解压后选择文件夹。','Invalid, encrypted or unsupported ZIP. Unzip and select the folder.');
  const check=ok=>requireValue(ok,bad);
  requireValue(file.size<=80*1024*1024,t('ZIP 超过 80 MB，请改选源码子目录。','ZIP exceeds 80 MB. Select a source subfolder.'));
  const data=new Uint8Array(await file.arrayBuffer()), view=new DataView(data.buffer);
  const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true);
  let at=data.length-22;
  while (at>=0 && data.length-at<=65557 && (u32(at)!==0x06054b50 || at+22+u16(at+20)!==data.length)) at--;
  check(at>=0 && data.length-at<=65557 && !u16(at+4) && !u16(at+6));
  const count=u16(at+10), end=at, list=[];
  let pos=u32(at+16);
  check(count<=50000 && pos+u32(at+12)===end);
  for (let i=0; i<count; i++) {
    check(pos+46<=end && u32(pos)===0x02014b50);
    const flags=u16(pos+8), method=u16(pos+10), crc=u32(pos+16), length=u32(pos+20), size=u32(pos+24);
    const start=u32(pos+42), n=u16(pos+28);
    const path=new TextDecoder().decode(data.subarray(pos+46,pos+46+n));
    const symlink=(u32(pos+38)>>>28)===10;
    pos+=46+n+u16(pos+30)+u16(pos+32);
    check(pos<=end);
    if (!eligible(path) || symlink) continue;
    check(!(flags&1) && (method===0 || method===8) && start+30<=end && u32(start)===0x04034b50);
    const offset=start+30+u16(start+26)+u16(start+28);
    check(offset+length<=end);
    list.push({path,size,async read(){
      let bytes=data.subarray(offset,offset+length);
      if (method===8) {
        let reader;
        try {
          reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
          bytes=new Uint8Array(size);
          let cursor=0;
          for (;;) {
            const {done,value}=await reader.read();
            if (done) break;
            check(cursor+value.length<=size);
            bytes.set(value,cursor);
            cursor+=value.length;
          }
          check(cursor===size);
        } catch { throw Error(bad); }
        finally { if (reader) await reader.cancel().catch(()=>{}); }
      }
      check(bytes.length===size && parseInt(crc32(bytes),16)===crc);
      return new TextDecoder().decode(bytes);
    }});
  }
  return list;
}
async function build(mode,source,files,crc32,options) {
  const raw=source.trim();
  requireValue(raw.length<=16000,t('一次最多 16000 个字符。','Use up to 16,000 characters.'));
  if (mode==='repo' && files?.length) {
    const zip=files.length===1 && !files[0].webkitRelativePath && /\.zip$/i.test(files[0].name);
    const entries=zip ? await zipFiles(files[0],crc32) :
      Array.from(files,f=>({path:f.webkitRelativePath||f.name,size:f.size,read:()=>f.text()})).filter(f=>eligible(f.path));
    return repository(entries, zip ? files[0].name.slice(0,-4) : '');
  }
  requireValue(raw,t('请填写内容或试用样例。','Enter some text or try the example.'));
  if (window.ArchitectureGitHub.looksLike(raw)) {
    const repo=await window.ArchitectureGitHub.load(raw,eligible,options);
    return repository(repo.entries,repo.title,repo.sample);
  }
  if (mode==='repo' || (raw.includes('\n') && outline(raw).length>=2 && !/→|->/.test(raw))) return repository(outline(raw),'');
  return mode==='plan' ? plan(raw) : description(raw);
}
window.ArchitectureModel={build};
})();
