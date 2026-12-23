/* A compact switchback defence. Every turret tracks a vehicle along the measured road. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,turn,tone,tint}=Arcade3D;
const {hypot,atan2,abs}=Math;
Arcade.add('garrison',p=>{
  const w=kit(p,{sky:'479ac5',horizon:'ffd695',light:'ffdfae',shade:'aa9296',sun:[-.71,.68,-.21],
    range:71,radius:17,grade:[.47,.39,1.08,.21]});
  const {at,box,post,bevel,bar,ball,stone,glow,rnd,tr}=w;
  const route=[[-13,-6],[7.6,-6],[7.6,-1.18],[-7.29,-1.18],[-7.29,4.76],[8.83,4.76]];
  const len=[0];
  for(let i=1;i<route.length;i++)len.push(len[i-1]+hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]));
  const length=len.at(-1),sand='e79e59',iron='343747',black='292135',light='ffe8ad',blue='36b8ce',red='d84229';
  const mount=[[.54,-3.61,0],[5,-3.5,1],[-5.38,1.48,2],[-4.31,-3.63,0],[5.7,1.81,2],[.66,1.847,1],[9.75,-3.28,0],[-9.64,1.78,0]];
  const kinds=[tr('连射炮','Rapid'),tr('榴弹炮','Blast'),tr('冰冻塔','Frost')],inks=['4c9fe3','fa9246','76ffec'];
  const pads=mount.map(([x,z,type],i)=>({x,z,type,i,lv:0,cd:0,a:0,fire:0}));
  const enemies=[],salvos=[],waves=p.hard?4:3;
  let heart=8,cash=16,current=0,cooldown=0,support=0,wave=0,delay=2.6,spawn=0,sent=0,between=true,eliminated=0,rumble=0;
  const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
  const price=b=>[6,8,11,0][b.lv];
  const radius=b=>(b.type===1?5.24:4.38)+.42*b.lv;
  function onRoad(s){
    let i=len.findIndex(v=>v>s);if(i<0)i=len.length-1;if(i===0)i=1;
    const k=(s-len[i-1])/(len[i]-len[i-1]);
    const [x,z]=route[i-1],[u,v]=route[i];
    return {x:mix(x,u,k),z:mix(z,v,k),a:atan2(x-u,z-v)};
  }
  function build(b){
    if(!price(b)){p.say(tr('已满级','Fully upgraded'),.63);return;}
    if(price(b)>cash){p.say(tr('补给不足','Need more supplies'),.65);p.tone(189);return;}
    cash-=price(b);b.lv++;b.fire=0;
    p.tone(322+b.lv*109);w.spark(b.x,1,b.z,inks[b.type],11,2.07,5);
  }
  function damage(q,power){
    if(q.dead)return;
    q.hp-=power;q.flash=.089;
    if(q.hp<=0){
      q.dead=true;cash+=q.heavy?5:2;eliminated++;
      w.spark(q.x,.672,q.z,'ffa328',19,3.36,9,.091);p.tone(179,.12,'triangle');
    }
  }
  function deploy(){
    const last=9+wave*2;
    const heavy=wave===waves?(sent===last-1||sent===last-4):wave>1&&sent===last-1;
    const quick=sent%4===1&&!heavy;
    const hp=(p.hard?1.28:1)*(10+6*wave)*(heavy?3.91:quick?.72:1);
    enemies.push({...onRoad(0),hp,top:hp,s:0,slow:0,flash:0,quick,heavy,speed:(heavy?2.08:quick?3.96:2.79)+wave*.17});
    sent++;spawn=wave===waves?.718:.875;
  }
  function update(dt){
    w.update(dt);cooldown-=dt;support-=dt;rumble-=dt;
    const d=p.step('L','R')+p.step('U','D')*2;
    current=(current+d+8)%8;
    if(p.tap){
      const q=pads.find(q=>p.dist(w.project(q.x,.69,q.z),p.tap)<48);
      if(q){if(current===q.i)build(q);else current=q.i;}
      else if(p.tap.x<337&&p.tap.y>441)build(pads[current]);
    }
    if(p.pressed('X'))build(pads[current]);
    if((p.pressed('V')||p.tap&&p.tap.x>753&&p.tap.y>447)&&cooldown<=0){
      if(enemies.length){
        cooldown=17;support=1.312;rumble=.28;p.tone(172,.72,'triangle');
        for(const q of enemies){damage(q,22+wave*2);q.slow=2.433;}
      }else p.say(tr('等待车队出现','Wait for the convoy'),.77);
    }
    if(between){
      delay-=dt;
      if(delay<=0){wave++;sent=0;spawn=0;between=false;p.note(292,.58);}
    }
    if(!between&&sent<9+wave*2&&(spawn-=dt)<=0)deploy();
    for(const q of enemies){
      if(q.dead)continue;
      q.flash-=dt;q.slow-=dt;
      q.s+=dt*q.speed*(q.slow>0?.49:1);
      Object.assign(q,onRoad(q.s));
      if(q.s>=length){
        heart-=q.heavy?3:1;q.dead=true;rumble=.347;w.spark(q.x,.5,q.z,red);p.tone(95,.42);
      }
    }
    for(const b of pads){
      if(!b.lv)continue;
      b.cd-=dt;b.fire-=dt;
      const target=enemies.filter(q=>!q.dead&&dist(q,b)<radius(b)).sort((a,b)=>b.s-a.s)[0];
      if(!target)continue;
      const angle=atan2(b.x-target.x,b.z-target.z);
      b.a=turn(b.a,angle,.341);
      if(b.cd<0&&cos(angle-b.a)>.925){
        b.fire=.12;b.cd=[.31,1.17,.674][b.type]*(1.083-b.lv*.107);
        salvos.push({source:b,dest:target,t:0,span:b.type===1?.402:.137,damage:[2.31,7.61,1.79][b.type]*(b.lv*.721+.31)});
      }
    }
    for(let i=salvos.length-1;i>=0;i--){
      const shot=salvos[i],q=shot.dest;
      if((shot.t+=dt)<shot.span)continue;
      salvos.splice(i,1);
      if(shot.source.type===0)damage(q,shot.damage);
      else for(const b of enemies)if(dist(q,b)<(shot.source.type===2?2.56:2.12)){
        damage(b,shot.damage);if(shot.source.type===2)b.slow=1.621;
      }
      w.spark(q.x,.59,q.z,inks[shot.source.type],4,1.35,5,.059);
    }
    for(let i=enemies.length-1;i>=0;i--)if(enemies[i].dead)enemies.splice(i,1);
    if(heart<=0){p.done(false,eliminated+tr(' 辆拦截',' stopped'));return;}
    if(!between&&sent===9+wave*2&&!enemies.length){
      if(wave===waves){p.done(true,eliminated+tr(' 辆拦截',' stopped')+'  ·  '+w.clock(p.time));return;}
      between=true;delay=3.01;cash+=5;p.say(tr('增援补给  +5','Reinforcements  +5'));p.tone(622,.26);
    }
  }
  w.fixed(()=>{
    box(0,-.361,0,120,.649,120,sand,0,0,0,7);
    for(let j=0;j<118;j++){
      const a=tau*rnd(),r=14.6+23*rnd(),x=cos(a)*r,z=sin(a)*r;
      const h=1.9+rnd()*6;
      if(z>7&&abs(x)<13.5)continue;
      for(let k=0;k<3;k++)w.column(x,h*(k*.278+.14),z,2.62-k*.37,h*.342,2.13-k*.28,['b85535','c36435','ff9952'][k],a,0,.042,7);
      post(x,h*.871,z,1.686,.243,'ffc171',0,'pole');
    }
    for(let i=0;i<802;i++){
      const x=(rnd()-.5)*32,z=(rnd()-.5)*24;
      const r=.04+rnd()*.144;
      stone(x,-.036,z,r,r*.731,r*.79,i%3?'bd743f':'ffc37b',z);
    }
    for(let i=1;i<route.length;i++){
      const [x,z]=route[i-1],[a,b]=route[i],d=len[i]-len[i-1],yaw=x===a?0:pi/2;
      box((x+a)/2,0,(z+b)/2,1.96,.03,d+1.251,'ae693c',yaw,0,0,7);
      for(let j=0;j<d;j+=.986){
        const q=onRoad(len[i-1]+j);
        for(const s of [-1,1]){
          box(q.x+s*.321*cos(q.a),.021,q.z-s*.321*sin(q.a),.212,.016,.914,'824f30',q.a);
          if(j%2<1)box(q.x+s*.972*cos(q.a),.108,q.z-s*.971*sin(q.a),.132,.2,.34,'ffd775',q.a);
        }
      }
    }
    for(const i of [-1,1])for(let j=0;j<12;j++){
      const x=rnd()*22-11,z=i*(7.273+rnd()*2.11);
      post(x,.382,z,.115,1.12,'639459',0,'pole');
      for(const d of [-1,1]){
        bar([x,.231,z],[x+d*.28,.413,z],.081,'487754');
        post(x+.27*d,.551,z,.067,.39,'527f40',0,'pole');
      }
    }
    bevel(9.362,.702,4.66,2.579,1.365,3.238,blue);
    bevel(9.486,1.46,4.66,2.739,.58,3.3,iron);
    bar([9.5,1.76,4.66],[9.5,3.573,4.66],.054,iron);
    box(9.943,3.144,4.66,.961,.574,.051,'32efe6');
    for(const q of pads){
      post(q.x,.131,q.z,1.171,.236,iron,0,'drum');
      post(q.x,.286,q.z,1.028,.141,'755947');
      for(let i=0;i<8;i++)box(q.x+.882*sin(i*pi/4),.376,q.z+.882*cos(i*pi/4),.207,.062,.181,inks[q.type],i*pi/4);
    }
  });
  function tank(q){
    at(q.x,.081,q.z,q.a,0,0,()=>{
      const col=q.flash>0?'ffea9e':q.slow>0?'41b8d1':q.heavy?'8f2630':red;
      for(const s of [-1,1]){
        bevel(.41*s,.185,0,.253,.343,1.39,black);
        for(let j=-2;j<=2;j++)w.pole(s*.528,.21,j*.231,.125,.047,.129,'805e46',0,0,pi/2);
      }
      bevel(0,.378,0,.913,.286,1.294,col);
      box(0,.519,0,.368,.042,1.167,'eea354');
      bevel(0,.623,.053,.711,.324,.727,col);
      bar([0,.679,0],[0,.72,-.931],.108,iron);
      box(0,.73,-.874,.227,.224,.281,black);
      box(0,.648,.413,.381,.149,.057,light,0,0,0,1);
    },q.heavy?1.33:q.quick?.759:.96);
  }
  function tower(b){
    const c=inks[b.type];
    post(b.x,.561,b.z,.826,.512,'e1dcc1',0,'drum');
    post(b.x,.877,b.z,.674,.183,iron);
    at(b.x,.912,b.z,b.a,0,0,()=>{
      bevel(0,.303,.087,.97,.63,.917,c);
      for(let i=0;i<b.lv;i++)box(-.219+i*.211,.432,.55,.124,.212,.073,white);
      if(b.type===2)ball(0,.668,0,.27,.272,.27,'69fdff',0,0,0,14);
      const barrels=b.type===0?2:1;
      for(let i=0;i<barrels;i++){
        const x=barrels===2?(i-.5)*.421:0,z=b.fire>0?-.99:-1.226;
        const r=b.type===1?.21:.107;
        bar([x,.314,-.367],[x,.582,z],r,iron);
        bar([x,.523,z+.171],[x,.598,z],r*1.327,c);
        if(b.fire>0)glow(x,.61,z,1.08,'ffcb51',1.32);
      }
    });
  }
  function draw(){
    const t=p.time,b=pads[current];
    w.begin(t?[.53,20.57,16.334]:[-10.91,8.34,12.727],t?[0,.1,-.71]:[-.561,.77,-1.968],t?39:42.56,rumble>0?.009*sin(t*86):0);
    if(!t){
      for(const [i,b] of pads.entries())if(i!==4)tower({...b,a:.551+i*.371,lv:2});
      for(let j=0;j<13;j++)tank({...onRoad(5+j*4.09),heavy:j%5===1});
    }else{
      for(const q of pads)if(q.lv)tower(q);
      for(const q of enemies)tank(q);
      w.circle(b.x,.134,b.z,radius(b),'fff7b5');
      w.circle(b.x,.389,b.z,1.189,'ffda5e',.452);
    }
    for(const q of salvos){
      const a=q.source,b=q.dest,t=q.t/q.span;
      const x=mix(a.x,b.x,t),z=mix(a.z,b.z,t),h=mix(1.43,.61,t)+(a.type===1?2.6:.15)*sin(t*pi);
      w.ball(x,h,z,.146,.146,.146,inks[a.type],0,0,0,1);glow(x,h,z,.74,inks[a.type],.96);
    }
    if(support>0){
      const u=1.31-support,z=24*u-14;
      at(0,5.3,z,pi,.03,.122,()=>{
        bevel(0,0,0,.569,.51,3.76,'235c87');bevel(0,0,-.33,4.777,.21,.76,light);bevel(0,.15,1.363,1.938,.144,.472,light);
        for(const i of [-1,1])w.cone(i,.06,2.416,.182,3.81,.249,'fff1cb',0,pi/2,0,1);
      });
    }
    w.finish();
    p.stats(Math.max(0,heart),Math.min(wave+(between?1:0),waves)+' / '+waves,cash);
    if(!t)return;
    for(const q of enemies){
      const v=w.project(q.x,1.43,q.z);
      w.gauge(v.x-17,v.y,34,q.hp/q.top,q.slow>0?'#8ffefa':'#ff7d41');
    }
    for(const q of pads){
      if(q.lv&&b!==q)continue;
      const v=w.project(q.x,.56,q.z);
      if(!q.lv){
        p.dot(v.x,v.y,15,'#201f35b9');p.text('+',v.x,v.y-1,26,'#'+inks[q.type]);
      }
    }
    const x=30;
    p.box(15,462,334,64,'#152238f1',13);
    p.text(kinds[b.type]+'  Lv.'+b.lv,x+10,495,19,'#'+inks[b.type],'left');
    p.text(price(b)?(b.lv?tr('升级 ','Up '):tr('建造 ','Build '))+price(b):tr('满级','Max'),321,494,20,price(b)>cash?'#f88762':'#ffdd8a','right');
    p.box(738,462,207,64,'#172337ef',13);
    w.gauge(759,502,161,1-cooldown/17,'#8bfce8',cooldown>0?Math.ceil(cooldown)+' s':tr('支援就绪  V','Air cover  V'));
    if(between)p.text(tr('下一波  ','Next  ')+Math.ceil(delay),496,498,23,'#fff9de');
  }
  const white='fff9d9';
  return {draw,update};
});
})();
