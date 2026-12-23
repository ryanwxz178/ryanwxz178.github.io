/* A downhill line with banked turns, rolling jumps and a sprung, articulated bicycle. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,turn,ramp,tint,tone}=Arcade3D;
const {abs,atan,exp,hypot}=Math;
Arcade.add('downhill',p=>{
  const w=kit(p,{sky:'418ee1',horizon:'ffefc1',sun:[.58,.84,-.16],light:'ffe8bf',
    shade:'9299a4',range:153,radius:18,glow:.67,clouds:.65,water:-73,grade:[.43,.32,1.11,.16]});
  const {at,box,post,bar,pebble,bush,ball,glow,bevel,tr,rnd,stone}=w;
  const distance=672,need=p.hard?11:8,half=p.hard?1.35:1.77;
  const gates=[-.3,1.85,-1.94,-2.12,1.33,2.09,-1.56,1.17,-2.06,-.46,2.04,-1.82,1.34,0].map((x,i)=>({x,s:i*46+39}));
  const logs=[68,151,202,294,355,448,518,611].map((s,i)=>({s,x:i%3===2?2.96:i%3===1?-2.96:0}));
  const curve=s=>7.5*sin(s*.046)-3.75*sin(s*.092)+7*sin(s*.019);
  const side=s=>.345*cos(s*.046)-.345*cos(s*.092)+.133*cos(s*.019);
  const bank=s=>.088*sin(s*.046)-.132*sin(s*.092);
  const height=s=>-s*.107+.86*sin(s*.109)+.34*sin(s*.212)+1.37*Math.pow(Math.max(0,cos((s-55)*tau/98)),10);
  const ground=(s,x)=>height(s)+x*bank(s)+.013*x*x;
  const surface=(s,x)=>ground(s,limit(x,-4.5,4.5))+Math.max(0,abs(x)-3.6)*(.16+.4*sin(.031*s+x*.135)+.16*cos(x*.51));
  const pos=(s,x,y=0)=>[curve(s)+x,ground(s,x)+y,-s];
  const angle=s=>-atan(side(s));
  const wheelRadius=.362,carbon='19233a',red='f3421c',yellow='ffd145',boot='233351';
  let speed=4,steer=0,banking=0,s=0,x=0,vy=0,h=0,whip=0,land=0,bonus=0;
  let chain=0,score=0,points=0,gate=0,air=0,hit=0,queue=0,trick=0,pedal=0,tilt=0;
  for(let k=-1;k<19;k++){
    const len=38,start=k*len,bounds=[curve(start+19),height(start+19),-start-19,48];
    // Render each strip from the same height samples used by the suspension.
    for(const [a,b,cols,col] of [[-4.37,4.37,8,'d59a5a'],[-33,-4.37,16,'76a046'],[4.37,33,16,'82a643']]){
      w.patch(cols,40,(u,v)=>{
        const d=start+len*(1-v),x=mix(a,b,u);
        return [curve(d)+x,abs(x)<=4.371?ground(d,x):surface(d,x),-d];
      },col,6,bounds);
    }
    w.fixed(()=>{
      for(let i=0;i<91;i++){
        const d=start+rnd()*len,r=.11+rnd()*.21;
        const v=(rnd()-.5)*8.27;
        pebble(...pos(d,v,.013),r,.017,r*.75,i%2?'b98554':'ecb678',rnd()*pi,0,bank(d));
      }
      for(const side of [-1,1]){
        for(let i=0;i<36;i++){
          const d=start+rnd()*len,off=side*(7.4+rnd()*16);
          const x=curve(d)+off,y=surface(d,off);
          if(y<-72)continue;
          if(i%4===0){stone(x,y,-d,2.52,1.87,2.26,'767064',rnd()*3,.23,0,7);continue;}
          const size=2.6+rnd()*8;
          if(i%7===0){
            post(x,y+size*.34,-d,.16,size*.78,'5f463c',0,'pole');
            bush(x,y+size*.73,-d,size*.32,size*.44,size*.3,i%3?'f4ae27':'de5732',d,0,0,3);
          }else w.tree(x,y-.5,-d,size,['254c47','306650','438052','638940'][i%4]);
        }
        for(let i=0;i<27;i++){
          const d=start+rnd()*len,off=side*(4.52+rnd()*1.48);
          const x=curve(d)+off,y=surface(d,off);
          w.grass(x,y-.027,-d,1.3+rnd()*1.3,i%5?'a4bb39':'ffd259');
          if(i%4===0)pebble(x,y+.53,-d,.14,.14,.14,'ffe873');
          if(i%7===0)stone(x,y,-d,.64,.57,.5,'938779',i);
        }
        for(let i=0;i<9;i++){
          const a=start+len*i/9,b=start+len*(i+1)/9,j=side*4.19;
          if(sin(a*.058)*side<.01)continue;
          post(...pos(a,j,.42),.088,1,'96572e',0,'pole');
          bar(pos(a,j,.74),pos(b,j,.74),.044,'fff4c4');
          bar(pos(a,j,.57),pos(b,j,.57),.042,'ef5231');
        }
      }
      if(k%2===1)w.balloon(-14,16+height(start),-start,2.05,'ea4625');
    },bounds);
  }
  w.fixed(()=>{
    for(let j=0;j<56;j++){
      const s=j*14+42,r=12+rnd()*26,x=(j%2?1:-1)*(40+rnd()*26),y=height(s)-7;
      stone(x,y,-s,26,r,31,'596781',s,0,.08,7);
      if(r>24)stone(x,y+r*.648,-s,9,r*.37,12,'fff9f8',s);
    }
    w.water(0,-73,-743,180,175,'329fba');
    for(let j=0;j<9;j++)stone(-78+j*19,-79,-754,22,20+rnd()*26,21,'4e6582');
    for(const [i,g] of gates.entries()){
      for(const sign of [-1,1]){
        const x=g.x+sign*half,col=i%2?'2968c4':'f24b24';
        at(...pos(g.s,x),angle(g.s),0,0,()=>{
          post(0,1.47,0,.055,2.94,'fff9de');
          post(0,.56,0,.112,1.12,col);
          box(.315*sign,2.2,0,.604,1.27,.074,col);
          for(const d of [-1,1])box(.304*sign,2.2+d*.139,.045,.462,.102,.044,'fffce8',0,0,sign*d*.57);
          ball(0,2.96,0,.091,.091,.091,yellow);
        });
      }
    }
    for(const g of logs){
      const a=g.x-2.17,b=g.x+2.17;
      bar(pos(g.s,a,.25),pos(g.s,b,.25),.277,'885033',8,'post');
      for(const x of [-1.5,-.48,.48,1.5])bar(pos(g.s,x+g.x-.094,.25),pos(g.s,x+g.x+.094,.25),.291,'f9c950');
      for(const sign of [-1,1]){
        const q=g.s-7.2;
        box(...pos(q,sign*3.94,1),.891,.96,.11,'222732',angle(q));
        for(const k of [-1,1])box(...pos(q,sign*3.94+.18*k,1.1),.57,.117,.18,'fece37',angle(q),0,-k*.84);
      }
    }
    for(const sign of [-1,1])post(...pos(distance,4*sign,2.31),.161,5.1,red);
    for(let i=-9;i<=9;i++)for(let j=0;j<3;j++)box(...pos(distance,.44*i,4.39+j*.381),.45,.401,.22,(i+j)%2?carbon:'fff5ce');
  });
  function bike(wheelSpin,t){
    const d=.687,b=.346;
    const squat=land*.16+Math.max(0,whip)*.11;
    for(const v of [-1,1]){
      at(0,wheelRadius,d*v,v<0?-steer*.29:0,0,0,()=>{
        w.loop(0,0,0,.323,.323,.31,'161e2c',pi/2);
        w.ring(0,0,0,.283,.283,.31,'f3a634',pi/2);
        bar([-.095,0,0],[.095,0,0],.064,carbon);
        for(let j=0;j<16;j++){
          const a=j*pi/8+wheelSpin;
          bar([j%2?.054:-.054,0,0],[0,.297*cos(a),.297*sin(a)],.007,'7f929e');
          box(0,.354*cos(a),.354*sin(a),.107,.027,.071,'20212c',0,a);
        }
      });
    }
    const ax=[0,.409,.063],seat=[0,.949,.232],fork=[0,.91,-.46];
    for(const v of [-1,1]){
      const rear=[b*.21*v,.36,d],front=[b*.21*v,.36,-d];
      bar(rear,ax,.034,red);bar(rear,seat,.029,red);bar(front,[v*.079,.976-squat*.67,-.515],.041,carbon,4);
      bar([v*.081,.545,-.627],[v*.078,.98-squat*.67,-.51],.049,yellow);
    }
    bar(ax,fork,.071,red);bar(ax,seat,.046,carbon);bar([0,.806,.191],fork,.043,red);
    bar(fork,[0,1.073-squat*.51,-.526],.046,carbon);
    bar([0,.48,.06],[0,.82,-.12],.057,'e1dccc',4);
    pebble(...seat,.115,.051,.194,carbon);
    const reach=1.067-squat*.51;
    bar([-.442,reach,-.53],[.442,reach,-.53],.029,carbon);
    const hips=[0,1.126-squat,.216],shoulder=[0,1.556-squat,-.189];
    pebble(...hips,.172,.131,.172,carbon);
    bar(hips,shoulder,.196,'ff5325',0,'drum');
    bevel(0,1.41-squat,.199,.332,.461,.2,'245776',0,-.63);
    bevel(0,1.421-squat,.244,.218,.266,.211,yellow,0,-.63);
    for(const v of [-1,1]){
      const foot=[v*.168,.427+v*.173*cos(pedal),.052+v*.173*sin(pedal)],hip=[v*.116,hips[1],hips[2]];
      // The knee is the outward-facing intersection of two linked leg segments.
      const dy=foot[1]-hip[1],dz=foot[2]-hip[2],len=hypot(dy,dz);
      const r=Math.sqrt(Math.max(.001,.457**2-len*len*.25));
      const knee=[v*.172,(hip[1]+foot[1])*.5-dz*r/len,(hip[2]+foot[2])*.5+dy*r/len];
      bar(ax,foot,.024,'79686a');bar(hip,knee,.107,boot,0,'drum');bar(knee,foot,.077,'eea073');
      pebble(...knee,.098,.111,.114,boot);
      bevel(foot[0],foot[1],foot[2]-.05,.148,.116,.302,'ffffe7');
      const hand=[v*.395,reach,-.53],elbow=[v*.343,1.28-squat,-.23];
      bar([.164*v,shoulder[1],-.18],elbow,.095,'fa4a21');
      bar(elbow,hand,.061,'efa472');pebble(...hand,.079,.075,.117,carbon);
    }
    const face=1.745-squat;
    ball(0,face,-.292,.176,.193,.19,'ee955f');
    ball(0,face+.063,-.311,.213,.218,.256,carbon);
    ball(0,face+.114,-.305,.221,.189,.261,yellow);
    bevel(0,face+.133,-.528,.415,.045,.225,red,0,-.12);
    bevel(0,face+.007,-.485,.357,.143,.171,'13566b',0,0,0,4);
    for(const j of [-1,0,1])pebble(j*.094,face+.24,-.29,.029,.064,.147,carbon);
  }
  function update(dt){
    w.update(dt);hit-=dt;bonus-=dt;land*=.83;queue-=dt;
    const dir=p.target?limit((p.target.x-480)/137,-1,1):p.axis('L','R');
    steer=mix(steer,dir,.16);
    const throttle=p.target?(p.target.y>403?-1:1):p.axis('D','U');
    const slope=(ground(s+1,x)-ground(s-1,x))*.5;
    const accel=throttle>0?4.59:throttle<0?-8.85:.44;
    speed=limit(speed+dt*(accel-.02*speed*speed-7.56*slope+(bonus>0?5.17:0)),2,bonus>0?22:17);
    p.drive=speed/19;
    const last=s;
    s+=speed*dt;
    x+=steer*(3.24+speed*.248)*dt*(air?.68:1)-bank(s)*speed*.16*dt;
    if(abs(x)>4.18){x=limit(x,-4.18,4.18);speed*=.969;}
    if(p.pressed('X'))queue=.14;
    if(!air&&queue>0){
      queue=0;air=.001;h=ground(s,x);vy=4.72+slope*speed*.79;
      p.tone(391,.107);
    }
    const floor=ground(s,x);
    if(air){
      vy-=11.46*dt;h+=vy*dt;air+=dt;
      whip=mix(whip,p.key('V')?1:0,p.key('V')?.12:.19);trick=Math.max(trick,whip);
      if(h<=floor&&air>.072){
        air=0;land=1;
        w.spark(...pos(s,x,.15),'e8b36e',12,1.35,5,.046,false);
        if(whip>.51){speed*=.69;p.say(tr('摆尾太晚','Late landing'),.81);}
        else if(trick>.61){bonus=1.87;points++;speed+=1.87;p.say(tr('漂亮落地 · 加速','Clean whip · boost'),1);p.tone(838,.2);}
        whip=trick=0;
      }
    }
    if(!air)h=floor;
    pedal+=dt*(air?0:speed*.89);
    tilt=mix(tilt,air?limit(atan(vy/speed),-.32,.31):atan(slope),.15);
    banking=mix(banking,-steer*.344+bank(s)*1.19,.114);
    for(const log of logs)if(last<log.s&&s>=log.s&&abs(x-log.x)<2.44){
      if(h-floor<.47){
        speed*=.41;hit=.41;chain=0;
        p.tone(125,.22,'triangle');w.spark(...pos(s,x,.61),'ff7726',16,2.42,6);
        p.say(tr('撞木 · 提前起跳','Log · jump sooner'),1);
      }else{bonus=.9;p.tone(728,.13);}
    }
    const g=gates[gate];
    if(g&&s>=g.s){
      if(abs(x-g.x)<half){
        score++;chain++;w.spark(...pos(s,x,1.21),'ffe233',13,2.21,6);
        p.tone(455+chain*42,.16);
      }else{chain=0;p.tone(157,.21);p.say(tr('错过旗门','Gate missed'),.82);}
      gate++;
    }
    if(s>=distance||p.hard&&p.time>=62)p.done(s>=distance&&score>=need,
      score+' / '+gates.length+tr(' 道旗门',' gates')+'  ·  '+points+tr(' 次摆尾',' whips')+'  ·  '+w.clock(Math.min(p.hard?62:1e5,p.time)));
  }
  function draw(){
    const t=p.time,focus=pos(s,x);focus[1]=h+.91;
    const behind=s-5.66,xyz=pos(behind,x*.84,2.87);
    xyz[0]+=steer*.63;xyz[1]+=Math.max(0,h-ground(s,x))*.52;
    const ahead=pos(s+5.42,x*.42,.56);ahead[1]=mix(ahead[1],h+.31,.52);
    const shake=hit>0?sin(hit*62)*hit*.56:0;
    w.begin(t?xyz:[-4.24,2.72,4.18],t?ahead:[.51,1.29,-.11],t?49+.48*speed:32,t?banking*.18+shake*.23:0,focus);
    at(curve(s)+x,h+.037+shake*.13,-s,angle(s)-steer*.179+whip*1.03,tilt,banking-whip*.36,()=>bike(s/wheelRadius,t));
    if(air)w.circle(...pos(s,x,.07),.52,'ffdc35');
    for(let i=0;i<34;i++){
      const d=s+5+(i*1.314+t*.1)%48;
      const X=sin(i*7+t*.61)*5;
      w.stone(...pos(d,X,(5+i*2.33-t*.39%5)%5),.06,.019,.11,i%2?'fa9225':'ffcf51',i+t,2*t);
    }
    w.finish();
    p.stats(Math.round(speed*3.6)+' km/h',score+' / '+gates.length,Math.min(distance,Math.floor(s))+' m');
    if(!t)return;
    const g=gates[gate],log=logs.find(q=>q.s>s);
    p.box(21,21,136,54,'#162434ce',14);p.text(w.clock(p.hard?62-t:t),89,49,25);
    p.box(757,21,181,53,'#162434ce',14);
    p.text(Math.max(0,distance-Math.floor(s))+' m',848,49,23);
    p.box(333,18,294,55,'#172839da',13);
    p.line('#6c7780',6,363,52,597,52);
    if(g){
      const X=480+g.x*27;
      p.box(X-half*27,42,54*half,20,'#6bc8ad',6);
      p.text(Math.ceil(g.s-s)+' m',480,31,16);
    }
    p.dot(480+x*27,52,8,'#fffef4');p.ring(480+x*27,52,9,'#273f5c');
    if(log&&(log.s-s)/speed<1.26&&abs(x-log.x)<2.63&&!air){
      p.box(377,439,206,44,'#331c13e8',13);
      p.text(tr('起跳  ','Jump  ')+Math.ceil(log.s-s)+' m',480,462,23,'#ffcd49');
    }
    if(bonus>0)w.gauge(27,487,191,bonus/1.87,'#ffbc34',tr('加速','Boost'));
    w.gauge(27,511,906,s/distance,'#fff0a3');
  }
  return {update,draw};
});
})();
