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
