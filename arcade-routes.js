/* Continuous road projection, layered ink ridges and an inertial local railway. */
(() => {
'use strict';
const {sin,cos,abs,PI}=Math;
Arcade.add('sunset',p=>{
  const {c,box,dot,line,poly,glow,shade,at,seed,clamp,tr}=p;
  let track=0,x=0,v=0,left=60,steer=0,hit=0;
  const random=seed(574),traffic=Array.from({length:21},(_,i)=>({
    z:47+i*81, x:[.58,-.58,0,-.58,.58][i%5], v:17+random()*9, col:i%3
  }));
  const sky=p.layer(({box,dot,poly,glow,shade})=>{
    box(0,0,960,270,shade(0,260,'#494787','#cc6285','#ff966c','#ffe192'));
    const sunX=p.featured?625:652,sunY=p.featured?205:167,r=p.featured?61:94;
    glow(sunX,sunY,203,'#ffd383c4');
    dot(sunX,sunY,r,shade(sunY-r,sunY+r,'#fffbd4','#ffe992','#ffb785'));
    for(let i=0;i<9;i++)box(sunX-r,sunY-18+i*r/10,r*2,1+i*.58,'#ff946c');
    const rng=seed(72);
    for(let i=0;i<47;i++){
      const x=rng()*960,y=135*rng()+32;
      poly('#fff3bc44',x,y,x+rng()*110,y-2,x+34,y+2,x-30,y+2);
    }
    for(let i=0;i<3;i++){
      const pts=[0,278];
      for(let j=0;j<=96;j++) pts.push(j*10,241+i*9-(30+23*sin(j/5+i*2)+rng()*9+11*cos(j/1.7))*(1.2-.97*Math.exp(-((j-65)**2)/250)));
      poly(['#cd737a','#90577a','#59456d'][i],...pts,960,274);
    }
    box(0,252,960,290,shade(252,540,'#ffad83','#bb7891','#52659c','#384779'));
    for(let j=0;j<320;j++){
      const y=rng()**2*280;
      box(655+(rng()-.5)*(96+y*2.4),252+y,5+rng()*40,.8+y/140,'#ffe4a285');
    }
    for(let i=0;i<28;i++){
      const h=10+rng()**2*82,xx=rng()*340;
      box(xx,255-h,24,h,'#543c67');
      for(let y=260-h;y<251;y+=7)if(rng()>.45)box(xx+2,y,15,2,'#ffb880');
    }
  });
  function palm(x,y,s,side) {
    at(x,y,side*.055,s,()=>{
      poly('#28233f',-6,0,4,0,11,-73,7,-151,0,-156,2,-78);
      for(let j=0;j<8;j++)at(4,-150,j*.79,.83+.24*cos(j*5),()=>{
        poly('#202039',-6,0,16,-15,37,-20,64,-15,86,7,64,-1,59,-9,60,0,47,-1,40,-12,41,-1,26,-3,24,-10,21,-2);
      });
      for(let j=0;j<9;j++)poly('#362441',0,0,cos(j*5)*36,-9-18*abs(sin(j*4)),6,0);
    });
  }
  function car(x,y,size,col,tilt,brake) {
    const [mid,top,dark]=[['#ff592e','#ffab5e','#a82c38'],['#53bfca','#b3eee0','#266183'],['#f9bc42','#ffe7b0','#9c5b38'],['#ded8ef','#fcfbff','#665876']][col];
    at(x,y,tilt,size,()=>{
      dot(0,0,108,'#17162cb8',12);
      for(const d of [-1,1])box(d*74-13,-39,26,43,'#17182a',5);
      poly(dark,-87,-9,-97,-52,-62,-72,62,-72,97,-52,87,-9);
      poly(mid,-96,-49,-55,-89,55,-89,96,-49,90,-20,-90,-20);
      poly(top,-72,-57,-54,-90,-42,-95,42,-95,54,-90,72,-57);
      poly('#29223d',-67,-56,-49,-86,49,-86,67,-56);
      poly('#684464',-51,-80,49,-80,52,-74,-56,-74);
      for(let j=0;j<3;j++)line('#f8907266',2,-55-j*3,-71+j*6,54+j*3,-71+j*6);
      poly(top,-94,-52,94,-52,82,-44,-82,-44);
      box(-92,-44,184,22,'#352036',5);
      for(const d of [-1,1]){
        box(d*91-10,-64,20,9,mid,3);
        box(d*57-27,-40,54,11,'#ff4334',2);
        box(d*57-24,-38,48,4,brake?'#fffccd':'#ffcb9e',1);
        if(brake)glow(d*57,-36,45,'#ff4525dc');
        box(d*62-18,-15,36,7,'#262438',2);
        box(d*66-10,-11,20,6,'#aa9ca2',2);
      }
      box(-18,-35,36,14,'#ffeead',2);
      box(-11,-31,22,5,'#63405a',1);
    });
  }
  function update(dt) {
    left-=dt; hit-=dt;
    steer+= (p.axis('L','R')-steer)*dt*9;
    v=clamp(v+(p.key('D')?-52:p.key('U')?23:-7)*dt,0,69);
    x+=steer*dt*(1+v*.019)-sin(track/148)*v*.012*dt;
    if(abs(x)>.89) v=Math.max(0,v-38*dt);
    x=clamp(x,-1.15,1.15); track+=v*dt;
    for(const other of traffic) {
      other.z+=other.v*dt;
      if(hit<=0&&abs(other.z-track)<3.5&&abs(other.x-x)<.314){
        v*=.39; hit=1.25; p.tone(92,.2,'triangle'); p.burst(480,438,'#ffcd73',24,205);
      }
    }
    if(track>=2400)p.done(true,tr('抵达海角 · ','Finish · ')+(60-left).toFixed(1)+' s');
    else if(left<=0)p.done(false,Math.floor(track)+' / 2400 m');
  }
  function draw(){
    sky();
    const bend=sin(track/148)*1.2+.2;
    const project=z=>{
      const d=6/(6+z), w=d*548;
      return {y:245+267*d,w,mid:480+145*bend*(1-d)**2-x*w};
    };
    const pavement=shade(245,510,'#b67b82','#504265','#342f4d');
    let a=project(340);
    // Project the actual edges of each painted segment so stripes don't jump at low speed.
    for(let seg=Math.floor((track+340)/4);seg>=Math.floor((track-1)/4);seg--){
      const z=Math.max(-1,seg*4-track), b=project(z);
      const strip=(u,v,color)=>poly(color,a.mid+u*a.w,a.y-1,a.mid+v*a.w,a.y-1,b.mid+v*b.w,b.y,b.mid+u*b.w,b.y);
      strip(-30,-1,'#3c3252');
      strip(-1.22,1.22,seg%2?'#b46762':'#bb6f67');
      strip(-1.06,1.06,seg%2?'#fff2cc':'#ec6541');
      strip(-1,1,pavement);
      for(const side of [-1,1]){
        strip(.938*side,.952*side,'#ffdfa0');
        if(seg%2)strip(.326*side,.342*side,'#fbe3bc');
      }
      if(seg===600)for(let j=0;j<16;j++)strip(j/8-1,(j+1)/8-1,j%2?'#fff':'#19182b');
      a=b;
    }
    for(let i=0;i<2;i++){
      const side=i?1:-1;
      for(let j=34;j>=0;j--) {
        const z=j*7+6-track%7,{w,mid,y}=project(z), xx=mid+side*1.14*w;
        const far=project(z+7);
        if(z>0){
          line('#492e4a',Math.max(1,w*.012),xx,y,xx,y-w*.082);
          line('#ffc38c',Math.max(1,w*.018),xx,y-w*.075,far.mid+side*far.w*1.14,far.y-far.w*.075);
        }
        if((j+Math.floor(track/7)+i*2)%4===0 && z>0) palm(mid+side*w*1.35,y,w/135,side);
      }
    }
    for(const other of [...traffic].sort((a,b)=>b.z-a.z)) {
      const gap=other.z-track; if(gap<0||gap>320)continue;
      const m=project(gap); car(m.mid+m.w*other.x,m.y,m.w/570,1+other.col,0,false);
    }
    if(p.featured)car(545,380,.76,0,0,false);
    else if(hit<=0||Math.floor(p.time*10)%2===0)car(480,491,1.05,0,steer*.055,p.key('D'));
    if(!p.cover) {
      box(240,519,480,6,'#25203b',3); box(240,519,480*clamp(track/2400,0,1),6,'#ffac62',3);
    }
    p.stats(Math.round(v*3.6)+' km/h',(track/1000).toFixed(2)+' km',Math.max(0,Math.ceil(left))+' s');
  }
  return {update,draw};
});

Arcade.add('inkflight',p=>{
  const {c,box,dot,line,poly,shade,ring,at,seed,clamp,tr}=p;
  const sky=p.layer(({box,dot,line,poly,shade})=>{
    const rnd=seed(4812);
    box(0,0,960,540,shade(0,540,'#d2e0d8','#fff8e7','#a4bfbb'));
    dot(688,127,65,'#e97454');
    for(let j=0;j<250;j++)box(rnd()*960,rnd()*540,1+rnd()*90,.8,'#eff6eb65');
    for(let j=0;j<15;j++){
      const x=470+rnd()*401,y=24+rnd()*100;
      line('#344a4c',1.8,x-7,y-3,x,y,x+6,y-5);
    }
  });
  let y=263,vy=0,x=0,hits=0,passed=0;
  const trail=[], gates=Array.from({length:20},(_,i)=>({x:622+i*382,y:Math.round(253+134*sin(i*1.44)+43*cos(i*3.2))}));
  function ridge(layer,offset) {
    const start=Math.floor(offset/120);
    for(let j=start-2;j<start+11;j++) {
      const rnd=seed((j+1221)*295+layer*67);
      const peak=(j*120-offset)+rnd()*75,h=65+rnd()**2*225,base=325+layer*95;
      const col=['#9db5ad','#577e7a','#23474a'][layer],pts=[];
      for(let i=-72;i<=72;i+=2){
        const t=i/72, xx=peak+t*(130+layer*20);
        const yy=base-h*(1-abs(t)**1.35)**3-7*sin(t*13+j)+rnd()*6;
        pts.push(xx,yy);
      }
      poly(shade(base-h,base,col,'#e8eee49c'),...pts,peak+175,base+28,peak-175,base+28);
      for(let k=0;k<17;k++){
        const q=2*Math.floor(17+rnd()*32);
        line('#234a4821',1+rnd()*2,pts[q],pts[q+1],pts[q]-5-rnd()*16,pts[q+1]+h*rnd()*.6);
      }
      if(layer>0)for(let k=0;k<9;k++){
        const q=2*Math.floor(17+rnd()*38),a=pts[q],b=pts[q+1],s=(3+rnd()*6)*layer;
        line(col,1,a,b,a,b-s*1.7);
        dot(a,b-s,s*.68,col,s*.36);dot(a+1,b-s*1.6,s*.5,col,s*.32);
      }
    }
  }
  function update(dt){
    const to=p.target || p.tap;
    vy+=(to ? clamp((to.y-y)*8,-315,315) : p.axis('U','D')*302)*dt*10-vy*dt*10;
    y=clamp(y+vy*dt,39,500); x+=dt*203;
    trail.unshift(y); if(trail.length>100)trail.pop();
    const g=gates[passed];
    if(g&&g.x-x<=246) {
      passed++;
      if(abs(y-g.y)<=62){hits++;p.tone(460+hits*22);p.burst(246,y,'#e6a545',17);}
      else p.tone(120);
      if(passed===gates.length)p.done(hits>=12,tr('穿过 ','Rings ')+hits+' / 20');
    }
  }
  function draw(){
    sky();
    for(let l=0;l<3;l++) {
      ridge(l,x*(.025+l*.10)); box(0,245+l*96,960,165,shade(245+l*96,410+l*96,'#f9f6eb00','#f7f4e7ba','#e6ede582'));
    }
    for(let i=0;i<48;i++)box((976+i*173-x*.37%976)%976,487+i%12*4,5+i%6*7,1,'#385b5b59');
    gates.forEach((g,i)=>{
      const xx=g.x-x;
      if(xx<-80||xx>1040||i<passed)return;
      ring(xx,g.y,63,'#b66533',5); ring(xx,g.y,58,'#fff5b4',3);
      for(let j=0;j<4;j++)at(xx,g.y,p.time+j*PI/2,1,()=>poly('#d46b38',-5,-63,0,-75,5,-63,0,-53));
    });
    if(p.featured)c.translate(277,0);
    for(const dy of [-5,6]){
      const pts=[];
      for(let j=0;j<78;j++)pts.push(231-j*2.7,(trail[j]??y)+dy+sin(j*.15-p.time*3)*j*.3);
      line(dy>0?'#ae4533':'#e78858',dy>0?4:2,...pts);
    }
    at(246,y,vy*.0013,1,()=>{
      poly('#a63221',48,0,-27,-40,-19,0,-27,40);
      poly('#ef5d36',48,0,-27,-40,-19,0);
      poly('#fff3cc',20,0,-20,-21,-8,0,-20,21);
      line('#58362e',2,-27,-40,-19,0,-27,40);line('#58362e',2,-26,0,48,0);
    });
    p.stats(hits,12,passed+' / 20');
  }
  return {draw,update};
});


Arcade.add('metro',p=>{
  const {box,poly,line,dot,glow,shade,text,seed,tr,clamp}=p;
  const stations=[265,620,1060],names=[tr('北港','North Pier'),tr('美术馆','Gallery'),tr('银杏桥','Ginkgo Bridge')];
  let pos=0,v=0,n=0,total=0,door=0,stopped=0;
  const skyline=p.layer(({box,poly,line,dot,shade,glow})=>{
    const rand=seed(110);
    box(0,0,960,540,shade(0,394,'#242346','#825488','#ff9c7a'));
    for(let j=0;j<150;j++)dot(rand()*960,rand()*209,rand()+.25,'#ffffffa8');
    glow(346,109,108,'#ffebc080'); dot(346,109,42,'#ffeab7');
    for(let i=0;i<3;i++)for(let x=0;x<960;){
      const h=40+rand()*150+36*(2-i),w=12+Math.floor(rand()*7)*7,y=377-h;
      const col=['#745981','#443a66','#22243e'][i];
      box(x,y,w,h,col); box(x+w*.65,y-13,3,14,col);
      for(let j=x+4;j<x+w-4;j+=7)for(let k=y+8;k<370;k+=12)if(rand()>.52)box(j,k,3,5,rand()<.7?'#fec08891':'#bae1dd5e');
      x+=w+rand()*6;
    }
    for(const y of [95,99,104])line('#1e1a36',2,0,y,960,y+4);
    box(0,371,960,170,'#111b2e');
    for(const y of [388,481,496])box(0,y,960,5,'#6e5973');
  });
  function update(dt) {
    if(door>0){
      door-=dt;
      if(door<=0){n++;if(n===3)p.done(true,tr('累计误差 ','Total error ')+total.toFixed(1)+' m');}
      return;
    }
    const d=stations[n]-pos;
    stopped=p.key('L')&&v<=0?stopped+dt:0;
    if(p.key('L'))v=v>0?Math.max(0,v-7*dt):d<0&&stopped>.45?Math.max(-5,v-3*dt):0;
    else if(p.key('R'))v=v<0?Math.min(0,v+7*dt):Math.min(33,v+5*dt);
    else v=Math.sign(v)*Math.max(0,abs(v)-1.8*dt);
    pos+=v*dt;
    if(d< -65 && v>0){v=0;p.say(tr('已紧急停车，按左键倒车','Stopped. Hold left to reverse.'));}
    if(p.pressed('X')){
      if(abs(d)<=12&&abs(v)<.15){v=0;door=1.8;total+=abs(d);p.tone(712);p.say(names[n]+'  ·  '+abs(d).toFixed(1)+' m',1.6);}
      else p.say(abs(v)>.15?tr('先停稳','Stop first'):tr('请对准站台','Align with the platform'));
    }
  }
  function draw(){
    skyline();
    const dist=(stations[n]??pos)-pos, plat=450+dist*8;
    for(let j=0;j<5;j++){
      const x=244*j-(pos*5)%244;
      box(x,30,9,360,'#191b33');line('#191b33',4,x-25,95,x,38,x+25,95);
      dot(x+6,44,4,'#ffc66f');glow(x+6,44,24,'#f8975f8a');
    }
    if(plat<1540){
      box(plat-482,356,972,39,'#c18462');box(plat-482,357,972,6,'#ffea95');
      for(let i=-3;i<=3;i++){
        const x=plat+i*145;
        box(x,167,9,209,'#443452');box(x-40,175,85,7,'#fffce2'); glow(x,184,95,'#ffe18488');
      }
      box(plat-490,152,990,21,'#32213c');
      box(plat-96,196,192,54,'#374a6b',5);text(names[n]||names[2],plat,222,26);
    }
    for(let i=0;i<44;i++)box(24*i-(pos*8)%24,470,14,27,'#51455a');
    for(let j=0;j<3;j++) {
      const end=565-j*362;
      box(end-356,324,345,138,'#14182b',15);box(end-313,289,191,23,'#3a344c',6);
      box(end-355,306,354,140,shade(306,446,'#fff3cf','#f2c58a','#c15a3d'),14);
      box(end-355,394,354,27,'#cf4134');
      for(let a=0;a<4;a++) {
        const xx=end-342+a*82;
        box(xx,324,68,62,'#4d3640',7);
        box(xx+4,328,60,53,shade(323,381,'#fffbd5','#ffac52'),4);
        box(xx+31,325,4,59,'#653c3c');
        if(a===1)box(xx+32-18*sin(door/1.8*PI),322,36*sin(door/1.8*PI),117,'#362039');
        else {dot(xx+50,362,9,'#9c5546');dot(xx+50,379,12,'#9c5546',10);}
      }
      dot(end-6,402,6,'#fff8af');glow(end-3,402,26,'#ffba49ad');
    }
    poly('#fffbbd7a',558,400,863,413,800,450,558,406);
    if(!p.cover){
      const brake=v>0 && dist<=v*v/14+Math.max(4,v*.35);
      const cue=door>0?tr('上下客','Boarding'):abs(dist)<=12&&abs(v)<.15?tr('开门','Open doors'):
        dist<0?tr('倒车','Reverse'):brake?tr('刹车','Brake'):tr('前进','Go');
      box(276,18,408,58,'#161a32ee',12);
      text((names[n]||names[2])+'   /   '+cue,480,48,26,brake?'#ff9578':'#ffde93');
      const x=480+clamp(dist*3,-365,365);
      box(56,509,848,10,'#493f56',5);box(x-36,505,72,18,'#49d1ae',5);
      poly('#fff7c7',467,497,493,497,480,516);
    }
    p.stats(Math.round(abs(v)*3.6)+' km/h',Math.round(dist)+' m',n+' / 3');
  }
  return {update,draw};
});
})();
