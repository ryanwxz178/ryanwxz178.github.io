'use strict';
// The first block keeps the sample numbers used in existing links. Each
// subsequent block adds 9 garments worn by the same 3 people.
window.TryOnWardrobe = ({$,tr:t,data,view,icon,make,img,title,pressed,ready,
    chooseSet,toggle,inspect,openLook,favourite,favourites}) => {
  const catalog = [
    ['tops','番茄红开衫','Red cardigan'], ['tops','海魂条纹衫','Breton knit'], ['tops','雾蓝衬衫','Blue shirt'],
    ['bottoms','橄榄绿工装裤','Olive cargos'], ['bottoms','驼色百褶裙','Pleated skirt'], ['bottoms','靛蓝牛仔裤','Indigo jeans'],
    ['one-pieces','松绿衬衫裙','Green shirt dress'], ['one-pieces','小雏菊连衣裙','Daisy dress'], ['one-pieces','炭灰连体裤','Utility jumpsuit'],
    ['tops','米白粗花呢外套','Ivory tweed'], ['tops','驼色双排扣西装','Camel blazer'], ['tops','黑色机车皮衣','Biker jacket'],
    ['tops','香芋紫绞花毛衣','Lilac cable knit'], ['tops','陶土橙刺绣衫','Embroidered top'], ['tops','绿白翻领条纹衫','Rugby shirt'],
    ['bottoms','藏蓝阔腿西裤','Navy trousers'], ['bottoms','莓果色缎面裙','Satin skirt'], ['bottoms','沙色五分裤','Bermuda shorts'],
    ['tops','钴蓝运动夹克','Windbreaker'], ['tops','复古红格衬衫','Plaid shirt'], ['tops','浅灰连帽卫衣','Grey hoodie'],
    ['one-pieces','青花旗袍','Floral qipao'], ['one-pieces','酒红长礼服','Burgundy gown'], ['one-pieces','姜黄碎花裙','Wrap dress'],
    ['one-pieces','牛仔背带裤','Denim overalls'], ['one-pieces','深蓝束腰连体裤','Belted jumpsuit'], ['bottoms','侧条纹运动裤','Track pants']
  ];
  const people = data.people.map((src,index)=>({src,sample:true,index,name:t('模特 ','Model ')+(index+1)}));
  const items = data.garments.map((src,index)=>{
    const [category,zh,en]=catalog[index];
    return {src,sample:true,index,name:t(zh,en),type:'flat-lay',category};
  });
  const samples = data.looks.map((src,index)=>({src,index,sample:true,fashn:index===6 || index===11}));
  const number = (p,a)=>Math.floor(a.index/9)*27 + p.index*9 + a.index%9;
  const pair = id=>[people[Math.floor(id/9)%3],items[Math.floor(id/27)*9+id%9],samples[id]];
  const styles = [
    [t('精选','Picks'),10,21,11,23],
    [t('通勤','Office'),9,2,15,25],
    [t('休闲','Casual'),12,1,20,24],
    [t('街头','Street'),11,19,5,8],
    [t('运动','Sport'),18,14,26,3],
    [t('度假','Holiday'),13,17,7,23],
    [t('约会','Date'),0,4,16,6],
    [t('晚宴','Evening'),22,21,25,9]
  ].map(([name,...indices])=>({name,items:indices.map(i=>items[i])}));
  // Keep the first row in the same order as the opening comparison.
  const order = [...new Set(styles.flatMap(s=>s.items))];
  const selection = [];
  let slot = 0;
  const set = (next,replaceAt=0) => {
    selection.splice(0,selection.length,...next);
    slot=replaceAt;
  };
  set(styles[0].items);
  function pick(list,a,replaceAt) {
    const index=list.indexOf(a);
    if (index>=0) {
      list.splice(index,1);
      return 0;
    }
    if (list.length<4) { list.push(a); return 0; }
    list[replaceAt]=a;
    return (replaceAt+1)%4;
  }
  function change(a) { slot=pick(selection,a,slot); }
  function replace(a,updated) {
    const i=selection.indexOf(a);
    if (i>=0) selection[i]=updated;
  }
  const currentStyle=()=>styles.findIndex(s=>s.items.length===selection.length &&
    selection.every((a,i)=>a===s.items[i]));
  const button=(cls,label,fn)=>{
    const b=make('button',cls);
    b.type='button';
    title(b,label);
    b.onclick=fn;
    return b;
  };
  const styleButtons=styles.map((s,i)=>{
    const b=button('',s.name,()=>chooseSet(i));
    b.textContent=s.name;
    return b;
  });
  $('#fit-sets').append(...styleButtons);
  const remaining=(list,index)=>list.length===4 ? t(`下件替换第 ${index+1} 套`,`Next replaces #${index+1}`) :
    t(`还可选 ${4-list.length} 件`,`Pick ${4-list.length} more`);
  // Stage edits in the full wardrobe. Escape or the close button leaves the
  // current comparison intact, including the next slot to replace.
  function browse(garments,many,current,commit) {
    const dialog=$('#fit-catalog'), library=$('#fit-library');
    const draft=many ? [...selection] : [current];
    let next=slot;
    const apply=$('#fit-library-apply');
    const buttons=garments.map(a=>{
      const b=button('fit-library-item',a.name,()=>{
        if (many) next=pick(draft,a,next);
        else draft[0]=a;
        sync();
      });
      const frame=make('div',a.sample?'fit-product':'');
      frame.append(img(a),make('i'));
      b.append(frame,make('span','',a.name));
      return b;
    });
    function sync() {
      buttons.forEach((b,i)=>{
        const j=draft.indexOf(garments[i]);
        pressed(b,j>=0);
        const mark=b.querySelector('i');
        mark.hidden=j<0;
        mark.textContent=String(j+1);
      });
      $('#fit-library-count').textContent=many ? t('已选 ','Selected ')+draft.length+' / 4' : draft[0].name;
      $('#fit-library-slot').textContent=many ? remaining(draft,next) : '';
      $('#fit-library-clear').hidden=!many;
      apply.disabled=!draft.length;
    }
    $('#fit-library-clear').onclick=()=>{ draft.length=next=0; sync(); };
    apply.onclick=()=>{
      dialog.close();
      if (many) set(draft,next);
      commit(draft[0]);
    };
    dialog.onclose=()=>{
      if (dialog.open) return;
      library.replaceChildren();
      apply.onclick=$('#fit-library-clear').onclick=null;
    };
    library.replaceChildren(...buttons);
    sync();
    dialog.showModal();
    library.scrollTop=0;
  }
  function showSelection() {
    const style=currentStyle(), full=selection.length===4;
    styleButtons.forEach((b,n)=>pressed(b,n===style));
    $('#fit-size').textContent=t('已选 ','Selected ')+selection.length+' / 4';
    $('#fit-replace').textContent=remaining(selection,slot);
    $('#fit-unpick').hidden=!selection.length;
    $('#fit-picks').replaceChildren(...Array.from({length:4},(_,i)=>{
      const a=selection[i];
      const cell=make('div','fit-picked');
      if (!a) {
        cell.classList.add('fit-vacant');
        const add=button('fit-add',t('从衣橱挑选','Choose from wardrobe'),()=>$('#fit-browse').click());
        add.innerHTML=icon('plus');
        cell.append(add);
        return cell;
      }
      cell.classList.toggle('fit-target',full && slot===i);
      const edit=button('fit-selected',t('查看或编辑 ','Inspect or edit ')+a.name,()=>inspect(a));
      edit.append(img(a));
      const remove=button('fit-omit',t('移出试穿 ','Remove ')+a.name,()=>toggle(a));
      remove.innerHTML=icon('close');
      cell.append(edit,remove);
      return cell;
    }));
  }

  // Render only the uniform side panels of sample photos into extra space.
  // Online results and the source portrait always use their original ratio.
  const batch=$('#fit-batch');
  const photos=new Map();
  const resize=new ResizeObserver(entries=>entries.forEach(({target,contentRect})=>{
    const photo=photos.get(target);
    if (!photo || !contentRect.width || !contentRect.height) return;
    // Allow a detail crop on low-DPI displays without blurring the source.
    const dpr=2;
    target.width=Math.round(contentRect.width*dpr);
    target.height=Math.round(contentRect.height*dpr);
    const ctx=target.getContext('2d');
    ctx.imageSmoothingQuality='high';
    view.paint(ctx,photo,0,0,target.width,target.height,true);
  }));
  function picture(asset,label) {
    const frame=make('div','fit-picture');
    if (asset.sample) {
      const c=make('canvas');
      c.setAttribute('role','img'); c.setAttribute('aria-label',label);
      frame.append(c);
      photos.set(c,asset);
      ready(asset).then(()=>{ if (photos.has(c)) resize.observe(c); })
        .catch(()=>{ if (photos.has(c)) frame.replaceChildren(img(asset,label)); });
    } else frame.append(img(asset,label));
    return frame;
  }
  function original(person,alongside=false) {
    const tile=make('div','fit-tile fit-original');
    const label=t('原图','Original');
    tile.append(picture(person,label),make('span',alongside?'fit-tile-name':'fit-tag',label));
    return tile;
  }
  function result(entry,i,mixed) {
    const {look,item}=entry;
    const tile=make('div','fit-tile fit-finished');
    const b=button('fit-open',t('单独查看 ','View ')+item.name,()=>openLook(entry));
    const frame=picture(look,item.name);
    const label=make('span','fit-tile-name',item.name);
    b.append(frame,label);
    const like=button('fit-favourite',t('收藏 ','Favourite ')+item.name,()=>favourite(item));
    like.innerHTML=icon('heart');
    pressed(like,favourites.has(item));
    const badge=make('span','fit-tag',String(i+1).padStart(2,'0'));
    if (mixed && look.sample) badge.append(' · '+t('样片','Sample'));
    tile.append(b,badge,like);
    return tile;
  }
  function waiting(a,i,current,queued) {
    const tile=button('fit-tile fit-waiting',t('查看服装 ','Inspect ')+a.name,()=>inspect(a));
    const frame=make('div','fit-picture');
    frame.append(img(a));
    tile.dataset.status=current?'working':queued?'queued':'pending';
    const status=current?t('生成中','Working'):queued?t('等待中','Queued'):t('待试穿','Pending');
    tile.append(frame,make('span','fit-tile-name',a.name),make('span','fit-tag',String(i+1).padStart(2,'0')+' · '+status));
    return tile;
  }
  function clear() {
    resize.disconnect();
    photos.clear();
    batch.replaceChildren();
  }
  function show(person,entries,active) {
    clear();
    const done=entries.filter(e=>e.look);
    const mixed=done.some(e=>e.look.sample) && done.some(e=>!e.look.sample);
    const before=!done.length && !active;
    const total=entries.length;
    batch.dataset.count=total;
    batch.classList.toggle('fit-before',before);
    if (before) {
      batch.append(original(person));
      const side=make('div','fit-preview-rail');
      entries.forEach(({item},i)=>side.append(waiting(item,i,false,false)));
      if (!total) {
        const empty=button('fit-start',t('选用精选搭配','Use suggested looks'),()=>chooseSet(0));
        empty.innerHTML=icon('hanger');
        empty.append(make('span','',t('试试精选搭配','Try our picks')));
        side.append(empty);
      }
      batch.append(side);
    } else {
      entries.forEach((entry,i)=>batch.append(entry.look ? result(entry,i,mixed) :
        waiting(entry.item,i,active?.current===entry.item,!!active)));
      if (total===1 || total===3) batch.append(original(person,true));
    }
    $('#fit-crop').hidden=!done.length;
    $('#fit-instruction').hidden=!!done.length;
    $('#fit-instruction').textContent=total ? t('同一张原图，逐套试穿','Each look uses this original') :
      t('请从衣橱里挑选 1 至 4 件衣服','Choose 1–4 garments from the wardrobe');
    $('#fit-expand').hidden=!done.length;
    const demo=done.length===total && total && done.every(e=>e.look.sample);
    const caption=demo ? t('AI 样片','AI samples') : before ? t('试穿预览','Preview') :
      t(`已完成 ${done.length} / ${total}`,`${done.length} / ${total} ready`);
    $('#fit-collection-label').textContent=caption;
  }
  return {people,items,order,samples,pair,number,styles,selection,set,change,replace,currentStyle,showSelection,show,clear,browse};
};

// A progress file is a snapshot of the current selection, not the whole session.
// Use only stable catalogue numbers or raster images. Never interpret a file as
// markup, reload links, or send a request while restoring.
window.TryOnProgress = ({$,tr:t,icon,make,img,people,items,sample,prepare,current,load}) => {
  const dialog=$('#fit-progress-dialog'), input=$('#fit-progress-input');
  const open=$('#fit-open-progress'), store=$('#fit-save-progress');
  const status=$('#fit-file-status'), strip=$('#fit-file-strip'), note=$('#fit-file-note');
  const version='little-workshop/try-on/1';
  const limit=48*1024*1024;
  let staged=null, ticket=0;

  const check=ok=>{ if (!ok) throw Error('invalid'); };
  const preset=(catalog,i)=>{ check(Number.isInteger(i) && !!catalog[i]); return catalog[i]; };
  async function image(src,output=false) {
    check(typeof src==='string' && src.length<14*1024*1024);
    const prefix=/^data:image\/(jpeg|png);base64,/.exec(src);
    check(prefix && (!output || prefix[1]==='png'));
    const data=atob(src.slice(prefix[0].length)), bytes=new Uint8Array(data.length);
    for (let i=0;i<bytes.length;i++) bytes[i]=data.charCodeAt(i);
    if (prefix[1]==='png') {
      const header=new DataView(bytes.buffer);
      check(header.getUint32(0)===0x89504e47 && header.getUint32(16)<=1536 && header.getUint32(20)<=1536);
    } else check(bytes[0]===255 && bytes[1]===216 && bytes[2]===255);
    // Re-encode even a previously saved picture. No file names, EXIF or
    // arbitrary data from the document are passed through to a later run.
    const asset=await prepare(new Blob([bytes],{type:'image/'+prefix[1]}),true);
    check(Math.max(asset.img.naturalWidth,asset.img.naturalHeight)<=1536);
    return asset;
  }
  async function read(file) {
    check(file.size>0 && file.size<=limit);
    const data=JSON.parse(await file.text());
    check(data?.format===version && Array.isArray(data.pieces) && data.pieces.length>=1 && data.pieces.length<=4);
    const {steps,guidance,seed,free}=data.settings;
    check([20,30,50].includes(steps) && Number.isFinite(guidance) && guidance>=1 && guidance<=3 &&
      Number.isInteger(guidance*10) && Number.isInteger(seed) && seed>=0 && seed<=2147483647 && typeof free==='boolean');
    const settings={steps,guidance,seed,free};
    const person=Number.isInteger(data.photo) ? preset(people,data.photo) :
      {...await image(data.photo),name:t('我的照片 1','Photo 1'),sample:false};
    const group=[];
    let n=0;
    for (const {piece,result} of data.pieces) {
      let item;
      if (Number.isInteger(piece)) item=preset(items,piece);
      else {
        const {category,type,src}=piece;
        check(['tops','bottoms','one-pieces'].includes(category) && ['model','flat-lay'].includes(type));
        item={...await image(src),category,type,name:t('我的服装 ','My garment ')+(++n),sample:false};
      }
      check(!group.some(row=>row.item===item));
      const look=result!==null ? {...await image(result,true),restored:true} :
        person.sample && item.sample ? sample(person,item) : null;
      group.push({person,item,look,settings});
    }
    return {person,group,settings};
  }
  function write({person,group,settings}) {
    const data={format:version,settings,photo:person.sample?person.index:person.src,
      pieces:group.map(({item,look})=>({
        piece:item.sample ? item.index : {category:item.category,type:item.type,src:item.src},
        result:look && !look.sample ? look.src : null
      }))};
    const file=new Blob([JSON.stringify(data)],{type:'application/json'});
    check(file.size<=limit);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download='try-on-'+new Date().toISOString().slice(0,10)+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),15000);
  }
  function preview({person,group}) {
    const done=group.filter(row=>row.look).length, left=group.length-done;
    const photo=img(person,t('原图','Original'));
    strip.replaceChildren(photo,...group.map(({item,look})=>{
      const tile=make('div');
      tile.append(img(look || item,item.name));
      if (look) {
        const badge=make('span');
        badge.innerHTML=icon('check');
        tile.append(badge);
      }
      return tile;
    }));
    strip.hidden=!group.length;
    status.textContent=group.length ?
      t(`已完成 ${done} / ${group.length} 套`,`${done} / ${group.length} ready`)+
        (left ? t(`，还剩 ${left} 套`,` · ${left} remaining`) : '') :
      t('当前没有选款','No outfits selected');
    note.textContent=staged ?
      t('载入会替换本页的照片、选款、收藏和记录。无需重新选图，载入后不会自动试穿。',
        'Opening this file replaces photos, selections, favourites and history in this tab. Nothing runs automatically.') :
      t('进度文件包含当前人物照、选款、设置和已完成的图片。保存到设备后，下次打开文件就能继续。文件未加密，请勿公开分享。',
        'Save this photo, selected garments, settings and completed looks to resume later. The file is unencrypted. Keep it private.');
    $('#fit-file-actions').hidden=!!staged;
    $('#fit-file-confirm').hidden=!staged;
    store.hidden=group.every(row=>row.look?.sample);
    store.disabled=false;
    $('#fit-file-error').hidden=true;
  }
  function problem(text) {
    const msg=$('#fit-file-error');
    msg.textContent=text;
    msg.hidden=false;
  }
  function reset() {
    ticket++;
    staged=null;
    input.value='';
    open.disabled=false;
    strip.replaceChildren();
  }
  $('#fit-draft').onclick=()=>{
    reset();
    const state=current();
    if (state.group.every(row=>row.look?.sample)) { input.click(); return; }
    preview(state);
    dialog.showModal();
  };
  store.onclick=()=>{
    try {
      write(current());
      dialog.close();
    } catch {
      problem(t('无法保存进度。请先下载拼图，再减少选款重试。','Could not save. Download the sheet, then try fewer outfits.'));
    }
  };
  open.onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];
    input.value='';
    if (!file) return;
    if (!dialog.open) {
      preview(current());
      dialog.showModal();
    }
    const id=++ticket;
    open.disabled=store.disabled=true;
    $('#fit-file-error').hidden=true;
    status.textContent=t('正在检查进度文件…','Checking file…');
    try {
      const plan=await read(file);
      if (id!==ticket || !dialog.open) return;
      staged=plan;
      preview(plan);
      $('#fit-file-back').focus();
    } catch {
      if (id!==ticket || !dialog.open) return;
      preview(current());
      problem(t('无法读取。请选择试衣间保存的 JSON 文件，最大 48 MB。','Choose a valid fitting-room JSON file up to 48 MB.'));
    } finally {
      if (id===ticket) open.disabled=false;
    }
  };
  $('#fit-file-back').onclick=()=>{
    reset();
    const state=current();
    if (state.group.every(row=>row.look?.sample)) { dialog.close(); return; }
    preview(state);
    open.focus();
  };
  $('#fit-file-apply').onclick=()=>{
    if (!staged) return;
    const next=staged;
    dialog.close();
    load(next);
  };
  dialog.addEventListener('close',()=>{ if (!dialog.open) reset(); });
};

