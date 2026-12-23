/* Discrete time puzzles, ballistic collisions and three independent card features. */
(() => {
'use strict';
const {PI,sin,cos,abs,hypot}=Math;

Arcade.add('echo',p=>{
  const {c,box,dot,ring,glow,at,poly,line,shade,seed,tr}=p;
  const maps=[
    ['##..A..##','##.###.##','S.......G','##.###.##','##.....##'],
    ['..A#.....','.###.###.','S....#..G','.###.###.','...#...A.'],
    ['A....#..A','##.#.#.##','S..#....G','.###.##.#','...A....#']
  ];
  let stage=0,record,ghosts,switches,origin,tiles,gate;
  const point=i=>({x:112+(i%9)*92,y:77+Math.floor(i/9)*93});
  function load(){
    tiles=maps[stage].join(''); origin=tiles.indexOf('S'); gate=tiles.indexOf('G');
    switches=[...tiles].map((ch,i)=>ch==='A'?i:-1).filter(i=>i>=0);
    ghosts=[];record=[origin];
  }
  load();
  if(p.cover){ghosts=[[origin,19,20,11,2,3,4]];record=[origin,19,20,21,22,23,24];}
  const current=()=>record[record.length-1];
  const shadow=g=>g[Math.min(g.length,record.length)-1];
  const active=i=>current()===i||ghosts.some(g=>shadow(g)===i);
  const bg=p.layer(({box,dot,glow,shade})=>{
    box(0,0,960,540,shade(0,540,'#101432','#392b63','#14223a'));
    glow(610,158,450,'#854cc975');
    const rng=seed(268);
    for(let i=0;i<350;i++)dot(rng()*960,rng()*540,rng()*1.4,'#bfb9fd91');
  });
  function update() {
    if(p.pressed('X')) {
      if(record.length===1){p.say(tr('先走到黄色踏板','Walk to a gold pad first'));return;}
      if(ghosts.length===switches.length)ghosts.shift();
      ghosts.push(record);record=[origin];p.tone(470,.25);
      p.say(tr('时间回卷 · 影子随你移动','Rewound · echoes move with you'),1.15);
      return;
    }
    let d=p.step('L','R')||9*p.step('U','D'),wait=p.pressed('E');
    const old=current();
    if(p.tap){
      const off=point(old),dx=p.tap.x-off.x,dy=p.tap.y-off.y;
      if(hypot(dx,dy)<40)wait=true;
      else d=abs(dx)>abs(dy)?Math.sign(dx):Math.sign(dy)*9;
    }
    if(!d&&!wait)return;
    const to=old+d;
    if(tiles[to]==='#'||!tiles[to]||abs(to%9-old%9)>1){p.tone(130);return;}
    record.push(to);
    if(to===gate){
      if(switches.every(active)){
        p.tone(822,.35);
        if(stage===2)p.done(true,tr('三座庭院全部开启','All three gates unlocked'));
        else{stage++;load();p.say(tr('下一座庭院 · 可保留 ','Next court · echoes ')+switches.length+tr(' 个影子',''));}
        return;
      }
      record.pop(); p.say(tr('让影子留在每个踏板上','Leave an echo on each pad'));return;
    }
    if(record.length>121){record=[origin];p.say(tr('120 步已用完，回到起点','120 steps used. Back to the start.'));}
    p.tone(tiles[to]==='A'?688:242,.085);
  }
  function draw(){
    bg();
    const awake=switches.filter(active).length;
    for(let i=0;i<45;i++)if(tiles[i]!=='#'){
      const {x,y}=point(i),col=i===origin?'#418986':'#575884';
      box(x-43,y-41,86,101,'#13162e',11);
      box(x-43,y-43,86,94,'#282955',11);
      box(x-43,y-43,86,84,col,11);
      box(x-41,y-40,82,80,shade(y-40,y+39,'#464675','#2d305a'),10);
      for(const u of [-1,1])for(const v of [-1,1])dot(x+32*u,y+31*v,2,'#77769b');
      if(i===origin)ring(x,y,29,'#72ecd5',3);
      if(switches.includes(i)){
        const on=active(i),a=on?'#5ffccc':'#ffce67';
        glow(x,y,75,on?'#1beab939':'#ffbd6348');
        box(x-30,y-29,60,60,'#1d2542',10);box(x-25,y-25,50,50,a,9);
        at(x,y,PI/4,1,()=>box(-12,-12,24,24,'#523e47',3));
      }
      if(i===gate){
        const color=awake===switches.length?'#62ffde':'#ff86ad';
        glow(x,y,80,color+'77');
        box(x-29,y-36,58,73,color,19);box(x-24,y-31,48,67,'#1c183d',14);
        if(awake===switches.length)line(color,5,x-8,y-10,x+5,y,x-8,y+10);
        else{ring(x,y-4,8,color,4);box(x-12,y-2,24,17,color,3);}
      }
    }
    function pawn(i,solid) {
      const {x,y}=point(i);
      at(x,y-3+sin(p.time*4)*3,0,1,()=>{
        const color=solid?'#fff1d3':'#64ffef';
        glow(0,0,54,color+'64'); dot(0,27,20,'#1018367d',6);
        poly(color,-12,-5,12,-5,22,22,10,17,0,24,-10,17,-22,22);
        dot(0,-10,21,color);dot(0,-7,15,'#14243c',11);
        for(const s of [-1,1])dot(6*s,-7,2.5,color,4);
        if(solid)line('#ff704c',6,-12,8,13,8,23,3);
      });
    }
    for(const g of ghosts){
      for(const i of g){const u=point(i);dot(u.x,u.y,5,'#8bfae5a1');}
      pawn(shadow(g),false);
    }
    for(const i of record){const u=point(i);dot(u.x,u.y,4,'#fff8c387');}
    pawn(current(),true);
    p.stats(stage+1+' / 3',record.length-1,awake+' / '+switches.length);
  }
  return {draw,update};
});

Arcade.add('prism',p=>{
  const {c,box,poly,line,dot,ring,glow,shade,clamp,seed,tr}=p;
  const colors=['#55e8f0','#ff987e','#c39bf8','#ffe375'];
  const shapes=[
    ['..xxx..','...x...','.x...x.'],
    ['x..x..x','.x...x.','..xxx..'],
    ['xx...xx','..xxx..','.x...x.','...x...']
  ];
  const gravity=435,speed=759,start={x:480,y:481};
  let level=0,angle=-1.78,ball=null,bricks,ammo;
  function build() {
    ammo=[7,8,9][level]; bricks=[];
    shapes[level].forEach((row,i)=>[...row].forEach((ch,j)=>{
      if(ch==='x')bricks.push({x:120+j*120,y:91+i*72,color:colors[(i+j*3)%4]});
    }));
  }
  build();
  const bg=p.layer(({box,dot,shade,glow,line})=>{
    const rnd=seed(3232);
    box(0,0,960,540,shade(0,540,'#141734','#3d3469','#191735'));
    glow(567,270,426,'#7356bc88');
    for(let i=0;i<19;i++)line('#9586ca28',1,480,292,(i-5)*120,540);
    for(let i=1;i<=9;i++)box(0,282+i*i*3.3,960,1,'#9586ca2b');
    for(let j=0;j<140;j++)dot(rnd()*960,rnd()*330,rnd()*1.4,'#eeeffb9b');
    for(const x of [10,944])box(x,0,6,540,'#96a0db');
  });
  function update(dt){
    if(ball){
      // Four substeps keep the centre from crossing a thin glass edge between collision tests.
      for(let sub=0;sub<4&&ball;sub++){
        const b=ball;
        b.age+=dt/4; b.vy+=gravity*dt/4; b.x+=b.vx*dt/4; b.y+=b.vy*dt/4;
        if((b.x<30&&b.vx<0)||(b.x>930&&b.vx>0)){b.vx*=-1;p.tone(317,.05);}
        if(b.y<15&&b.vy<0)b.vy*=-1;
        const q=bricks.find(q=>abs(q.x-b.x)<67 && abs(q.y-b.y)<42);
        if(q){
          bricks.splice(bricks.indexOf(q),1);p.tone(605+40*bricks.length);p.burst(b.x,b.y,q.color,35,254,315);
          if(67-abs(b.x-q.x)<42-abs(b.y-q.y))b.vx*=-1; else b.vy*=-1;
          if(!bricks.length) {
            ball=null;
            if(level===2)p.done(true,tr('三间玻璃室已清空','Three rooms cleared'));
            else { level++;build();p.say(tr('下一关','Next room')); }
            return;
          }
        }
        if(b.y>560 || b.age>4){
          ball=null;
          if(!ammo)p.done(false,tr('还剩 ','Remaining ')+bricks.length+tr(' 块',' panes'));
        }
      }
      return;
    }
    const target=p.tap||p.hover;
    if(target) {angle=Math.atan2(Math.min(-24,target.y-start.y),target.x-start.x);p.hover=null;}
    angle=clamp(angle+1.65*dt*p.axis('L','R'),-PI+.24,-.24);
    if((p.tap||p.pressed('X'))&&ammo>0){
      ammo--;ball={...start,vx:speed*cos(angle),vy:speed*sin(angle),age:0};p.tone(222);
    }
  }
  function draw(){
    bg();
    for(const {x,y,color} of bricks) {
      glow(x,y,87,color+'54');
      box(x-53,y-26,106,56,color,7);
      box(x-50,y-23,100,49,'#13193978',5);
      poly(color+'cc',x-49,y+24,x+49,y+24,x+49,y-22,x+14,y+12);
      poly('#ffffff54',x-49,y-23,x+11,y-23,x-37,y+8);
      line('#f2ffffdc',2,x-46,y-22,x+47,y-22);
      line('#ffffffab',3,x+18,y-13,x-13,y+13);
      line('#ffffffa4',2,x+27,y-12,x+13,y+1);
    }
    if(!ball)for(let i=0;i<15;i++){
      const t=.04*i;
      dot(start.x+cos(angle)*speed*t,start.y+sin(angle)*speed*t+gravity*t*t/2,4-i*.16,'#fff7dc');
    }
    ring(start.x,start.y,30,'#f6a769aa',4);
    const b=ball||start;
    glow(b.x,b.y,49,'#ffbf3f99');dot(b.x,b.y,16,'#ffc46d');dot(b.x-3,b.y-4,12,'#fffada');
    p.stats(level+1+' / 3',bricks.length,ammo);
  }
  return {draw,update};
});

// A feature is a digit in base three. The third card is forced by the first two.
Arcade.add('triad',p=>{
  const {box,line,poly,ring,dot,glow,shade,text,at,tau,tr,clamp}=p;
  const colors=['#df4d35','#057b70','#6b49bd'];
  let cards,selected=[],hint=[],count=0,miss=0,focus=-1,flash=0;
  const feature=(id,k)=>Math.floor(id/(3**k))%3;
  function valid(a,b,c) {return [0,1,2].every(k=>(feature(a,k)+feature(b,k)+feature(c,k))%3===0);}
  function solution() {
    for(let i=0;i<7;i++)for(let j=i+1;j<8;j++)for(let k=j+1;k<9;k++)
      if(valid(cards[i],cards[j],cards[k]))return [i,j,k];
  }
  function deal(){
    const rnd=p.cover? p.seed(50):Math.random;
    do {
      cards=Array.from({length:27},(_,i)=>i);
      for(let i=26;i>0;i--){
        const j=Math.floor(rnd()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];
      }
      cards.length=9;
    }while(!solution());
    selected=[];hint=[];
  }
  deal();
  const pos=i=>[206+274*(i%3),102+166*Math.floor(i/3)];
  function update(dt){
    if(flash>0){if((flash-=dt)<=0)selected=[];return;}
    if(p.pressed('H')){selected=[];hint=solution().slice(0,2);p.say(tr('这两张还缺哪一张？','Find the missing third card'),1.2);return;}
    const dx=p.step('L','R'),dy=p.step('U','D');
    if(dx||dy)focus=focus<0?0:clamp(focus%3+dx,0,2)+3*clamp(Math.floor(focus/3)+dy,0,2);
    if(p.tap) {
      focus=cards.findIndex((id,i)=>{const [x,y]=pos(i);return abs(x-p.tap.x)<=124&&abs(y-p.tap.y)<=72;});
      if(focus<0)return;
    }
    if(!p.tap&&!p.pressed('X'))return;
    if(focus<0)focus=0;
    if(selected.includes(focus)){selected=selected.filter(i=>i!==focus);return;}
    selected.push(focus);p.tone(342+selected.length*96);
    if(selected.length===3){
      if(valid(...selected.map(i=>cards[i]))){
        count++;p.tone(812,.28);
        if(count===6)p.done(true,tr('用时 ','Time ')+Math.floor(p.time)+' s');
        else{p.burst(480,260,'#ffdf80',35,210);deal();}
      }else{
        miss++;flash=.43;hint=[];p.tone(130);
        const bad=[0,1,2].filter(k=>new Set(selected.map(i=>feature(cards[i],k))).size===2);
        p.say(tr('再看看','Check ')+bad.map(k=>[tr('颜色','colour'),tr('形状','shape'),tr('数量','count')][k]).join(' / '),1);
      }
    }
  }
  function draw() {
    box(0,0,960,540,shade(0,540,'#266059','#103738'));
    for(let j=0;j<30;j++)line('#c0ffeb0c',2,-350+j*57,0,j*57,540);
    cards.forEach((card,i)=>{
      const [x,y]=pos(i),color=colors[feature(card,0)],shape=feature(card,1),n=feature(card,2)+1;
      const chosen=selected.includes(i);
      if(hint.includes(i)||chosen||focus===i)box(x-130,y-78,260,156,chosen?(flash>0?'#f96c59':'#ffc251'):hint.includes(i)?'#64fbdf':'#b9f5ff',21);
      box(x-122,y-64,244,141,'#0c242d88',16);
      box(x-122,y-70,244,140,chosen?'#fff0be':'#fffae9',16);
      for(let j=0;j<n;j++)at(x+(j-(n-1)/2)*69,y,0,1,()=>{
        if(shape===0)ring(0,0,23,color,12);
        if(shape===1)poly(color,0,-36,27,0,0,36,-27,0);
        if(shape===2){
          const a=[];
          for(let k=0;k<10;k++){const angle=k*tau/10-tau/4,r=k%2?15:32;a.push(r*cos(angle),r*sin(angle));}
          poly(color,...a);
        }
      });
      // A letter duplicates the ink colour for colour-blind players.
      text(['R','G','V'][feature(card,0)],x-99,y-47,19,color);
      if(chosen)dot(x+98,y-47,9,flash>0?'#cb3b31':'#176b62');
    });
    p.stats(count+' / 6',miss,Math.floor(p.time)+' s');
  }
  return {draw,update};
});
})();
