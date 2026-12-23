/* Shared scenery, wayfinding, and short-lived particles. No input or animation loop here. */
(() => {
'use strict';
const A=window.Arcade3D;
const {pi,tau,cos,sin,mix,ramp,limit,tint,tone}=A;
A.kit=(p,opt)=>{
  const w=A.scene(p,opt), {at,box,bar,post,stone,pebble,ball,bush,glow,ring,halo,mesh}=w;
  const {tr,c,seed}=p;
  const rnd=seed(2173),fx=seed(74902),particles=[];
  const time=()=>Math.floor(p.time);
  function clock(t){
    const n=Math.max(0,Math.ceil(t));
    return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  }
  function spark(x,y,z,col,count=14,power=3,gravity=6,sz=.09,bright=true){
    for(let i=0;i<count;i++){
      const a=fx()*tau,r=(.2+fx())*power;
      particles.push({x,y,z,vx:sin(a)*r,vy:power*(.4+fx()),vz:cos(a)*r,g:gravity,
        size:sz*(.4+fx()),c:col,life:.38+fx()*.56,bright});
    }
    if(particles.length>240)particles.splice(0,particles.length-240);
  }
  function update(dt) {
    for(let i=particles.length-1;i>=0;i--){
      const q=particles[i];
      q.vy-=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;
      if((q.life-=dt)<0)particles.splice(i,1);
    }
  }
  function finish(){
    for(const q of particles){
      const r=q.size*ramp(q.life*3);
      stone(q.x,q.y,q.z,r,r*1.52,r,q.c,q.life*8,q.life*6,0,q.bright?1:0);
      if(q.bright)glow(q.x,q.y,q.z,r*5,q.c,.48);
    }
    w.render();
  }
  function tree(x,y,z,size=1,col='347563'){
    const r=.42*size;
    post(x,y+size*.24,z,.057*size,.5*size,'785037',0,'column');
    for(let j=0;j<3;j++){
      const f=(1-j*.19)*r;
      w.spruce(x,y+(.46+j*.19)*size,z,f,.56*size,f,tone(col,.91+j*.14),j*1.42,0,0,3);
    }
  }
  function grass(x,y,z,scale=1,col='96b94e'){
    for(let i=-1;i<=1;i++){
      const height=(i===0?.29:.19)*scale;
      w.spruce(x+scale*i*.063,y+height*.44,z+i*.03,.042*scale,height,.033*scale,col,i,-.17,i*-.47,3);
    }
  }
  function cloud(x,y,z,r){
    for(let i=-3;i<=3;i++){
      const v=r*(.34+.12*rnd()-.048*Math.abs(i));
      bush(x+i*r*.23,y+r*rnd()*.12,z+v*(rnd()-.5),v*1.48,v*.82,v,'ffffff',rnd(),0,0,2.5);
    }
  }
  function balloon(x,y,z,s,color) {
    at(x,y,z,0,0,0,()=>{
      ball(0,.48,0,.86,1,.86,color);
      for(let i=0;i<6;i++){
        const angle=i*pi/3;
        ball(.48*cos(angle),.44,.48*sin(angle),.42,.96,.42,'fff0c9');
      }
      post(0,-.38,0,.37,.38,color,0,'drum');
      for(const i of [-1,1])for(const j of [-1,1])bar([i*.19,-1.08,j*.17],[i*.24,-.5,j*.2],.018,'765236');
      box(0,-1.17,0,.43,.28,.37,'935530');
      box(0,-1.02,0,.48,.07,.42,'ffd363');
      w.cone(0,-.67,0,.11,.23,.11,'ff9c32',0,0,0,1);
    },s);
  }
  function lamp(x,y,z,s=1,color='ffb743') {
    post(x,y,z,.205*s,.52*s,color,9,'drum');
    for(const i of [-1,1])post(x,y+i*s*.29,z,.235*s,.08*s,'583e45');
    for(let j=0;j<4;j++){
      const a=j*1.57;
      post(x+cos(a)*.195*s,y,z+sin(a)*.195*s,.014*s,.56*s,'c56224',0,'pole');
    }
  }
  // Local X is the roof ridge. Front windows face +Z.
  function cottage(x,y,z,a,s,roof='bf5141',wall='ffe0ac'){
    at(x,y,z,a,0,0,()=>{
      box(0,.66,0,2.25,1.32,1.56,wall);
      box(0,.09,0,2.39,.18,1.66,'806255');
      for(const j of [-1,1]){
        const pitch=j*.56;
        box(0,1.59,j*.51,2.7,.18,1.31,roof,0,pitch);
        for(let i=-5;i<=5;i++)box(i*.24,1.67,j*.55,.055,.05,1.28,tone(roof,1.12),0,pitch);
        box(j*1.11,1.38,0,.08,.82,.82,wall,0,pi*.25);
        for(const k of [-1,1]){
          box(j*.72,.79,k*.798,.46,.53,.052,'60434a');
          box(j*.72,.79,k*.831,.36,.42,.025,'ffcf6b',0,0,0,9);
          box(j*.72,.79,k*.85,.043,.45,.032,'955443');
          box(j*1.08,.7,k*.78,.105,1.4,.115,'86523c');
        }
      }
      box(0,1.975,0,2.8,.13,.17,tone(roof,.84));
      box(0,.49,.808,.51,.98,.09,'794336');
      box(0,.75,.858,.32,.24,.012,'ffce75',0,0,0,9);
      box(0,.05,.97,.71,.12,.4,'c6a686');
      box(.7,1.92,-.38,.24,.87,.28,'985038');
      box(.7,2.38,-.38,.31,.12,.35,'643637');
    },s);
  }
  function water(x,y,z,width,depth,col){
    box(x,y-.09,z,width,.18,depth,col,0,0,0,2);
  }
  function circle(x,y,z,r,color,sec=0){
    halo(x,y,z,r,r,r,color,0,pi*.5,0,1);
    if(sec)halo(x,y,z,r*(.84+sec*.13),r*(.84+sec*.13),r,color,0,pi*.5,0,1);
  }
  function shard(x,y,z,s,color='ffce40'){
    const a=p.time*2;
    for(const sign of [-1,1])mesh('gem',x,y+sign*s*.32,z,s*.53,s*.66,s*.53,color,a,sign<0?pi:0,0,4);
    glow(x,y,z,s*2,color,.43);
    ring(x,y,z,s*.83,s*.83,s*.83,'fff9b2',a*.5,.3,0,1);
  }
  // Keep the pointer on the nearest edge when its target is behind the camera.
  function marker(x,y,z,label='',color='#ffe178',force=false){
    const q=w.project(x,y,z);
    const dx=q.x-480,dy=q.y-270;
    const f=q.d<0 ? 0 : Math.min(1,400/(Math.abs(dx)||1),182/(Math.abs(dy)||1));
    if(f===1&&!force&&!label) return;
    let X=480+dx*f,Y=270+dy*f,rot=f===1?0:Math.atan2(dy,dx)-pi/2;
    if(q.d<0){X=480+limit(dx*.03,-355,355);Y=460;rot=Math.atan2(190,X-480)-pi/2;}
    p.at(X,Y,rot,1,()=>{
      p.poly('#172131b8',-17,-19,17,-19,0,9);
      p.poly(color,-12,-16,12,-16,0,4);
    });
    if(label){
      c.font='bold 19px system-ui';const wid=c.measureText(label).width+24;
      X=limit(X,12+wid/2,948-wid/2);
      p.box(X-wid/2,Y-52,wid,30,'#111c32d9',8);
      p.text(label,X,Y-37,19,'#fff7db');
    }
  }
  function gauge(x,y,width,value,color,label=''){
    p.box(x,y,width,11,'#122039ab',6);
    if(value>0)p.box(x+2,y+2,Math.max(3,(width-4)*ramp(value)),7,color,4);
    if(label){
      c.shadowColor='#101929';c.shadowBlur=5;
      p.text(label,x,y-13,17,'#fffffc','left');c.shadowBlur=0;
    }
  }
  function directions(pt,dx=0,dy=0){
    let x=p.axis('L','R'),z=p.axis('U','D');
    if(pt){
      const f=104;
      x=limit((pt.x-480-dx)/f,-1,1);z=limit((pt.y-270-dy)/f,-1,1);
      if(hypot2(x,z)<.16)x=z=0;
    }
    const k=Math.max(1,hypot2(x,z));return [x/k,z/k];
  }
  function nearest(set,x,z) {
    let subject,distance=Infinity;
    for(const o of set) {
      const d=hypot2(o.x-x,o.z-z);
      if(d<distance){subject=o;distance=d;}
    }
    return subject;
  }
  function avoid(obj,x,z,r){
    const dx=obj.x-x,dz=obj.z-z,d=Math.max(.0001,hypot2(dx,dz));
    if(d>=r)return false;
    obj.x+=dx*(r-d)/d;obj.z+=dz*(r-d)/d;return true;
  }
  function pad(x,y,z,r,a=0){
    for(let i=0;i<7;i++){
      const t=a+i*tau/8;
      pebble(x+sin(t)*.38*r,y,z+cos(t)*.38*r,r*.42,.035*r,r*.6,'71b658',t);
    }
  }
  return Object.assign(w,{tr,rnd,fx,spark,update,finish,tree,grass,cloud,balloon,lamp,cottage,water,circle,shard,marker,gauge,directions,nearest,avoid,pad,time,clock});
};
function hypot2(x,z){return Math.sqrt(x*x+z*z);}
})();

/* Optional, local Web Audio. No nodes run until the player enables sound.
   Engine harmonics follow movement. Each quieter scene has its own scale. */
Arcade3D.ambience=(ctx,output,key)=>{
  const drives={
    viaduct:[41,82,1250],downhill:[34,51,2530],corsair:[29,17,1170],
    skyport:[46,49,760],lagoon:[37,89,1650],switchback:[43,124,950],
    hadal:[57,23,265],nightshift:[66,39,3230],caravan:[39,22,470]
  };
  const chords={
    harvest:[392,494,587,659,784,587],aquarium:[330,440,494,587,659,880,494],
    frostpaw:[440,523,659,988,784,494],timeloop:[196,247,294,370,440,494,370],
    liminal:[110,117,139,110,147,131],droplet:[784,587,494,523,392,330,440],
    konbini:[659,880,988,740,587,440],highrise:[330,392,494,587,659,784],
    serpent:[440,494,554,740,830,554],orbital:[392,523,659,880,784,587],
    paintball:[196,294,392,349,262],garrison:[147,165,196,220,294,247],
    hanami:[587,740,880,1108,987,740],duckpond:[392,494,587,740,659,494],
    sunwell:[523,659,784,1175,988,784],vesper:[147,220,294,349,330,220],
    keyrun:[330,494,659,784,587,494],breakwater:[294,370,440,494,440,370],
    hadal:[494,740,659,587],caravan:[196,294,370,392,440,294]
  };
  const drive=drives[key],scale=chords[key],sources=new Set();
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),raw=noise.getChannelData(0);
  for(let i=0;i<raw.length;i++)raw[i]=Math.random()*2-1;
  const gain=(to,v)=>{
    const g=ctx.createGain();g.gain.value=v;g.connect(to);return g;
  };
  const start=(src,dest)=>{
    sources.add(src);src.onended=()=>sources.delete(src);src.connect(dest);src.start();return src;
  };
  let bus,filter,engines,next=0,last=-1;
  function note(hz,span,v){
    const t=ctx.currentTime,g=gain(bus,0),o=ctx.createOscillator();
    o.frequency.value=hz;o.type='sine';
    g.gain.linearRampToValueAtTime(v,t+.067);
    g.gain.exponentialRampToValueAtTime(.00005,t+span);
    start(o,g);o.stop(t+span+.02);
  }
  function active(enabled){
    if(enabled===Boolean(bus))return;
    const t=ctx.currentTime;
    if(!enabled){
      bus.gain.setTargetAtTime(0,t,.016);
      for(const src of sources)src.stop(t+.09);
      bus=null;return;
    }
    bus=gain(output,0);bus.gain.linearRampToValueAtTime(1,t+.26);
    const src=ctx.createBufferSource();
    filter=ctx.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=drive?drive[2]:825;
    filter.Q.value=.5;filter.connect(gain(bus,key==='nightshift'?.031:.021));
    src.buffer=noise;src.loop=true;start(src,filter);
    last=-1;next=.85;
    if(drive)engines=[1,2.01,3.05].map((ratio,i)=>{
      const o=ctx.createOscillator();
      o.frequency.value=drive[0]*ratio;
      o.type=key==='hadal'||i?'sine':'triangle';
      start(o,gain(bus,[.022,.009,.004][i]));
      return [o,ratio];
    });
  }
  function update(p){
    if(!bus)return;
    const t=ctx.currentTime;
    if(drive&&t-last>.06){
      last=t;
      const speed=Math.min(1,Math.abs(p.drive||0));
      const pitch=drive[0]+drive[1]*speed+1.5*Math.sin(p.time*5.8);
      for(const [o,ratio] of engines)o.frequency.setTargetAtTime(pitch*ratio,t,.078);
      filter.frequency.setTargetAtTime(drive[2]*(.65+.75*speed),t,.11);
    }
    if(scale&&p.time>=next){
      const i=Math.floor(p.time/2.5)%scale.length,frequency=scale[i];
      note(frequency,1.69,.018);note(frequency*1.502,1.24,.006);
      if(key==='vesper')note(frequency*.5,2.41,.02);
      next=p.time+(key==='hadal'?4.1:2.5);
    }
  }
  return {active,update};
};

