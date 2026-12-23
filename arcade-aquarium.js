/* A planted tank with voiced arrivals, hand-shaped fins, hungry fish and water care. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,turn,ramp,tone,tint}=Arcade3D;
const {abs,hypot,exp,pow}=Math;
Arcade.add('aquarium',p=>{
  const w=kit(p,{underwater:true,sky:'72ffdc',horizon:'073660',light:'befff6',shade:'9198ab',
    sun:[.27,.91,.29],range:29,radius:9,grade:[.35,.61,1.17,.24]});
  const {at,tr,rnd,box,bar,ball,bush,pebble,glow,stone,mesh}=w;
  const fish=[],food=[],bubbles=[],palettes=[
    ['ff8629','ffeac9','cf4a18'],['60dee4','195091','22879d'],['ffe14f','23304c','ff8025'],
    ['ff5c52','fff5ed','b32933'],['f4edc8','232e57','efbb65'],['7b86ea','ffaeb4','5453af']];
  const total=p.hard?13:10;
  let clarity=100,cool=0,filter=0,meals=0,hover={x:480,y:270},focused=0;
  function spawn(x,y,z,id,adult=false) {
    const a=(id%2?pi:0)+.12*id;
    fish.push({x,y,z,vx:cos(a),vz:sin(a),vy:0,a:-a,lean:.03,scale:adult?1:.44,salt:id*9.131,id,
      age:adult?6:0,eaten:0,rest:adult?0:3.2,flap:id});
  }
  spawn(-2.37,3.13,.5,0,true);spawn(2.067,4.13,-.21,1,true);spawn(.81,1.78,.71,2,true);
  const examples=[[-3.89,2.33,.28,4],[3.61,2.51,.36,3],[-.66,4.81,.21,5],[3.93,4.64,-.93,0]];
  const tail=(u,v)=>[-u*(.695-.24*sin(v*pi)),(v-.5)*(.24+u*.84),.15*sin(pi*u)*cos(pi*v)];
  w.shape('veil',10,8,tail);
  w.shape('fin',10,6,(u,v)=>[-u*.74-.34*v,.45*sin(pi*u)*v+.19*v*(1-u),.078*sin(v*pi)]);
  w.shape('leaf',3,8,(u,v)=>[(u-.5)*(.13+.89*sin(pi*v)),v,.21*sin(v*pi)+.19*v+.21*abs(u-.5)]);
  w.shape('scale',16,8,(u,v)=>{
    const a=tau*u,x=1.45*v-.8,r=pow(Math.max(.0001,sin(v*pi)),.58)*(.59+.67*v);
    return [x,r*.49*cos(a),r*.312*sin(a)];
  });
  function gravel(x,z){return .18+.05*sin(x*1.4)+.08*cos(z*1.12)+.0055*x*x+.21*ramp(-z-1.3);}
  w.patch(52,36,(u,v)=>{const x=u*20-10,z=v*12-8;return [x,gravel(x,z),z];},'ded698',7);
  w.fixed(()=>{
    box(0,2.8,-7.39,35,18,.34,'064365',0,0,0,7);
    for(let j=0;j<27;j++){
      const x=(rnd()-.5)*15,z=-4.56+rnd()*2.36,h=1+rnd()*2.31;
      stone(x,.014,z,1.7,h,1.31,j%2?'1f5a69':'1b3d58',j,.23,.31,7);
      bush(x,h*.62,z,.891,.391,.828,'366952');
    }
    for(let j=0;j<559;j++){
      const x=rnd()*16-8,z=rnd()*8-4.85,r=.033+rnd()*.128;
      pebble(x,gravel(x,z)+.016,z,r,r*.59,r*.912,['678587','abc895','dba375','628575','427582'][j%5],j);
    }
    function stem(x,y,z,a,s){
      const c=['38a653','74ca47','27b789','2e9864','8fcd44'][Math.floor(rnd()*5)];
      at(x,y,z,a,0,(rnd()-.5)*.32,()=>{
        for(let j=0;j<7;j++){
          const h=.51+j*.11;
          mesh('leaf',0,0,0,.09+rnd()*.27,h,.55,tone(c,.78+j*.066),j*2.45,0,(j%2?.81:-.81)*(1-j*.128),3);
        }
      },s);
    }
    for(let j=0;j<74;j++){
      const x=rnd()*14-7,z=rnd()*2.12-4.91;
      stem(x,.21,z,j,1.4+rnd()*3.41);
    }
    for(const s of [-1,1]){
      for(let i=0;i<32;i++){
        const x=s*(3.72+2.77*rnd()),z=-2.91+rnd()*5.03;
        stem(x,.092,z,rnd()*tau,.32+rnd()*(abs(x)-3.32));
      }
      function root(a,b,r){
        bar(a,b,r,'774434',8,'column');
        pebble(...b,r*.91,r*.88,r*.92,'763e2d');
      }
      const z=s<0?-.79:-2;
      root([6.51*s,.31,z],[3.68*s,1.62,z],.36);
      root([3.68*s,1.62,z],[2.22*s,1.34,z-.92],.246);
      root([2.22*s,1.34,z-.92],[1.2*s,.52,z-.52],.155);
      root([4.34*s,1.33,z],[3.83*s,2.28,z-.83],.168);
      root([3.83*s,2.28,z-.83],[2.66*s,2.93,z-1.16],.091);
      for(let j=0;j<6;j++)stem(s*(3.81+rnd()*.66),1.46,z,j,.61+rnd()*.76);
      for(let i=0;i<34;i++){
        const x=s*(1.34+rnd()*5.9),z=.89+rnd()*1.02;
        stem(x,gravel(x,z),z,i,.16+rnd()*.42);
      }
    }
    for(let j=0;j<34;j++){
      const x=-6+rnd()*12,z=-2.2+rnd()*3.83;
      pebble(x,6.12,z,.23+rnd()*.38,.054,.25,'449c40',rnd(),.12);
    }
    for(let j=0;j<68;j++)bubbles.push([j%2?-4.21:3.62,rnd()*6.4,-1.47+rnd(),.018+rnd()*.076]);
  });
  function animal(f,chosen,t){
    const [body,accent,trim]=palettes[f.id%palettes.length],striped=f.id%3;
    const k=f.flap,s=f.scale*(striped===2?.91:1),sway=sin(k)*.38;
    at(f.x,f.y,f.z,f.a,0,f.lean,()=>{
      mesh('scale',0,0,0,1,striped===2?1.12:.96,1,body,0,0,0,4);
      ball(.126,-.096,0,.513,.329,.288,tint(accent,body,.38));
      ball(.396,.019,0,.31,.324,.279,body);
      for(const sign of [-1,1]){
        const y=sign*.27;
        ball(.438,.098,y,.111,.117,.061,'ffe49a');
        ball(.461,.112,y*1.156,.081,.089,.048,'0d203c');
        pebble(.486,.141,y*1.28,.034,.035,.019,'fffaff',0,0,0,1);
        pebble(.31,-.104,y*1.11,.102,.036,.022,tint(body,'ff8562',.52));
        pebble(-.174,-.105,y*1.17,.312,.143,.062,trim,.42*sign*sin(k*.53),0,.35);
        for(let i=0;i<3;i++){
          const x=.184-i*.286,dy=i===0?.03:i===1?.049:.016;
          const r=.309-i*.036;
          if(striped===0)pebble(x,.19+i*.019,sign*(r-.019),.105,.095,.036,'ffe4a8',0,0,-.225);
          else pebble(x,dy,sign*r,.083,.338-i*.064,.048,accent,0,0,.204);
        }
      }
      pebble(.689,-.008,0,.047,.033+.026*sin(k*.53),.087,trim);
      mesh('fin',.19,.33,0,.89,striped===2?1.34:.66,.54,trim,0,0,.21,11);
      mesh('fin',.12,-.307,0,.73,.66,.6,trim,pi,0,pi,11);
      at(-.547,0,0,sway,0,0,()=>{
        mesh('veil',0,0,0,1,1,1,trim,0,0,0,11);
        for(let i=0;i<7;i++){
          const v=i/6;
          bar(tail(0,v),tail(.98,v),.012,i%2?accent:body);
        }
      });
    },s);
    if(chosen){
      w.halo(f.x,f.y,f.z,.841*s,.841*s,.74,'ffce57',0,0,0,1);
      for(let i=0;i<3;i++)ball(f.x+(i-1)*.181,f.y+.929*s,f.z,.065,.066,.066,i<f.eaten?'ffee7a':'658981',0,0,0,1);
    }
  }
  const sep=(q,h)=>hypot(q.x-h.x,q.y-h.y,q.z-h.z);
  function update(dt){
    w.update(dt);cool-=dt;filter-=dt;
    if(p.target||p.tap)hover={...(p.target||p.tap)};
    hover.x=limit(hover.x+dt*p.axis('L','R')*355,34,926);
    hover.y=limit(hover.y+dt*p.axis('U','D')*331,61,478);
    if(p.pressed('V')&&filter<=0){
      filter=11;p.tone(288,.42);clarity=Math.min(100,clarity+36);
      for(const q of food)q.dead=true;
      p.say(tr('水质恢复 · 清除残饵','Filter on · leftovers cleared'),.98);
    }
    if((p.key('X')||p.target||p.tap)&&cool<=0&&food.length<9){
      const [x,y]=w.onPlane(hover,2,0);
      food.push({x:limit(x,-4.68,4.68),y:limit(y,.93,5.6),z:sin(p.time)*.18,t:0});
      cool=.53;p.tone(642,.064);
    }
    clarity=Math.max(0,clarity-dt*(p.hard&&!p.free?.66:.28));
    if(filter>9.1)clarity=Math.min(100,clarity+dt*16);
    for(const q of food){
      q.y=Math.max(.67,q.y-dt*.26);q.t+=dt;
      if(q.t>4.92){q.dead=true;clarity=Math.max(0,clarity-(p.hard&&!p.free?14:7));}
    }
    const t=p.time;
    for(const f of fish){
      f.age+=dt;f.rest-=dt;f.scale=mix(f.scale,.84+.056*f.eaten,.007);
      let nearest=null,d=(p.hard&&!p.free?3.42:5.1)*(clarity<33?.61:1);
      if(f.rest<=0)for(const q of food)if(!q.dead&&sep(q,f)<d){d=sep(q,f);nearest=q;}
      if(nearest&&d<.54*f.scale+.22){
        nearest.dead=true;meals++;f.eaten++;f.rest=f.id===focused?1.46:2.87;
        clarity=Math.max(0,clarity-(p.hard&&!p.free?2.24:1.14));
        f.scale+=.11;p.tone([392,493.88,587.33,784][f.eaten],.193);
        w.spark(f.x,f.y,f.z,'ffcb5b',5,.76,-.56,.035);
        if(f.eaten===3){
          f.eaten=0;f.rest=4.2;clarity=Math.min(100,clarity+2);
          if(fish.length<26){
            spawn(f.x,f.y,f.z-.34,fish.length);
            w.spark(f.x,f.y,f.z,'a6ffff',16,1,-.66,.043);
          }
        }
        nearest=null;
      }
      const a=f.salt+t*.39;
      let dx=sin(a)*4.19-f.x,dy=2.84+sin(a*.97+1.9)*1.78-f.y,dz=sin(a*1.62)*1.26-f.z;
      if(nearest){dx=nearest.x-f.x;dy=nearest.y-f.y;dz=nearest.z-f.z;}
      const l=hypot(dx,dy,dz)||1,v=nearest?2.83:1.12;
      dx*=v/l;dy*=v/l;dz*=v/l;
      for(const g of fish)if(g!==f){
        const gap=sep(f,g),r=.72*(g.scale+f.scale);
        if(gap<r){
          const k=(nearest?1.33:2.52)*(r-gap)/(gap+.07);
          dx+=k*(f.x-g.x);dy+=k*(f.y-g.y);dz+=k*(f.z-g.z);
        }else if(!nearest&&gap<3.6){dx+=g.vx*.075;dy+=g.vy*.04;dz+=g.vz*.031;}
      }
      const blend=nearest?.13:.048;
      f.vx=mix(f.vx,dx,blend);f.vy=mix(f.vy,dy,blend);f.vz=mix(f.vz,dz,blend);
      f.x=limit(f.x+f.vx*dt,-4.9,4.9);f.y=limit(f.y+f.vy*dt,.83,5.43);f.z=limit(f.z+f.vz*dt,-1.41,1.41);
      if(hypot(f.vx,f.vz)>.18)f.a=turn(f.a,Math.atan2(-f.vz,f.vx),.093);
      f.lean=mix(f.lean,limit(.34*f.vy,-.65,.65),.138);
      f.flap+=dt*(3.6+hypot(f.vx,f.vy,f.vz)*2.06);
    }
    for(let i=food.length-1;i>=0;i--)if(food[i].dead)food.splice(i,1);
    if(fish[focused].rest>0)focused=fish.reduce((j,f,i)=>f.rest<=0&&(fish[j].rest>0||f.eaten>fish[j].eaten)?i:j,0);
    if(!p.free&&fish.length>=total)p.done(true,fish.length+tr(' 尾  ·  ',' fish  ·  ')+w.clock(t));
    if(p.hard&&!p.free&&(clarity<=0||t>=80))p.done(false,fish.length+' / '+total+'  ·  '+Math.ceil(clarity)+'%');
  }
  function draw(){
    const t=p.time,lit=.5-.5*cos(t*.19);
    w.options.light=tint('ccfff2','8ca8ff',lit*.77);
    w.options.horizon=tint('093c5e','515245',(1-clarity*.01)*.96);
    w.options.range=21+clarity*.12;
    w.begin([.15*sin(t*.28),3.09,10.81],[0,3.04,-.16],35);
    w.pointLight(-2.36,5.86,1.51,5.26,'ffd69c',1.16);
    w.pointLight(2.53,5.16,.35,4.13,'5ff8eb',1.64);
    w.pointLight(0,1,1.63,3,'62dcf6',.84);
    for(const f of fish)animal(f,f.id===focused&&t>0&&f.rest<=0,t);
    if(!t)for(const [x,y,z,id] of examples)animal({x,y,z,id,a:id%2?-3.18:.04,lean:.16,scale:.63,flap:id},false,t);
    for(const q of food){
      ball(q.x,q.y,q.z,.095,.099,.1,'ff9951',0,0,0,1);glow(q.x,q.y,q.z,.361,'ffad35',.87);
    }
    for(const [x,y,z,r] of bubbles){
      const k=(y+t*(.65+r*4.6))%6.08,xx=x+.13*sin(k*4+x)+.23*sin(y*31);
      w.halo(xx,k,z,r,r,r,'98faff',0,0,0,1);
      pebble(xx-r*.42,k+r*.52,z+.02,r*.27,r*.19,r*.19,'e5ffff',0,0,0,1);
    }
    for(let i=0;i<86;i++){
      const x=6.23*sin(i*6.67)+.46*sin(t*.37+i),y=(i*1.981+t*.084)%6.31,z=sin(i*1.63)*2;
      glow(x,y,z,.02+.04*(i%3),'fffedc',.31+.22*sin(t*2.1+i));
    }
    w.finish();
    const c=p.c;
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<15;i++){
      const x=(i*73.82+54*sin(t*.35+i*1.83))%1113,r=6+i%5*13;
      p.poly(p.shade(0,448,'#b1fff11e','#8ce7ff00'),x,0,x+r,0,x+r-172,460,x-222,460);
    }
    c.restore();
    p.stats(fish.length+' / '+(p.free?26:total),Math.ceil(clarity)+'%',meals);
    if(!t)return;
    p.ring(hover.x,hover.y,14,'#fffbd7d7',2);
    p.dot(hover.x,hover.y,3.2,'#fff5c3');
    p.box(17,16,215,56,'#082b41cd',14);
    w.gauge(30,52,190,1-filter/11,'#66efe8',filter>0?tr('过滤冷却 ','Filter ')+Math.ceil(filter)+'s':tr('过滤就绪','Filter ready'));
    p.box(822,16,121,49,'#082b41cd',12);
    p.text(w.clock(p.hard&&!p.free?80-t:t),882,42,22);
    if(clarity<34){p.box(311,471,338,46,'#132434dd',14);p.text(tr('按 V 过滤浑水','Press V to clean the tank'),480,494,21,'#ffd578');}
  }
  return {draw,update};
});
})();
