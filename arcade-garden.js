/* Habitat simulations. The town and aquarium move forward only while in play. */
(() => {
'use strict';
const {cos,sin,abs,hypot,PI}=Math;

Arcade.add('town',p=>{
  const {c,poly,box,line,dot,at,glow,shade,seed,tr,clamp}=p;
  const cells=Array.from({length:25},(_,i)=>({
    i,x:480+(i%5-Math.floor(i/5))*79,y:101+(i%5+Math.floor(i/5))*43,
    type:([6,12,16].includes(i)||p.cover&&[2,8,10,14,22,18].includes(i))?1:
      ([7,11].includes(i)||p.cover&&[3,5,15,17,19].includes(i))?2:0,
    built:-1
  }));
  let choice=13, people=4, food=0, beds=0, clock=0;
  function capacity() {
    food=0; beds=0;
    for(const q of cells) {
      if(q.type===2)food+=4;
      if(q.type===1) {
        q.rich=cells.some(r=>r.type===2 && abs(r.x-q.x)===79&&abs(r.y-q.y)===43);
        beds+=q.rich?5:2;
      }
    }
  }
  capacity();
  function update(dt) {
    const d=p.step('L','R'),e=p.step('U','D');
    choice=clamp(choice%5+d,0,4)+5*clamp(Math.floor(choice/5)+e,0,4);
    if(p.tap) {
      const nearest=[...cells].reverse().find(q=>abs(q.x-p.tap.x)/79+abs(q.y-p.tap.y)/43<1.03);
      if(!nearest)return;
      choice=nearest.i;
    }
    if(p.tap||p.pressed('X')){
      const q=cells[choice];
      q.type=(q.type+1)%3; q.built=p.time; capacity();
      p.tone([310,525,659][q.type]);p.burst(q.x,q.y-30,'#fff0ad',10,85);
    }
    clock+=dt;
    if(clock>=.82) {
      clock=0;
      const delta=Math.sign(Math.min(beds,food)-people);
      people+=delta;
      if(delta>0)p.tone(350+people*11,.08);
      if(!p.free&&people>=24)p.done(true,tr('24 位居民安居海岛','24 islanders at home'));
    }
  }
  function tree(x,y,s,col){
    at(x,y,0,s,()=>{
      dot(2,0,18,'#34543d69',8);box(-3,-25,6,26,'#88512f');
      for(let j=0;j<3;j++){
        dot(0,-23-j*10,18-j*3,'#246550',15);
        dot(-4,-26-j*10,15-j*3,col,13);dot(-8,-30-j*10,6-j,'#bed772',6);
      }
    });
  }
  function home(q) {
    const h=q.rich?37:24,t=-h;
    const warm=q.i%3!==0;
    dot(4,-1,56,'#35543c4a',21);
    poly('#f7e3ae',-44,-14,0,6,0,h-10,-44,h-30);
    poly('#e1b580',0,6,42,-14,42,h-30,0,h-10);
    for(let j=0;j<6;j++)line('#c08b60',1,-41+j*6,-10+j*2.7,-41+j*6,h-33+j*2.7);
    poly('#804d39',-22,h-42,-8,h-35,-8,h-15,-22,h-22);
    for(let j=0;j<3;j++) {
      const b=10+9*j; poly('#854535',b,h-32-b*.44,b+7,h-35-b*.44,b+7,h-22-b*.44,b,h-19-b*.44);
      line('#ffee8f',3,b+3,h-29-b*.44,b+3,h-23-b*.44);
    }
    poly('#ffdda1',-42,-12,-19,t+6,27,t-14,42,-12,0,7);
    poly('#623d37',-58,-15,1,13,58,-16,0,-43);
    poly(warm?'#da5536':'#36657e',-58,-20,-26,t-5,17,t-26,58,-21,2,8);
    poly(warm?'#ffaa57':'#68a6a4',-58,-20,-26,t-5,17,t-26,0,-45);
    poly(warm?'#a6382b':'#344c58',2,8,-26,t-5,17,t-26,58,-21);
    for(let i=0;i<6;i++){
      const b=i/6;
      line(warm?'#ef7642':'#577991',2,-24+41*b,t-3-19*b,4+51*b,6-24*b);
    }
    line('#552f33',4,-28,t-6,18,t-28);
    line('#ffd682',2,-28,t-8,17,t-30);
    if(q.rich){dot(-38,-10,6,'#f4652a',8);dot(-40,-11,2,'#ffe296');}
  }
  function draw(){
    const rng=seed(887);
    box(0,0,960,540,shade(0,540,'#92ded1','#479fa9','#186b8f'));
    for(let i=0;i<335;i++){
      const x=rng()*960+sin(p.time*1.2+i)*7, y=rng()*540;
      line(i%2?'#c4f8da63':'#175c7338',1+rng()*2,x,y,x+4+rng()*24,y);
    }
    at(105+((p.time*14)%1220)-20,137+sin(p.time*.8)*23,.09,.86,()=>{
      line('#ebffffa8',2,-108,-2,-23,10,-73,13);
      poly('#9c4836',-38,0,31,0,15,12,-24,12);
      poly('#fff3b6',-5,-6,-5,-65,-35,-6);poly('#fde2a4',1,-5,1,-49,26,-5);line('#6c3d2d',3,-3,-65,-3,0);
    });
    for(let i=0;i<4;i++){const x=780+i*35,y=88+sin(i*4)*19;line('#fffce1',3,x-10,y,x,y+5,x+9,y-4);}
    poly('#97e8cf8c',480,76,903,305,480,542,57,305);
    for(const q of cells) {
      const x=q.x,y=q.y;
      poly('#92734b',x-79,y,x,y+43,x,y+68,x-79,y+24);
      poly('#705e45',x+79,y,x,y+43,x,y+68,x+79,y+24);
      poly('#d6a75e',x-79,y,x,y+43,x+79,y,x+79,y+9,x,y+51,x-79,y+9);
      poly('#d2d781',x-80,y,x,y-44,x+80,y,x,y+44);
      poly(q.type===2?'#ac7237':q.i%2?'#93bb60':'#a1c867',x-70,y,x,y-38,x+70,y,x,y+38);
      if(q.type===2)for(let i=-2;i<=2;i++){
        const xx=x+i*13,yy=y-i*7;
        line('#865c29',10,xx-28,yy-14,xx+28,yy+14);
        line('#d4982b',9,xx-28,yy-17,xx+28,yy+11);
        line('#ffdb50',6,xx-28,yy-19,xx+28,yy+9);
      }
      if(q.type===0)for(let j=0;j<8;j++)dot(x+rng()*60-30,y+rng()*24-12,2.2,j%3?'#fff1a1':'#ffe7e0');
    }
    for(const q of cells) {
      const {x,y}=q;
      const settled=q.type===1 && (p.cover||cells.slice(0,q.i).filter(r=>r.type===1).length*2<people);
      if(q.type===1)at(x,y-10,0,clamp(.14+(p.time-q.built)*4,.14,1)*(settled?1:.71),()=>home(q));
      if(!q.type&&q.i%3!==1){tree(x-15,y,1.12,'#529e58');tree(x+14,y+11,.79,'#7bb940');}
      if(settled) {
        const b=18*sin(p.time+q.i);
        dot(x-28+b,y+18+b*.52,6,'#4c524a4a',3);
        box(x-32+b,y+8+b*.52,8,10,'#346884',2);dot(x-28+b,y+6+b*.52,5,'#f4bd84'); dot(x-29+b,y+3+b*.52,6,'#402d36',4);
      }
    }
    const dusk=Math.max(0,-cos(p.time*.17));
    if(dusk>0){
      c.save(); c.globalAlpha=dusk;
      box(0,0,960,540,'#24335a97');
      for(const q of cells)if(q.type===1){glow(q.x+14,q.y-12,45,'#ffa44cd6');dot(q.x+15,q.y-12,5,'#ffed90');}
      c.restore();
    }
    if(!p.cover){
      const {x,y}=cells[choice];
      line('#fff9ce',5,x-75,y,x,y-40,x+75,y,x,y+40,x-75,y);
      poly('#fff9ce',x-9,y-68,x+9,y-68,x,y-56);
    }
    p.stats(p.free?people:people+' / 24',food,beds);
  }
  return {draw,update};
});

function seabed(p,deep){
  return p.layer(({dot,box,poly,shade,line,at})=>{
    const rnd=p.seed(748);
    box(0,0,960,540,shade(0,540,...(deep?['#1d96a4','#114469','#09182f']:['#3dcac1','#128b9c','#083654'])));
    for(let i=0;i<12;i++){
      const x=rnd()*1160;
      poly(shade(0,470,'#d9fff51d','#c0eee800'),x,0,x+rnd()*85,0,x-80,430,x-360,486);
    }
    for(let i=0;i<230;i++)dot(rnd()*960,rnd()*520,rnd()*1.75,'#cbfff58c');
    for(let i=0;i<36;i++) {
      const x=rnd()*960,y=65+rnd()*330,s=rnd()*6+3;
      dot(x,y,s,'#05557459',s*.39);poly('#05557459',x-s*.7,y,x-s*1.7,y-s*.6,x-s*1.8,y+s*.65);
    }
    for(let i=0;i<48;i++){
      const x=rnd()*960,y=510+rnd()*45,h=rnd()*130+8;
      dot(x,y,40+rnd()*55,deep?'#09233c':'#104361',h*.6);
      for(let j=0;j<6;j++){
        const b=x-20+rnd()*40;dot(b,y-rnd()*h*.45,5,deep?'#114066':'#20637a',4);
      }
    }
    for(let i=0;i<21;i++){
      const x=rnd()*970,y=524+rnd()*25,h=rnd()*88+18;
      for(let j=0;j<6;j++)at(x,y,(j-2.5)*.22,.6+rnd()*.5,()=>{
        poly(j%2?'#178888':'#156479',-4,0,-10,-h*.57,2,-h,6,-h*.44,6,0);
      });
    }
    for(let j=0;j<160;j++)dot(rnd()*960,529+rnd()*16,3+rnd()*13,rnd()<.5?'#12304c':'#225676',4);
  });
}
function currents(p) {
  for(let j=0;j<52;j++) {
    const x=(j*173)%960+sin(j+p.time*.85)*9, y=536-((p.time*(9+j%9)+j*71)%540);
    p.ring(x,y,1+j%5,'#c7fff451',1.4);
  }
  for(let i=0;i<54;i++){
    const x=i*18,y=9+sin(i*.46+p.time)*4;
    p.line('#b5fff084',3,x,y,x+12,y-2);
  }
}

Arcade.add('reef',p=>{
  const {dot,box,poly,at,line,glow,dist,clamp,seed,tr}=p;
  const bg=seabed(p,false),rnd=seed(391),fish=[],food=[];
  let meals=0,cursor={x:470,y:220};
  const colors=[['#ffb746','#fc6439'],['#fde99a','#f38649'],['#c8ffdb','#56caa5'],['#ffb3bc','#ff7470']];
  function add(x,y,fed=0) {
    const dir=fish.length%2?1:-1;
    fish.push({x,y,vx:dir*70,vy:rnd()*22,phase:rnd()*6,dir,fed,col:colors[fish.length%4]});
  }
  for(let i=0;i<(p.cover?11:4);i++)add(130+i%4*219+35*sin(23*i),115+Math.floor(i/4)*131+sin(4*i)*44+(p.cover?0:100),i%3);
  function update(dt) {
    cursor.x=clamp(cursor.x+240*dt*p.axis('L','R'),22,938);
    cursor.y=clamp(cursor.y+240*dt*p.axis('U','D'),27,448);
    if(p.tap||p.pressed('X')){
      if(p.tap)cursor={x:clamp(p.tap.x,22,938),y:clamp(p.tap.y,27,448)};
      if(food.length<18){food.push({...cursor,life:9});p.tone(330,.05);}
      else p.say(tr('先等鱼儿吃完','Let the fish eat first'));
    }
    for(let i=food.length-1;i>=0;i--) {
      const f=food[i]; f.y=Math.min(f.y+dt*12,448);
      if((f.life-=dt)<0)food.splice(i,1);
    }
    for(const f of fish) {
      const g=food.reduce((a,b)=>!a||dist(b,f)<dist(a,f)?b:a,null);
      const tx=g?g.x:480+338*cos(f.phase+p.time*.49),ty=g?g.y:246+149*sin(f.phase*2+p.time*.61);
      const d=hypot(tx-f.x,ty-f.y)||1;
      if(g&&d<28) {
        meals++; food.splice(food.indexOf(g),1); f.fed++;p.tone(570+f.fed*65);
        p.burst(f.x,f.y,'#fff4ac',8,55,-15);
        if(f.fed>=3){f.fed=0;if(fish.length<12)add(f.x,f.y);p.tone(880,.25);}
        if(!p.free&&fish.length>=12){p.done(true,tr('鱼群壮大了 · ','A full shoal · ')+meals+tr(' 次进食',' meals'));return;}
      }
      let ax=(tx-f.x)/d*(g?166:74),ay=(ty-f.y)/d*(g?166:74);
      for(const other of fish){
        const r=dist(other,f);
        if(other!==f && r<110) {
          const push=(110-r)/(r||1)*(g?.32:1.4);
          ax+=(f.x-other.x)*push;ay+=(f.y-other.y)*push;
        }
      }
      f.vx+=(ax-f.vx)*dt*4;f.vy+=(ay-f.vy)*dt*4;
      f.x=clamp(f.x+f.vx*dt,30,930);f.y=clamp(f.y+f.vy*dt,28,451);
      if(abs(f.vx)>12)f.dir=Math.sign(f.vx);
    }
  }
  function draw(){
    bg(); currents(p);
    for(const g of food){glow(g.x,g.y,22,'#ffe08cd9');dot(g.x,g.y,6,'#ffed8f');}
    for(const f of fish){
      at(f.x,f.y,clamp(f.vy*.003,-.42,.42)*f.dir,.83+.26*f.fed,()=>{
        p.c.scale(f.dir,1);
        const [a,b]=f.col;
        const swing=sin(f.phase+p.time*6)*8;
        poly(a,-22,0,-70,-28+swing,-63,swing,-71,30+swing);
        poly(b,-18,-16,-9,-38,19,-20,3,30,-22,38);
        dot(0,0,42,b,24);dot(2,-5,39,a,19);
        for(const x of [-21,2])poly('#fff8d7',x-7,-20,x+5,-22,x,0,x+6,21,x-5,22,x-12,1);
        dot(23,-6,8,'#fff7df');dot(24,-6,5,'#112e37');dot(26,-8,1.8,'white');
        line('#ab5b47',2,33,4,39,6);
        poly('#ea6739',-2,3,-22,13,-25,0);
      });
    }
    if(!p.cover){p.ring(cursor.x,cursor.y,17,'#f7ffb8',2);dot(cursor.x,cursor.y,3,'#f6ffbc');}
    p.stats(p.free?fish.length:fish.length+' / 12',meals,food.length);
  }
  return {update,draw};
});


Arcade.add('dive',p=>{
  const {c,box,dot,ring,line,poly,glow,at,shade,clamp,dist,tr}=p;
  const bg=seabed(p,true),sub={x:386,y:p.cover?245:65},crystals=[[180,161],[769,140],[415,272],[791,407],[212,426]].map(([x,y])=>({x,y}));
  const jellies=[{x:610,y:170},{x:260,y:305},{x:671,y:399}];
  let air=58,dx=0,dy=0,dir=1,grace=0;
  function update(dt) {
    const target=p.target||p.tap;
    const tx=target?clamp((target.x-sub.x)/48,-1,1):p.axis('L','R');
    const ty=target?clamp((target.y-sub.y)/48,-1,1):p.axis('U','D');
    dx+=(tx*187-dx)*4.6*dt;dy+=(ty*156-dy)*4.6*dt;
    if(abs(dx)>9)dir=Math.sign(dx);
    sub.x=clamp(sub.x+dx*dt,50,910);sub.y=clamp(sub.y+dy*dt,36,466);
    air-=dt;grace-=dt;
    for(let i=0;i<3;i++) {
      const q=jellies[i]; q.x=[610,260,671][i]+150*sin(1.25*p.time+i);q.y=[170,305,399][i]+41*sin(.8*p.time+i);
      if(grace<=0&&dist(q,sub)<58){grace=1.8;air-=6;p.tone(97,.3);p.say(tr('碰到水母 · 氧气 −6 秒','Jelly sting · −6 s'));}
    }
    for(const q of crystals)if(!q.got&&dist(sub,q)<53){
      q.got=true;p.tone(772);p.burst(q.x,q.y,'#71ffdc',16);
      if(crystals.every(c=>c.got))p.say(tr('采样完成，返回水面','Return to the surface'),3);
    }
    if(air<=0)p.done(false,tr('氧气用完了','Out of oxygen'));
    else if(sub.y<=52&&crystals.every(q=>q.got))p.done(true,tr('样本已送回 · ','Samples secured · ')+Math.round(58-air)+' s');
  }
  function draw() {
    bg();currents(p);
    for(const q of crystals)if(!q.got){
      at(q.x,q.y+sin(p.time*2+q.x)*4,0,1,()=>{
        glow(0,0,53,'#70ffdbd6');
        poly('#ccfff4',0,-23,15,-6,1,22,-14,-6);
        poly('#34efda',0,-23,1,22,-15,-6);
        poly('#47c4b6',-14,-6,15,-6,1,22);
      });
    }
    for(const q of jellies)at(q.x,q.y,0,1+.09*sin(4*p.time+q.x),()=>{
      glow(0,0,80,'#f870e783');
      for(let a=-3;a<=3;a++){
        const pts=[];
        for(let y=0;y<45;y+=4)pts.push(a*8+sin(y/11-a+p.time*4)*5,y);
        line('#f8aeef',2,...pts);
      }
      dot(0,-9,36,shade(-30,12,'#ffbfcf','#bc53bd'),25);dot(-12,-19,9,'#ffefed',6);
      for(let i=-2;i<=2;i++)dot(i*12,8,8,'#fc93da',7);
    });
    at(sub.x,sub.y,dir*dy*.0016,p.cover?1.45:1,()=>{
      c.scale(dir,1);
      if(grace>0&&Math.floor(p.time*8)%2)c.globalAlpha=.42;
      poly('#ffedaa32',41,0,288,-72,286,104);
      box(-21,-39,37,21,'#e47929',8);line('#f49a3d',6,-2,-35,-2,-53,9,-53);
      box(-67,-9,37,15,'#ffb937',6);
      dot(-66,0,6,'#7cd5d0',9+12*abs(sin(16*p.time)));
      dot(0,0,57,shade(-33,31,'#fff48e','#ffb123','#b54a29'),33);
      box(-33,35,66,6,'#345469',3);
      for(const x of [-23,17]){
        dot(x,-2,17,'#633b2f');dot(x,-2,14,'#ffeeb5');dot(x,-2,11,'#17638b');dot(x+3,-6,4,'#bafefe');
      }
      dot(53,0,8,'#fffeae');glow(56,0,42,'#fdf5b8ae');
    });
    p.stats(crystals.filter(q=>q.got).length+' / 5',Math.max(0,Math.ceil(air))+' s',Math.max(0,Math.round((sub.y-52)*.24))+' m');
  }
  return {draw,update};
});
})();
