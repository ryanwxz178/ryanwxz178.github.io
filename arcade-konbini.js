/* Run a sea-facing corner shop. The six counter positions are also projected hit targets. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tone,tint}=Arcade3D;
Arcade.add('konbini',p=>{
  const w=kit(p,{sky:'5889c5',horizon:'ffa678',light:'ffe1aa',shade:'aea5ab',sun:[-.43,.24,-.86],
    radius:13,range:86,swell:.56,reflect:true,water:0,glow:.84,grade:[.4,.41,1.08,.15]});
  const {at,tr,box,post,bevel,bar,pebble,ball,bush,glow,rnd,stone}=w;
  const red='df5036',blue='158680',white='fff5ce',dark='352837',wood='ad5e38',metal='51455b';
  const list=[tr('饭团','Rice'),tr('牛奶','Milk'),tr('布丁','Flan'),tr('汽水','Soda'),tr('可颂','Roll'),tr('苹果','Apple')];
  const colors=['ffe7af','80d5ff','f8bc3b','55dbbe','ff9052','fa6560'],prices=[9,6,8,5,11,4];
  const pt=i=>[(i%3-1)*2.18-.81,1.48,(i<3?.59:2.29)];
  const cap=p.hard?2:3,stock=Array(6).fill(cap),need=p.hard?14:9;
  const demand=p.seed(62897+531*p.round),orders=Array.from({length:need},(_,i)=>{
    const n=p.hard?3+(i%2):i<2?2:3;
    return Array.from({length:n},(_,j)=>({id:Math.floor(demand()*6),packed:false}));
  });
  let order=0,select=0,cash=0,streak=0,timer=p.hard?70:77,next=0,miss=0,put=0,refill=0,marked=0;
  let hit=[],lastChange=0;
  function product(id,x,y,z,a,scale){
    at(x,y,z,a,0,0,()=>{
      if(id===0){
        w.mesh('spire',0,.414,0,.626,.833,.423,white,pi/4);
        bevel(0,.222,0,.662,.39,.418,white);
        bevel(0,.197,.01,.319,.421,.51,'233938');
        pebble(0,.399,.174,.094,.1,.072,red);
      }else if(id===1){
        bevel(0,.417,0,.467,.834,.444,'ecfbff');
        for(const j of [-1,1])box(0,.927,j*.099,.468,.077,.353,'1c86c6',0,j*.73);
        box(0,1.082,0,.465,.094,.05,white);
        box(0,.31,0,.49,.362,.466,'36a6ea');
        ball(0,.451,.247,.111,.164,.04,white);
        box(0,.773,0,.481,.081,.461,red);
      }else if(id===2){
        w.drum(0,.228,0,.378,.461,.378,'ffbd27');
        post(0,.443,0,.325,.129,'ab4522');
        post(0,.031,0,.414,.076,'fff1bc');
        for(let j=0;j<5;j++)pebble(.082*cos(j*tau/5),.531,.082*sin(j*tau/5),.129,.106,.146,white);
        ball(.012,.688,0,.125,.133,.131,red);
      }else if(id===3){
        w.wheel(0,.381,0,.268,.743,.268,'1dbcb6',0,0,0,4);
        for(const h of [.06,.76])post(0,h,0,.278,.088,'dedad7',4);
        for(const s of [-1,1])post(0,.397+.21*s,0,.273,.067,white);
        ball(.033,.414,.221,.168,.168,.052,'ffde3c');
        pebble(.071,.558,.229,.082,.037,.038,'438736');
        w.ring(.026,.823,0,.056,.091,.063,metal,0,pi/2);
      }else if(id===4){
        for(let j=-3;j<=3;j++){
          const q=1-.11*Math.abs(j);
          ball(j*.132,.227*q+.03,.041*j*j-.162,.176*q,.216*q,.26*q,j%2?'eda236':'d66a21',-.27*j);
          pebble(j*.136,.354*q+.046,.052*j*j-.153,.083*q,.067*q,.192*q,'ffc260',-.28*j);
        }
      }else{
        for(const i of [-1,1])ball(i*.132,.354,0,.298,.356,.357,'f1391f',0,0,-.221*i,4);
        bar([0,.59,0],[.025,.867,-.033],.034,'72311f');
        pebble(.166,.78,-.021,.174,.078,.062,'76af35',0,0,.36);
        pebble(-.161,.552,.286,.079,.051,.022,'ffd9ba',0,0,.43);
      }
    },scale);
  }
  function guest(i,x,z,angle,scale){
    const col=['f98636','57b5c9','fdc742','dc5a61','899eb0','3c9e83'][i%6],t=p.time;
    const hair=['4a2d31','672e28','2a2534','995d47'][i%4],skin=['ffb885','f1a979','c78460'][i%3];
    const blink=(t+.48+i*2.384)%3.6<.131;
    at(x,.04+.027*sin(t*3.6+i),z,angle,0,0,()=>{
      for(const j of [-1,1]){
        bevel(j*.191,.493,0,.266,.981,.344,'373954');
        bevel(j*.188,.103,.064,.321,.182,.509,white);
        bar([j*.418,1.73,0],[j*.548,1.162,.227],.134,col);
        ball(j*.545,1.14,.222,.151,.158,.153,skin);
      }
      bevel(0,1.407,0,.883,1.042,.618,col);
      w.drum(0,1.961,0,.251,.212,.24,white);
      box(0,1.55,.326,.361,.161,.052,white,0,0,.14);
      at(0,2.36,0,.16*sin(t*1.9),.012,.033*cos(t*2.1),()=>{
        bevel(0,0,0,1.063,.949,.947,skin);
        bevel(0,.363,-.084,1.128,.441,.982,hair);
        bevel(0,.054,-.315,1.119,.834,.539,hair);
        for(const j of [-1,1]){
          ball(j*.543,-.03,.013,.103,.137,.122,skin);
          pebble(j*.229,-.062,.483,.052,blink?.016:.087,.029,dark);
          pebble(j*.31,-.156,.475,.069,.042,.021,'f38368');
          bevel(.471*j,.111,.22,.184,.389,.531,hair);
        }
        for(let k=-2;k<=2;k++)bevel(k*.195,.3,.399,.211,.276+.048*cos(k*5+i),.213,hair,0,0,.117);
        if(i%2===0){
          post(0,.622,0,.69,.218,i%4?red:blue,0,'drum');
          post(0,.577,0,.83,.132,'ffc659');
          bar([-.405,.591,.69],[.405,.591,.69],.029,i%4?red:blue);
        }else{
          for(const j of [-1,1])w.ring(.23*j,-.062,.518,.156,.16,.151,metal);
          box(0,-.051,.52,.174,.027,.021,metal);
        }
        box(0,-.231,.477,.16,.034,.032,dark);
      });
    },scale);
  }
  w.fixed(()=>{
    w.water(0,0,-42,199,118,'217e9c');
    for(let j=0;j<17;j++){
      const x=rnd()*64-32;stone(x,0,-36-rnd()*12,5,rnd()*5.46,5,'604c72',j);
    }
    box(0,-.17,0,22,.45,14,'efd6a1',0,0,0,5);
    box(0,-.78,0,24,1.42,14,'bd8257');
    box(0,5.97,-.73,18,.443,10.51,'edb585');
    box(0,4.53,-5.82,18,1.18,.341,white);
    for(const j of [-1,1])box(0,4.631+j*.316,-5.627,18,.25,.051,j>0?red:blue);
    for(let i=-2;i<=2;i++)box(i*4.5,2.81,-5.76,.188,5.52,.272,wood);
    for(const j of [-1,1])box(0,1.21+j*.268,-6.847,23,.095,.074,white);
    for(let j=-5;j<=5;j++)post(j*1.961,.733,-6.842,.055,1.48,metal);
    for(let i=-3;i<=3;i++){
      bar([i*2.5,6,-3.41],[i*2.5,4.12,-3.41],.031,metal);
      w.cone(i*2.5,4.01,-3.41,.496,.51,.496,i%2?red:blue);
      ball(i*2.5,3.77,-3.41,.254,.196,.254,'fff5ae',0,0,0,1);
    }
    for(const s of [-1,1]){
      at(s*5.54,0,-2.16,-s*.741,0,0,()=>{
        box(0,1.931,0,2.911,3.86,.88,blue);
        for(let row=0;row<5;row++){
          box(0,.342+row*.667,.62,3.02,.118,.72,white);
          for(let j=0;j<8;j++){
            const c=[red,'f3c951','62c4dc','9eda6a','ffd4a7'][(Math.floor(j/2)+row)%5];
            post((j-3.5)*.33,.628+row*.664,.64,.142,.436,c,0,'pole');
            post((j-3.5)*.33,.847+row*.664,.64,.094,.097,white,0,'pole');
          }
        }
        box(0,3.757,.543,2.92,.47,.13,red);
        for(let j=-2;j<=2;j++)box(.478*j,3.753,.617,.328,.17,.054,white);
      });
    }
    bevel(0,.69,1.666,10.51,1.363,3.867,'8e422b',0,0,0,8);
    box(0,1.362,1.681,10.61,.146,4.02,'f8bb76',0,0,0,8);
    for(let j=0;j<6;j++){
      const [x,y,z]=pt(j);
      bevel(x,y,z,2.05,.157,1.48,wood);
      bevel(x,y+.079,z,1.92,.098,1.391,'ffedc1');
    }
    at(3.47,1.469,1.493,-.257,0,0,()=>{
      bevel(0,.281,0,1.82,.535,1.45,white);
      bevel(0,.883,-.32,1.69,1.079,.362,metal,0,-.312);
      box(0,.94,-.127,1.43,.771,.051,'164552',0,-.312);
      for(let i=0;i<4;i++)for(let j=0;j<2;j++)box(i*.337-.516,.582,.27+j*.29,.28,.109,.222,i===3?red:blue);
    });
  });
  function mistake(){
    streak=0;miss=.44;timer-=2.5;p.tone(129,.24);p.say(tr('拿错了  −2.5 秒','Wrong item  −2.5s'),.84);
  }
  function pick(i) {
    if(next>0||refill>0)return;
    select=i;
    if(!stock[i]){refill=.81;marked=i;p.tone(234,.17);return;}
    const item=orders[order].find(q=>q.id===i&&!q.packed);
    if(!item){mistake();return;}
    item.packed=true;put=.33;stock[i]--;marked=i;p.tone(566+orders[order].filter(q=>q.packed).length*89,.135);
  }
  function ring(){
    if(next>0||refill>0)return;
    if(!orders[order].every(q=>q.packed)){p.say(tr('还有商品没拿','Check the basket'),.8);p.tone(248);return;}
    const value=orders[order].reduce((n,q)=>n+prices[q.id],0);
    cash+=value;lastChange=value;streak++;next=.78;timer+=Math.min(1.68,streak*.47);
    p.tone(928,.27);w.spark(3.57,2.53,1.49,'ffda68',16,1.87,6);
  }
  function update(dt){
    w.update(dt);
    put-=dt;miss-=dt;
    if(next>0){
      next-=dt;
      if(next<=0&&++order===need){p.done(true,need+tr(' 单',' orders')+'  ·  ¥'+cash);return;}
      return;
    }
    if(refill>0&&(refill-=dt)<=0){stock[marked]=cap;p.tone(746);}
    timer-=dt;
    if(timer<=0){p.done(false,order+' / '+need+' · ¥'+cash);return;}
    select=(select+6+p.step('L','R')+3*p.step('U','D'))%6;
    if(p.tap){
      const q=p.tap;
      if(q.x>729&&q.y>148)ring();
      else{
        const cell=hit.filter(m=>Math.abs(q.x-m.x)<101&&Math.abs(q.y-m.y)<89)
          .sort((a,b)=>p.dist(a,q)-p.dist(b,q))[0];
        if(cell)pick(cell.i);
      }
    }else if(p.pressed('X'))pick(select);
    else if(p.pressed('V'))ring();
  }
  function draw(){
    const t=p.time,current=orders[Math.min(order,need-1)],done=current.every(q=>q.packed);
    const dusk=ramp(t/95);
    w.options.sky=tint('7093cf','1e2552',dusk);
    w.options.horizon=tint('ffbd81','c66971',dusk);
    w.options.shade=tint('aaa7af','848293',dusk);
    w.begin(t?[.22,6.91,7.7]:[2.262,3.88,7.67],t?[.12,1.783,.89]:[-.2,1.991,.116],t?39:38);
    for(let i=-2;i<=2;i++)glow(i*2.5,3.68,-3.41,1.15,'ffce6f',.55);
    w.pointLight(-2.2,4.27,.31,5.8,'ffdda4',.7);
    w.pointLight(2.4,3.76,1,5.1,'fff0b6',.57);
    for(let i=0;i<3;i++){
      const x=-11+((t*.41+i*10)%24),z=-16-i*4;
      w.drum(x,.08,z,1.04,.62,2.91,'864227',pi*.5);
      post(x,1.94,z,.043,3.9,wood);
      w.mesh('spire',x+.574,2,z,.96,3,.118,white);
    }
    for(let i=3;i>=0;i--){
      const j=i-(next>0?1-next/.78:0);
      const x=-.66+2.04*j,z=-.994-.58*j;
      guest(order+i,x,z,.117+j*-.09,1.163);
    }
    hit=[];
    for(let i=0;i<6;i++){
      const [x,y,z]=pt(i);
      hit.push({...w.project(x,1.834,z),i});
      const n=stock[i];
      for(let j=0;j<n;j++)product(i,x+(j-(n-1)*.5)*.552,y+.131+(i===marked&&put>0?put*.36:0),z+.068*sin(j),.18*sin(j+i),.774);
      if(t&&select===i)for(const s of [-1,1]){
        const c=miss>0?'ff3322':'ffef48';
        box(x+s*.986,y+.17,z,.066,.061,1.481,c,0,0,0,1);
        box(x,y+.176,z+s*.69,2.01,.062,.059,c,0,0,0,1);
      }
    }
    w.finish();
    p.stats(order+' / '+need,'¥'+cash,w.clock(timer));
    if(!t)return;
    const q=w.project(3.443,2.36,1.32);
    const cost=current.reduce((sum,item)=>sum+(item.packed?prices[item.id]:0),0);
    p.box(q.x-66,q.y-24,132,50,'#11353b',9);
    p.text('¥ '+cost,q.x,q.y,28,'#98ffc2');
    p.box(750,400,170,62,done?'#12483a':'#372741de',16);
    p.text(next>0?'+ ¥'+lastChange:tr('结账  V','Till  V'),835,432,24,done?'#9fffd2':'#ffe7a6');
    for(const m of hit){
      const i=m.i,n=stock[i],hot=refill>0&&marked===i;
      const label=hot?tr('补货中','Filling'):n?list[i]+' ×'+n:tr('点此补货','Refill');
      p.box(m.x-63,m.y+38,126,37,n?'#291f30ec':'#b03328',9);
      p.text(label,m.x,m.y+57,19,n?'#'+colors[i]:'#fff');
      if(hot)w.gauge(m.x-52,m.y+71,104,1-refill/.81,'#fff9ae');
    }
    p.box(15,15,149,54,'#212033e8',13);
    p.text(w.clock(timer),89,43,24,timer<16?'#ff7245':'#fffbd7');
    const W=current.length*139+12;
    p.box(480-W/2,15,W,62,'#212033e8',15);
    for(const [i,item] of current.entries()){
      const X=480-W/2+75+i*139;
      p.box(X-64,23,129,45,item.packed?'#396b59':'#'+colors[item.id],10);
      p.text(item.packed?'✓ '+list[item.id]:list[item.id],X,46,22,item.packed?'#c3ffd3':'#301a29');
    }
    p.box(798,15,143,54,'#212033e8',13);
    p.text(tr('连单 ','Streak ')+streak,869,42,20,'#fffaca');
  }
  return {draw,update};
});
})();
