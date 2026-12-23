/* Single-player arcade. One simulation per open game. No timers run on the shelves. */
(() => {
'use strict';
const factories = new Map();
window.Arcade = {add: (key, build) => factories.set(key, build)};
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const tr = (a,b) => document.documentElement.lang==='en' ? b : a;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const mix = (a,b,t) => a+(b-a)*t;
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const tau = 2*Math.PI;
const full={x:0,y:0,w:960,h:540};
const portrait=matchMedia('(max-width:600px) and (orientation:portrait)');
function seed(v) {
  return () => ((v = (Math.imul(1664525,v)+1013904223) >>> 0) / 4294967296);
}

function surface(canvas) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width/960,0,0,canvas.height/540,0,0);
  c.lineJoin='round'; c.lineCap='round';
  const box=(x,y,w,h,color,r=0)=>{
    c.fillStyle=color;
    if(!r) c.fillRect(x,y,w,h);
    else { c.beginPath(); c.roundRect(x,y,w,h,r); c.fill(); }
  };
  const dot=(x,y,r,color,h=r)=>{
    c.fillStyle=color; c.beginPath(); c.ellipse(x,y,r,h,0,0,tau); c.fill();
  };
  const ring=(x,y,r,color,width=2)=>{
    c.strokeStyle=color; c.lineWidth=width; c.beginPath(); c.arc(x,y,r,0,tau); c.stroke();
  };
  function path(xy) {
    c.beginPath(); c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2) c.lineTo(xy[i],xy[i+1]);
  }
  function poly(color,...xy) { path(xy); c.closePath(); c.fillStyle=color; c.fill(); }
  function line(color,width,...xy) { path(xy); c.strokeStyle=color; c.lineWidth=width; c.stroke(); }
  function shade(y0,y1,...stops) {
    const g=c.createLinearGradient(0,y0,0,y1);
    stops.forEach((col,i)=>g.addColorStop(i/(stops.length-1),col)); return g;
  }
  function glow(x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+'00'); dot(x,y,r,g);
  }
  function text(s,x,y,size=23,color='#fff6da',align='center') {
    c.textAlign=align; c.textBaseline='middle'; c.fillStyle=color;
    c.font='700 '+size+'px "Avenir Next",system-ui,sans-serif'; c.fillText(s,x,y);
  }
  function at(x,y,angle,scale,draw) {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(scale,scale); draw(); c.restore();
  }
  function layer(draw) {
    const el=document.createElement('canvas'); el.width=960; el.height=540;
    draw(surface(el)); return () => c.drawImage(el,0,0);
  }
  return {c,box,dot,poly,line,ring,shade,glow,text,at,layer};
}

function simulation(canvas,key,cover,ui) {
  const held=new Set(), edges=new Set(), sparks=[];
  const p={...surface(canvas),seed,tau,tr,mix,dist,clamp,cover,featured:canvas.id==='showreel',time:0,round:0,target:null,tap:null,origin:null,strokes:[],hover:null,
    points:[],key:k=>held.has(k)||edges.has(k), pressed:k=>edges.has(k),
    axis:(a,b)=>Number(p.key(b))-Number(p.key(a)),
    step:(a,b)=>Number(edges.has(b))-Number(edges.has(a)),
    stats(){},say(){},tone(){},note(){},done(){},...ui,
    burst(x,y,color,count=12,speed=95,gravity=55){
      for(let i=0;i<count;i++) {
        const a=Math.random()*tau,r=(.3+Math.random())*speed;
        sparks.push({x,y,dx:r*Math.cos(a),dy:r*Math.sin(a),color,life:.32+Math.random()*.46,gravity});
      }
    }};
  const game=factories.get(key)(p);
  function update(dt) {
    p.time+=dt;
    game.update(dt);
    edges.clear(); p.tap=null;p.points.length=p.strokes.length=0;
    for(let i=sparks.length-1;i>=0;i--){
      const f=sparks[i]; f.x+=f.dx*dt; f.y+=f.dy*dt; f.dy+=f.gravity*dt;
      if((f.life-=dt)<0) sparks.splice(i,1);
    }
  }
  function draw() {
    if(game.portrait&&!cover){
      const view=portrait.matches?game.portrait:full;
      if(view!==p.view){
        p.view=view;p.compact=view!==full;
        canvas.toggleAttribute('data-compact',p.compact);
        const {x,y,w,h}=view;
        canvas.width=w*2;canvas.height=h*2;
        p.c.setTransform(2,0,0,2,-x*2,-y*2);
        p.c.lineJoin=p.c.lineCap='round';
      }
    }
    if(p.world)p.c.clearRect(0,0,960,540);
    p.c.save(); game.draw();
    for(const f of sparks) {
      p.c.globalAlpha=Math.min(1,f.life*3);
      p.line(f.color,3.5,f.x,f.y,f.x-f.dx*.04,f.y-f.dy*.04);
    }
    p.c.restore();
  }
  return {p,held,edges,draw,update};
}

function shelf() {
  const cards=all('.game-card'), feature=$('#showreel'), genres=all('.genre button');
  const search=$('#find-game'), random=$('#shuffle'), context=feature.getContext('2d');
  const covers=new Map(), posters=new Map(), terms=new Map(), links=new Map();
  const origins=$('.game-origins');
  document.addEventListener('click',e=>{if(!origins.contains(e.target))origins.open=false;});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&origins.open){origins.open=false;origins.querySelector('summary').focus();}
  });
  let chosen,kind='0',results=[],index=0;
  for(const card of cards){
    const canvas=card.querySelector('canvas'),id=card.dataset.id;
    links.set(card,card.getAttribute('href'));
    terms.set(card,[card.textContent,card.dataset.tags,card.dataset.summary,card.dataset.expert].join(' ').toLowerCase());
    if(card.dataset.poster){
      // An upstream build cannot be previewed in the local Canvas engine. Use a
      // real screenshot of that project instead of calling its game factory.
      const poster=new Image();
      posters.set(card,poster);
      poster.onload=()=>{
        canvas.getContext('2d').drawImage(poster,0,0,canvas.width,canvas.height);
        if(card===chosen)preview(card);
      };
      poster.src=card.dataset.poster;
      continue;
    }
    if(!card.querySelector('.depth-tag')){
      simulation(canvas,id,true).draw();
      continue;
    }
    // A still for each 3D game keeps this page usable without a GPU.
    const img=new Image();
    covers.set(id,img);
    img.onload=()=>{
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      if(card===chosen)preview(card);
    };
    img.src=window.Arcade.covers[id];
  }
  function preview(card){
    const id=card.dataset.id,img=covers.get(id),poster=posters.get(card);
    context.resetTransform();
    context.clearRect(0,0,feature.width,feature.height);
    if(poster){
      if(poster.naturalWidth)context.drawImage(poster,0,0,feature.width,feature.height);
      return;
    }
    if(!img)simulation(feature,id,true,{course:kind}).draw();
    else if(img.naturalWidth)context.drawImage(img,0,0,feature.width,feature.height);
  }
  function select(i) {
    if(!results.length)return;
    index=(i+results.length)%results.length;
    const card=results[index];
    if(card!==chosen){
      chosen=card;preview(card);
      const dimension=covers.has(card.dataset.id)?'3D':'2D';
      $('.lead-game small span').textContent=dimension+'  ·  '+(kind==='challenge'?tr('高手挑战','EXPERT'):
        card.hasAttribute('data-new')?tr('新上线','NEW'):card.querySelector('span').textContent);
      $('.lead-game h2').textContent=card.querySelector('h2').textContent;
      $('.lead-game p').textContent=kind==='challenge'?card.dataset.expert:card.dataset.summary;
      $('#play-now').href=card.href;
    }
    $('.turn span').textContent=String(index+1).padStart(2,'0')+' / '+String(results.length).padStart(2,'0');
  }
  function remember(){
    const hash=kind==='0'?'':'#'+kind;
    history.replaceState({q:search.value,at:index},'',location.href.split('#')[0]+hash);
  }
  function filter(group,i=0){
    const challenge=group.dataset.cat==='challenge';
    if(challenge!==(kind==='challenge')){
      chosen=null;
      for(const card of cards){
        if(!card.dataset.expert)continue;
        card.setAttribute('href',links.get(card)+(challenge?'#challenge':''));
        if(!covers.has(card.dataset.id)){
          simulation(card.querySelector('canvas'),card.dataset.id,true,{course:group.dataset.cat}).draw();
        }
      }
      // Keep keyboard order, carousel order and visible grid in sync.
      const order=challenge?[...cards].sort((a,b)=>Number(covers.has(a.dataset.id))-Number(covers.has(b.dataset.id))):cards;
      $('#game-list').append(...order);
    }
    kind=group.dataset.cat;
    const language=$('a.language');
    if(language)language.hash=kind==='0'?'':kind;
    const words=search.value.trim().toLowerCase().split(/\s+/);
    genres.forEach(g=>g.setAttribute('aria-pressed',g===group));
    results=all('.game-card').filter(a=>{
      const match=kind==='0'||kind===a.dataset.genre||kind===(covers.has(a.dataset.id)?'3d':'2d')
        ||kind==='new'&&a.hasAttribute('data-new')||challenge&&a.dataset.expert;
      a.hidden=!(match&&words.every(word=>terms.get(a).includes(word)));
      return !a.hidden;
    });
    const n=results.length;
    $('#total').textContent=tr(n+' 款游戏',n+(n===1?' game':' games'));
    $('.marquee').hidden=random.disabled=!n;
    $('.turn').hidden=n<=1;
    $('.game-empty').hidden=!!n;
    if(!n){index=0;return;}
    select(i);
  }
  function restore(){
    const cat=location.hash.slice(1).toLowerCase();
    search.value=history.state?.q||'';
    filter(genres.find(g=>g.dataset.cat===cat)||genres[0],history.state?.at||0);
  }
  all('.turn button').forEach((b,i)=>b.onclick=()=>{select(index+(i?1:-1));remember();});
  genres.forEach(b=>b.onclick=()=>{filter(b);remember();});
  search.oninput=()=>{filter($('.genre [aria-pressed=true]'));remember();};
  $('#reset-games').onclick=()=>{
    search.value='';filter(genres[0]);remember();search.focus();
  };
  random.onclick=()=>results[Math.floor(Math.random()*results.length)]?.click();
  window.addEventListener('hashchange',restore);restore();
}

function play() {
  const root=$('[data-game]'), key=root.dataset.game, screen=$('#screen'), box=$('.cabinet');
  const pads=all('[data-key]'), curtain=$('#curtain'), start=$('#start'), pause=$('#pause');
  const msg=$('#game-msg'), outcome=$('#outcome'), meters=all('.meters dd'), sandbox=$('#continue-play');
  const pointers=new Map(), codes=new Map(), sound=$('#sound'), wide=$('#wide');
  const world=$('#world'), levels=all('[data-level]');
  const courses=all('[data-course]'), sessions=new Map();
  let course='classic';
  const today=()=>Math.floor((Date.now()+8*3600000)/86400000);
  function route(hash){
    const suffix=hash?'#'+hash:'';
    if(location.hash!==suffix)history.replaceState(null,'',location.href.split('#')[0]+suffix);
    const link=$('.crumb a');
    link.hash=hash?'challenge':'';
    const language=$('a.language');
    if(language)language.hash=hash;
  }
  let hard=false,master,ambience,round=0,dive=null;
  let game, state='ready', elapsed=0, prev=0, raf=0, toneContext, on=false, timeout=0, touching=null;
  const keys={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'U',ArrowDown:'D',KeyA:'L',KeyD:'R',KeyW:'U',KeyS:'D',Space:'X',KeyE:'E',KeyH:'H',KeyV:'V'};
  function tone(frequency=520,duration=.1,type='sine') {
    if(!on || !toneContext) return;
    const a=toneContext,o=a.createOscillator(),g=a.createGain(),t=a.currentTime;
    o.type=type; o.frequency.setValueAtTime(frequency,t);
    o.frequency.exponentialRampToValueAtTime(frequency*1.11,t+duration);
    g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.06,t+.008);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g).connect(master); o.start(t); o.stop(t+duration+.02);
  }
  // Pitched notes keep a fixed pitch, unlike the short arcade sound cues.
  function note(hz,duration=.35,type='sine',volume=.055){
    if(!on||!toneContext||state!=='playing')return;
    const a=toneContext,t=a.currentTime,o=a.createOscillator(),g=a.createGain();
    o.type=type;o.frequency.value=hz;
    g.gain.setValueAtTime(.00001,t);g.gain.linearRampToValueAtTime(volume,t+.012);
    g.gain.exponentialRampToValueAtTime(.00003,t+duration);
    o.connect(g).connect(master);o.start(t);o.stop(t+duration+.02);
  }
  sound.onclick=()=>{
    try{
      if(!toneContext){
        toneContext=new (window.AudioContext || window.webkitAudioContext)();
        master=toneContext.createGain();
        master.connect(toneContext.destination);
        if(world)ambience=Arcade3D.ambience(toneContext,master,key);
      }
      toneContext.resume().catch(()=>{}); on=!on;
      master.gain.setTargetAtTime(on&&state!=='paused'?1:0,toneContext.currentTime,.01);
      ambience?.active(on&&state==='playing');
      sound.setAttribute('aria-pressed',on); tone(680);
    }catch{sound.disabled=true; sound.textContent=tr('无音频','Unavailable');}
    if(state==='playing') screen.focus({preventScroll:true});
  };
  function clear() {
    pointers.clear(); codes.clear(); touching=null;
    if(game){game.held.clear(); game.edges.clear(); game.p.tap=game.p.target=game.p.hover=game.p.origin=null;game.p.points.length=game.p.strokes.length=0;}
    pads.forEach(b=>b.classList.remove('pressed'));
  }
  function mode(next,label='',info='') {
    state=next; root.dataset.state=state;
    if(master)master.gain.setTargetAtTime(on&&state!=='paused'?1:0,toneContext.currentTime,.01);
    ambience?.active(on&&state==='playing');
    cancelAnimationFrame(raf); clear(); elapsed=0; prev=0;
    curtain.hidden=next==='playing'; outcome.hidden=!label;
    if(courses.length)$('#course-brief').hidden=next!=='ready'||course==='classic';
    sandbox.hidden=!(next==='won' && course==='classic' && (key==='town'||key==='reef'||root.dataset.roam));
    for(const level of levels)level.disabled=next==='playing'||next==='paused';
    outcome.querySelector('strong').textContent=label;
    outcome.querySelector('span').textContent=info;
    pause.disabled=!['playing','paused'].includes(state);
    pause.textContent=next==='paused'?tr('继续','Resume'):tr('暂停','Pause');
    start.textContent=next==='paused'?tr('继续游戏','Resume'):next==='ready'?tr('开始游戏','Start game'):tr('再玩一次','Play again');
    if(next==='playing'){
      screen.focus({preventScroll:true});
      raf=requestAnimationFrame(frame);
    }else{ msg.hidden=true; timeout=0; }
  }
  function fresh() {
    try {
      game=simulation(screen,key,false,{
      tone,note,world,hard,round,dive,course,day:today(),
      stats(...values){ values.forEach((value,i)=>{ if(meters[i].textContent!==String(value)) meters[i].textContent=value; }); },
      say(s,sec=1.5){ msg.hidden=false; msg.textContent=s; timeout=sec; },
      done(ok,summary) {
        if(state!=='playing') return;
        tone(ok?880:130,.38);
        mode(ok?'won':'lost',ok?tr('挑战成功','Challenge complete'):tr('本局结束','Round over'),summary);
      }
    });
      if(['hanami','caravan','duckpond'].includes(key))
        all('.meters dt')[2].textContent=hard?tr('剩余','Left'):tr('用时','Time');
      mode('ready'); game.draw();
    } catch(error) {
      if(!world)throw error;
      console.warn('WebGL 2:',error.message);
      cancelAnimationFrame(raf); state=root.dataset.state='unavailable';
      $('#gl-error').hidden=false;curtain.hidden=true;
      for(const b of [...pads,...levels,pause,sound,$('#reset')])b.disabled=true;
    }
  }
  function run() {
    if(state==='playing'||state==='unavailable') return;
    if(state!=='paused'&&state!=='ready'){round++;fresh();}
    if(state==='unavailable')return;
    mode('playing'); tone(420);
    const r=box.getBoundingClientRect(), pad=$('header').offsetHeight;
    if(!box.classList.contains('enlarged') && (r.bottom>innerHeight || r.top<pad)) {
      if(r.height>innerHeight-pad && innerWidth>innerHeight) expand();
      else box.scrollIntoView({block:'start'});
    }
  }
  function stop() { if(state==='playing') mode('paused',tr('已暂停','Paused')); }
  function expand() {
    const big=box.classList.toggle('enlarged');
    wide.setAttribute('aria-pressed',big); wide.textContent=big?'×':'⛶';
    wide.title=big?tr('退出放大','Exit expanded view'):tr('放大画面','Expand view');
    wide.setAttribute('aria-label',wide.title);
    if(state==='playing') screen.focus({preventScroll:true});
  }
  function frame(now){
    elapsed+=prev?Math.min(.1,(now-prev)/1000):1/60; prev=now;
    while(elapsed>=1/60&&state==='playing'){
      elapsed-=1/60; game.update(1/60);
      if(timeout>0 && (timeout-=1/60)<=0) msg.hidden=true;
    }
    game.draw();
    if(on&&state==='playing')ambience?.update(game.p);
    if(state==='playing') raf=requestAnimationFrame(frame);
  }
  function press(k) {
    if(state==='ready') run();
    if(state!=='playing') return;
    game.held.add(k); game.edges.add(k);
    pads.find(b=>b.dataset.key===k)?.classList.add('pressed');
  }
  function release(k) {
    if([...codes.values(),...pointers.values()].includes(k)) return;
    game.held.delete(k); pads.find(b=>b.dataset.key===k)?.classList.remove('pressed');
  }
  for(const b of pads) {
    b.onpointerdown=e=>{
      if(e.button!==0) return;
      e.preventDefault(); b.setPointerCapture(e.pointerId);
      const k=b.dataset.key; press(k); pointers.set(e.pointerId,k);
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      const k=pointers.get(e.pointerId); pointers.delete(e.pointerId); if(k) release(k);
    };
    b.onclick=e=>{if(e.detail===0){press(b.dataset.key); release(b.dataset.key);}};
    b.oncontextmenu=e=>e.preventDefault();
  }
  function pos(e) {
    const r=screen.getBoundingClientRect();
    const {x,y,w,h}=game.p.view||full;
    return {x:x+clamp((e.clientX-r.left)*w/r.width,0,w),y:y+clamp((e.clientY-r.top)*h/r.height,0,h)};
  }
  screen.onpointerdown=e=>{
    if(state!=='playing'||touching!==null||e.button!==0) return;
    e.preventDefault(); screen.setPointerCapture(e.pointerId); touching=e.pointerId;
    game.p.origin=game.p.target=game.p.tap=pos(e);
    game.p.points.push(game.p.target);
  };
  screen.onpointermove=e=>{
    if(state!=='playing') return;
    game.p.hover=pos(e);
    if(touching===e.pointerId){
      game.p.target=game.p.hover;
      if(game.p.points.length<90)game.p.points.push(game.p.target);
    }
  };
  screen.onpointerleave=()=>{game.p.hover=null;};
  screen.onpointerup=screen.onlostpointercapture=screen.onpointercancel=e=>{
    if(e.pointerId===touching){
      if(e.type==='pointerup'){
        // Pair every release with its own press, including two taps between frames.
        const end=pos(e);
        game.p.strokes.push({from:game.p.origin,to:end});
        game.p.points.push(end);
      }
      touching=null; game.p.origin=game.p.target=null;
    }
  };
  screen.oncontextmenu=e=>e.preventDefault();
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||$('#about').open||e.target.closest?.('select')) return;
    if(e.code==='Escape'){
      if(box.classList.contains('enlarged')) expand(); else stop();
      return;
    }
    if(e.code==='KeyP'){if(!e.repeat) pause.click();return;}
    if(e.target.closest('button,a') && ['Enter','Space'].includes(e.code)) return;
    if((e.code==='Enter'||e.code==='Space') && state!=='playing'){
      e.preventDefault(); if(!e.repeat) run(); return;
    }
    const digit=key==='minisudoku'&&/^(?:Digit|Numpad)[1-6]$/.test(e.code);
    const k=digit?e.code.at(-1):keys[e.code];
    if(!k||(!digit&&!pads.some(b=>b.dataset.key===k)))return;
    e.preventDefault();
    if(!e.repeat){press(k);codes.set(e.code,k);}
  });
  document.addEventListener('keyup',e=>{const k=codes.get(e.code);codes.delete(e.code);if(k)release(k);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('resize',()=>{if(game?.p.view&&state!=='playing')game.draw();});
  window.addEventListener('blur',stop); window.addEventListener('pagehide',stop);
  $('#privacy').addEventListener('click',stop);
  wide.onclick=expand; curtain.onclick=run;
  if(courses.length){
    const labels=all('.meters dt'), normal=labels.map(l=>l.textContent);
    const extra=$('.course-switch').dataset.labels.split(',');
    const goal=$('#course-goal'), guide=$('.wide-guide'), help=guide.lastChild.textContent;
    const name=$('#course-name').textContent;
    function choose(button){
      const id=button.dataset.course;
      if(game&&id===course)return;
      if(game){
        stop();
        sessions.set(course,{game,state,round,label:outcome.querySelector('strong').textContent,
          info:outcome.querySelector('span').textContent});
      }
      course=id;
      const classic=id==='classic', daily=id==='daily';
      route(classic?'':id);
      for(const b of courses)b.setAttribute('aria-pressed',String(b===button));
      labels.forEach((node,i)=>node.textContent=(classic?normal:extra)[i]);
      $('.classic-help').hidden=!classic;
      $('.course-help').hidden=classic;
      $('#course-name').textContent=daily?button.textContent:name;
      goal.textContent=daily?goal.dataset.daily:goal.dataset.tour;
      $('#daily-note').hidden=!daily;
      if(key==='yulegeyu')for(const pad of pads){
        if(!'HVE'.includes(pad.dataset.key))continue;
        const cost=pad.dataset.key==='E'?3:1;
        pad.dataset.action??=pad.getAttribute('aria-label');
        pad.textContent=pad.dataset.action+(classic?'':' −'+cost);
        pad.setAttribute('aria-label',pad.dataset.action+(classic?'':tr('，消耗 '+cost+' 颗珍珠',', costs '+cost+(cost===1?' pearl':' pearls'))));
      }
      guide.querySelector('span').textContent=(classic?$('#normal-goal'):goal).textContent;
      guide.lastChild.textContent=classic?help:$('#course-rules').textContent;
      const saved=sessions.get(id);
      if(saved){
        sessions.delete(id);
        ({game,round}=saved);
        game.p.view=null;
        mode(saved.state,saved.label,saved.info);
        game.draw();
      }else{round=0;fresh();}
    }
    const loadCourse=()=>choose(courses.find(b=>'#'+b.dataset.course===location.hash)||courses[0]);
    for(const button of courses)button.onclick=()=>choose(button);
    window.addEventListener('hashchange',loadCourse);
    loadCourse();
  }
  for(const level of levels)level.onclick=()=>{
    if(level.disabled||hard===(level.dataset.level==='1'))return;
    hard=!hard;
    route(hard?'challenge':'');
    levels.forEach(b=>b.setAttribute('aria-pressed',String(b===level)));
    $('#expert-goal').hidden=!hard;
    $('#normal-goal').hidden=hard;
    $('.wide-guide span').textContent=$(hard?'#expert-goal':'#normal-goal').textContent;
    fresh();
  };
  if(key==='yulegeyu'){
    const select=$('#reef-mode');
    function choose(){
      $('#reef-options').hidden=select.value!=='5';
      if(state==='playing'||state==='paused')return;
      dive=readDive();fresh();
    }
    function readDive(){
      const value=id=>Number($('#reef-'+id).value);
      return {mode:value('mode'),depth:value('depth'),kinds:value('kinds'),slots:value('slots')};
    }
    for(const field of all('.reef-setup select'))field.onchange=choose;
    $('#reef-apply').onclick=()=>{dive=readDive();round++;fresh();run();};
  }
  if(world){
    world.addEventListener('webglcontextlost',e=>{
      e.preventDefault();stop();
      mode('unavailable');curtain.hidden=true;$('#gl-error').hidden=false;
      for(const b of [...pads,...levels,pause,sound,$('#reset')])b.disabled=true;
    });
    world.addEventListener('webglcontextrestored',()=>{
      $('#gl-error').hidden=true;
      for(const b of [...pads,...levels,sound,$('#reset')])b.disabled=false;
      fresh();
    });
  }
  sandbox.onclick=e=>{
    e.stopPropagation();game.p.free=true;mode('playing');
    if(['hanami','caravan','duckpond'].includes(key))all('.meters dt')[2].textContent=tr('用时','Time');
    game.p.say(tr('自由游玩 · 重来可重新挑战','Free play · restart for a new challenge'));
  };
  pause.onclick=()=>state==='playing'?stop():run();
  $('#reset').onclick=()=>{round++;fresh();run();};
  if(levels.length&&location.hash==='#challenge')levels[1].click();
  else if(!game)fresh();
}
document.addEventListener('DOMContentLoaded',()=>$('#showreel')?shelf():play());
})();
