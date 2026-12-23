/* An arctic pack retraces the leader's real footprints, including every jump. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,turn,tint,tone}=Arcade3D;
const {abs,hypot}=Math;
Arcade.add('frostpaw',p=>{
  const w=kit(p,{stars:1.35,clouds:0,sky:'061638',horizon:'665989',glow:.52,light:'9ae6fe',shade:'767bbb',
    sun:[-.51,.32,-.85],range:77,radius:16,water:-.68,reflect:true,cutaway:1.4,grade:[.39,.58,1.13,.24]});
  const {tr,rnd,at,bar,box,post,bush,glow,stone}=w;
  const pups=[{x:-7,z:-9},{x:7,z:-25},{x:-6,z:-41}],home={x:3,z:-54};
  const pack=[],steps=[],path=[],rocks=[];
  const rivers=[-3,-19,-35],colors=['ff613c','67e7f0','ffb13e','ff77d5'];
  const gaps=p.hard?1.86:1.44;
  const ice=z=>rivers.some(a=>abs(a-z)<gaps);
  const spawn={x:0,z:5};
  let x=0,z=5,y=0,yv=0,a=0,trot=0,stamina=p.hard?3:6,rescue=0,howl=0,echo=0,motion=0,step=0;
  let jump=0,mark=pups[0],air=false,grace=0;
  function wolf(X,Y,Z,A,b,s,n,call=0){
    const pale=n===2?'a4bce2':'f3f4ff',top=n===2?'485579':n===3?'9e826c':'9fb7d6',dark='242941';
    at(X,Y+.024*abs(sin(b)),Z,A,0,0,()=>{
      box(0,.72,0,.521,.53,1.13,top);
      box(0,.499,-.04,.47,.227,.985,pale);
      box(0,.963,.06,.36,.081,.732,top);
      box(0,.827,-.512,.608,.53,.38,pale);
      for(let j=0;j<4;j++)box(0,.766-j*.080,-.641-j*.048,.635-j*.093,.128,.255,pale);
      for(const i of [-1,1])for(const d of [-1,1]){
        const angle=sin(b)*i*d*motion*.66;
        at(i*.184,.676,d*.382,0,angle,0,()=>{
          box(0,-.133,0,.198,.339,.25,d<0?pale:top);
          at(0,-.271,0,0,Math.min(0,.49*cos(b)*i*d*motion),0,()=>{
            box(0,-.159,0,.164,.406,.176,pale);box(0,-.33,-.052,.196,.132,.254,'edf5ff');
          });
        });
      }
      at(0,1.116,-.601,0,.59*call,0,()=>{
        box(0,.058,0,.641,.53,.584,pale);box(0,.205,.076,.674,.331,.5,top);
        box(0,.23,-.201,.251,.205,.177,top);
        for(const i of [-1,1]){
          box(i*.229,.411,.023,.181,.278,.216,top);
          box(i*.263,.561,.057,.111,.147,.155,top);
          box(i*.232,.393,-.091,.099,.184,.037,'ed9a93');
          box(.179*i,.055,-.302,.109,.134,.064,dark);
          box(.151*i,.084,-.341,.041,.048,.016,'fcffff',0,0,0,1);
          box(i*.309,-.119,-.21,.154,.187,.254,pale);
        }
        box(0,-.117,-.35,.32,.207,.277,'ffffff');
        box(0,-.044,-.49,.175,.108,.081,dark);
        box(0,-.206,-.412,.215,.03+.054*call,.111,dark);
      });
      at(0,.838,.421,.292*sin(b*.58),.33+.31*cos(b),0,()=>{
        for(let j=0;j<6;j++)box(0,-j*.075,j*.124+.161,.182+.068*sin(j*.72),.227,.231,j>=4?pale:top);
      });
      box(0,1.01,-.491,.668,.148,.5,colors[n]);
      for(let j=0;j<5;j++)box(.24+.052*sin(j+trot),1.04+.045*sin(b-j),-.16+j*.17,.172,.069,.241,colors[n]);
    },s);
  }
  function pine(x,z,h){
    at(x,0,z,0,0,0,()=>{
      box(0,.76,0,.33,1.56,.33,'4e3347');
      for(let j=0;j<7;j++){
        const r=1.04-j*.129,y=1+j*.398;
        for(const k of [0,pi/2]){
          box(0,y,0,r*2,.473,r*1.37,j%2?'214249':'244e54',k);
          box(0,y+.266,0,r*2.02,.148,r*1.39,'bbdff6',k);
        }
      }
      box(0,3.79,0,.32,.48,.32,'e8faff');
    },h/4);
  }
  w.fixed(()=>{
    for(const [front,rear] of [[17,-3+gaps],[-3-gaps,-19+gaps],[-19-gaps,-35+gaps],[-35-gaps,-70]]){
      const v=(front+rear)*.5;
      box(0,-1.56,v,45,3.02,front-rear,'527ec5',0,0,0,7);
      box(0,-.141,v,45,.282,front-rear,'ebf8ff',0,0,0,6);
      for(let j=0;j<72;j++){
        const x=rnd()*21-10.5,z=v+(front-rear)*(rnd()-.5);
        box(x,.002,z,.7*rnd()+.3,.006,.38,j%2?'c5def7':'e2f1ff');
      }
    }
    w.water(0,-.68,-24,134,138,'177495');
    for(const z of rivers){
      for(const i of [-1,1])for(let j=-12;j<=12;j++){
        box(j,-.268,z+i*(gaps-rnd()*.154),.97,.414,.32,'94e3ec');
        if(j%4===0)box(j,.018,z+i*(gaps+.14),.51,.066,.175,'73fff5',0,0,0,1);
      }
    }
    for(const sign of [-1,1])for(let i=0;i<67;i++){
      const z=12-i*1.19,r=2.6+rnd()*6.51;
      if(!ice(z)){
        pine(sign*(10.81+rnd()*8),z,r);
        if(i%4===0){
          const x=sign*(8.82+rnd());
          box(x,.35,z,1.24,.744,1.81,'5c678b');
          box(x,.771,z,1.28,.21,1.87,'e8fcff');
          rocks.push({x,z});
        }
        if(i%7===1){
          const x=(i%5-2)*2.91;
          if(pups.every(q=>hypot(q.x-x,q.z-z)>2.5)&&abs(x)>2&&rivers.every(q=>abs(q-z)>4.11)){
            pine(x,z,r*.58);rocks.push({x,z});
          }
        }
      }
      if(i%3===1)stone(sign*19,-1,z,5.2,r*1.6,7.33,'283662',z,.17,.28);
    }
    for(let j=0;j<22;j++){
      const x=rnd()*72-36,z=-71-rnd()*4,h=7+rnd()*13;
      stone(x,0,z,9,h,11,'223461',j);
      stone(x,h*.67,z,4.1,h*.45,4.93,'f6f9ff',j);
    }
    for(const k of [spawn,...pups,home]){
      const x=k.x+1.98,z=k.z;
      for(let i=0;i<8;i++)box(x+.54*cos(i*pi/4),.122,z+.54*sin(i*pi/4),.236,.259,.249,'51506b',i);
      for(const d of [-1,1])box(x,.18,z,.203,.146,1.14,'673533',d*.864);
      for(const v of [-1,1]){
        box(x+v*.96,1,z+1,.071,2,.071,'553453');
        box(x+v*.96,1.74,z+1,.281,.38,.28,'ffbe61',0,0,0,1);
      }
    }
    for(const i of [-1,1]){
      const x=home.x+i*3;
      w.cottage(x,0,-58.12,.17*i,1.77,'dcecff','9e6e50');
    }
  });
  function fire(k,t){
    const x=k.x+1.98,z=k.z;
    if(Math.abs(z-w.camera.eye[2])>27)return;
    w.pointLight(x,1.24,z,4.68,'ff792a',1.25+.16*sin(t*5));
    glow(x,.92,z,1.99,'ff7e35',.61);
    for(let i=0;i<9;i++){
      const f=(t*1.22+.134*i)%1,r=.34*(1-f);
      box(x+.19*cos(i+t*5),.234+f*1.06,z+.183*sin(i*4),r,r*1.87,r,i%2?'ff9026':'ffec6b',0,0,0,1);
      box(x+.3*sin(i),1.2+f,z+.27*cos(i),.043,.062,.044,'ffca48',0,0,0,1);
    }
  }
  function update(dt){
    w.update(dt);
    howl-=dt;echo-=dt;jump-=dt;grace-=dt;
    if(p.pressed('V')&&howl<=0){howl=4.2;echo=3.4;p.tone(316,.93,'triangle');p.tone(479,.89);}
    if(p.pressed('X'))jump=.136;
    const [dx,dz]=w.directions(p.target,0,65),moving=hypot(dx,dz)>.04;
    motion=mix(motion,moving?1:0,.21);
    if(moving){
      a=turn(a,Math.atan2(-dx,-dz),.275);trot+=dt*12.1;
      x=limit(x+dx*dt*6.6,-9.29,9.29);z=limit(z+dz*dt*6.6,-60,9);
      const obj={x,z};
      for(const r of rocks)w.avoid(obj,r.x,r.z,1.04);
      x=obj.x;z=obj.z;
      if(!air&&(step-=dt)<=0){steps.push({x,z,a,trot});step=.212;if(steps.length>23)steps.shift();}
    }
    if(!air&&!ice(z))grace=.109;
    if(jump>0&&grace>0){air=true;jump=grace=0;yv=6.273;p.tone(487,.106);}
    if(air||ice(z)){
      air=true;yv-=14*dt;y+=yv*dt;
      if(y<=0&&!ice(z)&&yv<0&&y>-.68){air=false;y=yv=0;}
      if(y<-.72){
        w.spark(x,-.19,z,'80f7ff',19,2.52,7);
        const q=pack.at(-1)||spawn;
        x=q.x;z=q.z;y=yv=0;air=false;path.length=0;
        if(!p.free)stamina--;p.tone(143,.29);
        p.say(tr('落水 · 在岸边起跳','Jump just before the edge'),1.27);
      }
    }
    if(moving||air||!path.length){
      path.unshift({x,y,z,a,trot});
      if(path.length>66)path.pop();
    }
    if(pack.length<3){
      for(const q of pups)if(!q.rescued&&hypot(x-q.x,z-q.z)<1.52){
        q.rescued=true;pack.push(q);rescue=pack.length;
        p.tone(588+81*rescue,.242);p.say(tr('伙伴归队  ','Pack reunited  ')+rescue+' / 3');
        w.spark(q.x,.93,q.z,'ffd38b',21,2,3);
      }
    }
    mark=pups.find(q=>!q.rescued)||home;
    if(!p.free){
      if(stamina<=0||p.hard&&p.time>=90)p.done(false,rescue+' / 3');
      else if(rescue===3&&hypot(home.x-x,home.z-z)<2.26)p.done(true,tr('全员回营','Pack home')+'  ·  '+w.clock(p.time));
    }
  }
  function draw(){
    const t=p.time,call=ramp((howl-3.41)*3);
    w.options.cutaway=t?1.42:0;
    const cover=[2.21,1.32,1.47];
    w.begin(t?[x,3.61+.198*y,z+7.19]:cover,t?[x,1.061+y*.26,z-2.69]:[-.36,1,5.12],t?55:36,0,[x,y+.78,z]);
    for(const q of [spawn,...pups,home])fire(q,t);
    wolf(x,y,z,t?a:-.24,trot,1,0,call);
    for(const [i,q] of pups.entries()){
      if(!q.rescued){
        if(!t||z-q.z>39)continue;
        wolf(q.x,.021*sin(t*3),q.z,pi-.38,0,.68,i+1,call);
        w.circle(q.x,.047,q.z,1.12,'6dffff');
        w.shard(q.x,1.83+sin(t*2)*.126,q.z,.582,'75fff1');
      }
    }
    if(!t)wolf(-1.22,.09,4.67,-.21,0,.54,2,.2);
    for(let j=0;j<pack.length;j++){
      const m=path[Math.min(path.length-1,(j+1)*19)];
      if(m)wolf(m.x,m.y,m.z,m.a,m.trot,.651,j+1,call);
    }
    for(const [i,f] of steps.entries())if(!ice(f.z))at(f.x,.021,f.z,f.a,0,0,()=>{
      for(const j of [-1,1])box(j*.182,0,j*.159,.169,.009,.242,'719fdf');
    });
    if(echo>0){
      const d=hypot(mark.x-x,mark.z-z),L=Math.min(27,d);
      for(let j=.6;j<L;j+=.91){
        const xx=mix(x,mark.x,j/d),zz=mix(z,mark.z,j/d),y=.19+.089*sin(j*4-t*5);
        box(xx,y,zz,.105,.104,.105,'6effff',j,0,0,1);
        glow(xx,y,zz,.55,'43eafc',.78);
      }
      w.circle(x,.07,z,(3.42-echo)*2.12,'9cfaff');
    }
    for(let i=0;i<232;i++){
      const X=17*sin(i*3.981)+.91*sin(i+t),Y=12-(i*3.188+t*.74)%12,D=z-18+24*cos(i*78.1);
      const r=.017+(i%5)*.005;
      box(X,Y,D,r,r,r,'eefaff',i,t,0,1);
    }
    w.finish();p.stats(rescue+' / 3',Math.max(0,stamina),w.clock(p.hard&&!p.free?90-t:t));
    if(!t)return;
    if(!p.free)w.marker(mark.x,2.05,mark.z,(rescue===3?tr('营地 ','Camp '):'')+Math.ceil(hypot(x-mark.x,z-mark.z))+' m','#70fffb',true);
    w.gauge(24,507,169,1-howl/4.2,'#62f8ff',tr('长嚎','Howl'));
    if(!air&&rivers.some(q=>abs(q-z)<gaps+3.25)){
      p.box(375,452,210,48,'#192346d9',13);
      p.text(tr('助跑起跳','Run and jump'),480,477,23,'#fff4c1');
    }
  }
  return {draw,update};
});
})();
