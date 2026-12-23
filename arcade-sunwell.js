/* Sunwell. Each ray advances by one cell and reflects on either diagonal.
   Repeating a directed edge ends a loop; all hit-testing uses the live camera. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,ramp,mix,tone}=Arcade3D;
Arcade.add('sunwell',p=>{
  const w=kit(p,{sky:'4289c2',horizon:'ffedc4',light:'ffedc8',shade:'8da6bb',sun:[-.75,.92,-.41],
    range:71,radius:23,reflect:true,water:0,clouds:.35,glow:.4});
  const {tr,rnd,at,bar,box,ball,bevel,bush,stone,post,halo,glow,pebble}=w;
  const marble='ffedcb',ice='99edef',gold='e9a23e',slate='316171',laser='ffee69';
  const cell=1.85;
  const rooms=[
    {from:1,to:-1,mirrors:[[-2,1,0],[-2,-1,0],[2,1,1]],color:'23b9cd'},
    {from:2,to:0,mirrors:[[-2,2,0],[-2,-1,1],[1,-1,1],[1,1,1],[3,1,0],[3,0,1],[-3,-2,0],[0,0,1]],color:'23af96'},
    {from:1,to:1,mirrors:[[-3,1,0],[-3,-2,0],[0,-2,1],[0,2,0],[2,2,0],[2,-1,0],[3,-1,0],[3,1,1],[-1,0,1],[1,0,0]],color:'4a8fd2'}
  ];
  let room=0,turns=0,selection=0,change=0,mirrors,ray,solved,orbit=0,azimuth=0;
  function arch(x,y,z,r,h,col){
    for(const s of [-1,1]){
      const X=x+s*r;
      post(X,y+h*.5,z,.29,h,col);
      for(const [offset,radius] of [[0,.46],[.23,.39],[h-.29,.37],[h-.17,.46]])
        post(X,y+offset,z,radius,.144,col);
      box(X,y+h,z,.91,.25,.89,marble);
      post(X,y+h-.41,z,.31,.08,gold,4);
    }
    for(let i=0;i<16;i++){
      const a=pi*(i+.5)/16;
      box(x+r*cos(a),h+y+r*sin(a),z,i===7||i===8?.78:.68,r*.228,.66,
        tone(col,1-.05*(i%2)),0,0,a);
    }
    box(x,h+y+r+.52,z,r*2+.13,.43,.91,col);
    box(x,h+y+r+.26,z,r*2+.17,.14,1.01,'c88843');
  }
  function garden(){
    box(0,-.84,0,48,.6,48,'88e0dc',0,0,0,5);
    for(let i=-3;i<=3;i++){
      const x=i*4.1;
      arch(x,0,-7.74,2.05,4.35,marble);
      arch(x-.3,0,-14,2.05,6.12,'ffca9a');
      box(x,-.25,-8,4.09,1.34,3.74,marble,0,0,0,5);
      for(let j=0;j<4;j++)box(x,.64+j*.26,-9.77-j*.68,4.09,.31,.69,marble);
      post(x+1.87,1.71,-8.9,.43,2.84,'e4854a',0,'drum');
      bush(x+1.87,4.96,-8.9,.75,3.11,.73,'338473',.16,0,0,3);
      w.cloud(x*2,8+rnd()*5,-24,rnd()*7+2.4);
      stone(x*3,0,-28,8,6+rnd()*8,10,'aab3da',rnd());
    }
    for(const s of [-1,1]){
      at(s*10,0,-.84,pi*.5,0,0,()=>{
        for(let i=-2;i<=2;i++)arch(i*4.1,0,0,2.05,3.83,'ffe1bf');
        box(0,.11,0,24,.44,1.56,'e7bb87',0,0,0,5);
        for(let j=-1;j<=1;j++){
          const x=j*4.1;
          w.post(x,.86,-s*1.4,.52,1.31,'c56c46',0,'drum');
          for(let k=0;k<9;k++)
            stone(x+.39*cos(k*2.4),1.84,-s*1.4+.39*sin(k*2.4),.26,1.07,.32,k%2?'56ae67':'217759',k*2.4,.66,0,3);
        }
      });
      box(0,-.05,5.55*s,18,.46,.9,marble,0,0,0,5);
      box(8.46*s,-.1,0,.78,.53,11.54,marble,0,0,0,5);
      for(let j=-5;j<=5;j++)box(j*1.59,.21,s*5.5,.61,.028,.28,'2193a6',.48);
      for(let j=-1;j<=1;j++){
        box(0,-.23,6.3*s+j*.303,18,.71,.31,'f3d8a9');
      }
      box(s*6.34,5.58,-2, .31,.31,15.2,'87442b');
      box(s*9.81,5.58,-2, .31,.31,15.2,'87442b');
      for(let j=0;j<9;j++)box(s*8.09,5.8,-9+j*1.81,4.45,.22,.29,'a16944');
      for(const z of [-7.9,5.04]){
        box(s*6.34,5.47,z,3.4,.42,.33,'a16944');
        bar([s*6.34,5.14,z],[s*9.9,4.1,z],.14,'87442b');
      }
    }
  }
  w.fixed(garden);
  function trace(){
    const level=rooms[room];
    let x=-4,z=level.from,dx=1,dz=0;
    ray=[{x,z}];solved=false;
    const seen=new Set();
    while(true){
      x+=dx;z+=dz;
      if(Math.abs(x)>=4||Math.abs(z)>=3){
        solved=x===4&&z===level.to;
        ray.push({x,z:limit(z,-2.84,2.84)});break;
      }
      const m=mirrors.find(b=>b.x===x&&b.z===z);
      if(!m)continue;
      ray.push({x,z});
      const key=[x,z,dx,dz].join();
      if(seen.has(key))break;
      seen.add(key);
      const flip=m.dir?-1:1;
      [dx,dz]=[dz*flip,dx*flip];
    }
  }
  function load(){
    selection=0;
    mirrors=rooms[room].mirrors.map(([x,z,dir])=>({x,z,dir,a:dir?pi/4:-pi/4}));
    trace();
  }
  load();
  function platform(x,z,color){
    post(x,.03,z,.69,.23,slate);
    post(x,.18,z,.61,.094,gold,4);
    post(x,.325,z,.49,.25,marble,0,'drum');
    post(x,.454,z,.55,.083,color);
    post(x,.68,z,.097,.75,slate);
    w.circle(x,.064,z,.79,ice);
  }
  function draw(){
    const intro=p.time===0,level=rooms[room],t=p.time;
    const eye=intro?[5.4,4.81,9.98]:[sin(azimuth)*10.9,13.82,cos(azimuth)*10.9];
    w.begin(eye,intro?[.17,1.85,-.7]:[0,.62,0],intro?51:45,0,[0,1,0]);
    w.water(0,0,0,40,35,level.color);
    const startZ=level.from*cell,endZ=level.to*cell;
    platform(-4*cell,startZ,gold);platform(4*cell,endZ,'6affeb');
    ball(-4*cell,1.204,startZ,.42,.42,.42,'fff7c4',0,0,0,1);
    glow(-4*cell,1.2,startZ,1.76,gold,1.5);
    for(let j=0;j<3;j++)halo(-4*cell,1.21,startZ,.52+j*.105,.52+j*.105,.52+j*.105,gold,pi/2+j*.55,.33*j,t,4);
    w.shard(cell*4,1.27,endZ,.83,solved?'ffe057':'89ffff');
    for(const [i,m] of mirrors.entries()){
      const X=m.x*cell,Z=m.z*cell;
      platform(X,Z,m.dir?gold:'ee9a59');
      at(X,1.18,Z,m.a,0,0,()=>{
        bevel(0,0,0,1.53,.99,.134,slate);
        for(const sign of [-1,1]){
          box(0,0,sign*.082,1.38,.87,.032,'72c5f6',0,0,0,4);
          box(sign*.71,0,0,.075,1.04,.27,gold,0,0,0,4);
          box(0,.512*sign,0,1.59,.107,.216,'fa9f29',0,0,0,4);
          box(0,.58*sign,0,1.43,.03,.084,'fffbad',0,0,0,1);
          for(const k of [-1,1])box(k*.23,0,sign*.105,.13,.81,.032,'dbf6ff',0,0,.43);
        }
      });
      if(!intro&&i===selection){
        w.circle(X,.12,Z,.82,'fff6a6',.48+.38*sin(t*4));
        const q=w.project(X,1.98,Z);
        p.poly('#142944bb',q.x-16,q.y-20,q.x+16,q.y-20,q.x,q.y+6);
        p.poly('#fff378',q.x-12,q.y-18,q.x+12,q.y-18,q.x,q.y+2);
      }
    }
    const shade=solved?'89ffd9':laser;
    for(let i=1;i<ray.length;i++){
      const a=ray[i-1],b=ray[i];
      const P=[a.x*cell,1.18,a.z*cell],Q=[b.x*cell,1.18,b.z*cell];
      bar(P,Q,.071,shade,1);
      const len=Math.hypot(P[0]-Q[0],P[2]-Q[2]);
      for(let j=0;j<len;j+=.46)glow(mix(P[0],Q[0],j/len),1.18,mix(P[2],Q[2],j/len),.51,shade,.45);
      const f=t*1.12%1;
      glow(mix(P[0],Q[0],f),1.18,mix(P[2],Q[2],f),.48,shade,1.32);
      glow(...Q,.64,shade,1.43);
      if(i===ray.length-1&&!solved)ball(...Q,.12,.12,.12,shade,0,0,0,1);
    }
    for(let j=0;j<42;j++){
      const k=j*2.42;
      glow(7.8*sin(k)+sin(k+t*.64),.49+(t*.33+j*.6)%3.7,5*cos(k),.098,'ffdd7d',.7);
    }
    w.finish();
    p.stats((room+1)+' / 3',p.hard?turns+' / 14':turns,w.clock(p.time));
  }
  function choose(dx,dz) {
    const here=mirrors[selection];
    let best=Infinity,next=selection;
    for(let i=0;i<mirrors.length;i++){
      const m=mirrors[i],x=m.x-here.x,z=m.z-here.z;
      const dot=dx*x+dz*z,side=Math.abs(x*dz-z*dx);
      if(dot<=0)continue;
      const score=dot+side*1.6+side/(dot+.01);
      if(score<best){best=score;next=i;}
    }
    // Wrap at the edge so every mirror is reachable even on a sparse board.
    if(next===selection)next=(selection+(dx+dz>0?1:mirrors.length-1))%mirrors.length;
    selection=next;p.tone(370,.05);
  }
  function update(dt){
    w.update(dt);
    for(const m of mirrors)m.a=mix(m.a,m.dir?pi/4:-pi/4,dt*17);
    azimuth=mix(azimuth,orbit*.41,dt*9);
    if(change>0){
      change-=dt;
      if(change<=0){
        if(room===2)p.done(true,tr('三庭点亮 · ','All lit · ')+turns+tr(' 次转动',' turns'));
        else if(p.hard&&turns>=14)p.done(false,tr('已用完 14 次转动','No turns left'));
        else {room++;load();}
      }
      return;
    }
    if(p.pressed('V'))orbit=orbit===1?-1:orbit+1;
    const dx=p.step('L','R'),dz=p.step('U','D');
    if(dx||dz)choose(dx,dz);
    let rotate=p.pressed('X');
    if(p.tap){
      let best=53;
      for(const [i,m] of mirrors.entries()){
        const q=w.project(m.x*cell,1.11,m.z*cell);
        const d=Math.hypot(q.x-p.tap.x,q.y-p.tap.y);
        if(d<best){best=d;selection=i;rotate=true;}
      }
    }
    if(rotate){
      const m=mirrors[selection];
      m.dir=1-m.dir;turns++;trace();p.tone(430+room*70,.125);
      if(solved){
        change=1.02;w.spark(4*cell,1,rooms[room].to*cell,'8affdf',38,3.5);
        p.say(tr('水晶点亮','Crystal lit'),.88);p.tone(1046,.48);
      }else if(p.hard&&turns>=14)p.done(false,tr('已用完 14 次转动','No turns left'));
    }
  }
  return {draw,update};
});
})();
