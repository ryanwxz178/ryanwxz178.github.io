// This function is also the complete offline viewer. Keep it independent of the workbench.
window.ArchitectureView = function architectureView(host, graph, en, css, save) {
  'use strict';
  const t = (zh,eng) => en ? eng : zh;
  const el = (tag, cls, text='') => Object.assign(document.createElement(tag),{className:cls,textContent:text});
  function button(label, action, cls='') {
    return Object.assign(el('button',cls,label),{type:'button',onclick:action});
  }
  const template=document.createElement('template');
  template.innerHTML='<svg></svg>';
  const NS=template.content.firstChild.namespaceURI;
  function svg(tag,attrs,text) {
    const s=document.createElementNS(NS,tag);
    for (const [key,value] of Object.entries(attrs)) s.setAttribute(key,value);
    if (text!==undefined) s.textContent=text;
    return s;
  }
  const palette={
    person: ['#2b669c','#e4f1fd',t('角色','Person'),'M8 20h-4v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2h-4 M16 6a4 4 0 1 1-8 0a4 4 0 1 1 8 0'],
    screen: ['#276baf','#e8f3ff',t('入口','Interface'),'M3 4h18v13H3zM8 21h8m-4-4v4M3 8h18'],
    service:['#c4481c','#fff0e7',t('服务','Service'),'M3 4h18v6H3zM3 14h18v6H3zM7 7h1m-1 10h1'],
    data:   ['#087968','#e0f5ed',t('数据','Storage'),'M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0'],
    event:  ['#8e5a05','#fff3d3',t('消息','Event'),'M3 5h18v14H3zM3 6l9 7 9-7'],
    folder: ['#97600c','#fff1ca',t('目录','Directory'),'M3 5h7l2 3h9v12H3zM3 11h18'],
    file:   ['#106b78','#ddf2f3',t('源码','Source'),'M5 3h9l5 5v13H5zM14 3v5h5M9 12l-2 2 2 2m6-4 2 2-2 2'],
    step:   ['#126e74','#e0f4f3',t('步骤','Step'),'M5 12l5 5 9-10']
  };
  const bar=el('div','map-bar'), stage=el('div','map-stage'), inspector=el('div','map-inspector');
  const note=el('p','map-note',graph.info), pick=el('select','map-pick');
  const canvas=svg('svg',{role:'group','aria-label':t('交互式架构图','Interactive diagram')});
  const count=el('span','map-count');
  let selected=-1, trace='both', zoom=1, direction='auto', layout, activeUrl, fitting=false;
  let history=[];
  const undo=button(t('撤销','Undo'),()=>{
    if (!history.length) return;
    graph=JSON.parse(history.pop());
    browser?.edit();
    selected=-1;
    refresh();
  });
  const fit=button(t('适应','Fit'),()=>{zoom=1; fitting=true; scale(); stage.scrollTo(0,0);});
  function zoomBy(delta) {
    if (fitting) { zoom=1; fitting=false; }
    zoom=Math.min(3.5,Math.max(.55,zoom+delta));
    scale();
    centerSelection();
  }
  const orient=button('',()=>{direction=layout.vertical?'row':'column'; fitting=false; zoom=1; refresh();});
  const zoomGroup=el('div','map-actions');
  const smaller=button('−',()=>zoomBy(-.2)), larger=button('+',()=>zoomBy(.2));
  smaller.setAttribute('aria-label',t('缩小','Zoom out'));
  larger.setAttribute('aria-label',t('放大','Zoom in'));
  zoomGroup.append(smaller,fit,larger);
  pick.setAttribute('aria-label',t('定位节点','Find a node'));
  pick.onchange=()=>select(Number(pick.value),true);
  const actions=el('div','map-actions');
  const expand=button(t('展开','Expand'),()=>{
    const open=host.classList.toggle('map-expanded');
    expand.textContent=open?t('收起','Close'):t('展开','Expand');
    expand.setAttribute('aria-expanded',String(open));
    expand.focus();
  });
  host.onkeydown=e=>{
    if (e.key==='Escape') {
      if (host.classList.contains('map-expanded')) expand.click();
      else select(-1);
    }
  };
  actions.append(orient,undo,expand);
  bar.append(pick,count,zoomGroup,actions);
  stage.tabIndex=0;
  stage.setAttribute('aria-label',t('可滚动的画布','Scrollable canvas'));
  stage.append(canvas);
  const exports=el('div','map-files'), status=el('span','map-status');
  status.setAttribute('role','status');
  exports.append(button(t('下载 SVG','Save SVG'),()=>download(vector(),'diagram.svg')),
    button(t('下载 PNG','Save PNG'),png),status);
  host.replaceChildren(bar,stage,inspector,note,exports);

  // Keep repository evidence separate from editable diagrams. A view is one folder
  // and one screenful of children. Every file and every edge remains in the index.
  function explorer(documentGraph) {
    const {repo,title}=documentGraph, {paths,links,missing,total}=repo;
    const groups=new Map([['',[]]]), sizes=new Map(), failed=new Set(missing.map(i=>paths[i]));
    const parent=path=>path.slice(0,path.lastIndexOf('/',path.length-2)+1);
    const leaf=path=>path.slice(parent(path).length);
    const directory=path=>path.endsWith('/');
    const ordered=(a,b)=>Number(directory(b))-Number(directory(a)) ||
      (sizes.get(b)||0)-(sizes.get(a)||0) || a.localeCompare(b);
    for (const path of paths) {
      let dir='';
      for (let pos=path.indexOf('/');pos!==-1;pos=path.indexOf('/',pos+1)) {
        const next=path.slice(0,pos+1);
        if (!groups.has(next)) { groups.get(dir).push(next); groups.set(next,[]); }
        sizes.set(next,(sizes.get(next)||0)+1);
        dir=next;
      }
      groups.get(dir).push(path);
    }
    for (const children of groups.values()) children.sort(ordered);
    const all=[...groups.keys()].slice(1).concat(paths);
    const pageSize=16, rows=8;
    let scope='', page=0, searchPage=0, currentKey, tab=0, edgePage=0;
    const views=new Map(repo.views||[]);
    const summary=el('div','map-coverage');
    const status=missing.length ? t('扫描未完成','Incomplete') : total?t('全量扫描完成','Full scan complete'):t('目录结构','Directory tree');
    summary.classList.toggle('incomplete',!!missing.length);
    summary.append(el('strong','',status),el('span','',total?(total-missing.length)+' / '+total+t(' 份源码',' sources'):''),
      el('span','',paths.length+t(' 个文件',' files')+' · '+links.length+t(' 条文件依赖',' file links')));
    if (missing.length) {
      const list=el('details','map-missing');
      list.append(el('summary','',missing.length+t(' 份未读取，查看路径',' unread files · view paths')),
        el('p','',missing.map(id=>paths[id]).join('\n')));
      summary.append(list);
    }
    const nav=el('div','map-repo-nav'), crumbs=el('div','map-crumbs');
    const search=Object.assign(el('input','map-search'),{type:'search',placeholder:t('搜索文件或目录','Find a file or folder')});
    search.setAttribute('aria-label',search.placeholder);
    search.placeholder=t('搜索路径','Find path');
    const results=el('div','map-hits'), aside=el('div','map-sidebar'), modules=el('div','map-modules');
    const heading=el('div','map-folder-title'), pager=el('div','map-pagination');
    const pane=el('div','map-repo-body'), diagram=el('div','map-diagram');
    const evidence=el('section','map-links');
    const seeLinks=button('',()=>evidence.scrollIntoView({block:'start'}),'map-see-links');
    seeLinks.hidden=!total;
    nav.append(crumbs,search,seeLinks);
    aside.append(heading,modules,pager);
    diagram.append(bar,stage);
    pane.append(aside,diagram);
    host.replaceChildren(summary,nav,results,pane,inspector,evidence,note,exports);
    results.hidden=true;
    function pages(target,at,size,amount,jump) {
      target.replaceChildren();
      target.hidden=amount<=size;
      if (target.hidden) return;
      const back=button('‹',()=>jump(at-1)), next=button('›',()=>jump(at+1));
      back.setAttribute('aria-label',t('上一页','Previous page'));
      next.setAttribute('aria-label',t('下一页','Next page'));
      back.disabled=!at;
      next.disabled=(at+1)*size>=amount;
      target.append(back,el('span','',at+1+' / '+Math.ceil(amount/size)),next);
    }
    function pathButton(path,full) {
      const folder=directory(path);
      const b=button('',()=>jump(path),'map-item');
      b.dataset.path=path;
      b.title=path;
      b.classList.toggle('is-folder',folder);
      b.append(el('span','',full?path:leaf(path).replace(/\/$/,'')));
      if (folder) b.append(el('small','',sizes.get(path)+' ›'));
      if (failed.has(path)) b.append(el('small','',t('未读','Unread')));
      return b;
    }
    function find() {
      const q=search.value.toLowerCase().trim();
      results.hidden=!q;
      results.replaceChildren();
      if (!q) return;
      const matches=all.filter(path=>path.toLowerCase().includes(q));
      results.append(el('strong','',matches.length+t(' 个匹配项',' matches')));
      for (const path of matches.slice(rows*searchPage,rows*(searchPage+1))) results.append(pathButton(path,true));
      const nav=el('div','map-pagination');
      pages(nav,searchPage,rows,matches.length,n=>{searchPage=n; find();});
      results.append(nav);
    }
    search.oninput=()=>{searchPage=0; find();};
    search.onkeydown=e=>{
      if (e.key==='Enter'&&!e.isComposing) { e.preventDefault(); results.querySelector('.map-item')?.click(); }
      if (e.key==='Escape') { e.stopPropagation(); search.value=''; find(); }
    };
    function jump(path) {
      const dir=directory(path)?path:parent(path);
      const target=directory(path)?0:Math.floor(groups.get(dir).indexOf(path)/pageSize);
      open(dir,target,directory(path)?'':path);
    }
    function pathBar() {
      const up=button(t('↑ 上一级','↑ Up'),()=>open(parent(scope)),'map-up');
      up.disabled=!scope;
      crumbs.replaceChildren(up);
      const crumb=path=>{
        const b=button(path?leaf(path).slice(0,-1):t('根目录','Root'),()=>open(path));
        b.dataset.scope=path;
        if (scope===path) b.setAttribute('aria-current','location');
        if (path) crumbs.append(el('span','','/'));
        crumbs.append(b);
      };
      crumb('');
      for (let i=scope.indexOf('/');i>=0;i=scope.indexOf('/',i+1)) crumb(scope.slice(0,i+1));
    }
    function project(chunk) {
      const nodes=chunk.map(path=>({
        name:leaf(path), path, kind:directory(path)?'folder':'file',
        files:sizes.get(path),detail:path+(failed.has(path)?t(' · 未能读取',' · unread'):'')
      }));
      const ids=new Map(chunk.map((p,i)=>[p,i]));
      const member=path=>{
        if (!path.startsWith(scope)) return;
        const boundary=path.indexOf('/',scope.length);
        return ids.get(boundary===-1?path:path.slice(0,boundary+1));
      };
      const groups=new Map();
      for (const [from,to] of links) {
        const a=member(paths[from]), b=member(paths[to]);
        if (a===undefined || b===undefined || a===b) continue;
        const key=a+':'+b;
        if (!groups.has(key)) groups.set(key,{a,b,count:0,imported:true});
        groups.get(key).count++;
      }
      const joined=new Set(), edges=[];
      for (const edge of groups.values()) {
        joined.add(edge.a); joined.add(edge.b);
        edge.label=t('导入','imports')+(edge.count>1?' ×'+edge.count:'');
        edges.push(edge);
      }
      if (joined.size<chunk.length) {
        const root=nodes.length;
        nodes.push({name:scope?leaf(scope):t('项目根目录','Project root'),kind:'folder',detail:scope});
        for (let i=0;i<chunk.length;i++) if (!joined.has(i)) edges.push({a:root,b:i,label:t('包含','contains'),contains:true});
      }
      return {title,nodes,edges};
    }
    function showPage(dir,at) {
      scope=dir; page=at;
      currentKey=JSON.stringify([scope,page]);
      const children=groups.get(scope);
      const chunk=children.slice(page*pageSize,(page+1)*pageSize);
      pathBar();
      heading.textContent=t('本层目录与文件','Folders and files')+' · '+children.length;
      modules.replaceChildren(...chunk.map(path=>pathButton(path,false)));
      pages(pager,page,pageSize,children.length,n=>open(scope,n));
      graph=views.get(currentKey)||project(chunk);
      history=[]; selected=-1; trace='both'; zoom=1; fitting=false;
    }
    function open(dir,at=0,file='') {
      search.value=''; find();
      showPage(dir,at);
      refresh();
      stage.scrollTo(0,0);
      if (file) {
        const id=graph.nodes.findIndex(n=>n.path===file);
        if (id>=0) select(id,true);
        else dependencies(file);
      }
      if (nav.getBoundingClientRect().top<60) nav.scrollIntoView({block:'start'});
    }
    function dependencies(path,target) {
      const prefix=path||scope;
      const includes=(p,base)=>!base || (directory(base)?p.startsWith(base):p===base);
      const lists=[[],[],[]];
      for (const link of links) {
        const a=includes(paths[link[0]],prefix), b=includes(paths[link[1]],target||prefix);
        if (target) { if (a&&b) lists[0].push(link); }
        else if (a||b) lists[a&&b?0:a?1:2].push(link);
      }
      for (const b of modules.children) b.setAttribute('aria-pressed',String(b.dataset.path===path));
      tab=Math.max(0,lists.findIndex(list=>list.length));
      edgePage=0;
      const file=prefix && !directory(prefix);
      const labels=[t('内部依赖','Internal'),file?t('引用了','Imports'):t('依赖外部','Outgoing'),file?t('被引用','Imported by'):t('被外部引用','Incoming')];
      const tabs=el('div','map-link-tabs'), body=el('div','map-pairs'), footer=el('div','map-pagination');
      const title=el('strong','',target?prefix+' → '+target+' · '+lists[0].length:t('文件依赖','File dependencies')+' · '+(prefix||t('根目录','Root')));
      function update() {
        for (const b of tabs.children) b.setAttribute('aria-pressed',String(b.dataset.tab===String(tab)));
        body.replaceChildren();
        const list=lists[tab];
        for (const [from,to] of list.slice(edgePage*rows,(edgePage+1)*rows)) {
          const row=el('div','map-pair');
          row.append(pathButton(paths[from],true),el('span','','→'),pathButton(paths[to],true));
          body.append(row);
        }
        if (!list.length) body.append(el('p','',t('没有识别到该类静态依赖。','No resolved static dependencies here.')));
        pages(footer,edgePage,rows,list.length,n=>{edgePage=n; update();});
      }
      if (target) tabs.append(button(t('返回本层依赖','All folder links'),()=>select(-1)));
      else labels.forEach((label,i)=>{
        if (!i && file) return;
        const b=button(label+' '+lists[i].length,()=>{tab=i;edgePage=0;update();});
        b.dataset.tab=String(i);
        tabs.append(b);
      });
      if (!target && file && !tab) tab=1;
      seeLinks.textContent=t('查看依赖 ','Dependencies ')+lists.reduce((n,items)=>n+items.length,0)+' ↓';
      evidence.hidden=!total;
      evidence.replaceChildren(title,tabs,body,footer);
      update();
      if (target) evidence.scrollIntoView({block:'start'});
    }
    showPage(repo.scope||'',repo.page||0);
    return {
      jump, dependencies, edit(){views.set(currentKey,graph);},
      snapshot(){return {...documentGraph,repo:{...repo,scope,page,views:[...views]}};}
    };
  }
  const browser=graph.repo?explorer(graph):null;

  // Longest paths on a DFS acyclic subgraph. Omitted back edges are drawn in
  // separate outside lanes, preserving their actual direction, including cycles.
  function arrange() {
    const vertical=direction==='auto' ? (stage.clientWidth||host.parentElement?.clientWidth||800)<585 : direction==='column';
    const {nodes,edges}=graph;
    const levels=nodes.map(()=>0), state=nodes.map(()=>0), order=[], back=new Set();
    function visit(i) {
      state[i]=1;
      for (const e of edges) if (e.a===i) {
        if (state[e.b]===1) back.add(e);
        else if (!state[e.b]) visit(e.b);
      }
      state[i]=2;
      order.push(i);
    }
    nodes.forEach((_,i)=>{if (!state[i]) visit(i);});
    for (const i of order.reverse()) {
      for (const e of edges) if (e.a===i && !back.has(e)) levels[e.b]=Math.max(levels[e.b],levels[i]+1);
    }
    // Bound the width of dense module layers while retaining all edges, including cycles.
    const imports=new Set();
    for (const e of edges) if (e.imported) { imports.add(e.a); imports.add(e.b); }
    const separate=imports.size && edges.every(e=>imports.has(e.a)===imports.has(e.b));
    if (separate && !vertical && Math.max(...levels)>2) {
      const sequence=[...imports].sort((a,b)=>levels[a]-levels[b] || a-b);
      sequence.forEach((id,i)=>levels[id]=Math.floor(i*3/sequence.length));
    }
    const columns=Array.from({length:Math.max(...levels)+1},()=>[]);
    levels.forEach((v,i)=>columns[v].push(i));
    const compact=vertical && stage.clientWidth<585;
    const w=compact?108:174, h=compact?68:72;
    const dx=vertical?h+64:w+102, dy=vertical?w+(compact?10:20):h+36;
    // Keep resolved imports together. Unconnected directory branches follow them
    // instead of pushing all of the import sources into the middle of a tall tree.
    const lanes=separate ? [true,false].map(value=>columns.map(c=>c.filter(i=>imports.has(i)===value))) : [columns];
    const span=cols=>Math.max(...cols.map(c=>c.length));
    const side=lanes.reduce((n,cols)=>n+span(cols),0);
    const outside=edges.filter(e=>levels[e.b]!==levels[e.a]+1);
    const bypass=outside.length?Math.min(8,outside.length)*24+36:0;
    const along=(columns.length-1)*dx+(vertical?h:w)+56;
    const across=(side-1)*dy+(vertical?w:h)+(compact?24:64);
    const pos=[];
    let start=compact?12:32;
    for (const cols of lanes) {
      if (cols!==lanes[0]) start+=bypass;
      const center=start+(span(cols)-1)*dy/2+(vertical?w:h)/2;
      start+=span(cols)*dy;
      cols.forEach((column,l)=>{
        const barycentre=i=>{
          const sources=edges.filter(e=>e.b===i && levels[e.a]<l).map(e=>pos[e.a].v);
          return sources.length ? sources.reduce((a,b)=>a+b)/sources.length : center;
        };
        column.sort((a,b)=>barycentre(a)-barycentre(b));
        column.forEach((i,k)=>{
          const u=28+(vertical?h:w)/2+l*dx, v=center+(k-(column.length-1)/2)*dy;
          pos[i]={u,v,x:vertical?v:u,y:vertical?u:v,l};
        });
      });
    }
    const turn=(compact?12:32)+(span(lanes[0])-1)*dy+(vertical?w:h)+37;
    const size=across+bypass;
    return {w,h,pos,vertical,compact,width:vertical?size:along,height:vertical?along:size,outside,turn};
  }
  function scale() {
    const width=stage.clientWidth || 760, {width:w,height:h}=layout;
    const floor=layout.compact ? .66 : browser && width>=720 ? .88 : .74;
    const fitScale=Math.max(fitting?0:floor,Math.min(1.16,(width-1)/w,Math.max(280,innerHeight*.52)/h));
    const k=fitScale*zoom;
    canvas.setAttribute('width',Math.round(w*k));
    canvas.setAttribute('height',Math.round(h*k));
    smaller.disabled=zoom<=.55; larger.disabled=zoom>=3.5;
  }
  function centerSelection() {
    const n=canvas.querySelector('[data-id="'+selected+'"]');
    if (!n) return;
    const target=n.getBoundingClientRect(), r=stage.getBoundingClientRect();
    stage.scrollBy(target.left+target.width/2-r.left-r.width/2,target.top+target.height/2-r.top-r.height/2);
  }
  // Estimate width by script so CJK labels wrap without clipping in an offline SVG.
  function lines(text, units, max) {
    const rows=[];
    let row='', len=0;
    for (const c of text) {
      const n=c.charCodeAt(0)>255 ? 1 : /[MW@%]/.test(c) ? .92 : /[ijl.,: ]/.test(c) ? .32 : .59;
      if (len+n>units) {
        if (rows.length===max-1) { row=row.slice(0,-1)+'…'; break; }
        rows.push(row.trim()); row=''; len=0;
      }
      row+=c; len+=n;
    }
    if (row) rows.push(row.trim());
    return rows;
  }
  function drawEdge(e,index) {
    const {pos,w,h,vertical,outside}=layout;
    const a=pos[e.a], b=pos[e.b], half=(vertical?h:w)/2, spread=(vertical?w:h)/2-12;
    const ports=(key,target)=> {
      const list=graph.edges.filter(r=>r[key]===e[key]).sort((c,d)=>pos[c[target]].v-pos[d[target]].v);
      return list.length===1 ? 0 : (list.indexOf(e)/(list.length-1)-.5)*Math.min(2*spread,(list.length-1)*17);
    };
    const u=a.u+half, v=a.v+ports('a','b'), x=b.u-half, y=b.v+ports('b','a');
    const point=(i,j)=>vertical?[j,i]:[i,j];
    const mid=(u+x)/2;
    let d, label;
    if (outside.includes(e)) {
      const lane=layout.turn+(outside.indexOf(e)%8)*24;
      d='M'+point(u,v)+' L'+point(u+16,v)+' L'+point(u+16,lane)+' L'+point(x-16,lane)+' L'+point(x-16,y)+' L'+point(x-2,y);
      label=point(mid,lane);
    } else {
      d='M'+point(u,v)+' C'+point(mid+10,v)+' '+point(mid-10,y)+' '+point(x-2,y);
      label=point(mid,(v+y)/2);
    }
    const group=svg('g',{'data-edge':index});
    const path=svg('path',{d,stroke:'#728989','stroke-width':1.7,'stroke-linejoin':'round',fill:'none','marker-end':'url(#arrow-default)'});
    if (browser && e.imported) {
      group.setAttribute('role','button');
      group.setAttribute('aria-label',graph.nodes[e.a].name+' → '+graph.nodes[e.b].name+' · '+e.count);
      group.setAttribute('tabindex','0');
      group.setAttribute('cursor','pointer');
      group.onclick=event=>{
        event.stopPropagation();
        select(-1);
        browser.dependencies(graph.nodes[e.a].path,graph.nodes[e.b].path);
      };
      group.onkeydown=event=>{
        if (event.key==='Enter'||event.key===' ') {event.preventDefault(); group.onclick(event);}
      };
    }
    if (browser && e.contains) path.setAttribute('stroke-dasharray','5 4');
    group.append(path,svg('title',{},graph.nodes[e.a].name+' → '+graph.nodes[e.b].name+' '+e.label));
    if (e.label && (!browser || outside.indexOf(e)<8)) {
      const word=browser && e.imported ? String(e.count) : lines(e.label,6.3,1)[0];
      const length=Math.min(88,[...word].reduce((n,c)=>n+(c.charCodeAt(0)>255?12:6.7),14));
      group.append(svg('rect',{x:label[0]-length/2,y:label[1]-10,width:length,height:20,rx:6,fill:'#f6f9f8'}),
        svg('text',{x:label[0],y:label[1]+4,'text-anchor':'middle','font-size':12,'font-weight':550,fill:'#435b5b'},word));
    }
    canvas.append(group);
  }
  function drawNode(node,i) {
    const {w,h,pos,compact}=layout, {x,y}=pos[i];
    const [color,soft,role,icon]=palette[node.kind];
    const folder=node.files>0;
    const caption=folder?node.files+t(' 个文件 ›',' files ›'):role;
    const group=svg('g',{transform:'translate('+(x-w/2)+' '+(y-h/2)+')','data-id':i,role:'button',tabindex:0,'aria-label':node.name,'aria-pressed':false,cursor:'pointer'});
    if (node.path) group.setAttribute('data-path',node.path);
    if (folder) group.setAttribute('aria-description',t('点击展开目录','Open folder'));
    const units=compact?6.4:7.9;
    let name=lines(folder?node.name.replace(/\/$/,''):node.name,units,2);
    if (!folder && name.length>1 && node.kind==='folder') {
      const split=node.name.lastIndexOf('/',node.name.length-2)+1;
      if (split && lines(node.name.slice(0,split),units,2).length===1)
        name=[node.name.slice(0,split),lines(node.name.slice(split),units,1)[0]];
    }
    group.append(svg('title',{},node.name),
      svg('rect',{x:1,y:3,width:w,height:h,rx:13,fill:'#dbe6e3',opacity:.65}),
      svg('rect',{x:0,y:0,width:w,height:h,rx:13,stroke:'#c3d3cf','stroke-width':1.2,fill:'white','data-border':1}),
      svg('rect',{x:compact?9:11,y:compact?5:h/2-16,width:compact?22:32,height:compact?22:32,rx:compact?7:10,fill:soft}));
    if (node.kind==='step') group.append(svg('text',{x:compact?20:27,y:compact?21:41,'font-size':compact?12:15,'font-weight':650,'text-anchor':'middle',fill:color},i+1));
    else group.append(svg('path',{d:icon,transform:compact?'translate(12 8) scale(.65)':'translate(17 26) scale(.84)',stroke:color,'stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'}));
    group.append(svg('text',{x:compact?37:52,y:compact?20:name.length===1?28:20,'font-weight':550,'font-size':11.5,fill:color},caption));
    name.forEach((s,j)=>group.append(svg('text',{x:compact?10:52,y:(compact?(name.length===1?49:42):name.length===1?49:39)+j*17,'font-weight':650,'font-size':compact?13.7:14.5,fill:'#20312f'},s)));
    group.onclick=()=>folder?browser.jump(node.path):select(selected===i?-1:i);
    group.onkeydown=e=>{
      if (e.key==='Enter'||e.key===' ') { e.preventDefault(); group.onclick(); }
    };
    canvas.append(group);
  }
  function paint() {
    layout=arrange();
    const {width,height}=layout;
    orient.textContent=layout.vertical?t('横排','Horizontal'):t('竖排','Vertical');
    const defs=svg('defs',{});
    for (const [name,color] of [['default','#728989'],['out','#c4481c'],['in','#087968']]) {
      const m=svg('marker',{id:'arrow-'+name,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:5.5,markerHeight:5.5,orient:'auto-start-reverse'});
      m.append(svg('path',{d:'M0 0 L10 5 0 10 2 5Z',fill:color}));
      defs.append(m);
    }
    const dots=svg('pattern',{id:'grid-dots',width:18,height:18,patternUnits:'userSpaceOnUse'});
    dots.append(svg('circle',{cx:9,cy:9,r:.9,fill:'#d6e3de'}));
    defs.append(dots);
    canvas.setAttribute('viewBox','0 0 '+width+' '+height);
    canvas.setAttribute('font-family','system-ui, PingFang SC, Microsoft YaHei, sans-serif');
    canvas.replaceChildren(defs,svg('rect',{width,height,fill:'#f6f9f8'}),svg('rect',{width,height,fill:'url(#grid-dots)'}));
    graph.edges.forEach(drawEdge);
    graph.nodes.forEach(drawNode);
    scale();
    highlight();
  }
  function highlight() {
    const active=new Set([selected]), paths=new Map();
    function walk(from,to,id) {
      const queue=[selected], visited=new Set(queue);
      while (queue.length) {
        const here=queue.shift();
        graph.edges.forEach((edge,i)=>{
          if (edge[from]!==here) return;
          const next=edge[to];
          active.add(next);
          paths.set(i,id);
          if (trace!=='both' && !visited.has(next)) { visited.add(next); queue.push(next); }
        });
      }
    }
    if (selected!==-1) {
      if (trace!=='out') walk('b','a','in');
      if (trace!=='in') walk('a','b','out');
    }
    canvas.querySelectorAll('[data-edge]').forEach((group,i)=>{
      const id=paths.get(i)||'default', path=group.querySelector('path');
      group.setAttribute('opacity',selected<0||paths.has(i)?1:.22);
      path.setAttribute('stroke',id==='default'?'#728989':id==='in'?'#087968':'#c4481c');
      path.setAttribute('stroke-width',paths.has(i)?2.5:1.7);
      path.setAttribute('marker-end','url(#arrow-'+id+')');
    });
    canvas.querySelectorAll('[data-id]').forEach((group,i)=>{
      group.setAttribute('opacity',selected<0||active.has(i)?1:.34);
      group.setAttribute('aria-pressed',String(i===selected));
      const border=group.querySelector('[data-border]');
      border.setAttribute('stroke',i===selected?'#d14613':'#c3d3cf');
      border.setAttribute('stroke-width',i===selected?2.6:1.2);
    });
  }
  function select(i,center=false) {
    selected=i; trace='both'; pick.value=String(i);
    highlight(); inspect();
    if (center) centerSelection();
  }
  canvas.onclick=e=>{ if (!e.target.closest('[data-id]')) select(-1); };
  function change(fn) {
    history.push(JSON.stringify(graph));
    if (history.length>24) history.shift();
    fn(); browser?.edit(); refresh();
  }
  function inspect() {
    inspector.replaceChildren();
    const n=graph.nodes[selected];
    browser?.dependencies(n?.path);
    if (!n) {
      if (browser) {
        inspector.append(el('p','',t('点击目录逐层展开，点击文件查看依赖。画布显示当前页，实线表示依赖，虚线表示目录归属。','Open a folder or select a file to inspect dependencies. The canvas shows the current page. Solid arrows show imports, dashed arrows mark folders.')));
        return;
      }
      inspector.append(el('p','',t('点选节点查看上下游，点击空白处回到全图。','Select a node to trace connections. Click the background to reset.')));
      return;
    }
    const top=el('div','map-row');
    top.append(el('strong','map-current',n.name));
    for (const [key,title] of [['both',t('相邻','Neighbours')],['in',t('上游','Upstream')],['out',t('下游','Downstream')]]) {
      const b=button(title,()=>{
        trace=key; highlight();
        for (const item of top.querySelectorAll('[aria-pressed]')) item.setAttribute('aria-pressed',String(item===b));
      });
      b.setAttribute('aria-pressed',String(trace===key));
      top.append(b);
    }
    if (n.files) top.append(button(t('进入目录','Open folder'),()=>browser.jump(n.path)));
    top.append(button(t('全图','All'),()=>select(-1)));
    inspector.append(top);
    if (n.detail) inspector.append(el('p','map-evidence',n.detail));
    for (const e of graph.edges) if (e.a===selected || e.b===selected) {
      const other=e.a===selected?e.b:e.a;
      const row=el('div','map-relation');
      row.append(button(graph.nodes[e.a].name+' → '+graph.nodes[e.b].name,()=>select(other,true),'map-jump'),
        el('span','',e.label),button(t('断开','Unlink'),()=>change(()=>graph.edges.splice(graph.edges.indexOf(e),1)),'map-unlink'));
      inspector.append(row);
      if (e.detail) inspector.append(el('p','map-evidence',e.detail));
    }
    const edit=el('div','map-row');
    const input=Object.assign(el('input','map-name'),{value:n.name,maxLength:220});
    input.setAttribute('aria-label',t('节点名称','Node name'));
    const rename=button(t('改名','Rename'),()=>{
      const value=input.value.trim();
      if (!value || value===n.name || graph.nodes.some(x=>x.name===value)) { input.focus(); return; }
      change(()=>{ n.name=value; });
    });
    input.onkeydown=e=>{if (e.key==='Enter' && !e.isComposing) { e.preventDefault(); rename.click(); }};
    const remove=button(t('删除节点','Delete node'),()=>change(()=>{
      graph.nodes.splice(selected,1);
      graph.edges=graph.edges.filter(e=>e.a!==selected && e.b!==selected);
      graph.edges.forEach(e=>{ if(e.a>selected)e.a--; if(e.b>selected)e.b--; });
      selected=-1;
    }));
    remove.disabled=graph.nodes.length===1;
    edit.append(input,rename,remove);
    inspector.append(edit);
    const link=el('div','map-row');
    const target=Object.assign(el('input','map-name'),{maxLength:220,placeholder:t('已有或新节点名称','Existing or new node')});
    const action=Object.assign(el('input','map-verb'),{maxLength:40,placeholder:t('关系（可选）','Label (optional)')});
    target.setAttribute('aria-label',target.placeholder); action.setAttribute('aria-label',action.placeholder);
    const connect=button(t('连接到下游','Connect downstream'),()=>{
      const name=target.value.trim(), label=action.value.trim();
      const id=graph.nodes.findIndex(x=>x.name===name);
      if (!name || id===selected || graph.edges.some(e=>e.a===selected&&e.b===id)) { target.focus(); return; }
      if ((id<0 && graph.nodes.length>=36) || graph.edges.length>=72) { status.textContent=t('已达到图的大小上限。','Diagram limit reached.'); return; }
      change(()=>{
        if (id<0) graph.nodes.push({name,kind:n.kind==='step'?'step':'service',detail:''});
        graph.edges.push({a:selected,b:id<0?graph.nodes.length-1:id,label,detail:''});
      });
    });
    for (const control of [target,action]) control.onkeydown=e=>{
      if(e.key==='Enter' && !e.isComposing) { e.preventDefault(); connect.click(); }
    };
    link.append(target,action,connect); inspector.append(link);
  }
  function download(blob,name) {
    const a=el('a','');
    a.download=name; a.href=URL.createObjectURL(blob); a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  }
  function vector() {
    // Image exports always include the whole diagram, independent of zoom or selection.
    const previous=selected;
    selected=-1; highlight();
    const copy=canvas.cloneNode(true);
    selected=previous; highlight();
    copy.setAttribute('width',layout.width);
    copy.setAttribute('height',layout.height);
    copy.querySelectorAll('[tabindex]').forEach(n=>n.removeAttribute('tabindex'));
    return new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'});
  }
  async function png() {
    const url=URL.createObjectURL(vector()), img=new Image();
    try {
      img.src=url; await img.decode();
      const bitmap=el('canvas','');
      const k=Math.min(2,8192/Math.max(img.width,img.height),Math.sqrt(16000000/(img.width*img.height)));
      bitmap.width=Math.round(img.width*k); bitmap.height=Math.round(img.height*k);
      bitmap.getContext('2d').drawImage(img,0,0,bitmap.width,bitmap.height);
      const blob=await new Promise(resolve=>bitmap.toBlob(resolve,'image/png'));
      if (!blob) throw Error();
      download(blob,'diagram.png');
    } catch { status.textContent=t('PNG 导出失败，请使用 SVG。','PNG export failed. Try SVG.'); }
    finally { URL.revokeObjectURL(url); }
  }
  function html() {
    // Only fixed program text is executable. Escape raw-text terminators in all
    // user content, including paths and labels, before embedding the JSON.
    const payload=JSON.stringify(browser?browser.snapshot():graph).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
    const title=t('交互式架构图','Interactive diagram');
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const policy="default-src 'none'; connect-src 'none'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'; img-src blob:; base-uri 'none'; form-action 'none'";
    const parts=['<!doctype html><html lang="'+(en?'en':'zh-CN')+'"><head><meta charset="utf-8">',
      '<meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>'+title+'</title><style nonce="'+nonce+'">'+css+'</style></head><body class="map-page">',
      '<main><header><h1></h1><a id="save" download="diagram.html">'+t('保存交互版 HTML','Save HTML')+'</a></header>',
      '<div class="map-view"></div></main><script nonce="'+nonce+'">',
      '('+architectureView.toString()+')(document.querySelector(".map-view"),'+payload+','+en+',document.querySelector("style").textContent,document.getElementById("save"));',
      '<\/script></body></html>'];
    return new Blob(parts,{type:'text/html;charset=utf-8'});
  }
  function refresh() {
    undo.disabled=!history.length;
    const title=document.querySelector('.map-page h1');
    if (title) title.textContent=graph.title;
    count.textContent=graph.nodes.length+t(' 个节点 · ',' nodes · ')+graph.edges.length+t(' 条连线',' links');
    pick.replaceChildren(new Option(t('全部节点','All nodes'),'-1'));
    graph.nodes.forEach((n,i)=>pick.add(new Option(n.name,String(i))));
    pick.value=String(selected);
    status.textContent='';
    paint(); inspect();
    if (browser && activeUrl) return;
    updateDownload();
  }
  function updateDownload() {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl=URL.createObjectURL(html());
    save.href=activeUrl;
  }
  const resize=new ResizeObserver(()=>{
    if (!stage.clientWidth) return;
    if ((direction==='auto' && layout.vertical!==(stage.clientWidth<585)) || (layout.vertical && layout.compact!==(stage.clientWidth<585))) paint();
    else scale();
  });
  refresh();
  // Serialize the full index only when saving, not after each drill-down.
  if (browser) save.addEventListener('click',updateDownload);
  // On a phone a wide graph can start with the entry point beyond the viewport.
  if (layout.vertical && stage.scrollWidth>stage.clientWidth) {
    const first=layout.pos.filter(n=>n.l===0).sort((a,b)=>a.x-b.x)[0];
    if (first) stage.scrollLeft=first.x*canvas.width.baseVal.value/layout.width-stage.clientWidth/2;
  }
  resize.observe(stage);
  return ()=>{resize.disconnect(); save.removeEventListener('click',updateDownload); URL.revokeObjectURL(activeUrl);};
};
