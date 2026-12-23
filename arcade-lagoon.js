/* Lagoon Sprint. Rudder, propeller thrust and lateral slip act in the boat's own frame. */
(() => {
'use strict';
const {kit,pi,tau,turn,limit,sin,cos,ramp,mix,tone}=Arcade3D;
Arcade.add('lagoon',p=>{
  const w=kit(p,{sky:'0879d2',horizon:'bbecff',sun:[.45,.7,.28],light:'fff3d0',shade:'95aec7',
    radius:32,water:0,range:155,reflect:true,clouds:.72});
  const {tr,rnd,fx,at,bar,box,pebble,ball,bevel,stone,post,bush,glow}=w;
  const red='ee3e26',white='fff7eb',navy='192e50',gold='ffbd24',cyan='43fff9';
  const track=t=>({x:42*cos(t)+4*cos(t*3),z:-48*sin(t)+5*sin(t*2)});
  const heading=t=>Math.atan2(42*sin(t)+12*sin(t*3),48*cos(t)-10*cos(2*t));
  const gates=Array.from({length:12},(_,i)=>{
    const t=(i+1)*tau/12;return {...track(t),angle:heading(t)};
  });
  const launch={x:46,z:0},boat={...launch,a:0,vx:0,vz:0,bank:0,y:.09,vy:0,color:red,trail:[]};
  const bots=[0,1,2].map((i)=>({...launch,a:0,y:.08,vy:0,bank:0,t:.085+i*.064,
    lane:[2.9,-3.25,.08][i],color:['127de9','fc9828','4cc063'][i],rate:(p.hard?.331:.275)-i*.031,trail:[]}));
  const shoals=[],planks=[];
  let throttle=0,turbo=.64,boost=false,steer=0,progress=0,rank=4,cool=0,travel=0;
  function palm(x,y,z,s,rot){
    at(x,y,z,rot,0,-.08,()=>{
      for(let j=0;j<8;j++)post(.31*(j/8)**2,.25+j*.47,0,.182-.009*j,.53,j%2?'a26944':'9f7042',0,'column');
      for(let i=0;i<9;i++){
        const a=i*tau/9,col=['329554','4baf4b','75b335'][i%3];
        at(.31,3.81,0,a,0,0,()=>{
          stone(.78,.23,0,1,.2,.41,col,0,0,.32-i*.042,3);
          stone(1.92,.11-i*.078,0,.929,.125,.277,tone(col,.92),0,0,-.53-i*.042,3);
          for(let j=-1;j<=1;j+=2)stone(1.12,.13,j*.32,.72,.081,.24,col,j*.43,0,-.12,3);
        });
      }
      for(let j=0;j<3;j++)pebble(.31+.2*sin(j*2.1),3.57,.24*cos(j*2.1),.18,.211,.17,'9b5d25');
    },s);
  }
  function island(x,z,r,h,style){
    shoals.push({x,z,r:r*.97});
    w.fixed(()=>at(x,0,z,0,0,0,()=>{
      bush(0,-.66,0,r*1.03,1.8,r*1.03,'ffe0a1');
      if(h>3){
        w.post(0,h*.43,0,r*.79,h*1.06,'80715e',7,'column');
        for(let i=0;i<9;i++){
          const a=i*tau/9,b=r*(.23+rnd()*.25),y=h*(.4+rnd()*.58);
          const x=r*.58*cos(a),z=r*.57*sin(a);
          w.post(x,y*.4,z,b,y,'987e66',7,'column');
          bush(x,y*.91,z,b*.92,y*.17,b*.92,'60a647',a,.08,0,6);
        }
        bush(0,h-.77,0,r*.68,1.46,r*.64,'75b943',.3,0,0,6);
      }
      for(let i=0;i<9;i++){
        const a=i*tau/9;
        if(i%2===0)palm(r*.77*sin(a),.53,r*.77*cos(a),.9+rnd()*.67,a);
        else bush(r*.84*sin(a),.38,r*.84*cos(a),1.31,.81,1.72,'359e4d',a,0,0,3);
      }
      if(style===1){
        for(let j=0;j<6;j++)post(0,h+j*1.91+.75,0,2.08-j*.135,2,j%2?'fd6541':white,0,'drum');
        post(0,h+11.48,0,2.16,.36,navy);
        post(0,h+12.5,0,1.28,1.82,'ffd770',9);
        w.cone(0,h+14.27,0,2.15,1.67,2.15,red);
        for(let j=0;j<8;j++)post(1.27*sin(j*pi/4),h+12.42,1.27*cos(j*pi/4),.081,2.1,navy);
      }
      if(style===2)for(let j=0;j<3;j++)w.cottage(3.14*(j-1),h,.3+1.4*(j%2),.22,1.26,['c65632','1191a9','ff8b35'][j]);
      for(let k=0;k<5;k++)w.halo(0,.028+k*.006,0,r*(.98+k*.017),r*(.98+k*.017),r*.1,k%2?'caf2d0':'a1f3e3',0,pi*.5,0,1);
    }),[x,4,z,r+h]);
  }
  island(0,0,22,17,1);island(26,-12,6.4,1,2);island(54,-20,9,6,1);
  island(-24,12,6,1,0);island(-58,-5,8,6,2);
  for(let j=0;j<13;j++){
    const a=tau*j/13;
    island(cos(a)*78,sin(a)*78,10+rnd()*9,4+rnd()*18,j%4===0?2:0);
  }
  for(const id of [2,5,8,11]){
    const t=(id-.42)*tau/12;
    planks.push({...track(t),a:heading(t)});
  }
  w.fixed(()=>{
    w.water(0,0,0,460,460,'02c6ca');
    for(let i=0;i<32;i++)w.cloud(cos(i*2.54)*111,20+rnd()*25,sin(i*2.54)*111,rnd()*13+5);
    for(let i=0;i<200;i++){
      const a=i*tau/200,v=track(a);
      if(i%2===0)box(v.x,.025,v.z,.24,.032,.98,'def8ee',heading(a),0,0,1);
    }
    for(const b of planks)at(b.x,0,b.z,b.a,0,0,()=>{
      box(0,.37,0,4.23,.21,3.94,navy,0,.24);
      for(let k=-1;k<=1;k++){
        for(const i of [-1,1])box(i*.66,.55-k*.17,k*.87,.32,.065,1.78,cyan,i*.82,.23,0,1);
      }
      for(const i of [-1,1])box(i*2.06,.5,0,.29,.36,4.12,gold,0,.25);
    });
  });
  function hull(b,i){
    const me=i===0,s=b.color;
    const speed=me?Math.hypot(b.vx,b.vz):12;
    at(b.x,b.y+.095*sin(p.time*4+i*2),b.z,b.a,.045+Math.min(.15,speed*.009)+b.vy*.037,b.bank,()=>{
      for(const sign of [-1,1]){
        bevel(sign*.69,.09,-.15,.54,.63,3.68,s,0,.066);
        pebble(sign*.68,.14,-1.46,.306,.357,1.39,s,0,.15);
        box(sign*.69,.4,-.34,.29,.05,3.12,white,0,.07);
        bevel(sign*.63,.47,.84,.18,.11,1.05,navy,0,.05);
        bevel(sign*.62,.69,1.16,.104,.82,.89,s,0,-.4);
        bevel(sign*.48,.17,1.84,.42,.76,.56,navy,0,-.08,0,4);
        w.wheel(sign*.48,.26,2.12,.17,.088,.17,'94adc0',0,pi*.5,0,4);
        w.pole(sign*.48,.26,2.18,.127,.1,.127,boost&&me?cyan:'263242',0,pi*.5,0,1);
        if(me&&boost)glow(sign*.48,.26,2.3,.67,'36cfff',1);
      }
      bevel(0,.157,.04,1.42,.45,3.4,white,0,.04);
      bevel(0,.42,.01,1.08,.24,2.41,s,0,.067);
      bevel(0,.56,-.36,.96,.47,.84,'125976',0,.47,0,4);
      bevel(0,.77,-.17,.95,.075,.36,'74d9ef',0,.46,0,4);
      bevel(0,.72,.41,.73,.69,.37,navy);
      ball(0,1.01,.27,.3,.33,.31,me?gold:white);
      ball(0,1.049,.15,.304,.139,.268,navy);
      box(0,1.1,1.35,1.8,.092,.425,white,0,.033);
      box(0,1.158,1.35,.56,.033,.43,s);
    });
    for(const q of b.trail){
      const a=q.t/.98,r=.073+q.t*.28;
      for(const side of [-1,1]){
        const spread=(.52+a*1.36)*side;
        pebble(q.x+cos(q.a)*spread,q.y+.03,q.z-sin(q.a)*spread,r*(1-a*.46),.061,r*2.86,
          a<.32?'fafffe':'b5f4ee',q.a,0,0,1);
      }
    }
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function wake(b,dt){
    for(const q of b.trail)q.t+=dt;
    if(b.trail.length&&b.trail[0].t>.94)b.trail.shift();
    if(p.time>0&&b.y<.37&&(!b.trail.length||b.trail.at(-1).t>.027))
      b.trail.push({x:b.x+sin(b.a)*1.72,y:fx()*.105,z:b.z+cos(b.a)*1.72,a:b.a,t:0});
  }

  function draw(){
    const {x,z,a,y}=boat,intro=p.time===0;
    const speed=Math.hypot(boat.vx,boat.vz);
    w.begin(intro?[49.6,2.64,5.1]:[x+sin(a)*7.56,y*.5+3.38,z+cos(a)*7.56],
      intro?[43.84,.87,-1.65]:[x-sin(a)*6.8,.82+y*.6,z-cos(a)*6.8],
      intro?52:55+speed*.32,boat.bank*.08,[x-sin(a)*9,0,z-cos(a)*9]);
    const target=progress%12;
    for(let j=0;j<12;j++){
      const g=gates[j],active=j===target,duo=active?gold:navy;
      if(distance(boat,g)>89)continue;
      at(g.x,.08*sin(p.time*3+j),g.z,g.angle,0,0,()=>{
        for(const side of [-1,1]) {
          const u=side*6.2;
          post(u,.29,0,.68,1.07,duo,0,'drum');
          post(u,.69,0,.7,.17,white);
          post(u,1.75,0,.101,2.65,navy);
          box(u+side*.74,2.61,0,1.46,.89,.08,duo,0,.08,.04);
          box(u+side*.74,2.63,.052,1.5,.14,.022,white);
          if(active){
            post(u,1.48,0,.125,2.94,'ffde60',1);
            glow(u,2.9,0,1.64,'ff851b',1.1);
          }
        }
        if(j===11){
          box(0,3.88,0,12.9,.88,.23,navy);
          for(let i=0;i<29;i++)box((i-14)*.438,3.67+.43*(i%2),0,.43,.42,.25,white);
          for(const s of [-1,1])box(s*6.2,2.0,0,.31,4,.29,navy);
        }
      });
    }
    hull(boat,0);bots.forEach((b,i)=>hull(b,i+1));
    w.finish();
    if(!intro){
      const goal=gates[target];
      w.marker(goal.x,3.8,goal.z,(target+1)+' / 12','#ffe14c',true);
      const cx=854,cy=102;
      p.dot(cx,cy,79,'#122942bc');
      const chart=(q)=>{
        const x=q.x,z=q.z;
        return [cx+(x*cos(a)-z*sin(a))*1.28,cy+(z*cos(a)+x*sin(a))*1.28];
      };
      const xy=[];
      for(let j=0;j<=60;j++)xy.push(...chart(track(j*tau/60)));
      p.line('#cdf2ec7a',5,...xy);
      p.ring(...chart(goal),8,'#ffda4f',3);
      bots.forEach(b=>p.dot(...chart(b),4,'#'+b.color));
      const [px,py]=chart(boat);
      p.poly('#ffffff',px,py-8,px+6,py+5,px,py+3,px-6,py+5);
      w.gauge(29,50,168,turbo,boost?'#fff4ab':'#5dffff',tr('涡轮','TURBO'));
      if(boost){
        p.c.globalAlpha=.56;
        for(let i=0;i<12;i++){
          const t=i*2.4,r=430+sin(t+p.time*18)*48;
          p.line('#e2fffe',2,480+cos(t)*r,270+sin(t)*r*.52,480+cos(t)*627,270+sin(t)*342);
        }
      }
    }
    p.stats(rank+' / 4',Math.min(2,1+Math.floor(progress/12))+' / 2',Math.round(speed*3.6)+' km/h');
  }
  function moveBot(b){
    const q=track(b.t);
    b.a=heading(b.t);
    b.x=q.x+cos(b.a)*b.lane;b.z=q.z-sin(b.a)*b.lane;
    b.bank=.075+.05*sin(b.t*3);
  }
  bots.forEach(moveBot);
  function update(dt){
    w.update(dt);
    cool=Math.max(0,cool-dt);
    const gas=p.key('D')?-.5:p.key('U')||p.target?1:0;
    throttle=mix(throttle,gas,dt*6);
    steer=mix(steer,p.target?limit((480-p.target.x)/282,-1,1):p.axis('R','L'),dt*10.6);
    const s=Math.hypot(boat.vx,boat.vz);
    p.drive=s/23;
    boost=p.key('X')&&turbo>.001&&gas>0;
    if(boost)turbo=Math.max(0,turbo-dt*.394);
    boat.a+=steer*dt*(2.58-.047*Math.min(20,s));
    boat.bank=mix(boat.bank,steer*-.27*ramp(s*.14),dt*8);
    const sinA=sin(boat.a),cosA=cos(boat.a);
    const targetSpeed=throttle*(boost?23:15.65);
    const old=-sinA*boat.vx-cosA*boat.vz;
    const forward=mix(old,targetSpeed,dt*(gas<0?3.5:gas===0?.97:1.46));
    const lateral=(cosA*boat.vx-sinA*boat.vz)*(1-dt*5.15);
    boat.vx=-sinA*forward+cosA*lateral;boat.vz=-cosA*forward-sinA*lateral;
    boat.x+=boat.vx*dt;boat.z+=boat.vz*dt;
    boat.y+=boat.vy*dt;boat.vy-=dt*13;
    if(boat.y<.085){
      if(boat.vy< -2.5)w.spark(boat.x,.1,boat.z,'e0ffff',18,2.6,11,.063);
      boat.y=.085;boat.vy=0;
    }
    if(s>6&&cool<=0&&boat.y<.13){
      for(const r of planks)if(distance(boat,r)<1.81){
        boat.vy=4.82;cool=1.3;turbo=Math.min(1,turbo+.17);p.tone(550,.18);
      }
    }
    for(const q of shoals)if(w.avoid(boat,q.x,q.z,q.r+.79)){
      boat.vx*=.59;boat.vz*=.59;
    }
    if(Math.hypot(boat.x,boat.z)>63){
      const factor=63/Math.hypot(boat.x,boat.z);
      boat.x*=factor;boat.z*=factor;
    }
    for(const b of bots){
      b.t=Math.min(tau*2,b.t+dt*b.rate*(1+.08*sin(b.t*3)));
      moveBot(b);wake(b,dt);
    }
    if(s>1)wake(boat,dt);else boat.trail.length=0;
    if(s>7&&Math.abs(steer)>.46&&p.time%(.07)<dt)
      w.spark(boat.x+sinA*1.7,.04,boat.z+cosA*1.7,'ccffff',4,1.8,10,.08);
    const g=gates[progress%12],dx=boat.x-g.x,dz=boat.z-g.z;
    const along=dx*sin(g.angle)+dz*cos(g.angle);
    const across=dx*cos(g.angle)-dz*sin(g.angle);
    if((Math.abs(along)<2.64&&Math.abs(across)<6.3)||distance(boat,g)<4.3){
      turbo=limit(turbo+.136,0,1);
      progress++;p.tone(progress%12===0?880:454+(progress%12)*20,.135);
      if(progress===12)p.say(tr('最后一圈','Final lap'),1.1);
    }
    const last=progress?gates[(progress-1)%12]:launch;
    const next=gates[progress%12];
    travel=progress+ramp(1-distance(boat,next)/distance(last,next));
    rank=1+bots.filter(b=>b.t*12/tau>travel||b.t>=tau*2).length;
    if(progress===24||bots.filter(b=>b.t>=tau*2).length>=(p.hard?1:3))
      p.done(progress===24&&rank<=(p.hard?1:3),tr('名次 ','Place ')+rank+' / 4 · '+w.clock(p.time));
  }
  return {draw,update};
});
})();
