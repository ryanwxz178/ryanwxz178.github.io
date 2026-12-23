/* Skyport Rally. The next gate is tested at the instant the wings cross its plane. */
(() => {
'use strict';
const {sin,cos,pi,tau,limit,mix,ramp,kit}=Arcade3D;
Arcade.add('skyport',p=>{
  const w=kit(p,{sky:'1169c8',horizon:'a6e0fb',light:'fff3d0',shade:'94add2',sun:[.64,.74,.37],glow:.5,clouds:.68,range:159,radius:36});
  const {at,box,bar,post,stone,bush,ball,pebble,bevel,ring,halo,glow,rnd,tr}=w;
  const red='e13732',orange='ffac21',cream='fff1c9',metal='344263',blue='287c9e';
  const goal=p.hard?15:12, gates=[], radius=p.hard?2.48:3.35;
  for(let i=0;i<16;i++){
    const x=i?(p.hard?8:6.7)*sin(i*1.27)+2.3*sin(i*.55):0;
    const y=12+(p.hard?5.8:4.5)*sin(i*1.92);
    gates.push({x,y,d:27+i*30,hit:false});
  }
  const length=gates.at(-1).d;
  let x=0,y=12,d=0,vx=0,vy=0,speed=14,score=0,index=0,streak=0,flash=0;
  const turbines=[],streamers=[],trails=[[],[]];
  function island(cx,h,z,r,kind){
    w.fixed(()=>at(cx,h,z,0,0,0,()=>{
      w.mesh('column',0,-r*.48,0,r,r*.9,r,'866956',0,pi,0,7);
      w.post(0,-.12,0,r*1.02,.38,'9bc750',6,'column');
      for(let i=0;i<15;i++){
        const a=i/15*tau,t=(.12+rnd()*.19)*r;
        stone(cos(a)*r*.77,-t*1.74,sin(a)*r*.77,t*1.35,t*(1.7+rnd()),t*1.38,['a07a5e','bd9973','81625b','887365'][i%4],a,.2,0,7);
        bush(cos(a)*r*.79,-.25,sin(a)*r*.79,t*1.06,.32+t*.16,t*1.05,i%2?'82bc4e':'abc947',a,0,0,6);
        if(i%2===0)w.tree(cos(a)*r*.63,0,sin(a)*r*.63,rnd()*2.5+1.4,i%3?'388568':'3c9875');
      }
      if(kind===0){
        for(let j=0;j<6;j++)w.post(0,.7+j*1.26,0,1.42-j*.072,1.3,j%2?'dd5340':'ffefd7',0,'drum');
        w.post(0,7.61,0,1.73,.24,metal);
        w.post(0,8.3,0,.95,1.34,'ffda75',9);
        w.cone(0,9.41,0,1.65,1.18,1.65,red);
        for(let j=0;j<6;j++)w.post(cos(j*pi/3),8.29,sin(j*pi/3),.083,1.53,metal);
        w.cottage(-2.2,.1,1.8,.3,1.15,'c83d37');
      } else if(kind===1){
        w.post(0,3.06,0,1.7,6,'fff2cf',0,'column');
        w.cone(0,6.88,0,1.83,1.82,1.83,'4382ab');
        for(let j=0;j<3;j++)box(0,1+j*1.64,1.6-.13*j,.45,.86,.3,metal);
        turbines.push([cx,h+5.45,z+1.82]);
        w.cottage(2.7,0,1.3,-.4,1.13);
      } else if(kind===2){
        for(const j of [-1,1])w.cottage(j*1.78,.08,0,-j*.54,1.12,j<0?'418aa1':'d35c37');
      }
      if(kind%2===0){
        const v=cx>0?-1:1;
        for(let k=0;k<5;k++)box(v*r*(1.015+.018*k),-12,r*.17+k*.44,.28,24,.56,k%2?'83e2ee':'bcf7ee',0,0,0,1);
        streamers.push([cx+v*r*1.047,h,z+r*.17,v]);
      }
    }),[cx,h-5,z,r+13]);
  }
  island(-14,8,-14,6.4,1);island(17,7,-20,7.4,0);
  for(let j=0;j<16;j++){
    for(const sign of [-1,1])island(sign*(21+12*rnd()),3+rnd()*9,-43-j*33+sign*6,5.5+5*rnd(),(j+(sign>0?1:0))%4);
  }
  for(let i=0;i<7;i++){
    w.fixed(()=>{
      for(let j=0;j<26;j++){
        const z=-i*90-90*rnd(),cx=(rnd()-.5)*210;
        if(Math.abs(cx)>22||rnd()<.42)w.cloud(cx,Math.abs(cx)>32?rnd()*36-10:-10-rnd()*4,z,6+rnd()*18);
      }
      for(const side of [-1,1])w.balloon((29+rnd()*20)*side,16+rnd()*18,-i*90-25*rnd(),2+rnd()*2,i%2?blue:red);
    },[0,8,-i*90-45,89]);
  }
  w.fixed(()=>{
    w.balloon(-11,22,-23,2.24,'ff7440');w.balloon(9.7,19,-37,1.85,'259f9c');
    w.water(0,-24,-243,470,730,'46c9d2');
  });
  function plane(t) {
    // Nose, cowl, tail boom and a layered pair of wings.
    ball(0,0,-.27,.51,.52,1.51,red);
    w.column(0,.015,1,.4,2.15,.4,red,0,pi*.5);
    w.wheel(0,0,-1.46,.476,.38,.476,cream,0,pi*.5);
    w.wheel(0,0,-1.64,.41,.16,.41,metal,0,pi*.5,0,4);
    ball(0,0,-1.86,.23,.21,.31,orange);
    for(let j=0;j<3;j++){
      const a=t*41+j*tau/3;
      pebble(cos(a)*.66,sin(a)*.66,-1.78,.64,.078,.033,metal,0,0,a);
      pebble(cos(a)*1.22,sin(a)*1.22,-1.78,.12,.077,.035,cream,0,0,a);
    }
    for(const side of [-1,1]){
      for(const level of [0,1]){
        const yy=level?.96:-.25,rz=side*.044,zz=level?-.51:-.32;
        bevel(side*1.71,yy,zz,3.64,.15,1.03,red,0,-.047,rz);
        bevel(side*1.72,yy+.034,zz-.44,3.5,.116,.14,orange,0,0,rz);
        for(let j=0;j<2;j++)box(side*(2.76+j*.34),yy+.083,zz,.18,.15,1.031,cream,0,-.047,rz);
        bar([side*2.46,-.18,zz-.32],[side*2.46,.99,zz+.25],.044,metal);
        bar([side*2.46,-.18,zz+.32],[side*2.46,.99,zz-.25],.044,metal);
        bar([side*.48,-.19,-.67],[side*2.45,.98,-.69],.013,cream);
      }
      bar([side*.27,.34,-.91],[side*.76,.9,-.71],.05,metal);
      bar([side*.28,-.16,-.96],[side*.62,-.79,-.67],.067,metal);
      bar([side*.28,-.19,.18],[side*.62,-.79,-.67],.06,metal);
      w.wheel(side*.61,-.82,-.7,.25,.17,.25,'1d2333',0,0,pi*.5);
      w.wheel(side*.61,-.82,-.7,.134,.2,.134,cream,0,0,pi*.5);
      pebble(side*.65,.15,1.75,.81,.069,.43,red,side*.23);
      pebble(side*1.14,.16,1.89,.108,.073,.29,cream,side*.23);
      ball(side*3.48,1.047,-.74,.071,.066,.092,side===1?'88ffee':'ff805a',0,0,0,1);
    }
    pebble(0,.4,1.86,.085,.66,.42,red,0,.24);
    pebble(0,.72,1.96,.091,.083,.39,cream,0,.24);
    ball(0,.35,.47,.38,.22,.47,metal);
    ball(0,.63,.47,.279,.316,.278,'87432a');
    ball(0,.68,.391,.291,.126,.241,'321f28');
    for(const i of [-1,1])pebble(i*.26,.55,.51,.057,.153,.112,orange);
    for(let j=0;j<9;j++)box(.27+sin(t*8-j*.57)*j*.034,.41+j*.061,.68+j*.179,.17,.064,.22,j<2?'ff701d':'ffcd35',0,-.3);
    // Wingtip vortices are stored in world coordinates below.
  }
  function draw(){
    const preview=p.time===0,t=p.time,z=-d;
    const yaw=-vx*.033,pitch=vy*.031,bank=-vx*.063;
    const eye=preview?[-3.8,15.18,7.78]:[x*.87,y+2.45,z+7.3];
    const target=preview?[.08,11.35,-3.75]:[x+vx*.09,y+vy*.066,z-12.5];
    w.begin(eye,target,preview?51:55+speed*.22,preview?.06:bank*.14,[x,y,z-13]);
    for(const a of turbines)if(Math.abs(a[2]-z)<140){
      at(...a,0,0,t*1.33,()=>{
        for(let i=0;i<4;i++)at(0,0,0,0,0,i*pi/2,()=>{
          box(0,1.96,0,.14,4.3,.18,'846048');
          box(.29,2.73,.045,.62,2.68,.14,'fff1cf');
          box(.29,3.86,.054,.64,.24,.152,'e96c3c');
        });
        ball(0,0,.11,.39,.39,.32,'ad462d');
      });
    }
    for(const [u,v,o,f] of streamers)if(Math.abs(o-z)<95)
      for(let j=0;j<14;j++)pebble(u+f*.11,v-(j*3.87+t*7.6)%21,o+j%5*.44,.11,.65,.078,'ebfffc',0,0,0,1);
    for(let j=Math.max(0,index-1);j<Math.min(gates.length,index+6);j++){
      const g=gates[j], r=radius,a=t*.63+j;
      const col=g.hit?'91ffc2':j===index?'ffb214':'d49b41';
      at(g.x,g.y,-g.d,0,0,a,()=>{
        ring(0,0,0,r,r,r,col,0,0,0,1);
        halo(0,0,.12,r+.29,r+.29,r+.29,'fffaac',0,0,0,1);
        for(let k=0;k<8;k++)at(0,0,0,0,0,k*tau/8,()=>{
          box(0,r,.133,.58,.4,.32,k%2?'fdf8ec':'ed5f1c',0,0,0,1);
          if(j===index)glow(0,r,.18,.97,'ffba22',.72);
        });
      });
      if(j===index&&!preview){
        const aim=w.project(x,y,-g.d);
        if(aim.d>2){
          const inside=Math.hypot(x-g.x,y-g.y)<r;
          p.ring(aim.x,aim.y,10,'#1733537d',5);
          p.ring(aim.x,aim.y,9,inside?'#aaffab':'#fff',3);
          p.dot(aim.x,aim.y,2.6,'#fff');
          w.marker(g.x,g.y+r+.9,-g.d,'','#fff9cf',true);
        }
      }
    }
    for(const trail of trails)for(let j=1;j<trail.length;j++)
      bar(trail[j-1],trail[j],.019+j*.0016,'e4fdff',1);
    at(x,y,z,preview?-.14:yaw,preview?.08:pitch,preview?.32:bank,()=>plane(t),preview?1.07:.8);
    w.finish();
    if(!preview){
      w.gauge(28,39,174,d/length,'#ffcf52',tr('航程','COURSE'));
      if(streak>=2)p.text('× '+streak,909,41,26,'#fff3b0');
      if(flash>0){p.c.globalAlpha=flash*2.4;p.ring(480,291,145+(1-flash)*140,'#fff7d9',3);}
    }
    p.stats(score,index+' / 16',Math.round(speed*3.6)+' km/h');
  }
  function update(dt){
    w.update(dt);flash=Math.max(0,flash-dt);
    let dx=p.axis('L','R'),dy=p.axis('D','U');
    if(p.target){
      dx=limit((p.target.x-480-x*15)/97,-1,1);
      dy=limit((261-p.target.y-(y-12)*14)/92,-1,1);
    }
    vx=mix(vx,dx*10,dt*7);vy=mix(vy,dy*8.2,dt*7);
    x=limit(x+vx*dt,-13.5,13.5);y=limit(y+vy*dt,3.5,20.5);
    speed=mix(speed,p.key('X')?8:p.hard?18:14,dt*4);
    p.drive=speed/18;
    d+=dt*speed;
    for(let i=0;i<2;i++){
      const sign=i?1:-1;
      trails[i].push([x+sign*2.74,y+.8-vx*.15*sign,-d-.13+sign*vx*.09]);
      if(trails[i].length>16)trails[i].shift();
    }
    const g=gates[index];
    if(g&&d>=g.d){
      g.hit=Math.hypot(x-g.x,y-g.y)<=radius;
      if(g.hit){
        score++;streak++;flash=.32;
        p.tone(520+streak*32,.16);
        w.spark(x,y,-d,'ffde56',25,4,3,.085);
      }else{
        streak=0;p.tone(170,.22);p.say(tr('错过光环','Ring missed'),.7);
      }
      if(++index===gates.length)p.done(score>=goal,tr('穿环 ','Rings ')+score+' / 16 · '+w.clock(p.time));
    }
  }
  return {draw,update};
});
})();
