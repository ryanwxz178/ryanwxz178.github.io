/* Three action games with independent movement, hit tests and win conditions. */
(() => {
'use strict';
const {sin,cos,PI,abs,hypot,atan2}=Math;

Arcade.add('ginger',p=>{
  const {c,box,poly,dot,glow,line,shade,clamp,seed,at,tr}=p;
  const sky=p.layer(({box,dot,glow,shade})=>{
    const rnd=seed(57);
    box(0,0,960,540,shade(0,450,'#282656','#764785','#f57c8e','#ffc17b'));
    for(let i=0;i<138;i++)box(Math.floor(rnd()*239)*4,Math.floor(rnd()*67)*4,3,3,'#fff9dfcc');
    glow(692,133,157,'#ffe89b8f');dot(692,133,74,'#fff2b0');
    for(let i=0;i<17;i++){
      const x=Math.floor(rnd()*220)*4,y=124+Math.floor(rnd()*32)*4;
      box(x,y,rnd()*118+55,6,'#fcad8e8c');box(x+16,y-7,rnd()*44+16,9,'#ed99a182');
    }
    for(let i=0;i<5;i++){
      const x=75+i*57,y=119-sin(i*2)*31;
      box(x,y,6,6,'#2c1947');box(x+6,y+4,6,6,'#2c1947');box(x+12,y,7,5,'#2c1947');
    }
  });
  const palette={'#':'#3a203b',o:'#ff8e32',w:'#fff1ce',r:'#ba472e',p:'#ff6c77'};
  const sprite=[
    '          #    # ',
    '         #o#  #o#',
    '  ##     #po##po#',
    ' #ww#   #oorooro#',
    ' #oo#   #ooooooo#',
    ' #rr#   #oo#ooo##',
    '  #oo###ooooowww#',
    '   #rrroorowwwpw#',
    '   #oorooorpppp# ',
    '   #oooooowwww#  ',
    '   #ooowwwwwwo#  ',
    '   #oo######oo#  ',
    '   #ww#    #ww#  ',
    '   ####    ####  '
  ];
  const rooftops=[
    [0,386,308],[405,330,224],[755,400,251],[1130,256,198],
    [1440,352,242],[1845,287,201],[2162,372,216],[2530,284,380]
  ].map(([x,y,w],i)=>({x,y,w,letter:i>=1&&i<=6}));
  const goal=2745;
  let x=142,y=386,dx=0,dy=0,dir=1,land=0,jumps=2,life=3,mail=0,cam=0,grounded=true,coyote=0;
  function update(dt){
    const axis=p.axis('L','R');
    if(axis)dir=axis;
    dx+=(axis*252-dx)*dt*14;
    if(grounded)coyote=.095;else coyote-=dt;
    if(!grounded&&coyote<=0)jumps=Math.min(jumps,1);
    if(p.pressed('X')&&jumps>0){
      jumps--;dy=-445;grounded=false;p.tone(jumps?421:612);
    }
    const last=y;
    x=clamp(x+dx*dt,30,2870);dy+=882*dt;y+=dy*dt;
    grounded=false;
    rooftops.forEach((r,i)=>{
      if(x>=r.x-12 && x<=r.x+r.w+12 && dy>=0 && last<=r.y && y>=r.y){
        y=r.y;dy=0;jumps=2;land=i;grounded=true;
      }
      if(r.letter&&abs(x-r.x-r.w/2)<45&&abs(y-r.y)<126){
        mail++;r.letter=false;p.tone(863);p.burst(x-cam,y-45,'#ffde7d',18,156);
      }
    });
    if(y>613) {
      life--;p.tone(142,.22);
      if(!life){p.done(false,tr('收集了 ','Collected ')+mail+' / 6');return;}
      const r=rooftops[land];x=r.x+r.w*.5;y=r.y;dx=dy=0;grounded=true;jumps=2;
    }
    if(abs(x-goal)<47&&grounded){
      if(mail===6)p.done(true,tr('六封信都送到了','All six letters delivered'));
      else p.say(tr('还有信件留在屋顶','Some letters are still on the rooftops'));
    }
    cam=clamp(x-269,0,1940);
  }
  function draw(){
    sky();
    for(let i=0;i<2;i++) {
      const rnd=seed(77171+i);
      for(let j=0;j<39;j++) {
        const a=Math.round(j*86-cam*(.11+i*.18)),h=68+Math.round(rnd()*38)*5-i*38,b=480-h;
        if(a< -105||a>964)continue;
        const col=i?'#38264f':'#68416d';
        box(a,b,94,h+63,col);box(a+11,b-28,33,28,col);box(a+28,b-60,3,60,col);
        box(a+27,b-61,5,4,'#ff8278');
        for(let k=0;k<4;k++)for(let l=0;l<12;l++)if((k*5+l*3+j)%7<3)box(a+9+k*20,b+14+l*24,10,13,i?'#fa93829b':'#ffb07483');
      }
    }
    c.save();c.translate(-Math.round(cam),0);
    for(const r of rooftops) {
      const {x,y,w}=r;
      if(x+w<cam||x>cam+970)continue;
      box(x,y,w,540-y,'#2c213f');box(x-6,y+6,w+12,12,'#974556');box(x-7,y,w+14,7,'#ffbd7c');
      for(let a=x+20;a<x+w-35;a+=45)for(let b=y+43;b<540;b+=71){
        box(a,b,27,41,'#171634');box(a+3,b+3,21,33,a%3?'#60364c':'#ffc672');box(a,b+16,27,4,'#352346');box(a+13,b,3,39,'#352346');
      }
      if(r.letter){
        const xx=x+w/2,yy=y-57+sin(x+p.time*3)*6;
        glow(xx,yy,57,'#ffe4a193');box(xx-23,yy-16,46,32,'#5c2b3d');
        box(xx-20,yy-13,40,26,'#fff5ce');line('#ca674d',3,xx-19,yy-11,xx,yy+3,xx+19,yy-11);
        box(xx-4,yy-3,8,8,'#ef5938');
      }
    }
    box(goal-6,201,14,84,'#39213d');box(goal-38,184,75,64,'#fb5148');box(goal-28,198,54,9,'#59213d');
    box(goal-43,180,85,8,'#ffd270');glow(goal,180,84,'#ffcf7b66');
    const step=grounded&&abs(dx)>20?Math.floor(p.time*10)%2:0;
    const size=p.cover?7:5;
    c.translate(p.featured?570:Math.round(x),p.featured?330:Math.round(y));c.scale(dir,1);
    for(let row=0;row<sprite.length;row++)for(let col=0;col<17;col++){
      const color=palette[sprite[row][col]];
      if(color)box((col-9+(row>10?(col<8?-1:1)*(grounded?step:2):0))*size,(row-14)*size,size,size,color);
    }
    c.restore();
    p.stats(mail+' / 6',life,clamp(Math.round((x-142)/(goal-47-142)*100),0,100)+'%');
  }
  return {draw,update};
});

Arcade.add('warden',p=>{
  const {box,poly,ring,line,dot,glow,shade,tr,at,seed,dist,tau,clamp,c}=p;
  const bg=p.layer(({box,poly,ring,line,dot,glow,shade,at})=>{
    const rnd=seed(33839);
    box(0,0,960,540,shade(0,540,'#191934','#535885','#202337'));
    glow(484,40,241,'#9cb0fd94');dot(484,49,61,'#ffecac');
    for(let j=-1;j<11;j++) {
      const x=j*107,y=(5+j*j*27)%68;
      if(abs(x-484)<89)continue;
      poly('#19142c',x-49,174,x-49,y+65,x-18,y+45,x,y-49,x+19,y+45,x+49,y+64,x+49,174);
      for(let i=-1;i<2;i++)box(x+24*i-7,y+76,12,35,'#f59465',6);
      box(x-1,y-65,3,29,'#19142c');box(x-7,y-57,15,3,'#19142c');
    }
    for(let j=0;j<10;j++)for(let i=-1;i<12;i++){
      const x=i*94+(j%2?46:0),y=137+j*43;
      box(x,y,92,41,['#333450','#30314e','#2c304a'][Math.floor(rnd()*3)],3);
      box(x+2,y+2,89,1,'#484866');
    }
    for(const r of [106,141,155])ring(480,331,r,'#887b846e',3);
    for(let k=0;k<16;k++)at(480,331,k*tau/16,1,()=>{
      poly('#b39c856b',-6,122,0,103,6,122,0,140);
      line('#92899845',2,0,106,0,51);
    });
    for(const x of [22,938])for(const y of [145,326,478]){
      box(x-18,y-17,36,45,'#151a30');box(x-23,y-19,46,12,'#736279');
      glow(x,y-27,70,'#ff805888');
      poly('#f9814b',x-13,y-19,x-3,y-59,x+13,y-19);
      dot(x,y-24,6,'#ffefa2',12);
    }
  });
  const hero={x:480,y:311};
  let warning=null, nextStrike=1.4;
  let wave=1,hp=6,cleared=0,it=0,swipe=0,facing=0;
  let enemies;
  function spawn(){
    const count=wave+3;
    enemies=Array.from({length:count},(_,i)=>{
      const boss=wave===3&&i===0,angle=(i+.4)*tau/count;
      return {x:480+315*cos(angle),y:321+138*sin(angle),hp:boss?9:wave,boss,phase:angle,stun:0};
    });
  }
  spawn();
  function update(dt){
    it-=dt;swipe-=dt;
    const ax=p.axis('L','R'),ay=p.axis('U','D'),speed=238/(hypot(ax,ay)||1);
    hero.x=clamp(hero.x+ax*speed*dt,48,912);hero.y=clamp(hero.y+ay*speed*dt,166,498);
    nextStrike-=dt;
    if(nextStrike<=0){
      warning={...hero,life:1.1};
      nextStrike=2.6;
    }
    if(warning && (warning.life-=dt)<=0){
      // The terminal frame still renders after a fatal strike.
      const impact=warning;
      warning=null;
      p.burst(impact.x,impact.y,'#ff6958',25,184);
      if(dist(impact,hero)<78){
        hp=Math.max(0,hp-2);it=1;p.tone(121,.21);
        if(!hp){p.done(false,tr('击退 ','Cleared ')+cleared);return;}
      }
    }
    const target=enemies.reduce((a,b)=>dist(a,hero)<dist(b,hero)?a:b);
    if(swipe<.09)facing=atan2(target.y-hero.y,target.x-hero.x);
    if(swipe<=0&&(p.key('X')||p.pressed('X'))){
      p.tone(292,.09,'triangle');swipe=.39;
      for(const q of enemies) {
        const d=dist(q,hero);
        if(d<=107+wave*14&&cos(atan2(q.y-hero.y,q.x-hero.x)-facing)>-.17){
          q.hp--;q.stun=.24;
          q.x=clamp(q.x+cos(facing)*24,35,925); q.y=clamp(q.y+sin(facing)*24,166,506);
          p.burst(q.x,q.y,'#fcbd6a',13,161);
          if(!q.hp)cleared++;
        }
      }
      enemies=enemies.filter(q=>q.hp>0);
      if(!enemies.length){
        if(wave===3){p.done(true,tr('钟声响起，长夜结束','The bell rings at dawn'));return;}
        wave++;hp=Math.min(6,hp+2);p.say(tr('第 '+wave+' 波 · 体力恢复','Wave '+wave+' · health restored'));spawn();it=1.1;
      }
    }
    for(const q of enemies){
      q.stun-=dt;
      if(q.stun>0)continue;
      const a=atan2(hero.y-q.y,hero.x-q.x),v=(q.boss?91:48+wave*13+11*cos(q.phase+p.time*2));
      q.x+=cos(a)*v*dt;q.y+=sin(a)*v*dt;
      for(const b of enemies) {
        const d=dist(q,b);
        if(b!==q&&d<51&&d>0){q.x+=(q.x-b.x)/d*dt*49;q.y+=(q.y-b.y)/d*dt*49;}
      }
      if(dist(hero,q)<(q.boss?51:35)&&it<=0) {
        hp--;it=1;p.tone(112,.14);
        if(hp<=0){p.done(false,tr('击退 ','Cleared ')+cleared);return;}
      }
    }
  }
  function draw(){
    bg();
    for(let i=0;i<37;i++)dot((i*197)%960,511-(i*57+p.time*17)%430,1.7,'#ffdf91a8');
    if(warning) {
      dot(warning.x,warning.y,78,'#ff554844');
      ring(warning.x,warning.y,78,'#ff6758',4);
      ring(warning.x,warning.y,78*warning.life/1.1,'#ffb487',3);
    }
    for(const q of enemies)at(q.x,q.y+sin(p.time*3+q.phase)*5,0,q.boss?1.65:1,()=>{
      const hue=q.stun>0?'#ffe2ac':q.boss?'#d33b5d':'#8651b7';
      dot(0,28,23,'#1417288c',7);glow(0,0,56,hue+'ad');
      dot(0,-3,25,hue);
      poly(hue,-23,0,-25,25,-10,17,1,28,11,17,28,22,23,0);
      poly('#18142c',-15,-8,0,-18,17,-7,11,10,0,16,-15,6);
      for(const i of [-1,1]){
        poly(hue,i*13,-19,i*27,-35,i*22,-6);
        dot(i*8,-1,3,'#ff985a',5);
      }
      if(q.hp>1)box(-19,-43,38*q.hp/(q.boss?9:wave),4,'#fc8f81',2);
    });
    at(hero.x,hero.y,0,p.cover?1.5:1,()=>{
      if(it>0&&Math.floor(it*12)%2)c.globalAlpha=.65;
      dot(0,32,31,'#11142999',9);
      at(0,0,facing,1,()=>{
        if(swipe>.16||p.cover){
          c.beginPath();c.arc(0,0,79+wave*10,-1.3,1.4);c.strokeStyle='#9aebdf';c.lineWidth=9;c.stroke();
          c.beginPath();c.arc(0,0,88+wave*10,-1.18,1.32);c.strokeStyle='#fff3c2';c.lineWidth=3;c.stroke();
        }
        box(19,-5,35,10,'#b68038');
        poly('#fffbcf',42,-8,72,-7,87,0,72,7,42,8);
        box(38,-15,6,30,'#ffb348');
      });
      box(-17,8,13,26,'#232038');box(6,8,13,26,'#232038');
      poly('#d54d39',-11,-14,-35,23,23,23,14,-14);
      dot(0,-13,25,'#ebcf91');box(-23,-12,46,10,'#171f31',4);
      for(const x of [-7,6])dot(x,-7,2,'#ffebb3');
      poly('#ee6439',-6,-31,-18,-54,7,-45,9,-31);
      line('#f7ad47',6,-19,9,15,9);
    });
    p.stats(hp+' / 6',wave+' / 3',cleared);
  }
  return {draw,update};
});


Arcade.add('fleet',p=>{
  const {box,dot,line,poly,glow,shade,at,dist,seed,tr,clamp}=p;
  const isles=[[310,281,62],[668,374,51],[600,132,44]];
  const fleet=[[390,96],[809,214],[820,427],[292,461]].map(([x,y],i)=>({x,y,hp:2,timer:1.5+i*.94}));
  const ship={x:114,y:153,a:-.2},shots=[],wake=[];
  let hp=12,v=0,cool=0,grace=0;
  const bg=p.layer(({box,shade,dot,at,poly,line})=>{
    box(0,0,960,540,shade(0,540,'#288c9e','#18758a','#124262'));
    const rand=seed(43);
    for(let i=0;i<670;i++){
      const x=rand()*960,y=rand()*540;
      line(i%3?'#0e586f61':'#d7eada52',rand()*3,x,y,x+rand()*18,y-3);
    }
    for(const [x,y,r] of isles)at(x,y,0,r/55,()=>{
      for(const [s,col] of [[78,'#47cfbd65'],[68,'#8dd7bd'],[58,'#fff2b4'],[51,'#ddac64'],[43,'#7fb039']]){
        dot(0,0,s,col);
        for(let j=0;j<6;j++)dot(sin(j)*s*.77,cos(j)*s*.77,s*.32,col);
      }
      for(let j=0;j<15;j++){
        const a=rand()*60-30,b=rand()*60-30;
        dot(a,b,14,'#346649');dot(a-4,b-5,10,'#5c9943');dot(a-6,b-7,6,'#a2c448');
      }
      for(const u of [-1,1])at(u*25,-17,.3,1,()=>{
        for(let i=0;i<7;i++)at(0,0,i*.9,.92,()=>{
          poly('#224e37',0,0,7,-11,0,-34,-11,-14);
          poly('#96ba43',0,0,7,-14,0,-34);
        });
      });
    });
  });
  const reef=(q,r)=>isles.some(([x,y,size])=>hypot(x-q.x,y-q.y)<size+r);
  function fire(q,a,friendly){
    const speed=friendly?446:76;
    shots.push({x:q.x,y:q.y,vx:cos(a)*speed,vy:sin(a)*speed,friendly});
  }
  function update(dt){
    cool-=dt;grace-=dt;
    ship.a+=p.axis('L','R')*dt*2.67;
    v=clamp(v+p.axis('D','U')*145*dt-14*dt,0,166);
    const next={x:clamp(ship.x+cos(ship.a)*v*dt,32,928),y:clamp(ship.y+sin(ship.a)*v*dt,32,508)};
    if(!reef(next,26) && !fleet.some(q=>q.hp&&dist(q,next)<55))Object.assign(ship,next);else v=0;
    if(v>5)wake.push({x:ship.x,y:ship.y,t:.75});
    if(cool<=0&&(p.key('X')||p.pressed('X'))){p.tone(167,.12,'triangle');cool=.36;fire(ship,ship.a,true);}
    for(const q of fleet)if(q.hp>0&&(q.timer-=dt)<=0) {
      fire(q,atan2(ship.y-q.y,ship.x-q.x),false); q.timer=3.8;
    }
    for(let i=shots.length-1;i>=0;i--){
      const b=shots[i]; b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.x<0||b.x>960||b.y<0||b.y>540||reef(b,0)){shots.splice(i,1);continue;}
      if(b.friendly){
        const target=fleet.find(q=>q.hp&&dist(q,b)<36);
        if(target){target.hp--;p.burst(b.x,b.y,'#ffbe75',target.hp?16:48,174);p.tone(551);shots.splice(i,1);}
      }else if(dist(b,ship)<27){
        if(grace<=0){hp--;grace=.75;p.tone(95,.24);p.burst(b.x,b.y,'#fd773a',13,124);}
        shots.splice(i,1);
      }
    }
    for(let i=wake.length-1;i>=0;i--)if((wake[i].t-=dt)<0)wake.splice(i,1);
    if(!fleet.some(q=>q.hp))p.done(true,tr('海路已畅通','The passage is clear'));
    else if(hp<=0)p.done(false,tr('舰体受损','Hull breached'));
  }
  function vessel(q,a,color){
    at(q.x,q.y,a,p.cover?1.36:1,()=>{
      dot(-4,4,46,'#0b23447d',21);
      poly('#382942',-39,-16,12,-20,47,0,12,20,-39,16);
      poly('#df8947',-35,-13,13,-16,39,0,13,16,-35,13);
      for(let j=-28;j<18;j+=6)line('#913c27',2,j,-11,j,11);
      for(const j of [-14,12]) {
        poly(color,j-9,-24,j+6,-14,j+6,14,j-9,24,j-4,0);
        poly('#fff4cc',j-4,-18,j+4,-10,j+4,10,j-4,18,j,0);
        line('#422b3e',3,j-10,-23,j-10,23);
      }
      dot(0,0,6,'#533543');poly(color,0,0,-16,-7,-34,2);
    });
  }
  function draw(){
    bg();
    for(const f of wake)dot(f.x,f.y,6+12*f.t,'#bafafa34');
    for(const q of fleet)if(q.hp>0){
      vessel(q,atan2(ship.y-q.y,ship.x-q.x),'#ec4d40');
      if(!p.cover){box(q.x-17,q.y-43,34,5,'#263048');box(q.x-17,q.y-43,17*q.hp,5,'#ffa175');}
    }
    for(let n=54;n<551;n+=16){
      const a=ship.x+n*cos(ship.a),b=ship.y+n*sin(ship.a);
      if(reef({x:a,y:b},0))break;
      dot(a,b,2.2,'#f6fff1bf');
    }
    if(grace<=0||Math.floor(p.time*12)%2)vessel(ship,ship.a,'#53d9d5');
    for(const b of shots){
      glow(b.x,b.y,22,b.friendly?'#a4ffffaa':'#ff7549cd');
      dot(b.x,b.y,b.friendly?6:8,b.friendly?'#c7fffc':'#ff7050');
      dot(b.x,b.y,4,'#fff4c7');
    }
    p.stats(hp+' / 12',fleet.filter(q=>!q.hp).length+' / 4',Math.round(v/7)+' kn');
  }
  return {draw,update};
});
})();
