/* Four-way flood fill on a cylindrical lattice, followed by a support pass from the ceiling. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tone,tint}=Arcade3D;
Arcade.add('orbital',p=>{
  const w=kit(p,{sky:'080c28',horizon:'242555',sun:[.52,.75,.09],light:'c4edff',shade:'adb2ce',range:48,
    glow:.36,clouds:0,stars:.94,radius:12,grade:[.54,.58,1.14,.24]});
  const {tr,at,post,box,ball,pebble,bar,glow}=w;
  const palette=['ff5058','21d9e2','ffbf23','a26aff'],labels=['●','◆','▲','✦'];
  const N=12,R=2.13,step=tau/N,blue='131931',steel='475080',gold='ff9a2f';
  const maps=[
    ['001122001122','001122001122','11 00 22 001'],
    ['001122330022','001122330022','223300112233','22 30 11 33 '],
    ['001122330011','001122330011','223300112233','133001122330'],
    ['113300221100','113300221100','223311002233','002233110022',' 0 2 3 1 0 2']
  ];
  const sequence=[0,1,2,0,2,1,3,2,0,1,3,1,0,2,3,2,0,1];
  let board,remain,shots,round=0,offset=0,view=0,flight=null,ready=0,now=0,next=0,index=0,cool=0,freeze=0,burst=0;
  const wrap=i=>(N+i%N)%N;
  const place=(i,j,v=view)=>[R*sin((i-v)*step),2.14-1.035*j,R*cos((i-v)*step)];
  const top=i=>{let n=board[i].length;while(n>0&&board[i][n-1]==null)n--;return n;};
  function choose(){
    const alive=board.flat();
    for(let i=0;i<sequence.length;i++){const v=sequence[(index++)%sequence.length];if(alive.includes(v))return v;}
    return 0;
  }
  function load(){
    const stacks=maps[(p.hard?2:0)+round];
    board=Array.from({length:N},(_,i)=>stacks.map(row=>row[i]===' '?null:Number(row[i])));
    remain=board.flat().filter(q=>q!=null).length;
    shots=p.hard?14:18;offset=view=0;index=round*2;now=choose();next=choose();
    flight=null;ready=0;
  }
  load();
  function cluster(seed,col){
    const queue=seed.slice(),found=new Set();
    while(queue.length){
      const id=queue.pop();
      if(found.has(id))continue;
      const x=id%N,y=Math.floor(id/N),q=board[x]?.[y];
      if(q==null||col!=null&&q!==col)continue;
      found.add(id);
      queue.push(y*N+wrap(x-1),y*N+wrap(x+1));
      if(y>0)queue.push(id-N);
      queue.push(id+N);
    }
    return found;
  }
  function pop(i,j){
    const col=board[i][j];board[i][j]=null;remain--;
    const [x,y,z]=place(i,j);
    w.spark(x,y,z,palette[col],9,2.17,6,.082);
  }
  function settle(){
    const {i,j,col}=flight;
    board[i][j]=col;remain++;shots--;flight=null;
    const match=cluster([j*N+i],col);
    if(match.size>=3){
      for(const k of match)pop(k%N,Math.floor(k/N));
      const stable=cluster(Array.from({length:N},(_,i)=>i),null);
      board.forEach((stack,i)=>stack.forEach((v,j)=>{if(v!=null&&!stable.has(j*N+i))pop(i,j);}));
      p.note(523,.27);p.note(784,.52);burst=.29;
    }else p.tone(223);
    if(!remain){
      if(round===1){p.done(true,tr('剩余弹药 ','Spare shots ')+shots+'  ·  '+w.clock(p.time));return;}
      round++;load();freeze=.68;p.say(tr('第二台机器','Second drum'));return;
    }
    if(shots<=0||top(i)>6){p.done(false,tr('剩余泡泡 ','Left ')+remain);return;}
    now=board.flat().includes(next)?next:choose();next=choose();
  }
  function update(dt){
    w.update(dt);cool-=dt;freeze-=dt;burst-=dt;
    if(freeze>0)return;
    view=mix(view,offset,.29);
    if(Math.abs(view-offset)<.013)view=offset;
    if(flight){
      flight.t+=dt;
      if(flight.t>=flight.span)settle();
      return;
    }
    let delta=p.step('L','R'),shoot=p.pressed('X'),swap=p.pressed('V');
    if(p.tap){
      if(p.tap.y>362&&p.tap.x>=713)swap=true;
      else if(p.tap.x<356||p.tap.x>604)delta=p.tap.x<356?-1:1;
      else shoot=true;
    }
    if(!delta&&cool<=0)delta=p.axis('L','R');
    if(delta){offset+=delta;cool=.238;p.tone(314,.061);}
    if(swap){[now,next]=[next,now];p.tone(566,.149);}
    if(shoot)ready=.37;else ready-=dt;
    if(ready>0&&view===offset){
      const i=wrap(offset),j=top(i);
      flight={i,j,t:0,span:.23+.028*(5-j),col:now};ready=0;p.tone(412,.104,'triangle');
    }
  }
  w.fixed(()=>{
    for(const s of [-1,1]){
      post(0,s*4.05,0,3.11,.173,steel);
      post(0,s*4.24,0,2.69,.251,blue);
      for(let i=0;i<32;i++){
        const a=i*tau/32;
        box(3.025*sin(a),s*4.051,3.025*cos(a),.325,.156,.206,i%4?'5d95b1':'b4ffff',a,0,0,1);
      }
      for(let j=0;j<7;j++){
        const x=s*(4.28+j*1.21);
        const y=-3.85+sin(j)*2.531;
        post(x,y,-3-j*.07,.492,8,blue);post(x,y+4,-3-j*.07,.37,.092,'56c5ec',1);
        post(x,y+3,-3-j*.07,.617,.491,steel);
      }
      w.ring(s*7,1.23,-10,6.45,6.45,6.4,'364677',s*.4);
      w.halo(s*7,1.23,-10,6.12,6.12,6.1,'55779f',s*.4,0,0,1);
    }
    ball(-10,6.35,-17,5,5,5,'a065bd');
    w.ring(-10,6.34,-17,8.92,8.92,5,'ec9065',.414,1.317,.31);
    w.halo(-10,6.34,-17,9.88,9.88,5,'f2bf92',.414,1.317,.31);
    post(0,.045,0,1.41,7.8,'1d2244',4);
    post(0,2.89,0,2.71,.224,steel);
    w.ring(0,2.881,0,2.722,2.722,2.301,'59e9ed',0,pi/2,0,1);
  });
  function marble(x,y,z,i,r=.497) {
    ball(x,y,z,r,r,r,palette[i],0,0,0,14);
    pebble(x-r*.268,y+r*.56,z+r*.735,r*.143,r*.093,r*.08,'fff7e7',0,0,.32,1);
  }
  function draw(){
    const t=p.time;
    w.begin(t?[0,.53,13.422]:[4.19,2.617,9.81],t?[0,-.48,.86]:[-.09,.64,.15],t?37:42);
    const s=sin(t*.61);
    w.pointLight(3,2,3,4.82,'ff9dad',.755);
    w.pointLight(-3,-1,3,5,'7ae3ed',1.03);
    const front=wrap(offset),y=place(front,top(front))[1];
    for(let i=0;i<N;i++){
      const a=(i-view)*step;
      post(1.453*sin(a),.1,1.453*cos(a),.036,6.94,i===front?'efffff':'587394',1,'pole');
      for(let j=0;j<board[i].length;j++)if(board[i][j]!=null)marble(...place(i,j),board[i][j]);
    }
    at(0,-3.98,R,0,0,0,()=>{
      post(0,-.167,0,.682,.411,steel);
      post(0,-.015,0,.615,.173,gold,1);
      post(0,.077,0,.52,.086,blue);
      if(!flight)marble(0,.547,0,now,.482);
    });
    if(flight)marble(0,mix(-3.415,y,flight.t/flight.span),R,flight.col);
    else if(t){
      for(let k=-2.97;k<y-.5;k+=.281)pebble(0,k,R,.038,.063,.038,'ffecbd',0,0,0,1);
      w.halo(0,y,R,.457,.457,.5,'fffad5',0,0,0,1);
    }
    for(let i=0;i<51;i++)glow(13*sin(i*2.381),6*cos(i*1.332),-6+.41*s,.081,'bccdff',.54);
    w.finish();
    p.stats(round+1+' / 2',remain,shots);
    if(!t)return;
    for(let i=0;i<N;i++)for(let j=0;j<board[i].length;j++){
      const v=board[i][j];if(v==null||cos((i-view)*step)<.43)continue;
      const q=w.project(...place(i,j));
      p.text(labels[v],q.x,q.y,19,'#18213ba1');
    }
    for(const d of [-1,1]){
      p.dot(480+304*d,255,38,'#173255d9');p.ring(480+304*d,255,37,'#89acc1',2);
      p.text(d>0?'→':'←',480+304*d,255,38);
    }
    p.box(732,383,190,127,'#16203ee8',17);
    p.text(tr('换球  V','Swap  V'),827,409,20);
    p.dot(826,463,30,'#'+palette[next]);p.text(labels[next],826,463,23,'#202539');
    p.box(30,390,186,121,'#16203ee8',15);
    for(let i=0;i<N;i++){
      const a=i*step;
      const X=123+68*sin(a),Y=449+46*cos(a),c=board[i][top(i)-1];
      p.dot(X,Y,8,c==null?'#354561':'#'+palette[c]);
      if(front===i)p.ring(X,Y,12,'#fff6d4',2);
    }
    p.text((front+1)+' / 12',123,449,17);
    const icon=w.project(0,-3.382,R);
    if(!flight)p.text(labels[now],icon.x,icon.y,19,'#142032');
  }
  return {draw,update};
});
})();
