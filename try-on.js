'use strict';
window.TryOnTool = helpers => {
  const {$,tr:t,canvas,encode,decode,complete} = helpers;
  const {icon,categories,types} = window.TryOnView(helpers);
  const view = window.TryOnPreview(helpers);
  const data = window.TryOnLooks;
  const service = window.TryOnService;
  const demo = $('#demo'), run = $('#fit-run'), save = $('#save'), info = $('#fit-info');
  const panel = $('#fit-item'), tray = $('#fit-tray'), grid = $('#fit-items');
  const history = [], pinned = [], favourites = new Set();
  $('#workbench').onsubmit = e => e.preventDefault();
  // A divider drag or a file pick must not trigger the shared form's result reset.
  $('#inputs').oninput = null;
  const nav=$('.side-menu');
  document.addEventListener('pointerdown',e=>{ if(nav.open && !nav.contains(e.target)) nav.open=false; });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && nav.open && !$('#navFind').value) {
      nav.open=false; nav.querySelector('summary').focus();
    }
  },true);
  const title = (node,value) => { node.title = value; node.setAttribute('aria-label',value); };
  const caption = (node,label,key) => {
    title(node,label);
    node.innerHTML = (key ? icon(key) : '') + '<span></span>';
    node.lastChild.textContent = label;
  };
  const pressed = (node,on) => node.setAttribute('aria-pressed',String(on));
  const values = id => [...$('#fit-'+id).querySelectorAll('[data-value]')];
  const select = (id,key) => values(id).forEach(b => pressed(b,b.dataset.value===key));
  const value = id => $('#fit-'+id+' [aria-pressed="true"]').dataset.value;
  const choose = (id,fn) => values(id).forEach(b => b.onclick = () => {
    select(id,b.dataset.value);
    fn?.(b.dataset.value);
  });
  const make = (type,cls='',text='') => Object.assign(document.createElement(type),{className:cls,textContent:text});
  const img = (asset, alt='') => Object.assign(new Image(), {src:asset.src,alt,draggable:false});
  const thumb = (asset,label,click) => {
    const b = make('button','fit-thumb');
    b.type='button';
    title(b,label);
    b.append(img(asset));
    b.onclick = click;
    return b;
  };
  const names = [
    t('番茄红开衫','Red cardigan'), t('海魂条纹衫','Breton knit'), t('雾蓝衬衫','Blue shirt'),
    t('橄榄绿工装裤','Olive cargos'), t('驼色百褶裙','Pleated skirt'), t('靛蓝牛仔裤','Indigo jeans'),
    t('松绿衬衫裙','Green shirt dress'), t('小雏菊连衣裙','Daisy dress'), t('炭灰连体裤','Utility jumpsuit')
  ];
  const basePeople = data.people.map((src,i)=>({src,sample:true,index:i,name:t('模特 ','Model ')+(i+1)}));
  const baseItems = data.garments.map((src,i)=>({
    src,sample:true,index:i,name:names[i],type:'flat-lay',category:Object.keys(categories)[Math.floor(i/3)]
  }));
  const samples = data.looks.map((src,i)=>({src,sample:true,fashn:i===6 || i===11}));
  let people = [...basePeople], items = [...baseItems];
  let person = people[0], item = items[6], look, mode, filter = 'all', liked = false;
  let pending, upload, approved, active, reading = false, draw = 0, saveUrl, demoIndex = 0;
  let personNumber = 0, itemNumber = 0, settings;
  const defaults = () => ({steps:30,guidance:1.5,seed:42,free:false});
  settings = defaults();
  const online = typeof service === 'function';
  const alert = (text='',error=false) => {
    info.hidden = !text;
    info.classList.toggle('fit-error',error);
    info.textContent = text;
  };
  const hint = () => {
    $('#fit-disclosure').textContent = online ?
      t('确认后才向 Hugging Face 的 FASHN 服务发送两张图。','Only confirmation sends both images to FASHN on Hugging Face.') :
      t('离线预览 · 可换样片、对比或下载搭配板。','Offline preview · browse samples, compare and save boards.');
  };
  hint();
  function lock() {
    const busy = !!active || reading;
    for (const control of [demo,$('#fit-tune'),$('#fit-edit'),$('#fit-reuse'),$('#fit-clear'),$('#fit-prev'),$('#fit-next'),
      $('#fit-liked'),$('#fit-heart'),$('#fit-inspect'),...values('filter'),
      $('#fit-person-file'),$('#fit-garment-file'),$('#fit-person'),$('#fit-garment'),
      ...document.querySelectorAll('#fit-people button,#fit-items button,#fit-history button')]) control.disabled = busy;
    run.disabled = busy;
    run.hidden = !!active;
    $('#fit-cancel').hidden = !active;
    $('#fit-tune').hidden = !online;
    $('#fit-progress').hidden = !active;
    $('#fit-submit').setAttribute('aria-busy',String(!!active));
    $('#fit-tune').classList.toggle('fit-modified',JSON.stringify(settings)!==JSON.stringify(defaults()));
    if (!online) caption(run,t('本机搭配板','Reference board'),'grid');
  }
  function fitting() {
    const cached = history.find(entry=>entry.person===person && entry.item===item);
    if (cached) return cached.look;
    if (person.sample && item.sample) return samples[person.index*9+item.index];
  }
  function visible() {
    return items.filter(a=>(filter==='all' || a.category===filter) && (!liked || favourites.has(a)));
  }
  function reveal(container) {
    const node=container.querySelector('[aria-pressed=true]');
    if (!node) return;
    const card=node.getBoundingClientRect(), box=container.getBoundingClientRect();
    if (card.left<box.left+3 || card.right>box.right-3)
      container.scrollLeft+=card.left-box.left-(box.width-card.width)/2;
    if (card.top<box.top+3) container.scrollTop+=card.top-box.top-5;
    else if (card.bottom>box.bottom-3) container.scrollTop+=card.bottom-box.bottom+5;
  }
  // Recover the current thumbnails when the three-column grid becomes a swipe strip.
  const resize=new ResizeObserver(entries=>entries.forEach(entry=>reveal(entry.target)));
  resize.observe(grid);
  resize.observe($('#fit-people'));
  function showPeople() {
    const row = $('#fit-people');
    const nodes = people.map(p => {
      const b = thumb(p,p.name,()=>setPair(p,item));
      b.classList.toggle('fit-crop',!!p.sample);
      pressed(b,p===person);
      b.dataset.photo = p.sample ? 'example':'custom';
      return b;
    });
    const tip = make('span','fit-drop-hint',t('单人正面照，双手避开衣服','Face forward, arms at your sides'));
    const sub = make('small','',t('支持拖入或粘贴图片','Drop or paste a photo'));
    tip.append(sub);
    row.replaceChildren(...nodes);
    if (people.length===3) row.append(tip);
    reveal(row);
  }
  function showItems() {
    const choices = visible();
    const nodes = choices.map(a=>{
      const b = thumb(a,a.name,()=>setPair(person,a));
      pressed(b,a===item);
      b.dataset.item = a.sample ? a.index : 'custom';
      b.classList.toggle('fit-product',!!a.sample);
      if (favourites.has(a)) b.insertAdjacentHTML('beforeend',icon('heart'));
      if (a===item) b.insertAdjacentHTML('beforeend',`<i>${icon('check')}</i>`);
      return b;
    });
    if (!nodes.length) {
      const empty = make('button','fit-empty',liked ?
        t('这里还没有收藏，点此查看所有款式','No favourites here. Show all items') : t('查看全部服装','View all items'));
      empty.type = 'button';
      empty.onclick = () => { liked=false; filter='all'; showItems(); };
      nodes.push(empty);
    }
    grid.replaceChildren(...nodes);
    reveal(grid);
    const detail=$('#fit-detail');
    detail.hidden=choices.length>3 || !choices.includes(item);
    if (detail.hidden) {
      $('#fit-inspect img').removeAttribute('src');
      $('#fit-swatches').replaceChildren();
    } else {
      $('#fit-inspect img').src=item.src;
      const asset=item;
      ready(asset).then(()=>{
        if (!detail.hidden && asset===item) palette(asset,$('#fit-swatches'));
      }).catch(()=>{ if (asset===item) detail.hidden=true; });
    }
    select('filter',filter);
    pressed($('#fit-liked'),liked);
    pressed($('#fit-heart'),favourites.has(item));
    title($('#fit-heart'),favourites.has(item) ? t('取消收藏','Remove favourite') : t('收藏这件服装','Favourite this garment'));
    $('#fit-name').textContent=item.name;
    $('#fit-type').textContent=categories[item.category]+' · '+types[item.type];
    $('#fit-prev').hidden = $('#fit-next').hidden = choices.length<2;
    lock();
  }

  async function ready(asset) {
    if (asset.img?.naturalWidth) return;
    asset.img ||= img(asset);
    await asset.img.decode();
  }
  function revoke() {
    if (saveUrl) URL.revokeObjectURL(saveUrl);
    saveUrl=null;
    save.removeAttribute('href');
    save.hidden=true;
  }
  async function update(next) {
    const id = ++draw;
    mode = next;
    revoke();
    select('mode',mode);
    for (const b of values('mode')) b.hidden = !look && ['result','split'].includes(b.dataset.value);
    $('#fit-pin').hidden = $('#fit-reuse').hidden = !look;
    const state = {person,item,look,mode};
    try {
      await Promise.all([person,item,look].filter(Boolean).map(ready));
      if (draw !== id) return;
      view.show(state);
      let blob,label,name;
      if (mode==='board') {
        blob=await view.sheet([{image:person,label:t('人物照','Photo')},{image:item,label:item.name}]);
        label=t('下载搭配板','Save board'); name='outfit-board';
      } else if (mode==='split') {
        blob=await view.sheet([{image:person,label:t('原图','Before')},{image:look,label:item.name}]);
        label=t('下载对比图','Save pair'); name='before-after';
      } else if (look) {
        blob=await view.png(look);
        label=t('下载试穿图','Save look'); name='try-on';
      } else return;
      if (draw !== id) return;
      saveUrl=URL.createObjectURL(blob);
      caption(save,label,'download');
      save.download=name+'.png';
      save.href=saveUrl;
      save.hidden=false;
    } catch {
      if (draw===id) alert(t('无法读取图片，请重新选择。','The image could not be loaded. Choose another.'),true);
    }
  }
  function setPair(p,a,chosen) {
    if (active || reading) return;
    const old = document.activeElement;
    const focus = old.closest('#fit-people,#fit-items')?.id;
    person=p; item=a;
    look=chosen || fitting();
    // A public link may identify a built-in look, never a user's photo or remote result.
    const sample=look?.sample;
    $('#copyLink').dataset.sample=sample ? String(person.index*9+item.index) : '';
    title($('#copyLink'),sample ? t('复制样片链接','Copy sample link') : t('复制工具链接','Copy tool link'));
    if (!visible().includes(item)) {
      if (filter!==item.category) filter='all';
      if (!favourites.has(item)) liked=false;
    }
    alert();
    showPeople(); showItems(); showTray();
    if (focus) $('#'+focus+' [aria-pressed="true"]')?.focus({preventScroll:true});
    update(look ? (mode==='split' ? 'split' : 'result') : 'board');
  }
  function advance(step) {
    const list=visible();
    if (!list.length || active || reading) return;
    const index=list.indexOf(item);
    const next=index<0 ? (step<0 ? list.length-1 : 0) : (index+step+list.length)%list.length;
    setPair(person,list[next]);
  }
  $('#fit-prev').onclick=()=>advance(-1);
  $('#fit-next').onclick=()=>advance(1);
  choose('mode',update);
  function applyFilter() {
    const list=visible();
    if (list.length && !list.includes(item)) setPair(person,list[0]);
    else showItems();
  }
  choose('filter',key=>{ filter=key; applyFilter(); });
  $('#fit-liked').onclick=()=>{ liked=!liked; applyFilter(); };
  $('#fit-heart').onclick=()=>{
    if (favourites.has(item)) favourites.delete(item); else favourites.add(item);
    applyFilter();
  };
  function example(index) {
    filter='all'; liked=false; mode='result';
    view.reset();
    setPair(basePeople[Math.floor(index/9)],baseItems[index%9],samples[index]);
  }
  demo.onclick=()=>{
    const sequence=[0,2,7,12,22,6,10,26,4,3,25,11,5,18,8,1,19,15,14,21,23,9,17,13,16,20,24];
    let next;
    do { next=sequence[demoIndex++%sequence.length]; } while (look===samples[next]);
    example(next);
    complete('try-on');
    if ($('#fit-stage').getBoundingClientRect().top < 0) $('#fit-stage').scrollIntoView({block:'nearest'});
  };
  document.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || $('dialog[open]') ||
        e.target.closest('input,select,textarea,[contenteditable],nav')) return;
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault(); advance(e.key==='ArrowRight' ? 1:-1);
    } else if (e.key.toLowerCase()==='z') $('#fit-enlarge').click();
    else if (e.key.toLowerCase()==='h') $('#fit-mirror').click();
    else if (e.key.toLowerCase()==='v' && look) update(mode==='split'?'result':'split');
  });

  // The tab owns all temporary images. Decode, bound dimensions, then re-encode
  // from pixels so filenames, EXIF and other original metadata cannot reach the API.
  function asData(blob) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  async function prepare(file,output=false) {
    if (!file?.size || file.size > 24*1024*1024)
      throw Error(t('请选一张不超过 24 MB 的图片。','Choose an image up to 24 MB.'));
    const raw=await decode(file,false);
    try {
      const w=raw.width,h=raw.height;
      if (Math.min(w,h)<128 || Math.max(w,h)>4*Math.min(w,h))
        throw Error(t('图片过小或过长。短边至少 128 像素，长宽比请控制在 4 倍内。','Use at least 128 px on both sides, with an aspect ratio within 4:1.'));
      if (output && (w>2048 || h>2048)) throw Error('invalid');
      const scale=Math.min(1,1536/Math.max(w,h));
      const c=canvas(w*scale,h*scale),ctx=c.getContext('2d');
      ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height);
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(raw,0,0,c.width,c.height);
      const blob=await encode(c,output?'image/png':'image/jpeg',.94);
      const asset={src:await asData(blob)};
      await ready(asset);
      return asset;
    } finally { raw.close(); }
  }
  async function payload(asset) {
    await ready(asset);
    if (asset.src.startsWith('data:image/png')) {
      const out=canvas(asset.img.naturalWidth,asset.img.naturalHeight);
      out.getContext('2d').drawImage(asset.img,0,0);
      return encode(out,'image/jpeg',.94);
    }
    const [header,b64]=asset.src.split(',');
    return new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],
      {type:header.startsWith('data:image/webp')?'image/webp':'image/jpeg'});
  }
  function showProduct(asset) {
    pending=asset;
    const existing=items.includes(asset);
    $('#fit-product').src=asset.src;
    $('#fit-item-title').textContent=asset.name;
    $('#fit-custom').hidden=!!asset.sample;
    $('#fit-remove').hidden=!existing || !!asset.sample;
    select('category',asset.category);
    select('kind',asset.type);
    palette(asset,$('#fit-palette'));
    panel.showModal();
  }
  function palette(asset,container) {
    container.replaceChildren(...view.palette(asset).map(colour=>{
      const swatch=make('button','',colour);
      swatch.type='button';
      swatch.style.setProperty('--swatch',colour);
      title(swatch,t('复制色值 ','Copy ')+colour);
      swatch.onclick=async()=>{
        try { await navigator.clipboard.writeText(colour); swatch.textContent=t('已复制','Copied'); }
        catch { swatch.textContent=colour; }
        setTimeout(()=>swatch.textContent=colour,1200);
      };
      return swatch;
    }));
  }
  choose('category'); choose('kind');
  panel.onclose=()=>{
    if (panel.open) return;
    pending=null;
    $('#fit-product').removeAttribute('src');
    $('#fit-palette').replaceChildren();
  };
  $('#fit-inspect').onclick=$('#fit-edit').onclick=async()=>{
    const selected=item;
    await ready(selected);
    if (selected===item && !$('dialog[open]')) showProduct(selected);
  };
  $('#fit-choose').onclick=()=>{
    const a=pending;
    panel.close();
    if (a.sample) return;
    const category=value('category'),type=value('kind');
    if (a.category===category && a.type===type && items.includes(a)) return;
    const updated={...a,category,type};
    if (items.includes(a)) {
      items[items.indexOf(a)]=updated;
      if (favourites.delete(a)) favourites.add(updated);
    } else items.unshift(updated);
    filter='all'; liked=false;
    setPair(person,updated);
    grid.scrollTop=0;
  };
  $('#fit-remove').onclick=()=>{
    const a=pending;
    panel.close();
    favourites.delete(a);
    items=items.filter(v=>v!==a);
    setPair(person,items[0]);
  };
  function addPerson(asset) {
    const photo={...asset, sample:false, name:t('我的照片 ','Photo ')+(++personNumber)};
    people=[photo,...people.filter(p=>!p.sample).slice(0,3),...basePeople];
    setPair(photo,item);
    $('#fit-people').scrollLeft=0;
  }
  async function input(file,role) {
    if (reading || active || !file) return;
    if (!role) {
      upload=file;
      $('#fit-upload-choice').showModal();
      return;
    }
    if (role==='garment' && items.length>=21) {
      alert(t('衣橱最多可添加 12 件衣服。点击铅笔图标移除一件再试。','You can add up to 12 items. Edit an item to remove it first.'),true);
      return;
    }
    reading=true; lock(); alert();
    try {
      const image=await prepare(file);
      reading=false;
      if (role==='person') addPerson(image);
      else showProduct({...image, name:t('我的服装 ','My garment ')+(++itemNumber),
        category:filter==='all'?'tops':filter, type:'flat-lay'});
    } catch(e) {
      alert(e.message || t('图片无法读取，请选择 JPG、PNG 或 WebP。','Choose a valid JPG, PNG or WebP.'),true);
    } finally { reading=false; lock(); }
  }
  for (const role of ['person','garment']) {
    const file=$('#fit-'+role);
    const area=$(role==='person'?'#fit-subject':'#fit-closet');
    $('#fit-'+role+'-file').onclick=()=>file.click();
    $('#fit-as-'+role).onclick=()=>{
      const next=upload;
      $('#fit-upload-choice').close();
      input(next,role);
    };
    file.onchange=()=>{ const next=file.files[0]; file.value=''; input(next,role); };
    area.ondragover=e=>{ e.preventDefault(); if(!active) area.classList.add('fit-over'); };
    area.ondragleave=e=>{ if(!area.contains(e.relatedTarget)) area.classList.remove('fit-over'); };
    area.ondrop=e=>{
      e.preventDefault(); e.stopPropagation();
      area.classList.remove('fit-over');
      input(e.dataTransfer.files[0],role);
    };
  }
  $('#fit-upload-choice').onclose=()=>{ upload=null; };
  document.addEventListener('paste',e=>{
    if ($('dialog[open]') || e.target.closest('input,textarea,[contenteditable]')) return;
    if (e.clipboardData.files.length) input(e.clipboardData.files[0]);
  });
  document.addEventListener('dragover',e=>{ if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  document.addEventListener('drop',e=>{
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (!$('dialog[open]')) input(e.dataTransfer.files[0]);
  });

  function showTray() {
    tray.hidden=!pinned.length;
    const peek=$('#fit-peek');
    peek.hidden=tray.hidden;
    peek.querySelector('span').textContent=pinned.length;
    title(peek,t('查看对比，已选 ','Compare selected looks, ')+pinned.length);
    $('#fit-count').textContent=pinned.length+' / 4';
    const selected=pinned.some(p=>p.look===look);
    caption($('#fit-pin'),selected?t('移出对比','Unpin'):t('加入对比','Compare'),selected?'check':'compare');
    pressed($('#fit-pin'),selected);
    $('#fit-chosen').replaceChildren(...pinned.map(entry=>{
      const cell=make('div','fit-card');
      const b=thumb(entry.look,entry.item.name,()=>restore(entry));
      b.append(make('span','',entry.item.name));
      const x=make('button','fit-small');
      title(x,t('移出对比 ','Remove ')+entry.item.name);
      x.type='button'; x.innerHTML=icon('close');
      x.onclick=()=>{ pinned.splice(pinned.indexOf(entry),1); showTray(); };
      cell.append(b,x);
      return cell;
    }));
    $('#fit-recent').hidden=!history.length;
    $('#fit-history').replaceChildren(...history.map(entry=>{
      const b=thumb(entry.look,entry.item.name,()=>restore(entry));
      b.append(make('span','',entry.item.name));
      pressed(b,entry.look===look);
      return b;
    }));
    lock();
  }
  function restore(entry) {
    if (active || reading) return;
    if (!people.includes(entry.person)) people=[entry.person,...people.filter(p=>!p.sample).slice(0,3),...basePeople];
    if (!items.includes(entry.item)) {
      const same=items.findIndex(i=>i.src===entry.item.src);
      if (same>=0) {
        if (favourites.delete(items[same])) favourites.add(entry.item);
        items[same]=entry.item;
      } else if (items.length<21) items.unshift(entry.item);
      else return alert(t('衣橱已满，请先移除一件服装。','Your wardrobe is full. Remove an item first.'),true);
    }
    if (entry.settings) settings={...entry.settings};
    mode='result';
    setPair(entry.person,entry.item,entry.look);
    $('#fit-stage').scrollIntoView({block:'nearest'});
  }
  $('#fit-reuse').onclick=()=>{
    if (!look) return;
    addPerson(look);
    alert(t('已用试穿结果作为人物照。再选一件衣服，继续搭配。','The result is now your photo. Choose another garment to layer.'));
  };
  $('#fit-pin').onclick=()=>{
    if (!look) return;
    const index=pinned.findIndex(p=>p.look===look);
    if (index>=0) pinned.splice(index,1);
    else if (pinned.length===4) return alert(t('对比最多 4 套，请先移出一套。','Compare up to four looks. Remove one first.'),true);
    else pinned.push({person,item,look,settings:history.find(p=>p.look===look)?.settings});
    alert();
    showTray();
  };
  function lineup() {
    if (pinned.length===1) return [{image:pinned[0].person,label:t('原图','Before')},{image:pinned[0].look,label:pinned[0].item.name}];
    return pinned.map(p=>({image:p.look,label:p.item.name}));
  }
  const area=$('#fit-lineup');
  function region(key) {
    select('region',key);
    area.dataset.region=key;
  }
  choose('region',region);
  $('#fit-peek').onclick=$('#fit-show-compare').onclick=()=>{
    const entries=lineup();
    region('all');
    area.dataset.count=entries.length;
    area.replaceChildren(...entries.map(({image,label})=>{
      const figure=make('figure');
      const frame=make('div','fit-frame');
      frame.append(img(image,label));
      figure.append(frame,make('figcaption','',label));
      return figure;
    }));
    $('#fit-compare').showModal();
  };
  const copySheet=$('#fit-compare-copy');
  copySheet.hidden=!(window.ClipboardItem && navigator.clipboard?.write);
  copySheet.onclick=async()=>{
    const label=copySheet.querySelector('span');
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':view.sheet(lineup())})]);
      label.textContent=t('已复制','Copied');
    } catch {
      label.textContent=t('请改用下载','Use download');
    }
    setTimeout(()=>label.textContent=copySheet.title,2000);
  };
  $('#fit-compare-save').onclick=async()=>{
    const link=make('a');
    link.href=URL.createObjectURL(await view.sheet(lineup()));
    link.download='looks.png'; link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),15000);
  };
  $('#fit-compare').onclose=()=>area.replaceChildren();
  $('#fit-clear').onclick=()=>$('#fit-reset-dialog').showModal();
  $('#fit-keep').onclick=()=>$('#fit-reset-dialog').close();
  $('#fit-discard').onclick=()=>{
    $('#fit-reset-dialog').close();
    pinned.length=history.length=0;
    favourites.clear();
    people=[...basePeople]; items=[...baseItems];
    filter='all'; liked=false; demoIndex=personNumber=itemNumber=0; mode='result';
    settings=defaults();
    view.reset();
    setPair(people[0],items[6]);
    demo.focus({preventScroll:true});
    alert(t('已清空本页记录，恢复到示例。','Session cleared. Showing the sample.'));
  };

  const tune = $('#fit-settings'), seed=$('#fit-seed'), guide=$('#fit-guide');
  choose('steps'); choose('free');
  guide.oninput=()=>{ $('#fit-strength').value=Number(guide.value).toFixed(1); };
  function setControls(options) {
    select('steps',String(options.steps)); select('free',options.free?'on':'off');
    guide.value=options.guidance; guide.oninput();
    seed.value=options.seed;
  }
  $('#fit-tune').onclick=()=>{ setControls(settings); tune.showModal(); };
  $('#fit-defaults').onclick=()=>setControls(defaults());
  $('#fit-apply').onclick=()=>{
    if (!seed.reportValidity()) return;
    settings={steps:Number(value('steps')),guidance:Number(guide.value),seed:Number(seed.value),free:value('free')==='on'};
    tune.close();
    lock();
  };

  const confirm=$('#fit-confirm');
  run.onclick=()=>{
    if (active || reading) return;
    if (!online) { update('board'); return; }
    approved={person,item,settings:{...settings}};
    $('.fit-pair').replaceChildren(img(person,t('将发送的人物照','Selected person')),img(item,item.name));
    $('#fit-details').textContent=[item.name, categories[item.category],types[item.type],
      settings.steps+t(' 步',' steps'),settings.free?t('自由生成','Maskless'):t('替换原衣','Replace clothing')].join(' · ');
    confirm.showModal();
    $('#fit-back').focus();
  };
  confirm.onclose=()=>{ if (!confirm.open) { approved=null; $('.fit-pair').replaceChildren(); } };
  $('#fit-back').onclick=()=>confirm.close();
  $('#fit-cancel').onclick=()=>active?.controller.abort();
  const stages = {
    prepare:t('正在准备图片','Preparing images'),
    upload:t('正在上传两张图片','Sending two images'),
    queue:t('正在提交试衣任务','Submitting the request'),
    wait:t('排队或生成中','Queued or generating'),
    receive:t('正在读取结果','Loading the result')
  };
  const messages = {
    quota:t('公共服务的用量已达上限，请在额度恢复后重试。样片和搭配板仍可使用。','The shared quota has been reached. Retry after it resets. Samples and boards still work.'),
    busy:t('公共服务暂时繁忙，请稍后重试。','The shared service is busy. Try again later.'),
    pose:t('人物姿态不清楚，请选一张身体无遮挡的正面照。','Try a clear front view with arms away from the body.'),
    inference:t('服务没有生成图片，可能是共享额度不足或模型繁忙。请稍后重试。','No image was returned. The shared GPU may be busy or out of quota. Please try later.'),
    interrupted:t('生成连接已中断，选图仍保留。请稍后重试。','Connection interrupted. Your selections are still here. Try later.'),
    invalid:t('服务返回的结果无法读取，已停止处理。请稍后重试。','The service returned an unreadable result. Please try later.'),
    service:t('试衣服务未接受请求，请稍后重试。','The service did not accept the request. Please try later.'),
    settings:t('请检查生成设置后重试。','Check the settings and try again.'),
    size:t('图片数据过大，请先压缩图片。','Image data is too large. Compress the image first.')
  };
  $('#fit-approve').onclick=async()=>{
    if (active || !approved || !confirm.open || !online) return;
    const inputs=approved;
    confirm.close();
    const controller=new AbortController();
    active={controller};
    alert(); lock();
    $('#fit-cancel').focus({preventScroll:true});
    const start=Date.now(), elapsed=$('#fit-progress time');
    const stage=key=>{
      $('#fit-progress strong').textContent=stages[key];
      $('#fit-disclosure').textContent=stages[key];
    };
    stage('prepare'); elapsed.textContent='0 s';
    const cancel=$('#fit-cancel');
    const counter=setInterval(()=>{
      elapsed.textContent=Math.floor((Date.now()-start)/1000)+' s';
      cancel.querySelector('span').textContent=cancel.title+' · '+elapsed.textContent;
    },1000);
    let expired=false;
    const timeout=setTimeout(()=>{ expired=true; controller.abort(); },180000);
    if (!onScreen(cancel)) cancel.scrollIntoView({block:'nearest'});
    let result;
    try {
      const files=await Promise.all([payload(inputs.person),payload(inputs.item)]);
      controller.signal.throwIfAborted();
      const blob=await service({...inputs.settings,person:files[0],garment:files[1],
        category:inputs.item.category,type:inputs.item.type},controller.signal,stage);
      result=await prepare(blob,true);
      controller.signal.throwIfAborted();
    } catch(e) {
      result=null;
      if (controller.signal.aborted) {
        alert(expired ? t('等待超过 3 分钟，已停止等待。服务可能仍在处理。','Stopped waiting after 3 minutes. The service may still be processing.') :
          t('已停止等待。服务可能继续处理已发送的图片。','Stopped waiting. The service may still process submitted images.'));
      } else {
        alert(messages[e.message] || t('无法连接 Hugging Face，请检查网络后重试。可先保存本机搭配板。','Cannot reach Hugging Face. Check your network or save a reference board for now.'),true);
      }
    } finally {
      clearInterval(counter); clearTimeout(timeout);
      active=null;
      cancel.querySelector('span').textContent=cancel.title;
      hint();
      lock();
      run.focus({preventScroll:true});
    }
    if (result) {
      history.unshift({...inputs,look:result});
      history.splice(12);
      mode='result';
      setPair(inputs.person,inputs.item,result);
      complete('try-on');
      if (!onScreen($('#fit-stage'))) $('#fit-stage').scrollIntoView({block:'center'});
    } else if (!onScreen(info)) info.scrollIntoView({block:'nearest'});
  };
  const onScreen=node=>{
    const box=node.getBoundingClientRect();
    return box.top>56 && box.bottom<innerHeight;
  };
  window.addEventListener('pagehide',()=>{ active?.controller.abort(); revoke(); });
  window.addEventListener('pageshow',e=>{ if(e.persisted) update(mode); });
  function linkedLook() {
    const linked=/^#look=([0-9]|1[0-9]|2[0-6])$/.exec(location.hash);
    if (linked && !active && !reading && !$('dialog[open]')) {
      example(Number(linked[1]));
      return true;
    }
    return false;
  }
  window.addEventListener('hashchange',linkedLook);
  if (!linkedLook()) setPair(person,item);
};
