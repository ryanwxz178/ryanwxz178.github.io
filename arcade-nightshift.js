/* Neon Outpost. The drone defends a signal tower from autonomous scrap collectors. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,mix,limit,ramp,turn}=Arcade3D;
Arcade.add('nightshift',p=>{
  const w=kit(p,{horizon:'4e3071',sky:'080d28',light:'d395ed',shade:'596691',
    sun:[-.52,.58,-.31],range:96,radius:23,clouds:.27,stars:.19,glow:.22,water:-.035,reflect:true});
  const {tr,rnd,fx,at,bar,box,post,bevel,pebble,stone,ball,halo,ring,glow}=w;
  const ink='141832',steel='607298',bone='cedaf4',purple='834ea6',gold='ffca4b',pink='ff3a83',red='ff3b25',aqua='32f9ff';
  const maxWaves=p.hard?4:3,pilot={x:0,z:4.9,a:0},spiders=[],bolts=[],drops=[];
  let vx=0,vz=0,shield=12,wave=1,cleared=0,cool=0,waveAt=0,pulse=0,shot=0,impact=0,web=0;
  let nextSpawn=0,spawned=0,beam=null;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const radial=q=>Math.hypot(q.x,q.z);
  function city(x,z,h,a,b){
    const color=rnd()<.42?'52659f':'332e61',led=[pink,aqua,'f37b50','838bfc'][Math.floor(rnd()*4)];
    const y=h*.5-4;
    box(x,y,z,a,h,b,color);
    box(x,y+h*.5,z,a*.92,1.57,b*.76,ink);
    for(const s of [-1,1]){
      box(x+s*a*.412,y,z+b*.5,.084,h*.93,.14,led,0,0,0,1);
      for(let j=0;j<h/1.67;j++){
        if(rnd()>.18)box(x+s*a*.222,j*1.52-2.41,z+b*.502,a*.33,.316,.08,rnd()>.31?led:ink,0,0,0,1);
        if(rnd()>.33)box(x+s*a*.5,j*1.48-2.42,z,.092,.38,b*.73,led,0,0,0,1);
      }
    }
    post(x,h-2.32,z,.082,4,steel,0,'pole');
    ball(x,h-.28,z,.18,.18,.18,pink,0,0,0,1);
  }
  function crate(x,y,z,a,col){
    at(x,y,z,a,0,0,()=>{
      bevel(0,1.05,0,5.25,2.13,1.94,col);
      for(const s of [-1,1]){
        for(let j=-5;j<=5;j++)box(j*.423,1.08,s*.989,.095,1.91,.091,ink);
        box(0,2.06,s*.95,5.22,.098,.12,steel);
        box(0,.075,s*.96,5.22,.12,.14,ink);
      }
      box(.82,1.41,1.055,1.04,.263,.046,'e18d45',0,0,0,1);
    });
  }
  w.fixed(()=>{
    w.water(0,-.035,0,99,97,'161835');
    for(let j=0;j<11;j++){
      city(-35+j*6.79,-27-rnd()*16,11+rnd()*27,4+rnd()*3,4+rnd()*6);
      city(-43+j*9,-43-rnd()*19,20+rnd()*41,7+rnd()*6,5);
      for(const s of [-1,1])city(s*(27+rnd()*10),-25+j*6,13+rnd()*21,6,5.31);
    }
    for(const s of [-1,1]){
      for(let j=-3;j<=3;j++){
        const t=j*5.47;
        crate(t,0,s*17,s>0?.01:0,j%2?purple:'bd473d');
        crate(s*19,0,t,pi*.5,j%2?'207992':'ad4147');
        if(s<0&&j%2)crate(t,2.13,s*17,.057,'32769c');
        if(j%2===0){
          bar([s*16,0,t],[s*16,8,t],.19,ink);
          for(let i=-1;i<=1;i++)box(s*15.74,7.84,t+i*.59,.17,1.29,.47,i===0?pink:aqua,0,0,0,1);
        }
      }
      at(s*13,0,-21,-s*.34,0,0,()=>{
        for(const i of [-1,1])bar([i*2.37,0,0],[i*.54,12,0],.24,'a64145');
        box(0,12,0,19,.78,.92,'a64d48');
        bar([0,16,0],[-9,12,0],.086,ink);bar([0,16,0],[9,12,0],.086,ink);
        post(0,12.2,0,.37,8,ink);
        box(0,12.65,.5,19,.089,.072,pink,0,0,0,1);
        bar([-7.5,12,0],[-7.5,7,0],.062,ink);
      });
      for(let j=-6;j<=6;j++){
        const t=j*2.41;
        box(s*12.94,0,t,.086,.039,1.91,'6b83c6',0,0,0,1);
        box(t,0,s*11.6,1.94,.042,.079,'596aa0',0,0,0,1);
        box(s*7.1,-.005,t,.083,.042,1.13,steel);
      }
    }
    for(let j=0;j<64;j++){
      const a=j*tau/64;
      box(cos(a)*11.16,.003,sin(a)*11.16,.21,.066,.71,j%2?'9f536f':'ef4b68',-a,0,0,1);
      box(cos(a)*3.21,.032,sin(a)*3.21,.28,.04,.083,'32c8fa',-a,0,0,1);
    }
    post(0,.124,0,1.71,.27,ink);
    post(0,.284,0,1.52,.15,'2fccee',1);
    post(0,.578,0,1.29,.51,steel,4,'drum');
    for(let j=0;j<6;j++){
      const a=j*pi/3,x=cos(a),z=sin(a);
      box(x,1.46,z,.23,1.41,.21,ink,-a);
      box(x*1.12,1.55,z*1.12,.136,.9,.066,'92f8fe',-a,0,0,1);
    }
  });
  for(let j=0;j<140;j++)drops.push([rnd()*40-20,rnd()*16,rnd()*34-19]);
  function drone(x,y,z,a,t){
    at(x,y,z,a,.038,-.036*vx,()=>{
      bevel(0,0,0,1.075,.51,1.47,'bed3ea',0,0,0,4);
      bevel(0,.21,.033,.81,.4,.95,steel,0,0,0,4);
      bevel(0,.07,-.57,.83,.46,.53,ink);
      box(0,.093,-.852,.56,.088,.045,aqua,0,0,0,1);
      glow(0,.086,-.895,.41,aqua,.87);
      for(const side of [-1,1]){
        for(const d of [-1,1]){
          const cx=side*(d>0?.88:1.04),cz=.67*d;
          bar([0,.01,.24*d],[cx,.07,cz],.113,ink);
          w.loop(cx,.122,cz,.46,.46,.76,side>0?steel:bone,0,pi*.5,0,4);
          w.ring(cx,.046,cz,.458,.458,.42,aqua,0,pi*.5,0,1);
          post(cx,.091,cz,.091,.19,'293554');
          for(const j of [0,1])box(cx,.138,cz,.794,.028,.066,'536796',j*pi/2+t*32*side);
          glow(cx,.027,cz,.61,'09cdff',.5);
        }
        box(side*.498,-.149,-.702,.213,.266,1.043,ink);
        box(side*.498,-.149,-1.19,.16,.139,.15,aqua,0,0,0,1);
        if(shot>.092)glow(side*.498,-.149,-1.39,.52,aqua,1.4);
      }
      box(0,.42,.044,.242,.06,.614,'ff6e39',0,0,0,1);
    });
  }
  function spider(q,t){
    const boss=q.boss,color=q.ranged?gold:boss?pink:red,u=boss?1.72:.98;
    const a=Math.atan2(q.x,q.z),shell=q.hurt>0?'ffe7da':boss?'674777':'413751';
    at(q.x,.56*u,q.z,a,.04*sin(t*5),0,()=>{
      pebble(0,.062,.22,.683,.537,.865,shell,0,0,0,4);
      pebble(0,.561,.21,.225,.094,.38,color,0,0,0,1);
      glow(0,.611,.21,.93,color,.59);
      bevel(0,.056,-.48,.926,.58,.673,ink);
      w.ring(0,.18,.24,.627,.511,.72,color,0,pi*.51,0,1);
      for(const s of [-1,1]){
        ball(s*.222,.141,-.82,.089,.088,.071,color,0,0,0,1);
        glow(s*.222,.14,-.86,.41,color,.92);
        if(boss||q.ranged){
          box(s*.396,.525,-.24,.203,.212,1.24,steel);
          box(s*.396,.525,-.864,.17,.184,.109,color,0,0,0,1);
        }
        for(let j=0;j<4;j++){
          const reach=.95+.155*sin(j*pi/3);
          const phase=t*9+j*pi+s*pi*.5;
          const from=[.36*s,.07,.234*j-.43],knee=[s*reach,.39+.115*cos(phase),j*.42-.51];
          const foot=[s*reach*1.35,-.556+.23*Math.max(0,cos(phase)),j*.67-.87+.224*sin(phase)];
          bar(from,knee,.097,steel);bar(knee,foot,.089,ink,0,'column');
          stone(...knee,.14,.14,.14,color,0,0,0,1);
        }
      }
      if(boss){
        post(0,.571,.17,.269,.22,ink);
        stone(0,.87,.17,.21,.41,.219,pink,0,0,0,1);
        glow(0,.88,.17,1,pink,.96);
      }
    },u);
  }

  const size=()=>4+wave*2;
  const centre={x:0,z:0};
  function spawn(){
    const boss=wave===maxWaves&&spawned===size()-1;
    const ranged=!boss&&wave>=2&&spawned%3===2;
    const n=spawned++,a=n*2.4+wave*1.84;
    const hp=boss?(p.hard?38:25):ranged?4:wave+(p.hard?3:2);
    spiders.push({x:sin(a)*11.6,z:cos(a)*11.6,hp,max:hp,boss,ranged,hurt:0,stun:.07,attack:.79});
  }
  function draw() {
    const t=p.time,intro=t===0;
    w.begin(intro?[4.02,4.26,10.16]:[pilot.x*.13,23.64,14.1+pilot.z*.13],
      intro?[.31,1.53,2.23]:[pilot.x*.1,0,pilot.z*.1],intro?49:54,0,[0,1,0]);
    w.shard(0,1.86+sin(t*2.55)*.17,0,1.1,impact>0?red:aqua);
    w.halo(0,2.79,0,1.04,1.04,1.04,aqua,t,pi*.5,.19,1);
    glow(0,1.63,0,2.35,aqua,.64);
    if(intro){
      spider({x:-3.58,z:2.2,boss:true},0);
      spider({x:-.7,z:5.23,ranged:true},1.78);
      drone(3.18,2.18,5.78,-2.59,t);
    }else{
      for(const q of spiders){
        spider(q,t);
        if(q.hp<q.max&&q.hp>0){
          const s=w.project(q.x,q.boss?2.8:1.5,q.z),len=q.boss?69:35;
          w.gauge(s.x-len*.5,s.y-4,len,q.hp/q.max,q.boss?'#ff6195':'#ff9f60');
        }
        if(q.attack<.59){
          w.circle(q.x,.049,q.z,(q.boss?2.55:1.21)*(.52+q.attack),red,.8);
          glow(q.x,1.39,q.z,1.7,red,1.2-q.attack);
        }
      }
      drone(pilot.x,1.92+sin(t*4.7)*.13,pilot.z,pilot.a,t);
      w.circle(pilot.x,.061,pilot.z,1.45,web>0?pink:aqua);
      const spot=w.project(pilot.x,2.98,pilot.z);
      p.poly('#91ffff',spot.x-9,spot.y-11,spot.x+9,spot.y-11,spot.x,spot.y+3);
      if(pulse>0){
        const r=(1-pulse/.47)*8.63+.72;
        for(let i=0;i<3;i++)halo(pilot.x,.32+i*.33,pilot.z,r-i*.12,r-i*.12,1.9,aqua,0,pi*.5,0,1);
      }
      for(const b of bolts){
        stone(b.x,1.03,b.z,.23,.23,.23,red,0,0,0,1);
        glow(b.x,1.03,b.z,1.04,'ff4013',1.09);
      }
      if(beam&&shot>.063){
        for(const side of [-1,1]) {
          const x=pilot.x-sin(pilot.a)*1.14+.45*side*cos(pilot.a);
          const z=pilot.z-cos(pilot.a)*1.14-.45*side*sin(pilot.a);
          bar([x,1.8,z],[beam.x,.78,beam.z],.038,aqua,1);
        }
        glow(beam.x,.82,beam.z,.87,aqua,1.28);
      }
    }
    for(const [x,y,z] of drops){
      const h=(y+16-(t*15)%16)%16;
      bar([x,h,z],[x+.098,h+.529,z],.012,'6985bb',1);
    }
    w.finish();
    if(!intro){
      w.gauge(26,51,167,1-cool/4.2,'#38edff',cool>0?tr('脉冲 ','PULSE ')+Math.ceil(cool)+'s':tr('脉冲就绪','PULSE READY'));
      if(web>0)p.text(tr('减速','Slowed'),858,57,22,'#ff8fbd');
      if(impact>0){
        p.c.globalAlpha=impact*2.2;p.c.lineWidth=25;
        p.c.strokeStyle='#ff4857';p.c.strokeRect(0,0,960,540);
      }
    }
    p.stats(shield+' / 12',wave+' / '+maxWaves,cleared);
  }
  function hit(q,damage){
    q.hp-=damage;q.hurt=.073;
    if(q.hp>0)return;
    w.spark(q.x,.8,q.z,q.boss?pink:gold,q.boss?47:14,3.52,7,.095);
    cleared++;p.tone(180,.108,'triangle');
  }
  function damage(n){
    impact=.29;shield=Math.max(0,shield-n);p.tone(85,.29,'sawtooth');
  }
  function update(dt) {
    w.update(dt);waveAt+=dt;
    cool=Math.max(0,cool-dt);shot-=dt;pulse-=dt;impact-=dt;web-=dt;
    const [sx,sz]=w.directions(null);
    let ax=sx,az=sz;
    if(p.target){
      const pt=w.ground(p.target,1.1);
      if(pt){const dx=pt[0]-pilot.x,dz=pt[2]-pilot.z,len=Math.max(1.12,Math.hypot(dx,dz));ax=dx/len;az=dz/len;}
    }
    const v=web>0?4.2:9.83;
    p.drive=Math.hypot(vx,vz)/9.83;
    vx=mix(vx,ax*v,dt*11.6);vz=mix(vz,az*v,dt*11.6);
    pilot.x+=vx*dt;pilot.z+=vz*dt;
    const d=radial(pilot);
    if(d>10.89){pilot.x*=10.89/d;pilot.z*=10.89/d;}
    w.avoid(pilot,0,0,1.89);
    if(spawned<size()&&waveAt>nextSpawn){
      spawn();nextSpawn=waveAt+(p.hard?.62:.86)-.043*wave;
    }
    if(p.key('X')&&cool<=0){
      pulse=.47;cool=4.2;p.tone(365,.31,'triangle');
      for(const q of spiders)if(dist(q,pilot)<9.4){
        q.stun=q.boss?.42:1;q.attack=1.32;
        const r=radial(q),f=1+Math.min(1.9,12.6-r)/r;
        q.x*=f;q.z*=f;
        hit(q,5);
      }
      for(let i=bolts.length-1;i>=0;i--)if(dist(bolts[i],pilot)<9.4)bolts.splice(i,1);
      web=0;
    }
    const q=w.nearest(spiders.filter(e=>e.hp>0),pilot.x,pilot.z);
    if(q){
      pilot.a=turn(pilot.a,Math.atan2(pilot.x-q.x,pilot.z-q.z),dt*23);
      if(dist(q,pilot)<(p.hard?6.35:7.1)&&shot<=0){
        shot=.121;beam={x:q.x,z:q.z};
        hit(q,1);p.tone(327,.053,'square');
      }
    }
    for(let j=spiders.length-1;j>=0;j--){
      const e=spiders[j];
      if(e.hp<=0){spiders.splice(j,1);continue;}
      e.hurt-=dt;
      if((e.stun-=dt)>0)continue;
      const r=radial(e),aim=e.boss?4.24:e.ranged?7.62:2.32;
      if(r>aim){
        const f=1-dt*(e.boss?1.42:1.54+wave*.215+(p.hard?.25:0))/r;
        e.x*=f;e.z*=f;
      }else if((e.attack-=dt)<=0){
        if(e.ranged||e.boss){
          const fire=target=>{
            const d=Math.max(.001,dist(e,target));
            bolts.push({x:e.x,z:e.z,dx:(target.x-e.x)/d*5.72,dz:(target.z-e.z)/d*5.72,life:3});
          };
          fire(centre);if(e.boss)fire(pilot);
        }else damage(1);
        e.attack=e.boss?.93:1.51;
      }
    }
    for(let j=bolts.length-1;j>=0;j--){
      const b=bolts[j];b.x+=b.dx*dt;b.z+=b.dz*dt;b.life-=dt;
      if(dist(b,pilot)<1.14){web=.91;b.life=0;}
      else if(radial(b)<1.29){damage(1);b.life=0;}
      if(b.life<=0)bolts.splice(j,1);
    }
    if(shield===0){p.done(false,tr('信号中断 · ','Signal lost · ')+cleared);return;}
    if(spawned===size()&&!spiders.length){
      if(wave===maxWaves){p.done(true,tr('信号恢复 · ','Signal restored · ')+cleared);return;}
      wave++;spawned=0;waveAt=-1.42;nextSpawn=0;
      bolts.length=0;cool=0;shield=Math.min(12,shield+2);
      p.say(tr('信号塔充能 · 第 ','Recharged · Wave ')+wave+tr(' 波',''),1.28);p.tone(680,.3);
    }
  }
  return {draw,update};
});
})();
