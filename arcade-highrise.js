/* Sliding slabs are split at the actual contact plane. Broken sections carry angular momentum. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tint,tone}=Arcade3D;
const {abs,max,min}=Math;
Arcade.add('highrise',p=>{
  const w=kit(p,{sky:'5fcbef',horizon:'ffe4bd',sun:[.51,.53,.43],light:'ffe1ae',shade:'9899aa',
    clouds:.71,range:108,radius:19,grade:[.44,.45,1.08,.19]});
  const {at,post,box,bevel,bar,rnd,tr,pebble,bush}=w;
  const colors=['168982','14a797','68b86b','efbc44','e56732','ef5848','cc5378','9255aa','6562cd','5078ba','238bce'];
  const height=1.13,width=6,goal=p.hard?24:16;
  const tower=[{x:0,z:0,dx:width,dz:width,y:0,i:0}],shards=[];
  const sample=Array.from({length:7},(_,i)=>({x:sin(i)*.28,z:cos(i*.5)*.28,dx:width-i*.21,dz:width-i*.21,y:i*height,i}));
  let slide,axis='x',side=-1,phase=0,rest=0,combo=0,energy=1,wait=0,cy=0,total=0,perfect=0,crash=0,timeout=0;
  function start(){
    axis=total%2?'z':'x';side=total%4<2?-1:1;
    phase=0;timeout=p.hard?5:8;rest=0;
    const below=tower.at(-1);
    slide={...below,i:total+1,y:below.y+height+1.241};
    slide[axis]+=side*7.5;
  }
  start();
  function split(){
    const below=tower.at(-1),span='d'+axis,d=slide[axis]-below[axis];
    const extent=below[span],left=extent-abs(d);
    slide.y=below.y+height;
    if(left<.306){
      shards.push({...slide,t:0,side:Math.sign(d),axis});
      slide=null;p.tone(135,.381,'triangle');crash=.72;
      return;
    }
    if(abs(d)<(p.hard?.192:.304)){
      slide[axis]=below[axis];combo++;perfect++;
      if(combo%3===0){
        slide.dx=min(width,slide.dx+.623);slide.dz=min(width,slide.dz+.623);
        p.say(tr('三连对齐 · 加宽','Triple · wider floor'),.78);energy=min(1,energy+.252);
      }else p.say(tr('精准  ×','Perfect  ×')+combo,.42);
      w.spark(slide.x,slide.y+.88,slide.z,'ffe788',21,2.31,4);
      p.note(440*Math.pow(2,(perfect%9)/12),.48);
    }else{
      combo=0;
      const part={...slide,t:0,side:Math.sign(d),axis};
      part[axis]=below[axis]+Math.sign(d)*extent*.5+d*.5;
      part[span]=abs(d);shards.push(part);
      slide[axis]-=d*.5;slide[span]=left;
      p.tone(189,.131,'triangle');
    }
    tower.push(slide);total++;wait=.124;
    if(total>=goal&&!p.free)p.done(true,tr('精准 ','Perfect ')+perfect+' / '+total);
    start();
    if(tower.length>28)tower.shift();
  }
  function update(dt){
    w.update(dt);wait-=dt;
    cy=mix(cy,total*height,.109);
    for(let i=shards.length-1;i>=0;i--)if((shards[i].t+=dt)>1.66)shards.splice(i,1);
    if(crash>0){
      if((crash-=dt)<=0)p.done(false,tr('楼层 ','Floors ')+total+'  ·  '+perfect+tr(' 次精准',' perfect'));
      return;
    }
    if(wait>0)return;
    if(rest>0){
      rest-=dt;
      slide.y=tower.at(-1).y+height+1.241*(1-ramp(1-rest/.213)**2);
      if(rest<=0)split();
      return;
    }
    const slow=p.key('V')&&energy>.014;
    energy=ramp(energy+dt*(slow?-.365:p.key('V')?0:.116));
    const speed=(p.hard?1.48:1.196)+min(total,32)*.031;
    phase+=dt*speed*(slow?.311:1);
    slide[axis]=tower.at(-1)[axis]+side*7.5*cos(phase);
    timeout-=dt;
    if(p.pressed('X')||p.tap||timeout<=0){rest=.213;p.tone(321,.061);}
  }
  w.fixed(()=>{
    box(0,-2.343,0,166,.4,166,'7fac99',0,0,0,6);
    for(let i=-4;i<=4;i++){
      box(i*12+6,-2.14,0,3.2,.111,162,'677385');
      box(0,-2.139,i*12+6,162,.117,3.2,'677385');
      for(let j=-4;j<=4;j++){
        if(!i&&!j)continue;
        if(i===1&&j===1){for(let u=0;u<19;u++)w.tree(8+rnd()*8.1,-2.19,8+rnd()*8.1,1.27+rnd()*1.93);continue;}
        const h=(abs(i)+abs(j))*(2.61+rnd()*4.64);
        const x=i*12,z=j*12;
        const wall=tint('ccdafa','918696',rnd()*.62);
        box(x,h*.5-2.1,z,7.2,h,7.3,wall);
        box(x,h-2,z,7.68,.481,7.74,'728294');
        for(let y=0;y<h-2;y+=1.56)box(x,y,z,7.34,.706,7.4,'7d9ebd');
        for(let k=-1;k<=1;k++){
          box(x+k*2.56,h*.5-2,z,.332,h,7.58,wall);
          box(x,h*.5-2,z+k*2.56,7.62,h,.346,wall);
        }
        for(let k=0;k<3;k++)box(x-2.5+rnd()*4.95,h-1.3,z-2.5+rnd()*4.9,1.33,1.26,1.41,'b9c8cd');
      }
    }
    for(let j=0;j<21;j++){
      const a=j*tau/21;
      w.cloud(sin(a)*44,j%2?27+4*sin(j):14,cos(a)*44,5+rnd()*4);
    }
    box(0,-.991,0,6.891,1.922,6.891,'d79e7a');
    box(0,-1.57,0,8.842,.983,8.842,'efcca0');
    for(let i=0;i<12;i++)w.tree(i%2?3.79:-3.79,-1.171,(i%6-2.54)*1.231,1.74,'2d885c');
  });
  function floor(q,fall=false,active=false){
    const {x,z,y,dx,dz,i}=q,c=colors[i%colors.length];
    const t=fall?q.t:0,v=t*q.side||0;
    at(x+(q.axis==='x'?v:0),y-t*t*8.7,z+(q.axis==='z'?v:0),v*.326,q.axis==='z'?v*2.16:0,q.axis==='x'?-v*2.16:0,()=>{
      w.slab(0,.438,0,dx,.876,dz,c);
      w.slab(0,.97,0,dx+.084,.237,dz,'fff2c7');
      if(!fall){
        box(0,1.113,0,dx*.974,.04,dz*.974,'8ec965',0,0,0,6);
        for(const sign of [-1,1]){
          for(const a of [0,pi/2]){
            const l=a?dz:dx,d=a?dx:dz;
            const count=Math.floor(l/.872);
            for(let k=0;k<count;k++){
              const spot=(k-(count-1)*.5)*l/count;
              const col=(i+k)%3?'66c5df':'ffd35a';
              box(a?d*sign*.5:spot,.502,a?spot:d*sign*.5,.635,.573,.088,'244b6a',a);
              box(a?(d+.081)*sign*.5:spot,.506,a?spot:(d+.081)*sign*.5,.534,.486,.036,col,a,0,0,4);
            }
          }
        }
        if(active||i===total||!p.time){
          for(const sign of [-1,1]){
            const b=i%3?-1:1;
            const xx=(dx*.5-.42)*sign,zz=(dz*.5-.42)*b;
            if(min(dx,dz)>1.35&&(!p.time||active||crash>0)){
              post(xx,1.32,zz,.071,.471,'965134');
              bush(xx,1.72,zz,.358,.532,.359,i%2?'449d47':'58ad5a');
              bush(xx+.136,1.81,zz,.29,.335,.26,'87c842');
            }
          }
        }
      }
    });
  }
  function draw(){
    const t=p.time,level=t?cy:6.53;
    const top=tower.at(-1),focus=[top.x,level+1.646,top.z];
    w.options.horizon=tint('ffe7b6','ff977c',ramp(level/32));
    w.options.sky=tint('51b9f0','5f62a4',ramp(level/31));
    w.begin(t?[top.x+11,level+10.12,top.z+12.9]:[11.6,13.6,13.3],focus,t?46:41,0,focus);
    for(const q of t?tower:sample)floor(q);
    for(const q of shards)floor(q,true);
    if(slide){
      const q=t?slide:{x:.68,z:-.39,y:9.51,i:7,dx:4.71,dz:4.71};
      floor(q,false,true);
      if(rest<=0){
        for(const a of [-1,1])for(const b of [-1,1])
          bar([q.x+a*q.dx*.43,q.y+1.14,q.z+b*q.dz*.43],[q.x,q.y+3.32,q.z],.038,'313753');
        post(q.x,q.y+3.48,q.z,.251,.47,'ff9f22');post(q.x,q.y+6.18,q.z,.044,5.21,'263358');
      }
    }
    w.balloon(-17,9+level*.37,-4,1.71,'cb4045');
    w.finish();
    p.stats(total+(p.free?'':' / '+goal),combo,Math.round(top.dx*top.dz/36*100)+'%');
    if(!t||!slide)return;
    const offset=slide[axis]-top[axis],accurate=abs(offset)<(p.hard?.192:.304);
    p.box(276,439,408,84,'#0d2439e5',19);
    p.line('#587278',8,302,467,658,467);
    p.box(480-top['d'+axis]*20,459,top['d'+axis]*40,16,'#64bb95',6);
    p.box(474,455,12,24,'#ffe869',5);
    p.dot(480+offset*23,467,9,accurate?'#ffe869':'#ffffff');
    w.gauge(307,493,346,energy,'#62e6ed');
    p.box(799,19,136,47,'#172336d9',13);
    p.text(tr('落下 ','Drop ')+Math.max(0,Math.ceil(timeout))+'s',867,43,20);
  }
  return {draw,update};
});
})();
