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
  const p={...surface(canvas),seed,tau,tr,mix,dist,clamp,cover,featured:canvas.id==='showreel',time:0,target:null,tap:null,hover:null,
    key:k=>held.has(k)||edges.has(k), pressed:k=>edges.has(k),
    axis:(a,b)=>Number(p.key(b))-Number(p.key(a)),
    step:(a,b)=>Number(edges.has(b))-Number(edges.has(a)),
    stats(){},say(){},tone(){},done(){},...ui,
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
    edges.clear(); p.tap=null;
    for(let i=sparks.length-1;i>=0;i--){
      const f=sparks[i]; f.x+=f.dx*dt; f.y+=f.dy*dt; f.dy+=f.gravity*dt;
      if((f.life-=dt)<0) sparks.splice(i,1);
    }
  }
  function draw() {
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
  const cards=all('.game-card'), feature=$('#showreel');
  const choices=cards.filter(a=>a.querySelector('.depth-tag')).map(a=>a.dataset.id);
  const covers=new Map();
  for(const card of cards){
    const canvas=card.querySelector('canvas'),id=card.dataset.id;
    if(!choices.includes(id)){simulation(canvas,id,true).draw();continue;}
    const img=new Image();
    const loaded=new Promise(resolve=>{
      img.onload=()=>{
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);resolve(img);
      };
      img.src=window.Arcade.covers[id];
    });
    covers.set(id,loaded);
  }
  let index=0;
  function select(delta) {
    index=(index+delta+choices.length)%choices.length;
    const id=choices[index], card=cards.find(a=>a.dataset.id===id);
    covers.get(id).then(img=>{
      if(choices[index]===id)feature.getContext('2d').drawImage(img,0,0,feature.width,feature.height);
    });
    $('.lead-game h2').textContent=card.querySelector('h2').textContent;
    $('.lead-game p').textContent=card.dataset.summary;
    $('#play-now').href=card.href;
    $('.turn span').textContent=String(index+1).padStart(2,'0')+' / '+String(choices.length).padStart(2,'0');
  }
  all('.turn button').forEach((b,i)=>b.onclick=()=>select(i?1:-1));
  select(0);
  const genres=all('.genre button');
  function filter(b) {
    genres.forEach(g=>g.setAttribute('aria-pressed',g===b));
    const kind=b.dataset.cat;
    for(const a of cards) a.hidden=kind!=='0' && kind!==a.dataset.genre && kind!==(covers.has(a.dataset.id)?'3d':'2d');
    const n=cards.filter(a=>!a.hidden).length;
    $('#total').textContent=tr(n+' 款游戏',n+' games');
  }
  function restore() {
    filter(genres.find(b=>b.dataset.cat===location.hash.slice(1).toLowerCase())||genres[0]);
  }
  genres.forEach(b=>b.onclick=()=>{
    filter(b);
    const hash=b.dataset.cat==='0'?'':'#'+b.dataset.cat;
    history.replaceState(null,'',location.href.split('#')[0]+hash);
  });
  window.addEventListener('hashchange',restore);restore();
  $('#shuffle').onclick=()=>{
    const pool=cards.filter(a=>!a.hidden);
    pool[Math.floor(Math.random()*pool.length)].click();
  };
}

function play() {
  const root=$('[data-game]'), key=root.dataset.game, screen=$('#screen'), box=$('.cabinet');
  const pads=all('[data-key]'), curtain=$('#curtain'), start=$('#start'), pause=$('#pause');
  const msg=$('#game-msg'), outcome=$('#outcome'), meters=all('.meters dd'), sandbox=$('#continue-play');
  const pointers=new Map(), codes=new Map(), sound=$('#sound'), wide=$('#wide');
  const world=$('#world'), levels=all('[data-level]');
  let hard=false,master,ambience;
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
  sound.onclick=()=>{
    try{
      if(!toneContext){
        toneContext=new (window.AudioContext || window.webkitAudioContext)();
        master=toneContext.createGain();
        master.connect(toneContext.destination);
        if(world)ambience=Arcade3D.ambience(toneContext,master,key);
      }
      toneContext.resume().catch(()=>{}); on=!on;
      master.gain.setTargetAtTime(on?1:0,toneContext.currentTime,.01);
      ambience?.active(on&&state==='playing');
      sound.setAttribute('aria-pressed',on); tone(680);
    }catch{sound.disabled=true; sound.textContent=tr('无音频','Unavailable');}
    if(state==='playing') screen.focus({preventScroll:true});
  };
  function clear() {
    pointers.clear(); codes.clear(); touching=null;
    if(game){game.held.clear(); game.edges.clear(); game.p.tap=game.p.target=game.p.hover=null;}
    pads.forEach(b=>b.classList.remove('pressed'));
  }
  function mode(next,label='',info='') {
    state=next; root.dataset.state=state;
    ambience?.active(on&&state==='playing');
    cancelAnimationFrame(raf); clear(); elapsed=0; prev=0;
    curtain.hidden=next==='playing'; outcome.hidden=!label;
    sandbox.hidden=!(next==='won' && (key==='town'||key==='reef'||root.dataset.roam));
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
      tone,world,hard,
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
    if(state!=='paused'&&state!=='ready') fresh();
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
    return {x:clamp((e.clientX-r.left)*960/r.width,0,960),y:clamp((e.clientY-r.top)*540/r.height,0,540)};
  }
  screen.onpointerdown=e=>{
    if(state!=='playing'||touching!==null||e.button!==0) return;
    e.preventDefault(); screen.setPointerCapture(e.pointerId); touching=e.pointerId;
    game.p.target=game.p.tap=pos(e);
  };
  screen.onpointermove=e=>{
    if(state!=='playing') return;
    game.p.hover=pos(e); if(touching===e.pointerId) game.p.target=game.p.hover;
  };
  screen.onpointerleave=()=>{game.p.hover=null;};
  screen.onpointerup=screen.onlostpointercapture=screen.onpointercancel=e=>{
    if(e.pointerId===touching){touching=null; game.p.target=null;}
  };
  screen.oncontextmenu=e=>e.preventDefault();
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||$('#about').open) return;
    if(e.code==='Escape'){
      if(box.classList.contains('enlarged')) expand(); else stop();
      return;
    }
    if(e.code==='KeyP'){if(!e.repeat) pause.click();return;}
    if(e.target.closest('button,a') && ['Enter','Space'].includes(e.code)) return;
    if((e.code==='Enter'||e.code==='Space') && state!=='playing'){
      e.preventDefault(); if(!e.repeat) run(); return;
    }
    const k=keys[e.code];
    if(!k||!pads.some(b=>b.dataset.key===k)) return;
    e.preventDefault();
    if(!e.repeat){press(k);codes.set(e.code,k);}
  });
  document.addEventListener('keyup',e=>{const k=codes.get(e.code);codes.delete(e.code);if(k)release(k);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('blur',stop); window.addEventListener('pagehide',stop);
  $('#privacy').addEventListener('click',stop);
  wide.onclick=expand; curtain.onclick=run;
  for(const level of levels)level.onclick=()=>{
    if(level.disabled||hard===(level.dataset.level==='1'))return;
    hard=!hard;
    levels.forEach(b=>b.setAttribute('aria-pressed',String(b===level)));
    $('#expert-goal').hidden=!hard;
    $('#normal-goal').hidden=hard;
    $('.wide-guide span').textContent=$(hard?'#expert-goal':'#normal-goal').textContent;
    fresh();
  };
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
  $('#reset').onclick=()=>{fresh();run();};
  fresh();
}
document.addEventListener('DOMContentLoaded',()=>$('#showreel')?shelf():play());
})();
