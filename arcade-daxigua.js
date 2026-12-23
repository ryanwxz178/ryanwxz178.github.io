/* Melon Grove. Hand-drawn fruit, a two-pass impulse solver and a chargeable basket. */
(() => {
'use strict';
Arcade.add('daxigua',p=>{
  const {c,at,box,line,dot,ring,text,tr,tau,clamp}=p;
  const {abs,min,max,sin,cos,sqrt}=Math;
  const rad=[16,21,27,34,42,50,59,70,84],last=rad.length-1;
  const names=tr('蓝莓 樱桃 柠檬 奇异果 蜜橘 紫李 蜜桃 菠萝 西瓜',
    'Berry Cherry Lemon Kiwi Orange Plum Peach Pineapple Melon').split(' ');
  const palette=[
    ['#bbaeff','#6a77dd','#383584'],['#ffb795','#f44747','#ad1642'],['#fffca1','#ffd53b','#ed8c21'],
    ['#e8ffae','#9dcc36','#558626'],['#ffe775','#ff9025','#e9551a'],['#fdabe2','#b455bc','#67257d'],
    ['#fff2be','#ffaf99','#ec5884'],['#fff18c','#ffb628','#dc7115'],['#c9fda8','#70ce68','#168779']
  ];
  const L=232,R=728,F=502,limit=119;
  const portrait={x:205,y:-94,w:550,h:715};
  const rng=p.seed(5683+p.round*541);
  // Each sprite is rasterised just once. Rotations use the angular speed from contacts.
  const sprites=palette.map(([light,mid,dark],k)=>{
    const paper=document.createElement('canvas');paper.width=paper.height=264;
    const g=paper.getContext('2d');
    g.translate(132,146);g.lineJoin=g.lineCap='round';
    function oval(x,y,w,h,ink,a=0){
      g.fillStyle=ink;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill();
    }
    function curve(ink,size,x,y,a,b,u,v){
      g.strokeStyle=ink;g.lineWidth=size;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(a,b,u,v);g.stroke();
    }
    const fill=g.createRadialGradient(-41,-49,7,-21,-18,119);
    fill.addColorStop(0,light);fill.addColorStop(.58,mid);fill.addColorStop(1,dark);
    oval(0,0,102,102,dark);oval(0,-2,99,98,fill);
    g.save();g.clip();
    if(k===8){
      for(let i=-2;i<=2;i++){
        const x=i*39;
        curve('#138457',13,x,-108,x*1.59+8,-12,x-6,116);
        curve('#09492940',6,x-3,-108,x*1.59+6,-15,x-10,116);
      }
      oval(0,17,66,38,'#c7ee805a');
    }else if(k===3){
      oval(0,0,94,94,'#a76b2d');oval(0,0,89,89,fill);oval(0,0,41,39,'#f7ffb0');
      for(let i=0;i<24;i++){let a=i*tau/24,r=i%2?65:52;oval(cos(a)*r,sin(a)*r,6,2.8,'#3c471f',a);}
    }else if(k===7){
      for(let i=-5;i<=5;i++)for(const s of [-1,1])curve('#bc6b1b66',5,-110,i*45-112*s,0,i*45+35,110,i*45+112*s);
    }else if(k===6)curve('#e5567159',7,-10,-101,29,-39,-2,97);
    else if(k===4||k===2||k===5)for(let i=0;i<28;i++){
      const a=i*2.4,r=64+(i%7)*5;oval(cos(a)*r,sin(a)*r,2.9,2,dark+'73',a);
    }
    curve('#ffffff66',4,-91,17,-93,-72,-9,-92);
    oval(-50,-52,25,9,'#ffffffb0',-.68);oval(-20,-68,7,5,'#ffffff8a');
    g.restore();
    if(k===0){
      for(let i=0;i<5;i++){const a=i*tau/5;oval(14*cos(a),-66+11*sin(a),20,11,'#39438e',a);}
    }else if(k===7){
      for(let i=-2;i<=2;i++){
        oval(i*14,-96+abs(i)*6,13,42,i%2?'#206b55':'#439446',i*.5);
        oval(i*12-2,-96+abs(i)*7,4,33,'#d3f86b82',i*.5);
      }
    }else if(k!==3){
      curve('#794324',8,0,-83,4,-109,17,-124);
      oval(30,-108,31,14,'#277545',.38);oval(27,-112,27,10,'#75b63d',.29);
      curve('#cbec72',2,8,-115,33,-113,48,-103);
    }
    const ink=k===0||k===5?'#322250':'#512536',gap=k===3?24:31;
    for(const s of [-1,1]){
      oval(s*(gap+13),24,k===3?9:16,8,k===1?'#ffbaa2a6':'#fa526e94');
      if(k===2||k===7)curve(ink,7,s*gap-10,7,s*gap,-12,s*gap+10,7);
      else{oval(s*gap,4,8,12,ink);oval(s*gap-2,0,3,4,'#fffef2');}
    }
    curve(ink,5,-10,18,0,32,10,18);
    return paper;
  });
  function fruit(k,x,y,r,a=0){
    at(x,y,a,r*.01,()=>c.drawImage(sprites[k],-132,-146));
  }
  const backdrop=p.layer(q=>{
    const {box,dot,line,poly,at,text,shade,ring}=q;
    const sprout=p.seed(829);
    box(0,0,960,540,shade(0,440,'#4bbeca','#abebdd','#fff1b7'));
    dot(646,178,79,'#fff3bc');
    for(let i=0;i<34;i++){
      const x=sprout()*960,y=128+sprout()*112;
      dot(x,y,57,'#ffffe59a',14);dot(x+4,y-9,27,'#ffffe579',19);
    }
    box(0,267,960,260,shade(267,489,'#56c8c3','#30a4ac','#ffd986'));
    for(let i=0;i<78;i++)box(sprout()*960,271+sprout()*112,14+sprout()*81,2,'#ffffcf72');
    for(let k=0;k<2;k++)for(let i=0;i<11;i++){
      dot(i*96,281+k*24,113,k?'#62b781':'#81c297',sprout()*100*(i===5?.4:1));
    }
    for(let i=0;i<24;i++){
      const x=sprout()*960;dot(x,393,72,'#378959',48+sprout()*31);
      dot(x+8,373,60,'#83b64d',37+sprout()*26);
    }
    for(const x of [9,200,760,951]){
      box(x-10,0,20,442,'#994f31');box(x-9,0,10,442,'#e79846');
    }
    box(0,435,960,105,'#833d27');
    for(let i=0;i<5;i++){
      box(0,437+23*i,960,21,i%2?'#c57037':'#d57f40');
      for(let j=0;j<24;j++)box(sprout()*960,439+23*i+sprout()*16,39+sprout()*94,2,'#ffc55a57');
    }
    for(let i=0;i<16;i++){
      const x=i*60;
      box(x,0,60,40,i%2?'#db4939':'#ecb268');dot(x+30,38,30,i%2?'#c92f2d':'#dc984c',18);
      dot(x+30,31,30,i%2?'#ef5446':'#fff4c9',18);
      box(x,0,60,34,i%2?'#f05a48':'#fff4c9');
      box(x,10,60,4,'#ffffff4f');
    }
    for(const x of [112,848]){
      for(const dx of [-53,53]){line('#83412c',6,x+dx,29,x+dx,106);line('#f8c269',2,x+dx-1,29,x+dx-1,109);}
      const y=x<480?81:91,h=x<480?372:193;
      box(x-90,y+6,180,h,'#703624',23);box(x-90,y,180,h,'#db803b',23);
      box(x-84,y+5,168,h-12,'#fff5cc',19);box(x-80,y+10,160,h-21,'#f8df9c',15);
      for(const dx of [-53,53]){dot(x+dx,y+15,7,'#c26d3a');dot(x+dx,y+14,4,'#ffd973');}
    }
    text(tr('生长图谱','Grow'),112,119,25,'#733b28');
    line('#ce874f',2,59,143,165,143);
    text(tr('下一颗','Next'),848,130,26,'#733b28');
    for(let i=0;i<22;i++){
      const x=i%2?950:5,y=(i%3?462:83)+sprout()*70;
      at(x,y,sprout()*2,1,()=>{dot(0,0,13,i%2?'#287257':'#509448',35);line('#b9cf56',2,0,-23,0,27);});
    }
    box(L-11,82,R-L+22,F-61,'#712e1d49',20);
    box(L-10,77,R-L+20,F-62,'#fff9df',19);
    box(L-4,80,R-L+8,F-74,'#74c9c9',14);
    box(L,84,R-L,F-84,shade(84,F,'#def6e8','#f7f2c7','#ffdc9e'),10);
    for(let i=0;i<55;i++){
      const x=L+17+sprout()*(R-L-34),y=145+sprout()*335;
      if(i%4===0)ring(x,y,4+sprout()*9,'#ffffff6a',2);else dot(x,y,sprout()*4,'#ffffff71');
    }
    box(L-11,F,R-L+22,17,'#96452b',6);box(L-13,F,R-L+26,10,'#feb84f',6);
    box(L-3,82,8,413,'#ffffff8a',4);box(R-3,82,6,413,'#ffffff8a',4);
  });

  const pieces=[],bubbles=[],deck=[1,0,2,2,3,1,0,3];
  function drawCard(){
    if(!deck.length){
      deck.push(0,0,1,1,2,2,3,3);
      for(let i=deck.length-1;i>0;i--){
        const j=Math.floor(rng()*(i+1));
        [deck[i],deck[j]]=[deck[j],deck[i]];
      }
    }
    return deck.shift();
  }
  let aim=480,current=drawCard(),next=drawCard(),swapped=false,rest=0;
  let score=0,best=3,chain=0,chainTime=0,charge=0,shake=0,overflow=0,harvest=false;
  function body(k,x,y,vx=0,vy=0,age=1){
    const r=rad[k];
    const f={k,x:clamp(x,L+r,R-r),y:min(F-r,y),vx,vy,age,r,a:0,spin:0,m:1/(r*r)};
    pieces.push(f);
    return f;
  }
  // A first matching pair to discover, plus room to experiment at either side.
  for(const [k,x] of [[3,306],[0,392],[1,480],[2,580],[1,667]])body(k,x,F-rad[k]);
  function merge(a,b){
    const k=a.k+1;
    const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5;
    a.gone=b.gone=true;
    if(k<=last){
      const f=body(k,x,y,(a.vx+b.vx)*.38,min(-62,(a.vy+b.vy)*.14),.66);
      f.birth=.28;
      best=max(best,k);
      if(k===last)harvest=true;
    }
    chain=chainTime>0?chain+1:1;chainTime=1.12;
    const points=(1<<k)*(chain+1);
    score+=points;charge=min(6,charge+1);
    bubbles.push({x,y,life:.87,s:'+'+points});
    p.burst(x,y,palette[a.k][1],15,133,216);
    p.burst(x,y,'#fff7bb',10,182,240);
    p.note(293.66*2**((k+chain*2)/12),.48);
  }
  function step(dt){
    for(const f of pieces){
      f.age+=dt;
      f.vy+=1280*dt;f.vx*=.998;
      f.x+=f.vx*dt;f.y+=f.vy*dt;f.a+=f.spin*dt;f.spin*=.96;
      if(f.birth)f.birth=max(0,f.birth-dt);
    }
    for(let pass=0;pass<6;pass++){
      const n=pieces.length;
      for(let i=0;i<n;i++){
        const a=pieces[i];
        if(a.gone)continue;
        if(a.x<L+a.r||a.x>R-a.r){
          a.x=clamp(a.x,L+a.r,R-a.r);a.vx*=-.27;
        }
        if(a.y>F-a.r){
          a.y=F-a.r;if(a.vy>0)a.vy=a.vy>53?-a.vy*.21:0;
          if(!pass){a.vx*=.95;a.spin=a.vx/a.r;}
        }
        for(let j=i+1;j<n;j++){
          const b=pieces[j];
          if(b.gone)continue;
          const dx=b.x-a.x,dy=b.y-a.y,r=a.r+b.r;
          if(abs(dx)>r||abs(dy)>r||dx*dx+dy*dy>=r*r)continue;
          if(a.k===b.k){merge(a,b);break;}
          const d=Math.hypot(dx,dy),nx=d?dx/d:1,ny=d?dy/d:0;
          const h=a.m/(a.m+b.m),push=(r-d)*.86;
          a.x-=nx*push*h;a.y-=ny*push*h;
          b.x+=nx*push*(1-h);b.y+=ny*push*(1-h);
          const speed=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
          if(speed>=0)continue;
          const kick=-speed*(speed<-59?1.18:1);
          const rub=clamp(((b.vx-a.vx)*ny-(b.vy-a.vy)*nx)*.095,-kick*.26,kick*.26);
          const ix=nx*kick+ny*rub,iy=ny*kick-nx*rub;
          a.vx-=ix*h;a.vy-=iy*h;b.vx+=ix*(1-h);b.vy+=iy*(1-h);
          a.spin+=rub*h/a.r;b.spin+=rub*(1-h)/b.r;
        }
      }
      for(let i=pieces.length-1;i>=0;i--)if(pieces[i].gone)pieces.splice(i,1);
    }
  }
  function swap(){
    if(swapped)return;
    [current,next]=[next,current];swapped=true;p.tone(560);
  }
  function jostle(){
    if(charge<6)return;
    charge=0;shake=.53;
    for(const f of pieces){
      f.vy=-238-rng()*95;f.vx=(480-f.x)*.66+219*(rng()-.5);
    }
    p.tone(262,.27,'triangle');
  }
  function zone(pt){
    if(p.compact&&pt.y<0)return pt.x<480?'swap':'shake';
    if(pt.x>=L-23&&pt.x<=R+23&&pt.y>=0&&pt.y<535)return 'drop';
    if(!p.compact&&pt.x>R+23&&pt.y>=80&&pt.y<427)return pt.y<296?'swap':'shake';
    return '';
  }
  function update(dt){
    rest=max(0,rest-dt);shake=max(0,shake-dt);chainTime=max(0,chainTime-dt);
    for(let i=bubbles.length-1;i>=0;i--)if((bubbles[i].life-=dt)<0)bubbles.splice(i,1);
    if(p.pressed('V'))swap();
    if(p.pressed('D'))jostle();
    if(p.target&&zone(p.origin)==='drop')aim=p.target.x;
    else aim+=p.axis('L','R')*dt*337;
    let drop=false;
    for(const {from,to} of p.strokes){
      const action=zone(from);
      if(action==='drop'){aim=to.x;drop=true;break;}
      if(zone(to)!==action)continue;
      if(action==='swap')swap();
      if(action==='shake')jostle();
    }
    aim=clamp(aim,L+rad[current],R-rad[current]);
    if((drop||p.pressed('X'))&&!rest){
      body(current,aim,49,0,98,0);p.tone(305,.079);
      current=next;next=drawCard();swapped=false;rest=.38;
      aim=clamp(aim,L+rad[current],R-rad[current]);
    }
    step(dt*.5);step(dt*.5);
    const blocked=pieces.some(f=>f.age>.61&&f.y-f.r<limit);
    overflow=blocked&&!shake?overflow+dt:0;
    if(harvest&&!p.free)p.done(true,tr('西瓜成熟了 · ','A ripe melon · ')+score+tr(' 分',' pts'));
    else if(overflow>=2)p.done(false,tr('果篮满了 · ','Basket full · ')+score+tr(' 分',' pts'));
  }
  function compactSigns(){
    box(205,-94,550,94,'#824129');box(205,-92,550,89,'#db8945');
    box(216,-84,267,74,swapped?'#a86b42':'#137152',20);
    dot(259,-47,30,'#ffefbc');fruit(next,259,-47,23+next*.9);
    text(tr('下一颗','Next'),307,-65,20,'#fff0cd','left');
    text(swapped?tr('已换','Swapped'):tr('点击换果','Tap to swap'),307,-36,27,'#fffcdf','left');
    box(495,-84,247,74,charge===6?'#176d56':'#fff0bc',20);
    text(tr('摇篮','Shake'),559,-45,28,charge===6?'#fffdd1':'#703724');
    for(let i=0;i<6;i++)dot(625+19*i,-46,8,i<charge?'#ffa81c':'#dab376');
    box(205,540,550,81,'#743622');box(207,540,546,77,'#ffdb94');
    line('#bb6b3673',5,228,578,712,578);
    for(const [k] of rad.entries()){
      const x=232+60*k;
      if(k===best)ring(x,579,27,'#227054',4);
      fruit(k,x,579,k===8?30:16+k);
    }
  }
  function signs(){
    // A trail, read from top left, connects the nine harvest sizes.
    const trail=rad.map((r,k)=>[112+(k%2?1:-1)*(k===8?4:38),k===8?400:170+24*k]);
    line('#db985185',5,...trail.flat());
    for(const [i,[x,y]] of trail.entries()){
      const r=i===8?39:17+i*.86;
      if(i===best)ring(x,y,r+5,'#16815a',4);
      fruit(i,x,y,r);
    }
    const ready=charge===6;
    dot(848,190,43,'#fff3bb');
    fruit(next,848,188,29+next*1.7,sin(p.time*2)*.12);
    box(779,229,138,39,swapped?'#b88b61':'#197556',13);
    text(swapped?tr('已换','Swapped'):tr('换果  V','Swap  V'),848,249,21);
    box(768,309,160,109,'#7d4935',20);box(768,303,160,109,ready?'#17745c':'#fff3c3',20);
    for(let i=0;i<6;i++){
      dot(791+i*23,338,9,i<charge?'#ff9c17':'#dfc288');
      if(i<charge)dot(788+i*23,335,3,'#ffe87b');
    }
    text(tr('摇篮  ↓','Shake  ↓'),848,377,23,ready?'#fffbc3':'#82472d');
  }
  function draw(){
    p.stats(score,names[best],'×'+(chainTime>0?chain:0));
    backdrop();
    if(p.compact)compactSigns();else signs();
    const sway=shake*sin(55*p.time)*16;
    c.save();c.translate(sway,0);
    c.save();c.setLineDash([11,10]);line(overflow?'#e83b32':'#e46149a6',3,L,limit,R,limit);c.restore();
    for(const f of pieces)dot(f.x,F-3,f.r*.93,'#7c460c21',7*max(0,1-(F-f.r-f.y)/260)+.1);
    const preview=p.cover;
    if(preview){
      for(const [k,x,y] of [[8,351,413],[6,499,439],[7,627,430],[4,437,333],[5,548,332],[3,303,299],[1,597,274],[0,651,330],[2,498,278]])fruit(k,x,y,rad[k],sin(x)*.34);
    }else for(const f of pieces){
      fruit(f.k,f.x,f.y,f.r*(1+.13*sin((f.birth||0)*Math.PI/.28)),f.a);
    }
    const r=rad[current];
    let end=F-r;
    for(const f of pieces){
      const d=aim-f.x;
      if(abs(d)<f.r+r)end=min(end,f.y-sqrt((f.r+r)**2-d*d));
    }
    if(!preview){
      for(let y=58+r;y<end-r;y+=14)dot(aim,y,2.4,'#94432b8a');
      ring(aim,max(49,end),r,'#9e644bab',2);
    }
    c.globalAlpha=rest?.47:1;
    dot(aim,49,r+7,'#fffccd');fruit(current,aim,48,r,sin(p.time*3)*.071);
    c.restore();
    for(const b of bubbles){
      c.globalAlpha=min(1,b.life*3);const y=b.y-72*(1-b.life);
      text(b.s,b.x,y+2,26,'#fff9c1');text(b.s,b.x,y,26,'#853b21');
    }
    c.globalAlpha=1;
    if(overflow){
      box(305,102,350,33,'#b12224',13);
      text(tr('越线警告  ','Overflow  ')+max(0,2-overflow).toFixed(1)+' s',480,119,21);
    }
  }
  return {draw,update,portrait};
});
})();
