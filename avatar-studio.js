'use strict';
// One locally processed photo, one live 3D scene. The host workbench owns downloads and revocation.
window.AVATARKIT=({$,tr:t,fail,decode,canvas,encode,reset,busy,message,MB,bytes,zipStore})=>{
const R=window.AvatarRender,F=window.AvatarFit,E=window.AvatarExport,A=window.AvatarAudio;
const icons={
  add:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  wave:'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
  play:'<path d="m7 4 12 8-12 8Z" fill="currentColor"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  align:'<path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M8 10v1m8-1v1m-6 4q2 2 4 0"/>',
  left:'<path d="m6 7-4 4 4 4M3 11c3-5 17-5 18 1 1 4-5 6-10 6"/>',
  right:'<path d="m18 7 4 4-4 4m3-4C18 6 4 6 3 12c-1 4 5 6 10 6"/>',
  glasses:'<circle cx="6" cy="14" r="4"/><circle cx="18" cy="14" r="4"/><path d="M2 14 4 6h2m4 7a2 2 0 0 1 4 0m8 1-2-8h-2"/>',
  hat:'<rect x="3" y="14" width="18" height="6" rx="2"/><path d="M5 14c0-13 14-13 14 0m-11 3v2m4-2v2m4-2v2"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  restore:'<path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7"/>',
  minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14M12 5v14"/>'
};
const icon=key=>'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[key]+'</svg>';
const btn=(key,label)=>'<button type="button" data-op="'+key+'" title="'+label+'" aria-label="'+label+'">'+icon(key)+'</button>';
const listed=(pairs)=>pairs.map(([value,zh,en])=>'<option value="'+value+'">'+t(zh,en)+'</option>').join('');
const expressions=[['relaxed','自然','Neutral'],['smile','微笑','Smile'],['wink','眨眼','Wink'],['surprise','惊讶','Surprise'],
  ['kiss','嘟嘴','Kiss'],['puff','鼓腮','Puff'],['frown','皱眉','Frown'],['laugh','大笑','Laugh'],['closed','闭眼','Eyes shut']];
const modes=[['portrait','彩色','Portrait'],['clay','白模','Clay'],['wire','线框','Wireframe']];
const scenes=[['breeze','薄荷','Mint'],['apricot','杏色','Apricot'],['night','夜蓝','Night'],['white','白色','White'],['clear','透明','Clear']];
const shapeLabels=[['width','脸宽','Face width'],['chin','下巴','Chin length'],['nose','鼻高','Nose height']];
const haircuts=[['swept','梳起','Brushed'],['crop','短发','Crop'],['shaved','光头','Shaved']];
const coats=[['teal','松绿','Teal'],['rust','陶红','Rust'],['blue','海蓝','Blue'],['ink','墨黑','Ink'],['sand','沙色','Sand']];
const clips=[['greet','打招呼','Greeting'],['nod','点点头','Nod'],['look','左右看','Look around'],['kiss','飞吻','Blow a kiss'],['talk','说话','Talking'],['spin','转一圈','360° turn']];
const formats=[['glb','3D 模型 · GLB','3D model · GLB'],['png','头像 · PNG','Portrait · PNG'],['gif','动图 · GIF','Loop · GIF'],['sheet','表情九宫格 · PNG','Expressions · PNG']];
formats.push(['zip','透明表情包 · ZIP','Stickers · ZIP']);
if(A?.extension)formats.push(['video','短视频 · '+A.extension.toUpperCase(),'Video · '+A.extension.toUpperCase()]);
const labelFor={
  zip:t('9 张单独的透明 PNG，每张 512 × 512 像素。','Nine transparent 512 × 512 px PNGs, one per expression.'),
  video:t('512 × 512，按实际时长录制，透明背景转为白色。','512 × 512, recorded in real time. Transparency becomes white.'),
  voice:t('配音仅随视频导出。GIF 将动作压缩或拉伸至 3 秒。','Only video includes audio. GIFs fit the motion into 3 s.'),
  glb:t('包含表情和所选动作，背景不导出。','Includes blend shapes and one motion, without a background.'),
  plain:t('无贴图模型，包含表情和所选动作。','Untextured mesh with blend shapes and one motion.'),
  png:t('保存当前画面，1024 × 1024 像素。','Current frame at 1,024 × 1,024 px.'),
  sheet:t('九种表情合成一张 1536 × 1536 的图片。','All nine expressions in a 1,536 × 1,536 px sheet.'),
  gif:t('3 秒循环，384 × 384 像素。透明背景转为白色。','3 s loop at 384 × 384 px. Transparency becomes white.')
};
const buttons=(key,pairs)=>pairs.map(([v,zh,en])=>'<button type="button" data-key="'+key+'" data-val="'+v+'">'+t(zh,en)+'</button>').join('');
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const defaults=()=>({yaw:14,pitch:-2,zoom:1,mode:'portrait',expression:'smile',strength:.65,hat:false,
  glasses:false,width:0,chin:0,nose:0,cut:'swept',coat:'teal',scene:'breeze',clip:'greet',time:0,format:'glb'});
let soundtrack=null;
const nextFrame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
let state=defaults(),surface,draw,net,source,mesh,playing=false,raf=0,sampleIndex=0,grip;
const locked=()=>$('#inputs').disabled;
const op=key=>$('[data-op="'+key+'"]');
const status=(msg,bad=false)=>{
  $('#av-state').textContent=msg;
  $('#av-state').classList.toggle('av-error',bad);
};
function redraw() {
  if(mesh)draw(mesh,E.frame(state,state.time));
  $('#av-timeline').value=Math.round(state.time*1000);
  $('#av-clock').textContent=(A.duration(state)*state.time).toFixed(1)+' s';
}
function stop() {
  playing=false;cancelAnimationFrame(raf);
  soundtrack?.stop();soundtrack=null;
  const button=$('#av-play');
  button.innerHTML=icon('play');button.setAttribute('aria-label',t('播放动作','Play motion'));
}
function play() {
  if(playing) {stop();return;}
  if(!mesh || locked())return;
  reset();
  playing=true;
  $('#av-play').innerHTML=icon('pause');
  $('#av-play').setAttribute('aria-label',t('暂停动作','Pause motion'));
  const duration=A.duration(state),start=performance.now()-state.time*duration*1000;
  if(state.clip==='voice')soundtrack=A.playback(state.voice,state.time*duration);
  let last=-100;
  function tick(now) {
    if(!playing)return;
    if(now-last>=32) {
      last=now;state.time=(soundtrack?soundtrack.time()/duration:Math.max(0,now-start)/(duration*1000))%1;redraw();
    }
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
}
function reflect() {
  for(const button of document.querySelectorAll('#inputs [data-key]')) {
    const {key,val}=button.dataset;
    button.setAttribute('aria-pressed',val?state[key]===val:!!state[key]);
  }
  for(const [key] of shapeLabels) {
    $('#av-'+key).value=state[key];$('#av-'+key+'-value').textContent=(state[key]>0?'+':'')+state[key];
  }
  $('#av-strength').value=Math.round(state.strength*100);
  $('#av-intensity').textContent=Math.round(state.strength*100)+'%';
  $('#av-strength').disabled=state.expression==='relaxed';
  const voice=$('#av-clip option[value=voice]');
  if(state.voice && !voice)$('#av-clip').add(new Option(t('我的配音','My audio'),'voice'));
  if(!state.voice && voice)voice.remove();
  $('#av-clip').value=state.clip;
  $('#av-remove').hidden=!state.voice;
  $('#av-voice').disabled=!mesh;
  $('.av-body').hidden=$('.controls').hidden=!mesh;
  $('#av-empty').hidden=!!mesh;
  $('#av-voice-label').textContent=state.voice?t('换配音','Replace audio'):t('导入配音','Add audio');
  $('#av-duration').textContent=state.voice?state.voice.buffer.duration.toFixed(1)+' s':t('最长 15 秒','Up to 15 s');
  $('#av-format').value=state.format;
  $('#av-view').classList.toggle('av-alpha',state.scene==='clear');
  $('#av-note').textContent=labelFor[state.format==='glb' && state.mode!=='portrait'?'plain':state.format];
  if(state.clip==='voice') {
    if(state.format==='gif')$('#av-note').textContent=labelFor.voice;
    if(state.format==='glb')$('#av-note').textContent=t('含随音量变化的口型动作，不包含音频。','Includes mouth movement driven by volume. Audio is omitted.');
    if(state.format==='video')$('#av-note').textContent=t('含原配音，口型随音量变化。请保持页面可见。','Includes your audio. Volume controls mouth movement. Keep this tab visible.');
  }
  const format=state.format==='sheet'?'png':state.format==='video'?A.extension:state.format;
  $('.run').textContent=t('生成 ','Create ')+format.toUpperCase();
  $('.run').disabled=!mesh;
  $('#av-align').disabled=!source;
  $('#av-clear').hidden=!source || !!source.sample;
  op('minus').disabled=state.zoom<=.8;
  op('plus').disabled=state.zoom>=1.5;
}
function update(changes,reshape=false) {
  if(locked() || !mesh)return;
  reset();Object.assign(state,changes);
  if(reshape) {
    const {fit}=mesh;
    let baked=mesh.baked;
    if(state.cut!==baked.cut) {
      const photo=source.photo;
      fit.photo=photo.getContext('2d').getImageData(0,0,photo.width,photo.height);
      baked=R.texture(fit,state.cut);
      delete fit.photo;
    }
    mesh=R.geometry(fit,baked,state);
  }
  reflect();redraw();
}
function rotate(dx,dy) {
  stop();
  update({yaw:((state.yaw+dx+540)%360)-180,pitch:clamp(state.pitch+dy,-24,24)});
}
function showPanel(panel) {
  for(const other of ['pose','shape']) {
    $('#av-'+other).hidden=panel!==other;
    $('#av-tab-'+other).setAttribute('aria-pressed',panel===other);
  }
}
function bindStage() {
  surface=$('#av-model');draw=R.renderer(surface);
  surface.onpointerdown=e=>{
    if(locked()||!mesh||!e.isPrimary||e.button!==0)return;
    surface.setPointerCapture(e.pointerId);grip=[e.clientX,e.clientY];stop();
  };
  surface.onpointermove=e=>{
    if(!grip||!surface.hasPointerCapture(e.pointerId))return;
    const s=205/surface.clientWidth;
    rotate((e.clientX-grip[0])*s,(e.clientY-grip[1])*s);
    grip=[e.clientX,e.clientY];
  };
  surface.onlostpointercapture=()=>{grip=null;};
  const centre=()=>{stop();update({yaw:0,pitch:0,zoom:1,time:0});};
  surface.onkeydown=e=>{
    const moves={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,-5],ArrowDown:[0,5]};
    if(moves[e.key])rotate(...moves[e.key]);
    else if(e.key==='Home')centre();
    else if(e.key===' ')play();
    else return;
    e.preventDefault();
  };
  surface.ondblclick=centre;
  op('left').onclick=()=>rotate(-20,0);
  op('right').onclick=()=>rotate(20,0);
  op('minus').onclick=()=>update({zoom:clamp(+(state.zoom-.1).toFixed(1),.8,1.5)});
  op('plus').onclick=()=>update({zoom:clamp(+(state.zoom+.1).toFixed(1),.8,1.5)});
  $('#av-centre').onclick=centre;
  $('#av-play').onclick=play;
  $('#av-timeline').oninput=e=>{stop();update({time:+e.target.value/1000});};
  $('#av-clip').onchange=e=>{stop();update({clip:e.target.value,time:0});};
  for(const [key] of shapeLabels)$('#av-'+key).oninput=e=>update({[key]:+e.target.value},true);
  for(const panel of ['pose','shape'])$('#av-tab-'+panel).onclick=()=>showPanel(panel);
  $('#av-strength').oninput=e=>update({strength:+e.target.value/100});
  $('#av-voice').onclick=()=>$('#av-sound').click();
  $('#av-remove').onclick=()=>{stop();update({time:0,voice:null,clip:state.clip==='voice'?'greet':state.clip});};
  $('#av-sound').onchange=e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file || !mesh || locked())return;
    stop();busy(async()=>{
      const voice=await A.read(file,fail,t);
      Object.assign(state,{voice,clip:'voice',time:0,format:A.extension?'video':'glb'});
      reflect();redraw();
    });
  };
  $('#av-format').onchange=e=>update({format:e.target.value});
  for(const button of document.querySelectorAll('#inputs [data-key]'))button.onclick=()=>{
    const {key,val}=button.dataset;
    if(key==='expression') {
      stop();update({expression:val,strength:1,time:0});
    } else update({[key]:val||!state[key]},!val || key==='coat' || key==='cut');
  };
  $('#av-restore').onclick=()=>{stop();update({...defaults(),yaw:0,pitch:0,expression:'relaxed',format:state.format,voice:state.voice},true);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
}

// Manual three-point alignment also works for illustrations the automatic detector cannot read.
function align(photo,original) {
  const initial=original && F.pins(original);
  const dialog=$('#av-dialog'),c=$('#av-positions'),ctx=c.getContext('2d');
  const {width:w,height:h}=photo;
  const s=900/Math.max(w,h);
  c.width=Math.round(w*s);c.height=Math.round(h*s);
  const markers=initial?initial.map(p=>p.slice()):[[.36*w,.42*h],[.64*w,.42*h],[.5*w,.68*h]];
  const controls=Array.from(dialog.querySelectorAll('[data-pin]'));
  const error=$('#av-help');
  $('#av-d-title').textContent=initial?t('手动校准','Manual alignment'):t('未识别到正脸，请手动标记','Face not detected. Mark three points');
  let active=0,dragging=false;
  function paint() {
    ctx.drawImage(photo,0,0,c.width,c.height);
    const r=clamp(c.width/(c.clientWidth||330)*11,12,40);
    markers.forEach(([x,y],i)=>{
      ctx.beginPath();ctx.arc(x*s,y*s,r,0,Math.PI*2);
      ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke();
      ctx.fillStyle=i===active?'#c83f10':'#154d4c';ctx.fill();
      ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+Math.floor(r*1.25)+'px sans-serif';ctx.fillText(i+1,x*s,y*s);
      controls[i].setAttribute('aria-pressed',active===i);
    });
  }
  function move(x,y) {
    markers[active]=[clamp(x,0,w-1),clamp(y,0,h-1)];
    error.hidden=true;paint();
  }
  function position(e) {
    const rect=c.getBoundingClientRect();
    return [(e.clientX-rect.left)*w/rect.width,(e.clientY-rect.top)*h/rect.height];
  }
  controls.forEach((b,i)=>{b.onclick=()=>{active=i;paint();c.focus({preventScroll:true});};});
  c.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    const [x,y]=position(e);
    const distances=markers.map(([u,v])=>Math.hypot(x-u,y-v));
    const near=Math.min(...distances);
    if(near<22*w/c.clientWidth)active=distances.indexOf(near);
    c.setPointerCapture(e.pointerId);dragging=true;move(x,y);
  };
  c.onpointermove=e=>{if(dragging && c.hasPointerCapture(e.pointerId))move(...position(e));};
  c.onlostpointercapture=()=>{dragging=false;};
  c.onkeydown=e=>{
    const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!dirs[e.key])return;
    e.preventDefault();
    move(...markers[active].map((v,i)=>v+dirs[e.key][i]*(e.shiftKey?10:1)));
  };
  return new Promise(resolve=>{
    let result=null;
    dialog.onclose=()=>{
      c.width=c.height=1;
      c.onkeydown=c.onpointerdown=c.onpointermove=c.onlostpointercapture=null;
      controls.forEach(b=>{b.onclick=null;});
      $('#av-apply').onclick=dialog.onclose=null;
      resolve(result);
    };
    op('close').onclick=()=>dialog.close();
    $('#av-apply').onclick=()=>{
      const pts=F.manualPoints(net.head,markers,original);
      if(!pts){error.hidden=false;return;}
      result=pts;dialog.close();
    };
    error.hidden=true;dialog.showModal();paint();
  });
}
function importPhoto(file,sample=false,realign=false) {
  if(locked())return;
  stop();
  busy(async()=>{
    try {
      status(t('正在本机定位五官…','Locating features on this device…'));
      net=net||await F.load();
      let photo,pts,estimated=false;
      if(realign) {
        photo=source.photo;sample=source.sample;estimated=source.estimated;
        pts=await align(photo,source.pts);
      } else {
        if(sample) {
          const data=sampleIndex?AvatarHead.alternate:AvatarHead.portrait;
          file=new Blob([Uint8Array.from(atob(data),ch=>ch.charCodeAt(0))],{type:'image/jpeg'});
        }
        if(!file || file.size>24*MB)fail(t('请选一张不超过 24 MB 的照片。','Choose one photo up to 24 MB.'));
        const bitmap=await decode(file,false);
        try {
          if(Math.min(bitmap.width,bitmap.height)<96 || Math.max(bitmap.width,bitmap.height)>Math.min(bitmap.width,bitmap.height)*4)
            fail(t('请选短边至少 96 像素、长宽比不超过 4∶1 的头像。','Use a photo at least 96 px on its short edge and no wider or taller than 4 to 1.'));
          const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
          photo=canvas(bitmap.width*ratio,bitmap.height*ratio);
          const ctx=photo.getContext('2d',{willReadFrequently:true});
          ctx.fillStyle='#eee';ctx.fillRect(0,0,photo.width,photo.height);
          ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,photo.width,photo.height);
        } finally {bitmap.close();}
        await nextFrame();
        const found=F.locate(photo,net);
        if(found?.multiple)fail(t('照片里有多张脸，请先裁成单人头像。','Several faces found. Crop to one person first.'));
        if(found) {
          pts=found.pts;
          // Keep a sideways phone shot upright in the thumbnail and in the manual editor too.
          const [l,r]=F.pins(pts),angle=Math.atan2(r[1]-l[1],r[0]-l[0]);
          const quarter=Math.round(angle/(Math.PI/2));
          if(quarter) {
            const {width:w,height:h}=photo;
            const upright=quarter%2?canvas(h,w):canvas(w,h);
            const ctx=upright.getContext('2d',{willReadFrequently:true});
            ctx.translate(upright.width/2,upright.height/2);
            ctx.rotate(-quarter*Math.PI/2);ctx.translate(-w/2,-h/2);ctx.drawImage(photo,0,0);
            const transform=ctx.getTransform();
            pts=pts.map(([x,y])=>{
              const p=transform.transformPoint({x,y});return [p.x,p.y];
            });
            photo=upright;
          }
        } else {
          estimated=true;
          pts=await align(photo);
        }
      }
      if(!pts){
        status(source?t('已取消，保留之前的预览。','Cancelled. The previous preview is unchanged.'):t('请重新选图。','Choose another portrait.'));
        return;
      }
      status(t('正在拟合 GNM 头模…','Fitting the GNM head…'));await nextFrame();
      const fit=F.fit(net.head,pts,estimated);
      fit.photo=photo.getContext('2d').getImageData(0,0,photo.width,photo.height);
      // A new portrait always drops the previous audio, even if the new face needed manual placement.
      // Only an explicit realignment of the same portrait should keep the soundtrack and styling.
      const alternate=sample && sampleIndex;
      const nextState=realign?state:{
        ...defaults(),cut:alternate?'crop':'swept',coat:alternate?'rust':'teal',
        format:state.clip==='voice'?'glb':state.format,expression:sample?'smile':'relaxed',yaw:sample?14:0,pitch:sample?-2:0
      };
      const baked=R.texture(fit,nextState.cut);
      delete fit.photo;
      const next=R.geometry(fit,baked,nextState);
      state=nextState;source={photo,pts,sample,estimated};mesh=next;
      if(!realign)showPanel('pose');
      const thumb=$('#av-thumb'),ctx=thumb.getContext('2d'),edge=Math.min(photo.width,photo.height);
      ctx.drawImage(photo,(photo.width-edge)/2,(photo.height-edge)/2,edge,edge,0,0,128,128);
      $('#av-label').textContent=sample?t('样例头像','Sample portrait'):t('我的头像','My portrait');
      status((realign||estimated)?t('已手动对齐','Aligned manually'):t('仅在本机处理','Processed on device'));
      reflect();redraw();
    } catch(err) {
      status(err.message || t('无法读取头像。','Unable to read that portrait.'),true);
      throw err;
    }
  });
}
function wire() {
  if(!R || !F || !E || !A || !window.AvatarHead || !window.AvatarLandmarks || !window.DecompressionStream) {
    $('.controls').hidden=true;$('#demo').disabled=true;
    message(t('模型未就绪，请在新版浏览器重新加载完整页面。','Reload the complete page in a current browser to load the models.'),true);
    return;
  }
  const root=document.createElement('div');root.className='av-studio';
  root.innerHTML=`
    <div class="av-upload">
      <canvas id="av-thumb" width="128" height="128" aria-hidden="true"></canvas>
      <div class="av-meta"><strong id="av-label">${t('正脸照片','Front view')}</strong><span id="av-state" role="status"></span></div>
      <input hidden type="file" id="av-file" accept="image/jpeg,image/png,image/webp">
      <button type="button" id="av-select">${icon('add')}${t('上传头像','Upload photo')}</button>
      <button type="button" id="av-align">${icon('align')}${t('校准','Align')}</button>
      <button type="button" id="av-clear" hidden>${t('清除','Clear')}</button>
    </div>
    <button type="button" id="av-empty" hidden>${icon('add')}
      <strong>${t('点击选图或拖入一张正脸照','Choose or drop a front-facing portrait')}</strong>
      <span>JPG / PNG / WebP · ${t('最大 24 MB','Up to 24 MB')}</span>
    </button>
    <div class="av-body">
      <div class="av-main">
        <div id="av-view">
          <canvas id="av-model" width="800" height="800" tabindex="0" aria-label="${t('3D 头像，用鼠标拖动或按方向键旋转，Home 键回正','3D portrait. Drag or use arrow keys to rotate and Home to reset.')}"></canvas>
          <div class="av-nav">${btn('left',t('向左转','Turn left'))}<button type="button" id="av-centre">${t('回正','Centre')}</button>${btn('right',t('向右转','Turn right'))}</div>
          <div class="av-zoom">${btn('minus',t('缩小','Zoom out'))}${btn('plus',t('放大','Zoom in'))}</div>
        </div>
        <div class="av-motion">
          <button type="button" id="av-play" aria-label="${t('播放动作','Play motion')}">${icon('play')}</button>
          <select id="av-clip" aria-label="${t('动作','Motion')}">${listed(clips)}</select>
          <input type="range" id="av-timeline" min="0" max="1000" value="0" aria-label="${t('动作进度','Motion progress')}">
          <span id="av-clock">0.0 s</span>
        </div>
      </div>
      <div class="av-options">
        <div class="av-row">
          <div class="av-tabs">
            <button type="button" id="av-tab-pose" aria-pressed="true" aria-controls="av-pose">${t('表情','Expression')}</button>
            <button type="button" id="av-tab-shape" aria-pressed="false" aria-controls="av-shape">${t('捏脸','Face shape')}</button>
          </div>
          <button type="button" id="av-restore">${icon('restore')}${t('重置','Reset')}</button></div>
        <div id="av-pose">
        <div class="av-grid" role="group" aria-label="${t('表情','Expression')}">${buttons('expression',expressions)}</div>
        <label class="av-strength" for="av-strength">${t('强度','Amount')}<input id="av-strength" type="range" min="0" max="100"><span id="av-intensity"></span></label>
        </div>
        <div id="av-shape" hidden>
          ${shapeLabels.map(([key,zh,en])=>'<label class="av-slider" for="av-'+key+'">'+t(zh,en)+'<input type="range" id="av-'+key+'" min="-100" max="100" value="0"><span id="av-'+key+'-value"></span></label>').join('')}
          <div class="av-items" role="group" aria-label="${t('发型','Hair')}">${buttons('cut',haircuts)}</div>
          <div class="av-background"><strong>${t('衣色','Sweater')}</strong>
          ${coats.map(([v,zh,en])=>'<button type="button" data-key="coat" data-val="'+v+'" title="'+t(zh,en)+'" aria-label="'+t(zh,en)+'"></button>').join('')}</div>
        </div>
        <div class="av-row av-design"><strong>${t('造型','Style')}</strong></div>
        <div class="av-modes" role="group" aria-label="${t('显示方式','Display style')}">${buttons('mode',modes)}</div>
        <div class="av-items">
          <button type="button" data-key="glasses">${icon('glasses')}${t('眼镜','Glasses')}</button>
          <button type="button" data-key="hat">${icon('hat')}${t('毛线帽','Beanie')}</button>
        </div>
        <div class="av-background"><strong>${t('背景','Backdrop')}</strong>
        ${scenes.map(([v,zh,en])=>'<button type="button" data-key="scene" data-val="'+v+'" title="'+t(zh,en)+'" aria-label="'+t(zh,en)+'"></button>').join('')}</div>
        <div class="av-sound">
          <input hidden type="file" id="av-sound" accept="audio/*">
          <button type="button" id="av-voice">${icon('wave')}<span id="av-voice-label"></span><small id="av-duration"></small></button>
          <button type="button" id="av-remove" hidden>${t('移除','Remove')}</button>
        </div>
      </div>
    </div>`;
  const dialog=document.createElement('dialog');dialog.id='av-dialog';dialog.setAttribute('aria-labelledby','av-d-title');
  dialog.innerHTML=`<div class="av-row"><strong id="av-d-title">${t('手动校准','Manual alignment')}</strong>${btn('close',t('取消','Cancel'))}</div>
    <p>${t('按画面左右，把点拖到两眼中心和嘴唇中间。也可以选中标记，再点照片或用方向键调整。','Drag each marker to the eye or lip centre as seen in the photo. Or select a marker and click the photo or use arrow keys.')}</p>
    <div class="av-grid">${[t('左侧眼睛','Left eye'),t('右侧眼睛','Right eye'),t('嘴唇','Lips')].map((v,i)=>'<button type="button" data-pin="'+i+'">'+(i+1)+' · '+v+'</button>').join('')}</div>
    <canvas id="av-positions" tabindex="0" aria-label="${t('手动定位照片','Position the markers')}"></canvas>
    <p id="av-help" role="alert" hidden>${t('请核对标记的位置，确保双眼在上、嘴唇在下。','Check the positions. The eyes should be above the mouth.')}</p>
    <button type="button" id="av-apply" class="primary">${t('应用校准','Apply alignment')}</button>`;
  document.body.append(dialog);
  $('#inputs').prepend(root);
  $('.controls').insertAdjacentHTML('afterbegin','<select id="av-format" aria-label="'+t('导出内容','Export format')+'">'+listed(formats)+'</select><span id="av-note"></span>');
  bindStage();reflect();
  $('#av-empty').onclick=$('#av-select').onclick=()=>$('#av-file').click();
  $('#av-file').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)importPhoto(file);};
  $('#av-align').onclick=()=>importPhoto(null,false,true);
  $('#demo').onclick=()=>{sampleIndex=source?.sample?1-sampleIndex:0;importPhoto(null,true);};
  $('#av-clear').onclick=()=>{
    stop();reset();source=mesh=null;
    surface.getContext('2d').clearRect(0,0,800,800);$('#av-thumb').width=128;
    $('#av-label').textContent=t('正脸照片','Front view');
    state=defaults();reflect();redraw();
    status(t('已清除，可重新选图。','Cleared. Choose a photo.'));
    $('#av-select').focus();
  };
  root.ondragover=e=>{e.preventDefault();root.classList.add('av-over');};
  root.ondragleave=()=>root.classList.remove('av-over');
  root.ondrop=e=>{
    e.preventDefault();root.classList.remove('av-over');
    if(locked())return;
    if(e.dataTransfer.files.length===1)importPhoto(e.dataTransfer.files[0]);
    else {reset();status(t('请一次拖入一张照片。','Drop one photo at a time.'),true);}
  };
  importPhoto(null,true);
}
async function run() {
  stop();
  if(!mesh)fail(t('请先上传头像。','Upload a portrait first.'));
  const snapshot={...state},format=state.format,ext=format==='sheet'?'png':format==='video'?A.extension:format;
  let blob;
  if(format==='glb')blob=await E.glb(mesh,snapshot,encode);
  else if(format==='zip')blob=await E.stickers(mesh,snapshot,encode,zipStore,(i,n)=>message(t('正在导出表情 ','Saving expression ')+i+' / '+n));
  else if(format==='video')blob=await A.video(mesh,snapshot,message,t);
  else if(format==='gif')blob=await E.gif(mesh,snapshot,(i,n)=>message(t('正在生成动图 ','Encoding GIF ')+i+' / '+n));
  else blob=await E.still(mesh,snapshot,encode,format==='sheet');
  const view=format==='video'?Object.assign(document.createElement('video'),{
    controls:true,playsInline:true,preload:'metadata',width:512,height:512
  }):undefined;
  if(view)view.setAttribute('aria-label',t('数字人视频预览','Avatar video preview'));
  return {blob,view,name:'avatar'+(format==='sheet'?'-expressions':'')+'.'+ext,
    title:t('已生成','Ready')+' · '+bytes(blob.size),label:t('下载 ','Download ')+ext.toUpperCase()};
}
return {avatar:{form:()=>[],wire,action:['生成 GLB','Create GLB'],run}};
};
