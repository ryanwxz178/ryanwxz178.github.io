/* Quiet tabletop games. All pieces, illustrations, puzzles and opponents are local. */
(() => {
'use strict';
const {floor,abs,round,cos,sin,max,min,hypot}=Math;
const sec=t=>floor(t/60)+':'+String(floor(t)%60).padStart(2,'0');
const shuffle=(a,rnd)=>{for(let i=a.length-1;i>0;i--){const j=floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
function move(p,k,n,m=n){
  const x=k%n,y=floor(k/n);
  return (y+m+p.step('U','D'))%m*n+(x+n+p.step('L','R'))%n;
}
const secondary=(p,label)=>{
  if(p.cover)return;
  const button=document.querySelector('[data-key=V]');
  if(button&&button.textContent!==label){button.textContent=label;button.setAttribute('aria-label',label);}
};

Arcade.add('gomoku',p=>{
  const {at,c,box,dot,ring,shade,poly,line,text,tr}=p,N=13,cell=37.25,X=253,Y=46;
  const board=Array(N*N).fill(0),history=[];
  const coord=i=>[X+i%N*cell,Y+floor(i/N)*cell];
  const peek=(x,y)=>x<0||y<0||x>=N||y>=N?-1:board[y*N+x];
  let cur=84,local=false,turn=1,thinking=0,win=null,ended=false;
  const ambience=p.layer(({at,box,dot,line,poly,shade})=>{
    box(0,0,960,540,shade(0,540,'#efe4bd','#c2d4a6','#326b63'));
    dot(811,110,59,'#de8058');
    for(let k=0;k<4;k++)for(let i=-1;i<12;i++){
      const x=i*117,y=257+k*71+sin(i*4+k)*73;
      poly(['#aabc95','#809f84','#48796d','#26565a'][k],x-205,540,x-36,y+31,x,y,x+94,y+87,x+161,540);
    }
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const x=side<0?-43+i*27:881+i*33;
      at(x,48+i*41,side*.211,1,()=>{
        for(let j=-1;j<7;j++){
          const y=j*93;box(0,y,15,90,i%2?'#285651bb':'#487456ba',5);
          box(-1,y+1,18,5,'#c5c397a9',3);
          for(const s of [-1,1])at(10,y,s*.47,1,()=>{
            line('#2d654f',2,0,0,s*67,-20);
            for(let h=0;h<3;h++)poly('#214e43cf',s*(27+h*16),-10,s*(48+h*16),-7,s*(77+h*13),13+h*9);
          });
        }
      });
    }
    box(218,21,524,514,'#56381f75',26);box(220,9,520,519,'#6d4326',23);
    box(224,12,512,507,shade(0,540,'#ffe1a2','#dfa756'),17);
    const r=p.seed(1127);
    for(let j=0;j<265;j++) {
      const y=22+r()*482;
      line(j%2?'#9649201d':'#ffffdb40',.75+r(),239,y,423,y+r()*7-2,715,y-4+r()*7);
    }
    for(let i=0;i<N;i++){
      line('#7c502c',1.57,X,Y+i*cell,X+12*cell,Y+i*cell);
      line('#7c502c',1.57,X+i*cell,Y,X+i*cell,Y+12*cell);
    }
    for(const i of [0,1,2])for(const j of [0,1,2])dot(X+(2+i*4)*cell,Y+(2+j*4)*cell,i===1&&j===1?5:3.5,'#573622');
  });
  function rate(i,col){
    const x=i%N,y=floor(i/N);
    let sum=0,groups=0;
    for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
      let open=0,n=1;
      for(const s of [-1,1]){
        let k=1;
        while(peek(x+dx*k*s,y+dy*k*s)===col){k++;n++;}
        if(!peek(x+dx*k*s,y+dy*k*s))open++;
      }
      if(n>=5)return 1e6;
      if(!open)continue;
      sum+=(open===2?[0,3,38,581,14300]:[0,1,8,86,2658])[n];
      if(n>2&&open===2)groups++;
    }
    return sum+(groups>=2?6802:0);
  }
  function place(i){
    if(board[i]||ended||i<0||i>=board.length)return;
    board[i]=turn;history.push(i);p.tone(turn===1?261:361,.087,'triangle');
    const x=i%N,y=floor(i/N);
    for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
      let points=[i];
      for(const s of [-1,1]){
        let k=1;
        while(peek(x+dx*k*s,y+dy*k*s)===turn){points.push(i+k*s*(N*dy+dx));k++;}
      }
      if(points.length>=5){win=points;break;}
    }
    if(win||history.length===N*N){
      ended=true;
      const name=turn===1?tr('黑棋获胜','Black wins'):tr('白棋获胜','White wins');
      p.done(Boolean(win)&&(local||turn===1),win?name:tr('和棋','Draw'));return;
    }
    turn=3-turn;
    if(!local&&turn===2)thinking=.38;
    secondary(p,tr('悔棋','Undo'));
  }
  function robot(){
    let choice=0,rank=-1;
    for(let i=0;i<board.length;i++)if(!board[i]){
      const near=10-hypot(i%N-6,floor(i/N)-6);
      const value=rate(i,2)+rate(i,1)*.949+near*.447;
      if(value>rank){choice=i;rank=value;}
    }
    place(choice);
  }
  function option(){
    if(!history.length){local=!local;p.tone(496);return;}
    const n=!local&&turn===1?2:1;
    for(let j=0;j<n&&history.length;j++){cur=history.pop();board[cur]=0;turn=3-turn;}
    thinking=0;
    if(!history.length)secondary(p,tr('切换','Mode'));
  }
  function update(dt){
    if(p.pressed('V')||p.tap&&p.tap.x>=765&&p.tap.x<=931&&p.tap.y>=350&&p.tap.y<=413){option();return;}
    if(!local&&turn===2){if((thinking-=dt)<=0)robot();return;}
    cur=move(p,cur,N);
    if(p.tap){
      const x=round((p.tap.x-X)/cell),y=round((p.tap.y-Y)/cell);
      if(x>=0&&x<N&&y>=0&&y<N){cur=x+y*N;place(cur);}
    }else if(p.pressed('X'))place(cur);
  }
  function stone(x,y,player,r){
    dot(x+2,y+3,r,'#54240563');
    const g=c.createRadialGradient(x-r*.38,y-r*.51,1,x,y,r);
    g.addColorStop(0,player===1?'#6d7484':'#ffffff');
    g.addColorStop(.57,player===1?'#212331':'#faf7e8');
    g.addColorStop(1,player===1?'#0d1016':'#b8aa91');
    dot(x,y,r,g);ring(x,y,r,'#63463069',1);
  }
  function draw(){
    ambience();
    for(const [i,col] of board.entries())if(col)stone(...coord(i),col,16.39);
    if(!p.time){
      for(const [j,i] of [84,70,85,83,71,56,98,111,72,58,87,101,100,69,99,57,86].entries())stone(...coord(i),j%2+1,16.3);
    }
    for(const j of [-1,1]){
      const xx=478+j*359;
      dot(xx,278,71,'#492810a8',54);dot(xx,269,71,'#ab6c38',55);dot(xx,264,65,'#674122',46);
      for(let k=0;k<19;k++)stone(xx+cos(k*2.41)*11.96*Math.sqrt(k),262+sin(k*2.41)*7.53*Math.sqrt(k),j<0?1:2,15.82);
    }
    if(p.time){
      if(win)for(const i of win)ring(...coord(i),14,'#f88735',3);
      else{
        const q=history.at(-1);
        if(q!=null)dot(...coord(q),4.17,'#ed532b');
        const [x,y]=coord(cur);ring(x,y,17.52,'#c03c15',2.51);
        box(31,117,169,57,'#153c3deb',14);
        text(thinking>0?tr('电脑思考','Thinking'):turn===1?tr('黑棋落子','Black to play'):tr('白棋落子','White to play'),115,146,20);
        box(765,350,166,63,'#163632e8',13);
        text(history.length?tr('悔棋  V','Undo  V'):local?tr('切换人机','Play vs CPU'):tr('同屏双人','Two players'),848,382,20);
      }
    }
    p.stats(turn===1?tr('黑棋','Black'):tr('白棋','White'),history.length,local?tr('双人','2P'):tr('人机','CPU'));
  }
  secondary(p,tr('切换','Mode'));
  return {draw,update,portrait:{x:210,y:0,w:540,h:540}};
});

Arcade.add('minisudoku',p=>{
  const {box,dot,ring,text,line,at,shade,poly,tr}=p;
  const X=74,Y=48,W=74,rows=Array.from({length:36},(_,i)=>i);
  const rnd=p.seed(7735+58463*p.round);
  let pass=0,cur=0,answer,initial,board,missing,settle=0;
  const group=i=>floor(i/12)*2+floor(i%6/3);
  const neighbors=rows.map(i=>rows.filter(j=>j!==i&&(i%6===j%6||floor(i/6)===floor(j/6)||group(i)===group(j))));
  function solutions(cells,limit){
    let best,allowed;
    for(const i of rows)if(!cells[i]){
      const digits=[1,2,3,4,5,6].filter(k=>!neighbors[i].some(j=>cells[j]===k));
      if(!digits.length)return 0;
      if(!allowed||digits.length<allowed.length){allowed=digits;best=i;}
    }
    if(best==null)return 1;
    let n=0;
    for(const k of allowed){
      cells[best]=k;n+=solutions(cells,limit-n);cells[best]=0;
      if(n>=limit)break;
    }
    return n;
  }
  function load(){
    const digits=shuffle([1,2,3,4,5,6],rnd);
    const order=shuffle([0,1,2],rnd).flatMap(k=>shuffle([k*2,k*2+1],rnd));
    const cols=shuffle([0,1],rnd).flatMap(k=>shuffle([k*3,k*3+1,k*3+2],rnd));
    answer=rows.map(i=>{const r=order[floor(i/6)];return digits[(cols[i%6]+3*(r%2)+floor(r/2))%6];});
    initial=answer.slice();missing=0;
    for(const i of shuffle(rows.slice(),rnd)){
      if(missing>=(pass?21:15))break;
      initial[i]=0;
      if(solutions(initial,2)!==1)initial[i]=answer[i];
      else missing++;
    }
    board=initial.slice();cur=board.indexOf(0);
  }
  load();
  function input(k){
    if(initial[cur]){p.tone(169,.085);return;}
    board[cur]=k;missing=board.filter(v=>!v).length;
    p.note(292*2**(k/8),.177);
    if(!missing&&board.every((v,i)=>v===answer[i])){
      p.burst(296,269,'#ea8c39',42,240);settle=.66;p.tone(784,.22);
      if(pass===1)p.done(true,tr('两题完成 · ','Two grids · ')+sec(p.time));
    }
  }
  function update(dt){
    if(settle>0){if((settle-=dt)<=0){pass++;load();}return;}
    cur=move(p,cur,6);
    if(p.tap){
      const {x,y}=p.tap,a=floor((x-X)/W),b=floor((y-Y)/W);
      if(a>=0&&b>=0&&a<6&&b<6)cur=b*6+a;
      else if(p.compact&&y>529&&y<620&&x>=56&&x<536)input(1+floor((x-56)/80));
      else if(x>586&&x<889&&y>=118&&y<=338)input(1+min(2,floor((x-586)/101))+3*min(1,floor((y-118)/110)));
      else if(x>611&&x<=873&&y>355&&y<440)input(0);
    }else if(p.pressed('V'))input(0);
    else if(p.pressed('X'))input((board[cur]+1)%7);
    else for(let i=1;i<=6;i++)if(p.pressed(String(i))){input(i);break;}
  }
  const base=p.layer(({at,box,dot,line,poly,shade})=>{
    box(0,0,960,540,shade(0,540,'#b35f3f','#f1b559'));
    for(let i=0;i<32;i++)line('#793b301c',4,i*42-372,0,i*42-271,540);
    box(49,30,494,494,'#7b372b95',23);box(51,24,491,491,'#fff6df',23);
    box(566,94,351,371,'#7e3f3999',27);box(566,85,351,371,'#ffebce',27);
    for(let i=0;i<15;i++)at(915+i*.46,38-i*2.52,i*.418,1,()=>{
      poly(i%2?'#276358':'#478753',0,0,74,-19,144,0,56,16);
    });
    at(747,480,.099,1,()=>{
      box(-112,0,242,19,'#96422b',3);box(-114,-6,242,9,'#fab63f');
      poly('#ffdf99',-114,-6,-114,19,-146,7);
      poly('#474154',-135,2,-135,12,-146,7);
      box(111,-6,23,25,'#f9aaa2',4);box(97,-6,18,25,'#d7ddc5');
    });
  });
  function draw(){
    base();
    for(const i of rows){
      const x=X+i%6*W,y=Y+floor(i/6)*W,v=board[i];
      const conflict=v&&neighbors[i].some(q=>board[q]===v);
      if(i===cur||conflict||neighbors[cur].includes(i)||v&&v===board[cur])
        box(x,y,W,W,conflict?'#f9ad9b':i===cur?'#ffcf71':v&&v===board[cur]?'#9bddcc':'#f3e6c9');
      if(v)text(v,x+W/2,y+W/2+1,39,conflict?'#b42124':initial[i]?'#423431':'#057976');
      else if(!p.time&&i%3===0)dot(x+W*.5,y+W*.5,3.39,'#ad8b62');
    }
    for(let i=0;i<=6;i++){
      line(i%3?'#ba9d7d':'#5e4b3a',i%3?1.61:4,X+i*W,Y,X+i*W,Y+6*W);
      line(i%2?'#ba9d7d':'#5e4b3a',i%2?1.61:4,X,Y+i*W,X+6*W,Y+i*W);
    }
    for(let i=0;i<6;i++){
      const x=595+i%3*101,y=126+floor(i/3)*110;
      box(x,y,85,87,'#124748',14);box(x,y-6,85,87,i===board[cur]-1?'#a9513d':'#18736d',14);
      text(i+1,x+42,y+38,38,'#ffedc4');
    }
    box(608,355,265,79,'#efd4a9',15);text(tr('清除','Erase'),740,395,27,'#593426');
    if(p.compact){
      box(32,525,528,109,'#f1b559');
      for(let i=0;i<6;i++){
        const x=59+80*i;
        box(x,545,73,75,'#124748',13);
        box(x,538,73,75,i===board[cur]-1?'#a9513d':'#16746f',13);
        text(i+1,x+36,575,40,'#fff7db');
      }
    }
    p.stats((pass+1)+' / 2',missing,sec(p.time));
  }
  return {draw,update,portrait:{x:32,y:0,w:528,h:634}};
});

Arcade.add('memory',p=>{
  const {box,dot,ring,line,poly,text,tr,at,shade}=p;
  const rng=p.seed(13645+p.round*8191);
  const cards=shuffle(Array.from({length:16},(_,i)=>i%8),rng);
  const show=Array(16).fill(1),got=Array(16).fill(false);
  let open=[],cur=0,wait=0,tries=24,count=0,streak=0,study=3.32;
  const pos=i=>[p.compact?291+(i%4)*126:184+(i%4)*198,85+floor(i/4)*123];
  function picture(k) {
    const col=['#f5a52d','#f16b4b','#76b844','#966ed2','#5ab8df','#feab8d','#ec6372','#3db6a4'][k];
    const black='#203448',white='#fff4d9';
    function eyes(y,space=15){
      for(const d of [-1,1]){dot(d*space,y,5,black);dot(d*space+1,y-2,1.8,white);}
      line(black,2.7,-4,y+6,0,y+9,4,y+6);
    }
    if(k===0){
      poly(col,28,0,55,-23,51,24);dot(0,0,39,col,27);
      for(const x of [-12,12])dot(x,0,5,'#fff8de',24);
      dot(-20,-4,4.7,black);
    }else if(k===1){
      for(const d of [-1,1]){
        for(let j=0;j<3;j++)line('#eb6748',5,23*d,3+7*j,40*d,10*j,48*d,7+10*j);
        dot(42*d,-17,14,col,13);poly(white,d*42,-16,d*51,-32,d*42,-33);
        line(col,4,d*22,6,43*d,-13);
      }
      dot(0,5,31,col,21);eyes(1);
    }else if(k===2){
      for(const d of [-1,1])for(const a of [-1,1])dot(d*27,a*16,14,col,8);
      dot(0,4,35,'#1f8a5e',25);ring(0,4,19,'#bdde69',4);dot(0,-19,21,col,15);eyes(-19,10);
    }else if(k===3){
      for(let j=-3;j<=3;j++)line(col,9,j*8,0,j*11,17,j*12+4,24,j*12,29);
      dot(0,-6,33,col,28);eyes(-8);
    }else if(k===4){
      dot(0,-6,43,col,27);poly(col,13,-7,17,-34,-3,-18);
      for(let j=0;j<4;j++)dot(-27+j*18,14,8.7,'#fbedc4',12);
      eyes(-8);
    }else if(k===5){
      for(let i=0;i<9;i++)at(0,18,(i-4)*.263,1,()=>{
        dot(0,-25,12.23,col,29);line('#ffd8a8',2.1,0,-43,0,-12);
      });
      dot(0,12,14,white);dot(-4,8,4,'#fff');
    }else if(k===6){
      const points=[];
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5,r=j%2?19:39;
        points.push(sin(a)*r,-cos(a)*r);
      }
      poly(col,...points);eyes(-3,7);
    }else{
      dot(0,0,28,col,36);dot(0,-17,21,white,14);
      for(const d of [-1,1])dot(d*11,-20,4,black);
      poly('#f7a73e',-5,-15,6,-15,1,-7);
      for(const d of [-1,1])dot(d*12,30,12,'#f7a73e',5);
    }
    if(k!==6){dot(43,-22,4,'#fff');dot(51,-28,2.5,'#fff');}
  }
  function update(dt){
    study-=dt;
    for(let i=0;i<16;i++)show[i]=p.clamp(show[i]+dt*7.51*(study>0||open.includes(i)||got[i]?1:-1),0,1);
    if(study>0)return;
    if(wait>0){
      if((wait-=dt)>0)return;
      const [a,b]=open;
      if(cards[a]===cards[b]){
        got[a]=got[b]=true;count++;streak++;p.tone(679+streak*48);p.burst(...pos(b),'#ffe657',15);
      }else{streak=0;p.tone(192);}
      open=[];if(count===8||tries===0)p.done(count===8,count+' / 8 · '+sec(p.time));
      return;
    }
    cur=move(p,cur,4);
    let hit=p.pressed('X');
    if(p.tap){
      const i=cards.findIndex((_,j)=>abs(p.tap.x-pos(j)[0])<(p.compact?60:92)&&abs(p.tap.y-pos(j)[1])<58);
      if(i!==-1){cur=i;hit=true;}
    }
    if(hit&&!open.includes(cur)&&!got[cur]){
      open.push(cur);p.tone(425,.084);
      if(open.length===2){wait=cards[open[0]]===cards[open[1]]?.28:.71;tries--;}
    }
  }
  function draw(){
    box(0,0,960,540,shade(0,540,'#08948f','#12618b','#16345e'));
    for(let i=0;i<59;i++){
      const x=480+465*cos(i*7.83),y=536-(i*147.64+p.time*14)%570;
      ring(x,y,4+13*sin(i)**2,'#96ffff39',2.5);
    }
    if(study>0)box(p.compact?210:0,0,(p.compact?540:960)*rampTimer(study),9,'#ffdc67');
    for(let i=0;i<16;i++){
      const [x,y]=pos(i),front=show[i]>.5;
      at(x,y,0,1,()=>{
        p.c.scale(max(.03,abs(cos(show[i]*Math.PI))),1);
        const r=p.compact?57:90;
        box(-r,-50,2*r,109,'#071c408f',17);
        box(-r,-55,2*r,109,i===cur&&study<=0?'#fed358':got[i]?'#89f1c7':'#e5fffa',17);
        box(6-r,-49,r*2-12,97,front?(got[i]?'#bbead8':'#fff0d5'):'#09657b',14);
        if(front)at(0,0,0,p.compact?.85:1,()=>picture(cards[i]));else{
          ring(0,0,29,'#2cc5be',4);
          for(let j=0;j<4;j++)at(0,0,j*Math.PI/2,1,()=>poly('#56e0ce',0,-20,7,0,0,-6,-6,0));
          for(const d of [-1,1])for(const j of [-1,1])dot((r-(p.compact?18:24))*d,31*j,4,'#36bcc3');
        }
      });
    }
    p.stats(count+' / 8',tries,streak);
  }
  const rampTimer=t=>min(1,t/3.32);
  return {draw,update,portrait:{x:210,y:0,w:540,h:540}};
});

Arcade.add('cargo',p=>{
  const {at,box,line,ring,dot,poly,shade,text,tr}=p;
  const maps=[
    ['#########','#       #','#  #  . #','# @ $   #','#  #    #','#       #','#########'],
    ['#########','#       #','#  #.   #','# .$$ # #','# # $   #','#  @ .  #','#########'],
    ['#########','#  #    #','# .   $ #','#  $ #  #','#  @  . #','#    #  #','#########'],
    ['#########','#   #   #','# . $ . #','## #$ # #','#  $  . #','#  @    #','#########']
  ];
  const size=68,XY=i=>[208+i%9*size,66+floor(i/9)*size];
  let dock=0,worker,crates,goals,walls,undos,moves,pulse=0,shift=0,direction=1,held=0,delay=0;
  const placed=()=>crates.filter(k=>goals.includes(k)).length;
  function load(){
    crates=[];goals=[];walls=[];undos=[];moves=0;
    [...maps[dock].join('')].forEach((ch,i)=>{
      if(ch==='@')worker=i;
      if(ch==='$')crates.push(i);
      if(ch==='.')goals.push(i);
      if(ch==='#')walls.push(i);
    });
  }
  load();
  function step(d){
    const target=worker+d,box=crates.indexOf(target);
    if(walls.includes(target))return;
    if(box>=0&&(crates.includes(target+d)||walls.includes(target+d))){p.tone(135,.065);return;}
    undos.push([worker,crates.slice()]);if(undos.length>601)undos.shift();
    if(box>=0){
      crates[box]+=d;
      if(goals.includes(crates[box])){
        p.note(724,.353);p.burst(...XY(crates[box]),'#ffe655',13);
      }else p.tone(186,.069,'triangle');
    }
    worker=target;moves++;pulse=.137;direction=d;
    if(placed()===goals.length){shift=.66;p.tone(862,.261);if(dock===3)p.done(true,tr('码头清空  ','Docks clear  ')+sec(p.time));}
  }
  function update(dt){
    if(shift>0){if((shift-=dt)<=0){dock++;load();}return;}
    pulse-=dt;delay-=dt;
    if(p.pressed('V')){load();return;}
    if(p.pressed('X')){
      if(undos.length){[worker,crates]=undos.pop();moves--;p.tone(301);}
      return;
    }
    let d=p.axis('L','R')||p.axis('U','D')*9;
    if(p.tap){
      const [x,y]=XY(worker),dx=p.tap.x-x,dy=p.tap.y-y;
      if(hypot(dx,dy)>24)d=abs(dx)>abs(dy)?Math.sign(dx):9*Math.sign(dy);
    }
    if(d&&(!held||held!==d||delay<=0)){
      step(d);delay=held===d?.155:.33;
    }
    held=d;
  }
  function crate(x,y,on){
    const col=on?'#24875a':'#a8502b',lit=on?'#a9ea80':'#ffd176';
    box(x-29,y-24,58,58,'#361c24aa',5);
    box(x-29,y-30,58,58,col,4);box(x-25,y-29,50,49,lit,2);
    box(x-21,y-23,42,39,col);
    for(let i=0;i<4;i++)box(x-19+i*10,y-21,8,35,lit);
    line(col,11,x-21,y-23,x+21,y+16);
    line(lit,6,x-21,y-23,x+21,y+16);
    if(on){dot(x,y-3,14,col);line('#fff2ae',4,x-6,y-4,x-1,y+2,x+8,y-8);}
  }
  function draw(){
    const t=p.time;
    box(0,0,960,540,shade(0,540,'#144b71','#23869e'));
    for(let j=0;j<130;j++){
      const x=(j*137.928+24*sin(j)+t*7)%996,y=(j*46.255)%543;
      line(j%3?'#6ad9cb52':'#235877aa',4,x,y,x+17,y,x+26,y-6,x+42,y-6);
    }
    for(const i of [-1,1]){
      const x=480+i*355;
      for(let j=0;j<6;j++){
        const y=j*93+46;
        dot(x,y,24,'#113957');dot(x,y-5,21,'#a87456');ring(x,y-5,16,'#674c3b',3);
        if(j<5)line('#f3c888',4,x,y,x+i*16,y+36,x+i*15,y+67,x,y+93);
        if((j+i)%3===0){
          const X=x+44*i,Y=y+11+6*sin(t+j);
          ring(X,Y,23,'#fff0c8',13);for(const s of [-1,1]){box(X-6,Y+23*s-7,12,14,'#f66734');box(X+23*s-7,Y-6,13,13,'#f66734');}
        }
      }
    }
    box(159,33,643,493,'#513732',15);box(161,23,639,489,'#996647',15);
    for(let k=0;k<63;k++){
      const [x,y]=XY(k);
      box(x-33,y-33,66,66,k%2?'#deb175':'#e6be88');
      for(const i of [-1,1]){
        line('#b98654',1,x-33,y+11*i,x+33,y+11*i);
        dot(x+24*i,y-22,2.1,'#815e45');
      }
      if(walls.includes(k)){
        box(x-34,y-32,68,65,'#303444');box(x-32,y-37,64,59,'#687584',5);
        box(x-25,y-31,50,46,'#425163',3);
        for(let j=-1;j<=1;j++)box(x+j*14-4,y-29,8,40,'#5b687b');
        for(const i of [-1,1])box(x+25*i-4,y-38,8,9,'#c5cbb1');
      }
      if(goals.includes(k)){
        box(x-29,y-29,58,58,'#194957',5);
        ring(x,y,20+sin(t*4)*2,'#6cfff1',4);
        dot(x,y,7,'#fffab6');
      }
      if(crates.includes(k))crate(x,y,goals.includes(k));
    }
    const [x,y]=XY(worker);
    at(x,y-(pulse>0?4:1),0,1,()=>{
      dot(0,21,27,'#40253066',12);
      for(const s of [-1,1]){box(11*s-6,14,12,15,'#242637',3);box(21*s-6,0,12,15,'#21577a',4);}
      box(-18,-9,36,32,'#167890',5);box(-14,5,27,7,'#feb633');
      box(-22,-28,44,31,'#f7e5bd',8);box(-17,-22,34,18,'#193447',5);
      for(const i of [-1,1])box(i*7-2+(abs(direction)===1?direction*3:0),direction< -1?-19:-16,4,7,'#9bffff');
      box(-21,-35,42,12,'#ffaf18',5);box(-26,-29,52,6,'#ffda44',3);
    });
    p.stats((dock+1)+' / 4',placed()+' / '+goals.length,moves);
  }
  return {draw,update,portrait:{x:150,y:0,w:660,h:540}};
});
})();
