/* Small movement games with the same touch, keyboard and pause model as the larger arcade. */
(() => {
'use strict';
const {abs,round,floor,cos,sin,hypot,min,max,PI}=Math;
const two=n=>String(n).padStart(2,'0');
const sec=t=>floor(max(0,t)/60)+':'+two(floor(max(0,t))%60);
Arcade.add('fuse',p=>{
  const {at,box,dot,ring,line,shade,text,tr,poly}=p;
  const painted=['#ffe4a8','#ffd068','#ffb15b','#ec7949','#bf5143','#8b403d','#584056','#57323c','#343055'];
  const cell=i=>[316+i%4*112,101+floor(i/4)*112];
  let board=Array(16).fill(0),slide=[],clock=0,drag,last,steps=0,score=0,peek=false;
  const random=p.seed(781228+239*p.round);
  const rolls=Array.from({length:289},()=>[random(),random()<.15?4:2]);
  const spaces=a=>a.map((q,i)=>q?null:i).filter(i=>i!=null);
  function next(layout=board){
    const [r,k]=rolls[steps%rolls.length],blank=spaces(layout);
    return [blank[floor(r*blank.length)],k];
  }
  board[5]=2;board[9]=2;board[10]=4;
  const mobile=()=>board.some((q,i)=>!q||i%4!==3&&q===board[i+1]||q===board[i+4]);
  function project(k){
    const future=Array(16).fill(0),actors=[];
    let reward=0;
    for(let i=0;i<4;i++){
      const indices=Array.from({length:4},(_,j)=>k==='U'?4*j+i:k==='D'?4*(3-j)+i:k==='L'?i*4+j:i*4+3-j);
      const used=indices.filter(j=>board[j]);let cursor=0;
      for(let j=0;j<used.length;j++){
        const from=used[j],to=indices[cursor++],value=board[from];
        future[to]=value;actors.push({from,to,value});
        if(value===board[used[j+1]]){
          future[to]*=2;reward+=value*2;
          actors.push({from:used[++j],to,value});
        }
      }
    }
    if(!actors.some(a=>a.from!==a.to))return;
    return {future,actors,reward};
  }
  function shift(k){
    const plan=project(k);
    if(!plan)return;
    const {future,actors,reward}=plan;
    last={board,score,steps};slide=actors;clock=.117;score+=reward;board=future;
    const [pos,value]=next();
    if(pos!=null)board[pos]=value;
    steps++;
    if(reward){p.tone(350+Math.log2(reward)*61,.111);p.burst(...cell(actors.find(a=>future[a.to]!==a.value).to),'#ffe086',8,81);}
    if(!p.free&&Math.max(...board)>=256){clock=0;p.done(true,score+tr(' 分',' points'));}
    else if(!mobile()){clock=0;p.done(false,score+tr(' 分',' points'));}
  }
  function update(dt){
    clock-=dt;
    if(p.pressed('V'))peek=!peek;
    if(p.pressed('X')&&last){
      ({board,steps,score}=last);last=null;clock=0;p.tone(299);return;
    }
    let k=[...'LRUD'].find(k=>p.pressed(k));
    if(p.tap)drag=p.tap;
    const end=p.target||p.points.at(-1);
    if(end&&drag){
      const x=end.x-drag.x,y=end.y-drag.y;
      if(hypot(x,y)>42){k=abs(x)>abs(y)?x>0?'R':'L':y>0?'D':'U';drag=null;}
    }
    if(k)shift(k);
  }
  function cookie(x,y,v,k=1){
    at(x,y,0,k,()=>{
      const rank=Math.log2(v)-1,col=painted[rank%painted.length];
      box(-51,-44,102,99,'#6d372b',24);box(-50,-52,100,99,col,23);
      for(let i=0;i<12;i++){
        const a=PI*i/6+.27,X=round(sin(a)*39),Y=round(cos(a)*38)-3;
        if(abs(Y)<22)continue;
        dot(X,Y,3.14,rank>2?'#ffd7949e':'#a24a2b8f');
      }
      text(v,0,-3,v<100?38:v<1000?31:25,rank>2?'#fff1c4':'#713a29');
    });
  }
  function draw(){
    box(0,0,960,540,shade(0,540,'#5aa7a4','#266572'));
    for(let j=0;j<24;j++){
      box(j*46,0,23,540,'#dffff418');box(0,j*46,960,23,'#f9ffdf14');
    }
    box(225,13,516,526,'#173d5180',39);box(222,10,516,516,'#f2c69a',38);
    box(239,25,482,483,'#764136',31);box(246,32,468,469,'#b87c55',28);
    for(let i=0;i<16;i++){
      const [x,y]=cell(i);
      box(x-52,y-52,104,103,'#84482f',22);box(x-52,y-47,104,98,'#9d5f41',19);
    }
    if(clock>0){
      const k=1-(clock/.117)**2;
      for(const {from,to,value} of slide){
        const a=cell(from),b=cell(to);
        cookie(p.mix(a[0],b[0],k),p.mix(a[1],b[1],k),value);
      }
    }else{
      const demo=[4,2,4,0,8,16,32,0,2,4,32,16,128,64,2,0];
      (p.time?board:demo).forEach((v,i)=>{if(v)cookie(...cell(i),v);});
    }
    {
      dot(119,255,83,'#163e4e80',87);dot(116,242,83,'#e5f1dc');ring(116,242,74,'#489c9d',4);
    }
    cookie(116,242,256,.91);text(tr('目标','Goal'),116,128,25);
    box(772,162,160,199,'#f8dca7',25);
    text(tr('下一块','Next'),852,199,22,'#643625');cookie(852,277,next()[1],.82);
    if(peek&&clock<=0){
      // Different slides can expose different spawn sites, even on a full board.
      for(const [i,k] of [...'LRUD'].entries()){
        const plan=project(k);
        if(!plan)continue;
        const [x,y]=cell(next(plan.future)[0]),dx=x+(i%2?28:-28),dy=y+(i<2?-29:29);
        dot(dx,dy,18,'#17434d');ring(dx,dy,17,'#fffab5',2);
        text('←→↑↓'[i],dx,dy,22,'#ffef9a');
      }
    }
    if(p.compact){
      box(204,540,552,94,'#266572');
      text(tr('目标   256','Goal   256'),344,581,31);
      text(tr('下一块','Next'),544,581,27);cookie(659,583,next()[1],.76);
    }
    p.stats(Math.max(...board),score,steps);
  }
  return {draw,update,portrait:{x:204,y:0,w:552,h:634}};
});

Arcade.add('span',p=>{
  const {tr,at,box,dot,poly,line,text,shade,ring}=p;
  const rnd=p.seed(7421+1374*p.round);
  const route=[{x:0,w:211,y:354}];
  for(let j=0;j<19;j++){
    const last=route.at(-1);
    route.push({x:last.x+last.w+90+floor(rnd()*234),w:floor(103+rnd()*44)-min(61,j*4),y:354});
  }
  let index=0,camera=0,x=166,y=354,stage='idle',length=0,angle=0,walk=0,lives=3,perfect=0,timer=0;
  const start=()=>route[index].x+route[index].w;
  function update(dt){
    const hold=p.target||p.tap||p.key('X');
    const aim=route[index+1];
    if(stage==='idle'&&hold){stage='grow';length=0;angle=0;}
    if(stage==='grow'){
      length+=(153+7*index)*dt;
      if(!hold||length>=416){stage='swing';timer=0;p.tone(341,.081);}
    }else if(stage==='swing'){
      angle=min(PI*.5,(timer+=dt)**2*9);
      if(angle>=PI*.5){stage='walk';p.tone(212,.104,'triangle');}
    }else if(stage==='walk'){
      x+=dt*321;walk+=dt*19;
      const end=start()+length;
      if(x>=end){
        if(end>=aim.x&&end<=aim.x+aim.w){
          if(abs(end-aim.x-aim.w*.5)<13.5){perfect++;lives=min(5,lives+1);p.burst(x-camera,y,'#ffcb4c',21,163);p.say(tr('正中 · 机会 +1','Perfect · life +1'));}
          stage='settle';p.tone(664,.162);
        }else{stage='fall';timer=0;p.tone(103,.228,'triangle');}
      }
    }else if(stage==='settle'){
      x=p.mix(x,aim.x+aim.w-26,.174);walk+=dt*12;
      camera=p.mix(camera,aim.x+aim.w-211,.146);
      if(abs(camera-(aim.x+aim.w-211))<.53){
        camera=aim.x+aim.w-211;index++;angle=length=0;stage='idle';
        if(index===12)p.done(true,tr('精准 ','Perfect ')+perfect+' / 12');
      }
    }else if(stage==='fall'){
      y+=dt*1310*(timer+=dt);angle+=dt*3.546;
      if(y>619){if(!--lives)p.done(false,index+' / 12');else{x=start()-39;y=354;angle=length=0;stage='idle';}}
    }
    if(p.time>105)p.done(false,index+' / 12');
  }
  function tower(q,i){
    const x=q.x-camera,z=q.w;
    box(x,354,z,233,'#492f4a');box(x,354,z*.29,219,'#834552');
    box(x-6,355,z+12,21,'#f5ad69',4);
    box(x-7,371,z+14,16,'#b64f44',3);
    for(let j=0;j<4;j++){
      box(x+7,404+j*44,z-14,27,'#391f3b',8);
      for(let k=13;k<z-11;k+=17)box(x+k,410+j*44,7,14,'#ffa64a',2);
    }
    if(i===index+1){
      box(x+z*.5-13,354,26,18,'#ffeb67',4);
      p.glow(x+z*.5,351,62,'#ffcd5777');
      poly('#fff5ac',x+z*.5-10,308,x+z*.5+10,308,x+z*.5,323);
    }
  }
  function draw(){
    box(0,0,960,540,shade(0,540,'#772e60','#fa885c','#ffda8c','#986289'));
    dot(704,184,99,'#ffe5a3');p.glow(704,184,164,'#ffda7494');
    for(let k=0;k<4;k++){
      const off=camera*(.024+.034*k);
      for(let j=-1;j<13;j++){
        const x=j*147-off%147,y=235+k*86+sin(j*7+k)*87;
        const c=['#f99773','#d9655c','#9d445c','#713758'][k];
        poly(c,x-188,540,x-52,y+21,x,y,x+45,y+57,x+185,540);
        if(k===2){
          for(let j=0;j<4;j++){
            box(x-14-j*6,y-70+j*25,28+j*12,27,c);
            poly(c,x-42-j*5,y-72+j*24,x,y-98+j*24,x+42+j*5,y-72+j*24);
          }
        }
      }
      for(let j=0;j<19;j++)dot(j*72-77-(off*.6)%126,265+k*72+19*sin(j),86,['#f6aa77','#f89b75','#dc7e72','#c36468'][k],32);
    }
    for(let j=0;j<9;j++){
      const x=(310+j*139+p.time*14)%978,y=76+52*sin(7*j);
      line('#471f3d',3,x-14,y-3,x,y+4+sin(p.time*5+j)*6,x+15,y-3);
    }
    for(let j=max(0,index-1);j<min(route.length,index+6);j++)tower(route[j],j);
    if(length||!p.time){
      at(start()-camera,354,p.time?angle:1.079,1,()=>{
        box(-6,-(length||214),12,length||214,'#51304a',4);
        box(-6,-(length||214),4,length||214,'#ffd793',2);
      });
    }
    at(x-camera,y,stage==='fall'?timer*6:0,1,()=>{
      const q=stage==='walk'||stage==='settle'?sin(walk)*9:1;
      for(const s of [-1,1])line('#2f1934',10,s*5,-27,8*s+s*q,-5);
      box(-14,-49,28,31,'#35223f',8);dot(0,-54,18,'#3e2232');
      box(-6,-58,25,11,'#f4b478',4);dot(10,-53,2,'#281b38');
      poly('#f5af37',-33,-61,0,-84,33,-61);line('#733c39',3,-33,-61,33,-61);
      line('#e53627',6,-12,-38,-32,-43,-55,-35+7*sin(p.time*5));
    });
    if(p.time){
      box(23,20,145,48,'#47223bc9',14);text(sec(105-p.time),96,44,22);
      p.line('#421e378a',11,222,500,738,500);
      line('#ffe77a',8,222,500,222+516*(length/416),500);
    }
    p.stats(index+' / 12',perfect,lives);
  }
  return {draw,update};
});

Arcade.add('orchard',p=>{
  const {box,dot,ring,poly,line,shade,at,text,tr}=p;
  const rnd=p.seed(956384+p.round*651),fruit=[],trail=[],drops=[];
  const skin=['#ef4744','#ffad21','#358459','#ae58bd','#f6884f'],juice=['#ff8482','#ffec76','#ff6961','#f4a4f7','#ffc547'];
  let left=50,n=0,best=0,chain=0,age=0,spawn=.36,wave=0,last=null,blade={x:480,y:250},flash=0;
  function toss(){
    const amount=3+wave%3;
    for(let i=0;i<amount;i++){
      const x=126+i*738/(amount-1)+rnd()*54-27;
      const id=floor(rnd()*skin.length);
      fruit.push({x,y:603+rnd()*44,dx:(480-x)*.382+rnd()*124-62,dy:-824-rnd()*131,a:rnd()*5,v:rnd()*6-3,id,r:33+rnd()*17,
        spike:wave%3===2&&i===2,cut:false});
    }
    spawn=max(.89,1.47-wave*.016);wave++;
  }
  function sweep(a,b){
    const x=b.x-a.x,y=b.y-a.y,mag=max(1,x*x+y*y);
    for(const f of fruit){
      if(f.cut)continue;
      const z=p.clamp(((f.x-a.x)*x+(f.y-a.y)*y)/mag,0,1);
      if(hypot(f.x-a.x-z*x,f.y-a.y-z*y)>f.r+6.5)continue;
      f.cut=true;
      if(f.spike){
        left-=3.5;chain=0;flash=.32;p.tone(104,.291,'sawtooth');p.say(tr('刺壳  −3.5 秒','Husk  −3.5s'));
        p.burst(f.x,f.y,'#ffbc4b',26,261);continue;
      }
      chain=age>0?chain+1:1;best=max(chain,best);age=.411;n++;
      if(chain>=3)left+=.51;
      p.note(395*2**(min(chain,9)/12),.25,'triangle',.078);
      p.burst(f.x,f.y,juice[f.id],21,314,445);
      for(const d of [-1,1])drops.push({...f,half:d,a:0,dx:f.dx+d*138,dy:f.dy*.3-109,v:d*(2.1+rnd())});
    }
    trail.push({...b,t:.192});
  }
  function update(dt){
    left-=dt;age-=dt;flash-=dt;
    if((spawn-=dt)<=0)toss();
    for(const list of [fruit,drops])for(let j=list.length-1;j>=0;j--){
      const f=list[j];f.x+=dt*f.dx;f.y+=dt*f.dy;f.dy+=dt*886;f.a+=f.v*dt;
      if(f.y>698&&f.dy>0||f.cut&&!f.half)list.splice(j,1);
    }
    for(let j=trail.length-1;j>=0;j--)if((trail[j].t-=dt)<0)trail.splice(j,1);
    if(p.points.length||p.target){
      const points=p.points.length?p.points:[p.target];
      if(p.tap){last=null;trail.length=0;}
      for(const q of points){sweep(last||q,q);last=q;blade=q;}
      if(!p.target)last=null;
    }else{
      last=null;
      const dx=p.axis('L','R'),dy=p.axis('U','D');
      const q={x:p.clamp(blade.x+dx*dt*741,18,942),y:p.clamp(blade.y+dy*dt*741,56,513)};
      if(p.key('X')){
        sweep(blade,q);
        sweep({x:q.x-37,y:q.y+27},{x:q.x+37,y:q.y-27});
      }
      blade=q;
    }
    if(n>=45||left<=0)p.done(n>=45&&left>0,n+tr(' 个  ·  最高连切 ',' fruits  ·  best combo ')+best);
  }
  function art(f){
    at(f.x,f.y,f.a,f.r/45,()=>{
      if(f.spike){
        for(let j=0;j<12;j++)at(0,0,j*PI/6,1,()=>poly('#deaf8a',-11,-36,1,-54,10,-35));
        dot(0,0,42,'#412f48');ring(0,0,31,'#87565b',4);
        for(const d of [-1,1])line('#ffd668',7,-11,d*11,11,-d*11);
        return;
      }
      const id=f.id,c=skin[id],j=juice[id];
      if(f.half){
        p.c.beginPath();p.c.rect(f.half>0?0:-58,-58,58,116);p.c.clip();
        dot(0,0,44,c);dot(0,0,37,'#fff1ba');dot(0,0,32,j);
        for(let i=0;i<6;i++)dot(22*sin(i*PI/3),22*cos(i*PI/3),3,'#8b2943',5);
      }else{
        dot(0,0,45,shade(-42,55,j,c,c,'#8c4338'));
        if(id===2)for(const x of [-24,0,24])dot(x,0,6,'#76c845',41-abs(x)*.4);
        poly('#9cd94b',-1,-38,-28,-39,-41,-54,-13,-55);
        line('#693924',5,0,-37,6,-54);
        dot(-16,-21,13,'#fff9bc9c',7);dot(-26,-9,4,'#fff9bc99');
      }
    });
  }
  const back=p.layer(({box,shade,poly,dot,at,line})=>{
    box(0,0,960,540,shade(0,540,'#277e7f','#65bb9b','#ffdc98'));
    dot(764,166,91,'#ffe08a');
    for(let j=0;j<3;j++)for(let i=0;i<12;i++)dot(i*93,432+j*71+sin(i*J(j))*38,136,['#579968','#387c57','#1b5953'][j],143);
    const r=p.seed(198);
    for(const side of [-1,1])for(let j=0;j<12;j++)at(side<0?0:960,j*46-45,side<0?-.21:PI+.11,1,()=>{
      const l=60+r()*62;
      poly(j%2?'#19464a':'#215954',-5,0,l*.53,-21,l,0,l*.67,32);
      line('#45836a',2,0,0,l-17,0);
    });
  });
  function J(j){return j*1.7+1.3;}
  function draw(){
    back();
    if(!p.time){
      for(let i=0;i<5;i++)art({x:149+i*162,y:279+102*sin(2.36*i),a:i*.41-.51,id:i,r:55+i*4});
      line('#fff7dbcc',8,29,98,154,165,322,268,545,316,785,291,912,227);
    }
    for(const f of [...drops,...fruit])art(f);
    for(let j=1;j<trail.length;j++){
      const a=trail[j-1],b=trail[j];
      line('#a6fffd61',b.t*96,a.x,a.y,b.x,b.y);
      line('#ffffe9',b.t*44,a.x,a.y,b.x,b.y);
    }
    if(flash>0)box(0,0,960,540,'#be33282f');
    if(p.time){
      ring(blade.x,blade.y,23,'#fffacf',3);
      line('#fffacf',5,blade.x-28,blade.y+21,blade.x+28,blade.y-21);
      box(27,25,162,51,'#153539e3',14);text(sec(left),108,51,25);
      if(chain>1&&age>0)text('×'+chain,481,72,38,'#ffed70');
      box(761,34,166,22,'#173636ae',12);box(765,38,158*min(1,n/45),14,'#ffdc61',9);
    }
    p.stats(n+' / 45',best,sec(left));
  }
  return {draw,update};
});

Arcade.add('lander',p=>{
  const {box,dot,poly,line,shade,ring,text,tr,at}=p;
  const sites=[[651,427,164,207],[204,394,143,714],[753,408,114,237]];
  const stars=p.seed(26),spark=Array.from({length:179},()=>[stars()*960,stars()*397,stars()*2.22]);
  let x,y,vx,vy,fuel,index=0,lives=4,settle=0,next=false,boost=false,side=0,land=false,transit=false;
  function reset(){x=sites[index][3];y=114;vx=vy=0;fuel=100;boost=false;side=0;land=false;}
  reset();
  function ground(x){
    const [X,Y,W]=sites[index];
    const d=abs(x-X)-W*.5;
    if(d<=0)return Y;
    const relief=448+sin(.017*x+index*1.2)*36+cos(x*.04)*22+sin(x*.137)*8;
    return p.mix(Y+12,relief,min(1,d/49));
  }
  function update(dt){
    if(settle>0){
      if((settle-=dt)<=0){
        if(next){index++;next=false;}
        reset();
      }
      return;
    }
    const pt=p.target;
    side=fuel>0?(pt?(pt.x<344?-1:pt.x>616?1:0):p.axis('L','R')):0;
    boost=fuel>0&&(p.key('U')||p.key('X')||!!pt&&!side);
    const g=38+index*4;
    fuel=max(0,fuel-dt*(abs(side)*2.51+(boost?6.1:0)));
    vx=p.clamp(vx+dt*side*83,-132,132);
    vy=p.clamp(vy+dt*(g-(boost?96:0)),-112,174);
    x+=vx*dt;y+=vy*dt;
    if(y<72){y=72;vy=max(0,vy);}
    if(x<32||x>928){x=p.clamp(x,32,928);vx*=-.48;}
    const [X,Y,W]=sites[index];
    if(y+29>=min(ground(x),ground(x-19),ground(x+19))){
      boost=false;side=0;
      if(abs(x-X)<=W*.5-17&&abs(vx)<24&&abs(vy)<42){
        y=Y-29;land=true;
        p.burst(X,Y,'#6afcf7',28,123);p.note(524,.71);p.note(784,.61);
        if(index===2){p.done(true,tr('投递完成  ','Delivered  ')+sec(p.time));return;}
        settle=1.21;next=true;p.say(tr('平稳着陆','Soft landing'),.91);
      }else{
        lives--;p.burst(x,y,'#ff9c3a',33,202);p.tone(97,.28,'triangle');
        if(lives===0){p.done(false,index+' / 3');return;}
        p.say(tr('靠近灯台，再慢一点','Slow down over the pad'),1.123);settle=1.22;
      }
    }
    if(boost||side)if(floor(p.time*60)%12===0)p.tone(113,.098,'triangle');
  }
  function draw(){
    const t=p.time,[X,Y,W]=sites[index];
    box(0,0,960,540,shade(0,540,'#070d28','#1e2654','#773e70','#f4937c'));
    for(const [x,y,r] of spark)dot(x,y,.52+r*.6,'#dde1fd');
    p.glow(667,155,189,'#73efff88');
    dot(667,155,119,shade(33,262,'#ffdaa2','#e57f87','#835679','#462a61'));
    at(667,155,-.317,1,()=>{
      p.c.beginPath();p.c.ellipse(0,0,188,35,0,-.34,PI+.34);p.c.lineWidth=12;p.c.strokeStyle='#e2d2ff9e';p.c.stroke();
      p.c.beginPath();p.c.ellipse(0,0,208,38,0,-.59,PI+.49);p.c.lineWidth=3;p.c.strokeStyle='#f9f9ff99';p.c.stroke();
    });
    for(let j=0;j<3;j++){
      const pts=[0,540];
      for(let k=0;k<=33;k++)pts.push(k*30,316+j*44+61*sin(k*.932+index+j)+43*cos(k*3.4+j));
      poly(['#624a75','#513d64','#382f53'][j],...pts,960,540);
    }
    const pts=[0,540];
    for(let k=0;k<=240;k++)pts.push(k*4,ground(k*4));
    poly(shade(343,545,'#af93bf','#715e8e','#433955'),...pts,960,540);
    line('#d0bade',5,...pts.slice(2));
    for(let j=0;j<84;j++){
      const X=(76+j*177.2)%960,Y=ground(X)+17+104*sin(j)**2;
      dot(X,Y,5+j%7,'#4334567a',3+j%4);
    }
    box(X-W/2,Y,W,13,'#18324c');
    box(X-W/2,Y-2,W,5,'#70ffff');
    for(const i of [-1,1]){
      const x=X+i*W*.5;
      line('#ffe192',4,x,Y,x,Y-35);dot(x,Y-35,6,'#fffabc');p.glow(x,Y-35,22,'#ffee69c5');
      for(let j=0;j<4;j++)box(X+i*(j+1)*W*.094,Y+4,9,7,'#54a3be');
    }
    if(!(settle>0&&!land)){
      at(x,y,side*.113,1,()=>{
        if(boost||!t){
          p.glow(0,31,51,'#ffd451c8');poly('#ff9238',-9,13,0,54+sin(t*67)*6,9,13);
          poly('#fff594',-7,13,0,40,7,13);
        }
        for(const d of [-1,1]){
          line('#eed9b9',4,10*d,7,19*d,27,d*27,27);
          box(d*21-7,-9,14,18,'#eeb248',4);
          if(side===-d)poly('#81fbff',d*23,-4,d*48,1,d*23,6);
        }
        box(-18,-14,36,32,'#ffe6ae',8);box(-13,12,26,7,'#e78438',4);
        dot(0,-16,16,'#dad8fa');dot(0,-15,13,'#313a70');dot(-4,-20,5,'#9deeff',3);
        line('#ffd779',2,13,-15,22,-32);dot(22,-32,4,'#ff7842');
      });
      if(t&&!land)for(let j=y+47;j<ground(x)-8;j+=17)dot(x,j,2.26,'#fffdd09c');
    }
    p.stats((index+1)+' / 3',Math.ceil(fuel)+'%',lives);
    if(!t)return;
    for(const [k,n] of [vx,vy].entries()){
      const x=23+k*179,val=Math.round(n),ok=abs(n)<(k?42:24);
      box(x,20,166,52,'#141932ed',14);text((k?'↕ ':'↔ ')+(val>0?'+':'')+val,x+83,47,23,ok?'#66ecc1':'#ff936b');
    }
    box(732,24,193,35,'#10152b',9);box(738,30,181*fuel/100,23,'#ffbb4f',7);
  }
  return {draw,update};
});
})();
