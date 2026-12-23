/* A long dragon undulates between lanterns on a wraparound festival board. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tone,tint,turn}=Arcade3D;
const {abs,hypot,floor}=Math;
Arcade.add('serpent',p=>{
  const w=kit(p,{sky:'180d3d',horizon:'5c234e',light:'ffe7a6',shade:'ac8198',sun:[-.41,.88,.33],stars:.85,range:59,
    water:-.61,reflect:true,radius:15,grade:[.41,.53,1.12,.27]});
  const {at,tr,box,bar,ball,pebble,post,bush,glow,rnd}=w;
  const size=1.25,n=13,m=9,gold='ffbf3c',red='e23827',ink='281731',jade='13b69f',ivory='ffefbb';
  const goal=p.hard?22:14,ways=[[1,0],[0,1],[-1,0],[0,-1]];
  const blocks=[[10,4],[3,1],[5,6],[1,5],[8,2],...(p.hard?[[8,7],[5,3],[11,6],[2,7],[0,2]]:[])];
  const sweet=[[7,4],[9,1],[12,3],[2,2],[4,6],[7,8],[10,6],[11,0],[6,1],[1,4],[2,8],[7,6],[9,5],[6,2],[12,8],[2,3],[9,0],[11,5],[4,3],[5,8],[0,4],[4,0]];
  const scale=(x,z,y=0)=>[(x-6)*size,y,(z-4)*size];
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
  const fresh=()=>[[4,4],[3,4],[2,4],[1,4]];
  let body=fresh(),past=body,dir=0,yaw=pi/2,items=0,score=0,hearts=p.hard?2:4,move=0,rest=.57;
  let fuel=1,queued=[],drag,boost=0,food=sweet[0],golden=false,full=false;
  const parade=Array.from({length:20},(_,i)=>[7.4-i*.389,4.46+1.167*sin(i*.551)]);
  function free(q){return !blocks.some(s=>same(s,q))&&!body.some(s=>same(s,q));}
  function nextItem(){
    golden=items%5===4;
    let a=sweet[items%sweet.length];
    if(!free(a)){
      const all=[];
      for(let j=0;j<m;j++)for(let i=0;i<n;i++)if(free([i,j]))all.push([i,j]);
      if(!all.length){full=true;return;}
      a=all[Math.floor(w.fx()*all.length)];
    }
    food=a;
  }
  function steer(i){
    const prev=queued.at(-1)??dir;
    if((prev+i)%2===1&&queued.length<2)queued.push(i);
  }
  function advance(){
    dir=queued.shift()??dir;
    const h=body[0],s=ways[dir],q=[(h[0]+s[0]+n)%n,(h[1]+s[1]+m)%m];
    const grow=same(food,q);
    if(blocks.some(o=>same(o,q))||body.slice(0,grow?body.length:-1).some(o=>same(o,q))){
      hearts--;rest=.72;move=0;dir=0;queued=[];past=body=fresh();
      if(body.some(v=>same(v,food)))nextItem();
      p.tone(119,.29,'triangle');
      if(!hearts){p.done(false,score+tr(' 颗',' treats'));return;}
      p.say(tr('避开石灯和自己的尾巴','Avoid stone lamps and your tail'),1.21);return;
    }
    past=body;body=[q,...body];if(!grow)body.pop();
    if(grow){
      score+=golden?2:1;items++;fuel=Math.min(1,fuel+.216);boost=.297;
      w.spark(...scale(...q,.42),golden?gold:ivory,14,2.36,6,.064);
      p.note(392*2**((score%8)/12),.46,'triangle',.091);
      nextItem();
      if(full||(!p.free&&score>=goal))p.done(true,tr('龙身 ','Length ')+body.length+'  ·  '+w.clock(p.time));
    }
  }
  function update(dt){
    w.update(dt);rest-=dt;boost-=dt;
    for(const [i,k] of [...'RDLU'].entries())if(p.pressed(k))steer(i);
    if(p.tap)drag=p.tap;
    const pt=p.target||p.points.at(-1);
    if(pt&&drag){
      const dx=pt.x-drag.x,dy=pt.y-drag.y;
      if(hypot(dx,dy)>29){
        steer(abs(dx)>abs(dy)?(dx>0?0:2):(dy>0?1:3));drag=pt;
      }
    }
    if(rest>0)return;
    const slow=p.key('X')&&fuel>.012;
    fuel=ramp(fuel+dt*(slow?-.242:p.key('X')?0:.081));
    move+=dt*((p.hard?4.61:3.16)+Math.min(score,24)*.063)*(slow?.49:1);
    if(move>=1){move--;advance();}
    yaw=turn(yaw,pi*.5-dir*pi*.5,.384);
    if(full&&p.free){full=false;past=body=fresh();queued=[];dir=0;nextItem();}
  }
  function lantern(x,y,z,r){
    at(x,y,z,0,0,0,()=>{
      ball(0,0,0,.443,.581,.441,'ef3926',0,0,0,9);
      for(let j=0;j<8;j++)w.halo(0,0,0,.451,.589,.51,'ff8451',j*pi/8);
      for(const u of [-1,1])post(0,u*.532,0,.236,.104,gold);
      bar([0,-.43,0],[0,-1,0],.055,gold);
    },r);
  }
  w.fixed(()=>{
    w.water(0,-.61,0,110,113,'28285e');
    box(0,-.584,0,16.84,1.061,11.95,'853b2b');
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const [x,y,z]=scale(i,j);
      w.slab(x,-.103,z,1.236,.212,1.236,(i+j)%2?'484d74':'394263');
      if((i+j)%4===0)box(x,.009,z,.133,.008,.133,'687499',pi/4);
    }
    for(const s of [-1,1]){
      box(0,-.049,s*5.75,16.84,.176,.228,gold);
      box(s*8.32,-.049,0,.221,.179,11.62,gold);
      for(let i=0;i<6;i++){
        const z=-5.571+i*2.21,x=s*9.62;
        post(x,.454,z,.131,2.52,red);
        lantern(x,1.881,z,.86);
      }
    }
    for(let i=-3;i<=3;i++){
      const x=i*4.72;
      w.cottage(x,-.348,-12.66,0,1.96,'324660','d24827');
      post(x,1.73,-7.36,.139,4.63,'8f2f1c');
      for(let j=0;j<4;j++){
        const X=x+j*1.18,h=3.72-.52*sin(j*pi*.25);
        bar([X,h,-7.36],[X+1.18,3.72-.52*sin((j+1)*pi*.25),-7.36],.024,'462234');
        lantern(X,h-.511,-7.36,.743);
      }
    }
    for(const q of blocks){
      const [x,y,z]=scale(...q);
      post(x,.189,z,.277,.38,'63566a');
      box(x,.49,z,.572,.298,.572,'918087');
      box(x,.824,z,.348,.486,.348,'ff9740',0,0,0,1);
      for(const i of [-1,1])for(const j of [-1,1])post(x+.19*i,.826,z+.19*j,.047,.46,'422b39',0,'pole');
      w.mesh('spire',x,1.18,z,.682,.362,.682,'76718c',pi/4);
      post(x,1.379,z,.091,.177,gold);
    }
  });
  function dragon(x,y,z,a,t){
    at(x,y,z,a,0,0,()=>{
      ball(0,.154,0,.546,.515,.56,jade);
      w.bevel(0,.039,.513,.82,.451,.676,'ffe19e');
      w.bevel(0,-.133,.474,.74,.133,.689,'d64727');
      for(const d of [-1,1]){
        ball(d*.342,.327,.312,.229,.249,.205,ivory);
        ball(d*.344,.344,.486,.119,.147,.081,ink);
        pebble(d*.351,.421,.554,.041,.044,.033,'ffffff',0,0,0,1);
        pebble(d*.149,.181,.843,.074,.053,.042,'9d3826');
        w.cone(d*.31,.81,-.318,.115,.81,.119,gold,0,-.47,-d*.318);
        bar([d*.284,.735,-.24],[d*.541,.899,-.328],.043,gold);
        pebble(d*.388,.587,.281,.255,.079,.152,red,0,0,d*.52);
        for(let j=0;j<3;j++)pebble(d*.521,.231-j*.192,-.282,.155,.152,.361,red,d*-.46,.22+j*.27);
        const v=[d*.681,.113+.12*sin(t*5),.97];
        bar([d*.337,.094,.736],v,.026,gold);
        bar(v,[d*.936,.42+.097*sin(t*5),.542],.021,gold);
      }
    });
  }
  function draw(){
    const t=p.time;
    w.begin(t?[0,21.9,9.71]:[6.12,4.97,10.65],t?[0,0,.31]:[0,1.21,.413],t?34.5:39);
    for(const v of blocks){const [x,y,z]=scale(...v);glow(x,.839,z,.834,'ff8738',.928);}
    for(const j of [-1,1]){
      w.pointLight(j*6,2,-5.4,5,'ff6429',1.29);
      for(let i=0;i<6;i++)glow(j*9.62,1.94,-5.571+i*2.21,1.696,'fe481e',.76);
    }
    const [fx,,fz]=scale(...(t?food:[6.98,6.42]));
    const fy=.599+.132*sin(t*4);
    w.circle(fx,.057,fz,.486,golden?gold:ivory);
    post(fx,.217,fz,.387,.161,red);
    ball(fx,fy,fz,.38,.385,.381,golden?gold:ivory,0,0,0,4);
    for(const d of [-1,1])pebble(fx+d*.153,fy+.179,fz+.285,.044,.066,.055,ink);
    glow(fx,fy,fz,1.163,golden?gold:ivory,.514);
    const chain=t?body:parade;
    for(let j=chain.length-1;j>=0;j--){
      const v=chain[j],from=t?past[Math.min(j,past.length-1)]:v;
      const X=abs(v[0]-from[0])>1?v[0]:mix(from[0],v[0],move);
      const Z=abs(v[1]-from[1])>1?v[1]:mix(from[1],v[1],move);
      const [x,,z]=scale(X,Z),y=.48+.075*sin(t*5-j*.891);
      if(!j){dragon(x,y+.103+(boost>0?boost:0),z,t?yaw:.484,t);continue;}
      const r=t?.518:.508;
      ball(x,y,z,r,.461,r,j%2?jade:'1e9384');
      ball(x,y-.218,z,r*.96,.234,r*.96,gold);
      w.cone(x,y+.488,z,.18,.391,.178,j%3?red:gold,t,0,.18);
      if(j%4===2)for(const s of [-1,1])pebble(x+.373*s,y-.261,z,.181,.209,.149,'ffd571');
    }
    w.finish();p.stats(score+(p.free?'':' / '+goal),body.length,hearts);
    if(t){w.gauge(21,507,156,fuel,'#62eedc',tr('减速','Slow'));
      w.marker(fx,fy+.53,fz,golden?'×2':'','#ffe475',true);}
  }
  return {update,draw};
});
})();
