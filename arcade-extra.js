/* Four more short games. Each owns its simulation and camera. */
(() => {
'use strict';
const {abs,hypot,sin,cos,PI,atan2}=Math;
Arcade.add('quarry',p=>{
  const {box,dot,poly,line,shade,ring,glow,at,seed,dist,clamp,tr}=p;
  const backdrop=p.layer(({box,dot,line,glow,shade})=>{
    const rnd=seed(3526);
    box(0,0,960,540,shade(0,465,'#443977','#d95b78','#ffab68','#ffe193'));
    glow(691,218,182,'#fff394ad');dot(691,218,105,'#fff1b2');
    for(let i=0;i<32;i++)box(960*rnd(),rnd()*240,42+rnd()*134,2+rnd()*4,'#ffd9a854');
    for(let layer=0;layer<2;layer++)for(let j=0;j<31;j++){
      const x=j*32,y=470-rnd()*170-layer*60;
      box(x,y,36,490-y,layer?'#4b466d':'#ae627b');
      for(let k=y+9;k<454;k+=13)if(rnd()>.37)box(x+5,k,21,5,'#ffd8845a');
    }
    box(0,480,960,60,'#2b274c');
    box(0,477,960,6,'#ffb768');
    for(let i=0;i<26;i++)line('#ffa26991',4,i*40,513,i*40+21,513);
  });
  const tints=[['#ff865b','#ab4442'],['#63c4cf','#37689a'],['#fade75','#cc753d'],['#9e9bf6','#5d52a3']];
  const blocks=[],falling=[];
  for(let j=0;j<4;j++)for(let i=0;i<[7,11,8,9][j];i++)for(let a=0;a<5;a++){
    blocks.push({x:202+j*193+a*30,y:462-i*30,i,j,a,gone:false,tint:tints[j]});
  }
  let ammo=6,cleared=0,orb=null,aim={x:268,y:344},settle=0;
  function breakTower(point){
    const connected=new Set(),queue=[];
    for(const b of blocks){
      if(!b.gone&&dist(point,b)<94){b.gone=true;p.burst(b.x,b.y,b.tint[0],5,196,457);cleared++;}
      if(!b.gone&&b.i===0){connected.add(b);queue.push(b);}
    }
    // Only keep components connected to the base through a shared face.
    while(queue.length){
      const b=queue.pop();
      for(const q of blocks)if(q.j===b.j&&!q.gone&&!connected.has(q)&&abs(q.i-b.i)+abs(q.a-b.a)===1){
        queue.push(q);connected.add(q);
      }
    }
    for(const b of blocks)if(!b.gone&&!connected.has(b)){
      b.gone=true;cleared++;
      falling.push({...b,vx:(b.x-point.x)*1.6,vy:-70-Math.random()*84,rot:0});
    }
    p.tone(106,.3,'triangle');settle=.88;
  }
  function update(dt){
    if(p.hover){aim=p.hover;p.hover=null;}
    aim.x=clamp(aim.x+p.axis('L','R')*dt*296,85,935);
    aim.y=clamp(aim.y+p.axis('U','D')*dt*296,56,482);
    if((p.tap||p.pressed('X'))&&!orb&&ammo>0){
      if(p.tap)aim={...p.tap};ammo--;
      orb={x:84,y:138,end:{...aim}};p.tone(437,.19);
    }
    if(orb){
      const r=dist(orb,orb.end),step=1320*dt;
      if(r<=step){breakTower(orb.end);orb=null;}
      else{orb.x+=(orb.end.x-orb.x)*step/r;orb.y+=(orb.end.y-orb.y)*step/r;}
    }
    for(let i=falling.length-1;i>=0;i--){
      const b=falling[i];b.vy+=1420*dt;b.y+=b.vy*dt;b.x+=b.vx*dt;b.rot+=b.vx*.028*dt;
      if(b.y>473){falling.splice(i,1);p.burst(b.x,475,b.tint[0],3,108,150);}
    }
    settle-=dt;
    const win=cleared>=blocks.length*.85;
    if(!orb&&settle<0&&(win||!ammo))p.done(win,tr('拆除率 ','Cleared ')+Math.floor(cleared*100/blocks.length)+'%');
  }
  function draw(){
    backdrop();
    for(const b of [...blocks,...falling])if(!b.gone||b.vy!==undefined)at(b.x,b.y,b.rot||0,1,()=>{
      box(-15,-15,30,30,b.tint[1],2);box(-14,-14,27,25,b.tint[0],2);
      box(-12,-13,23,3,'#fff0b4aa');
      box(-9,-6,17,13,'#312a4a',2);box(-7,-5,13,7,(b.a+b.i)%3?'#67587c':'#fff3ac');
    });
    at(84,138+sin(p.time*4)*8,0,1,()=>{
      glow(0,2,78,'#aeeaff85');dot(0,0,33,'#263362');dot(-3,-5,27,'#88e2ea');dot(-12,-12,7,'#f6fadc');
      dot(0,9,54,'#343264',17);dot(0,5,53,'#eda441',14);dot(0,0,52,'#ffe085',12);
      for(let i=-2;i<=2;i++)dot(i*17,12-i*i,4,'#69517a');
    });
    if(orb){
      line('#ffd477a1',6,84,138,orb.x,orb.y);glow(orb.x,orb.y,45,'#fff86bcc');dot(orb.x,orb.y,14,'#fff6ac');
    }else{
      const {x,y}=aim;
      ring(x,y,34,'#402645',5);ring(x,y,34,'#fffac4',3);
      for(const d of [-1,1]){
        line('#fffac4',4,x+d*19,y,x+d*44,y);
        line('#fffac4',4,x,y+d*19,x,y+d*44);
      }
    }
    p.stats(Math.floor(cleared/blocks.length*100)+'%','85%',ammo);
  }
  return {draw,update};
});

Arcade.add('ridge',p=>{
  const {poly,box,dot,ring,line,at,shade,seed,clamp,tr}=p;
  const sky=p.layer(({poly,box,dot,glow,shade})=>{
    const rnd=seed(77283);
    box(0,0,960,540,shade(0,433,'#85c7cd','#ffe8bc','#f8c18b'));
    glow(681,106,167,'#ffefa19f');dot(681,106,58,'#fffbcd');
    for(let j=0;j<3;j++) {
      const pts=[0,540];
      for(let x=0;x<=960;x+=8)pts.push(x,144+65*j+60*sin(x*.013+j*2)+28*cos(x*.026)-rnd()*11);
      poly(['#a7bfad','#638e86','#3e7778'][j],...pts,960,540);
    }
  });
  const ground=x=>352+58*sin(x*.0081)+26*cos(x*.0152);
  const obstacles=[694,1540,2430,2960,3810,4500];
  const medals=[401,1033,1291,1818,2141,2682,3270,3510,4090,4800].map(x=>({x,y:ground(x)-64}));
  let x=0,v=136,y=ground(0),vy=0,ride=true,lives=3,taken=0,last=-1;
  function update(dt) {
    v=clamp(v+dt*(p.key('L')?-151:p.key('R')?113:-14),121,316);
    if(ride && (p.pressed('X')||p.tap)){vy=-449;ride=false;p.tone(411);}
    x+=v*dt;
    if(!ride){vy+=883*dt;y+=vy*dt;}
    if(ride||y>=ground(x)){y=ground(x);ride=true;vy=0;}
    for(const m of medals)if(!m.done&&abs(x-m.x)<36&&abs(y-55-m.y)<61){
      m.done=true;taken++;p.tone(735);p.burst(m.x-x+251,m.y,'#fff284');
    }
    for(const pos of obstacles)if(pos>last&&abs(pos-x)<41&&y>ground(x)-34){
      last=pos;lives--;v=121;p.tone(147);p.burst(262,y-22,'#eb7a44',18);
    }
    if(!lives||x>=5000)p.done(lives>0&&taken>=5,tr('收集徽章 ','Badges ')+taken+' / 10');
  }
  function draw(){
    sky();
    const cam=x-251;
    for(let i=0;i<2;i++)for(let j=0;j<22;j++){
      const step=58+i*19,xx=j*step-(cam*(i?.66:.32))%step-63;
      const h=64+(1+cos((j+Math.floor(cam*(i?.66:.32)/step))*7))*52;
      box(xx-4,350-h*.45,8,170,'#244951');
      for(let k=0;k<3;k++)poly(i?'#214e50':'#326363',xx-33-k*8,350-h*.42+k*42,xx,339-h+k*39,xx+33+k*8,350-h*.42+k*42);
    }
    const path=[];
    for(let u=-6;u<=970;u+=6)path.push(u,ground(cam+u));
    poly('#613f36',...path,970,540,-6,540);
    const rnd=seed(733);
    for(let i=0;i<147;i++){
      const xx=(i*89-cam%960+960)%960;
      dot(xx,ground(cam+xx)+rnd()*240+20,3+rnd()*13,i%2?'#875440':'#472e30',6);
    }
    line('#ca8151',24,...path);line('#ffdc90',9,...path);
    for(const a of obstacles)if(a>last){
      const xx=a-cam,h=ground(a);box(xx-16,h-40,32,38,'#f05236',4);
      box(xx-16,h-28,32,9,'#fffadc');box(xx-22,h-6,44,7,'#692c38');
    }
    for(const m of medals)if(!m.done&&abs(m.x-x)<840){
      const a=m.x-cam;
      dot(a,m.y,19,'#c77621');dot(a,m.y-3,17,'#fff999');ring(a,m.y-3,11,'#ffa933',4);
    }
    const finish=5000-cam;
    box(finish,ground(5000)-185,6,196,'#452e42');
    for(let i=0;i<32;i++)box(finish+i%8*12,ground(5000)-186+12*Math.floor(i/8),12,12,(i%8+Math.floor(i/8))%2?'white':'#283338');
    const tilt=ride?atan2(ground(x+37)-ground(x-37),74):vy*.00073;
    at(251,y,tilt,p.cover?1.17:1,()=>{
      for(const dx of [-38,38]){
        dot(dx,-28,28,'#30445329');ring(dx,-28,28,'#142a39',7);ring(dx,-28,23,'#e3edd3',2);
        at(dx,-28,x/28,1,()=>{
          for(let j=0;j<6;j++)line('#32474d',1,0,0,24*cos(j*PI/3),24*sin(j*PI/3));
        });
      }
      const pedal=[12*cos(x/30),-28+12*sin(x/30)];
      line('#233349',8,-15,-76,-38,-50,-pedal[0],-56-pedal[1]);
      line('#f25c34',6,-38,-28,-13,-67,24,-62,0,-28,-38,-28);
      line('#243546',5,38,-28,19,-79,28,-79);line('#243546',5,-20,-77,-4,-77);
      line('#f66333',6,-16,-74,0,-28);
      line('#26364a',11,-14,-77,9,-58,...pedal);
      line('#e66233',21,-14,-80,9,-106);
      line('#ffca90',7,8,-103,14,-87,27,-80);
      dot(22,-117,14,'#f7ba7d');dot(18,-126,19,'#fa582e',10);box(19,-125,23,5,'#292440');
      dot(30,-117,3,'#282238');line('#ffcd46',6,7,-105,-23,-121,-42,-117+sin(p.time*10)*6);
    });
    p.stats(taken+' / 10',lives,clamp(Math.round(x/50),0,100)+'%');
  }
  return {draw,update};
});


Arcade.add('kiosk',p=>{
  const {box,line,poly,dot,ring,shade,glow,at,text,seed,tr}=p;
  const background=p.layer(({box,line,poly,dot,shade,glow,text})=>{
    box(0,0,960,540,shade(0,300,'#4bb5d5','#eef8ef'));
    glow(715,155,118,'#fff3b6d5');dot(715,155,43,'#fff1ad');
    for(let i=0;i<6;i++){
      const x=i*243-50,y=109+32*cos(i*7);
      for(let j=0;j<4;j++)dot(x+j*32,y,42,'#fff8eeef',9+14*abs(cos(j)));
    }
    poly('#4f9c85',0,257,0,182,98,168,213,211,233,184,356,222,960,196,960,257);
    box(0,217,960,134,shade(217,351,'#2998b9','#68dfcb','#eff7d3'));
    box(0,319,960,76,'#ffe4a6');
    for(const x of [20,912])box(x,0,28,396,'#864d41');
    for(let i=0;i<16;i++) {
      const color=i%2?'#fff5d6':'#ef623d';
      box(i*60,0,60,48,color);dot(i*60+30,48,30,color,19);
    }
    box(0,376,960,164,'#b86e4e');box(0,370,960,117,'#eaa25e');
    for(let i=0;i<5;i++)box(0,378+i*37,960,3,'#bc71464f');
  });
  const labels=tr(['西瓜','汽水','饭团','甜筒','汉堡','甜甜圈'],['Melon','Soda','Rice ball','Cone','Burger','Donut']);
  let list=[],cursor=0,pack=0,orders=0,miss=0,secs=60;
  const rnd=p.cover?seed(12):Math.random;
  function order(){
    list=Array.from({length:p.cover?3:1+Math.min(2,Math.floor(orders/3))},()=>Math.floor(rnd()*6));pack=0;
  }
  order();
  function item(i,x,y,s){
    at(x,y,0,s,()=>{
      if(i===0){
        dot(0,0,45,'#227763',39);dot(0,-4,44,'#b7e583',36);dot(0,-8,42,'#f85655',34);
        for(let j=-2;j<=2;j++)dot(12*j,-1+8*cos(j*4),2.4,'#6b253a',5);
      }
      if(i===1){
        box(-20,-42,40,81,'#146a90',10);box(-19,-41,36,76,'#45cee6',9);
        box(-21,-13,41,32,'#fff8cf');dot(0,3,12,'#f58040');box(-21,-42,42,6,'#e3e5ce',3);box(-14,-33,4,17,'#fff8d5');
      }
      if(i===2){
        poly('#432e36',-51,34,-8,-41,9,-41,51,34);poly('#fffce1',-45,31,-8,-38,8,-38,45,31);
        box(-15,-2,30,36,'#223f3d',3);dot(-7,-18,3,'#d5c3a9');dot(10,-13,2,'#d5c3a9');
      }
      if(i===3){
        poly('#a85e35',-28,-9,28,-9,0,48);poly('#eda54c',-25,-6,10,-6,0,45);
        dot(0,-22,29,'#f8789b');dot(0,-28,26,'#ffb6c2');dot(-9,-46,9,'#e94f51');
        for(let j=-2;j<=2;j++)dot(j*11,-11,9,'#ffb6c2');
      }
      if(i===4){
        box(-39,8,78,25,'#a94e27',10);box(-39,6,78,21,'#ffb744',9);box(-42,-1,84,19,'#74402c',9);
        poly('#ffdc52',-41,-4,38,-5,14,12);box(-42,-12,84,13,'#67a93d',6);
        dot(0,-14,40,'#e68d36',23);box(-41,-16,82,9,'#ffb44d',4);
        for(let j=-2;j<=2;j++)dot(j*11,-24+sin(j*5)*4,3,'#fff7cc',1.7);
      }
      if(i===5){
        ring(0,1,26,'#994625',32);ring(0,-3,26,'#e89059',31);ring(0,-6,26,'#e96591',27);
        for(let j=0;j<16;j++)line(j%2?'#fff4b3':'#9effda',3,24*cos(j*2),24*sin(j*2)-6,28*cos(j*2)+2,28*sin(j*2)-6);
      }
    });
  }
  function update(dt){
    secs-=dt;
    const step=p.step('L','R');
    cursor=(cursor+step+6)%6;
    const tap=p.tap&&p.tap.y>354;
    if(tap)cursor=Math.floor(Math.min(p.tap.x,959)/160);
    if(tap||p.pressed('X')){
      if(list[pack]===cursor){
        pack++;p.tone(470+pack*100);
        if(pack===list.length){p.burst(540,242,'#fff69b');orders++;order();}
      }else{miss++;secs-=3;p.tone(141);p.say(tr('拿错了 · −3 秒','Wrong item · −3 s'),.72);}
    }
    if(orders>=10||secs<=0)p.done(orders>=10,tr('已完成 ','Packed ')+orders+' / 10');
  }
  function draw(){
    background();
    for(let j=0;j<80;j++)box((j*131+p.time*12)%960,227+(j*31)%91,12+j%13,2,'#fdfff395');
    at(218,267+sin(p.time*2)*3,0,1,()=>{
      dot(0,82,79,['#235987','#ff6355','#238c73'][orders%3],66);
      dot(0,-31,75,'#492f36',81);dot(0,-3,72,'#ffce99',64);
      for(let s of [-1,1]){dot(29*s,0,8,'#472b38',10);dot(45*s,17,11,'#f99178',6);}
      line('#812f3a',4,-11,24,0,30,11,24);
      dot(0,-76,78,'#eead46',48);dot(0,-45,116,'#ffcf60',19);box(-75,-66,150,14,'#de7444',5);
    });
    const w=list.length*136+30;
    box(333,121,w,164,'#84503f23',22);box(333,111,w,164,'#fffcf1',22);
    poly('#fffcf1',312,242,346,206,354,246);
    list.forEach((k,i)=>{
      const x=415+i*136;
      if(i===pack)box(x-57,122,114,141,'#ffdfa5',14);
      item(k,x,180,.85);text(labels[k],x,239,21,'#562f32');
      if(i<pack){dot(x,186,35,'#146343ed');line('#fff9e5',7,x-14,185,x-2,199,x+16,175);}
    });
    box(0,368,960,13,'#984f37');
    for(let i=0;i<6;i++){
      const x=i*160+80;
      box(x-72,361,144,166,i===cursor?'#ffdc6b':'#a05333',11);
      box(x-67,366,134,121,'#ffeabd',9);
      dot(x,461,41,'#bd795155',10);item(i,x,424,1);
      text(labels[i],x,506,23,i===cursor?'#6a3929':'#fff1d8');
    }
    p.stats(orders+' / 10',miss,Math.max(0,Math.ceil(secs))+' s');
  }
  return {draw,update};
});

Arcade.add('splash',p=>{
  const {c,box,poly,line,ring,dot,at,clamp,dist,shade,tr,seed,tau}=p;
  const blue='#398bfb',red='#fa5752',score=[0,0],shots=[],stains=[],crew=[];
  const walls=[[249,154,47,120],[249,327,47,79],[478,48,49,74],[478,418,49,74],[664,135,47,82],[664,273,47,120]];
  const rng=seed(423);
  const blocked=(q,r)=>walls.some(([x,y,w,h])=>q.x>=x-r&&q.x<=x+w+r&&q.y>=y-r&&q.y<=y+h+r);
  const arena=p.layer(({box,ring,line,dot})=>{
    box(0,0,960,540,'#378478');
    for(let i=0;i<16;i++)box(i*60,0,60,540,i%2?'#20736a':'#2a7c70');
    box(20,17,920,506,'#ffffff13',14);
    for(const x of [21,480,938])line('#d9f1bb78',5,x,18,x,523);
    for(const y of [18,522])line('#d9f1bb78',5,20,y,936,y);
    ring(480,270,126,'#d9f1bb78',6);dot(480,270,12,'#fff4c3');
    for(const [x,color] of [[39,blue],[921,red]]) {
      box(x-17,20,34,500,color+'89');
      for(let j=0;j<5;j++)box(x-7,65+102*j,14,9,'#fffbdf',3);
    }
  });
  function spawn(q){
    q.x=q.side?847:113;q.y=[270,69,152,352,444,492][q.i];q.hp=3;q.cool=.4+q.i*.18;
    q.wait=0;q.guard=.55;
  }
  for(let side=0;side<2;side++)for(let i=0;i<6;i++){
    const q={side,i,a:side?PI:0};
    spawn(q);
    q.x+=((i*179)%218)*(side?-1:1);
    if(blocked(q,22))q.x+=side?-85:85;
    crew.push(q);
  }
  const hero=crew[0];
  function update(dt){
    for(const q of crew){
      if(q.wait>0){if((q.wait-=dt)<=0)spawn(q);continue;}
      q.cool-=dt;q.guard-=dt;
      const targets=crew.filter(u=>u.side!==q.side&&u.hp>0);
      const target=targets.sort((a,b)=>dist(a,q)-dist(b,q))[0];
      if(!target)continue;
      const d=dist(target,q);
      q.a=atan2(target.y-q.y,target.x-q.x);
      let vx,vy;
      if(q===hero){
        vx=p.axis('L','R');vy=p.axis('U','D');
        const f=241/(hypot(vx,vy)||1);vx*=f;vy*=f;
      }else{
        const to=(q.side?563:397)+65*sin(q.i+p.time*.82);
        const row=[270,74,135,273,411,481][q.i]+55*sin(p.time*1.5+q.i*2);
        vx=clamp((to-q.x)*2,-100,100);
        vy=clamp((row-q.y)*1.4,-108,108);
        if(blocked({x:q.x+Math.sign(vx)*9,y:q.y},19))vy=q.y<255?-104:104;
      }
      const x=clamp(q.x+vx*dt,36,924),y=clamp(q.y+vy*dt,36,504);
      if(!blocked({x,y:q.y},19))q.x=x;
      if(!blocked({x:q.x,y},19))q.y=y;
      if(q.cool<=0&&(q===hero?p.key('X'):d<418)){
        const a=q.a+(q===hero?0:(rng()-.5)*.39);
        const v=q===hero?550:309;
        shots.push({x:q.x,y:q.y,vx:cos(a)*v,vy:sin(a)*v,side:q.side,own:q===hero});
        q.cool=q===hero?.17:.57+rng()*.39;
        if(q===hero)p.tone(354,.06);
      }
    }
    for(let i=shots.length-1;i>=0;i--){
      const b=shots[i];
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.x<15||b.x>945||b.y<15||b.y>525||blocked(b,5)){shots.splice(i,1);continue;}
      const q=crew.find(k=>k.side!==b.side&&k.hp>0&&k.guard<=0&&dist(k,b)<26);
      if(!q)continue;
      q.hp--;shots.splice(i,1);
      p.burst(b.x,b.y,b.side?red:blue,8,130);
      if(q.hp===0){
        score[b.side]++;q.wait=2;
        stains.push({x:q.x,y:q.y,color:b.side?red:blue});
        if(b.own)p.tone(822,.22);
        if(q===hero)p.say(tr('2 秒后返场','Back in 2 seconds'),1.93);
        if(score[b.side]>=15){p.done(!b.side,score[0]+'  ·  '+score[1]);return;}
      }
    }
  }
  function draw(){
    arena();
    for(const stain of stains){
      dot(stain.x,stain.y,24,stain.color+'b0');
      for(let i=0;i<6;i++)dot(stain.x+sin(i*5)*26,stain.y+cos(i*5)*26,5+i,stain.color+'a2');
    }
    for(const [x,y,w,h] of walls) {
      box(x+4,y+8,w,h,'#113b47b0',8);box(x,y,w,h,'#853c31',7);box(x,y-8,w,h,'#e2954c',7);
      for(let a=0;a<h-16;a+=27)box(x+4,y+a,w-8,7,'#fac565',2);
    }
    for(const q of crew)if(q.hp>0){
      const color=q.side?red:blue;
      if(q===hero){ring(q.x,q.y,33,'#fffaca',4);poly('#fffaca',q.x-9,q.y-57,q.x+9,q.y-57,q.x,q.y-44);}
      at(q.x,q.y,q.a,p.cover?1.18:1,()=>{
        dot(0,0,23,'#173b50');
        box(5,-7,36,14,'#142e3b',4);box(31,-5,10,10,'#ffd372',3);
        dot(0,0,20,color);
        box(2,-13,14,26,'#1d2a46',6);box(7,-10,5,15,'#beeaf0',2);
        box(-14,-9,4,16,'#fff6d3',2);
      });
      for(let j=0;j<q.hp;j++)box(q.x-16+j*11,q.y-30,9,5,'#fff4c6',1);
    }
    for(const b of shots){dot(b.x,b.y,8,'#fffadf');dot(b.x,b.y,6,b.side?red:blue);}
    p.stats(score[0]+' / 15',score[1]+' / 15',hero.hp+' / 3');
  }
  return {draw,update};
});
})();
