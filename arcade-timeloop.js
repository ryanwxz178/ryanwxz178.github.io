/* A recording stores the start time of each crossing. All players share one local clock. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,turn,tone,tint}=Arcade3D;
Arcade.add('timeloop',p=>{
  const w=kit(p,{sky:'13173b',horizon:'59427c',light:'b0deff',shade:'9694c7',sun:[-.54,.77,-.48],
    stars:.85,range:85,radius:14,water:-2.32,reflect:true,grade:[.47,.61,1.11,.24]});
  const {at,box,bevel,bar,post,ball,pebble,stone,glow,tr,rnd}=w;
  const rooms=[
    [' ...   ..',' A..  .E.',' ...  ...','....aa...',' ...  ...',' S..   ..',' ...     '],
    ['..  .. ..','.S .B. ..','..a... ..','.. ... ..','.. ...b..','.A ... E.','..  .. ..'],
    ['... . ..E','.B. . .. ','...b.. . ',' a ... c ','... .... ','S.A .C ..','... .. ..'],
    ['... .. ..','A..a.B E.','... .. c ',' .   . ..','S.. .. ..','..  ..b.C','... .. ..']
  ];
  const colors=['55edfc','ffb143','ec78ff'],floor='8288b8',trim='ffcc75',base='2b2857',step=2.04;
  const length=16;
  let room=0,cp,gate,runes,ghosts,tiles,track,frame,runner,walk=[],goal,lag=0;
  const tile=(x,y)=>rooms[room][y]?.[x]||' ';
  const P=(q,h=0)=>[(q.x-4)*step,h,(q.y-3)*step];
  function reset(keep=false){
    frame=0;walk=[];
    if(!keep){
      ghosts=[];tiles=[];runes=[];gate=[];
      rooms[room].forEach((row,y)=>[...row].forEach((ch,x)=>{
        if(ch===' ')return;
        const q={ch,x,y};
        if(ch==='S')cp=q;
        else if(ch==='E')goal=q;
        else if('ABC'.includes(ch)){q.id=ch.charCodeAt(0)-65;runes[q.id]=q;}
        else if('abc'.includes(ch)){q.bridge=ch.charCodeAt(0)-97;gate.push(q);}
        tiles.push(q);
      }));
    }
    runner={...cp,a:pi};track=[{...runner,start:-length}];
    for(const g of ghosts)g.index=0;
  }
  reset();
  function sample(record,index){
    const to=record[index],from=record[index-1]||to;
    const k=ramp((frame-to.start)/length);
    return {x:mix(from.x,to.x,k),y:mix(from.y,to.y,k),a:to.a,pace:k<1?sin(k*pi):0};
  }
  const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.25;
  const allowed=(x,y)=>{
    const ch=tile(x,y);if(ch===' ')return false;
    return !'abc'.includes(ch)||runes[ch.charCodeAt(0)-97].on;
  };
  function route(x,y){
    const q=[{...runner,path:[]}],seen=new Set();
    while(q.length){
      const a=q.shift(),id=a.x+a.y*9;
      if(seen.has(id))continue;
      seen.add(id);
      if(a.x===x&&a.y===y)return a.path;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const X=a.x+dx,Y=a.y+dy;
        if(allowed(X,Y))q.push({x:X,y:Y,path:[...a.path,{x:X,y:Y}]});
      }
    }
    return [];
  }
  function update(dt){
    w.update(dt);lag-=dt;
    if(p.hard&&p.time>=95){p.done(false,tr('神殿 ','Room ')+(room+1)+' / 4');return;}
    if(lag>0)return;
    if(p.pressed('V')){reset();p.tone(195);return;}
    frame++;
    for(const g of ghosts){
      if(g.tape[g.index+1]?.start<=frame)g.index++;
      g.avatar=sample(g.tape,g.index);
    }
    const body=sample(track,track.length-1);
    for(const r of runes){
      const on=[body,...ghosts.map(g=>g.avatar)].some(v=>near(v,r));
      if(on&&!r.on){p.tone(471+r.id*110,.18);w.spark(...P(r,.3),colors[r.id],10,1.23,2);}
      r.on=on;
    }
    if(p.pressed('X')){
      if(track.length<2)return;
      if(ghosts.length>=runes.length){
        p.say(tr('回声已满 · 按 V 重置','Echo limit · V to reset'));return;
      }
      ghosts.push({tape:track,index:0,avatar:cp});p.tone(292,.37);
      w.spark(...P(body,.55),'9fe3ff',18,1.78,3);
      reset(true);return;
    }
    if(p.tap){
      const v=w.ground(p.tap,.12);
      if(v){
        const x=Math.round(v[0]/step+4),y=Math.round(v[2]/step+3);
        walk=route(x,y);
        if(!walk.length&&tile(x,y)!==' ')p.say(tr('先接通星桥','Connect the bridge first'),.71);
      }
    }
    const dx=p.axis('L','R'),dy=p.axis('U','D');
    if(dx||dy)walk=[];
    if(frame-track.at(-1).start<length)return;
    const behind=tile(runner.x,runner.y);
    if('abc'.includes(behind)&&!allowed(runner.x,runner.y)){
      reset();p.say(tr('回声离开了光印','The echo left its seal'));return;
    }
    if(near(runner,goal)&&runes.every(r=>r.on)){
      if(room===3)p.done(true,tr('星桥重连  ','Bridges restored  ')+w.clock(p.time));
      else{room++;reset();lag=.42;p.say(tr('神殿 ','Shrine ')+(room+1)+' / 4',1);p.tone(821,.29);}
      return;
    }
    const dest=dx||dy?{x:runner.x+dx,y:runner.y+(dx?0:dy)}:walk.shift();
    if(dest&&allowed(dest.x,dest.y)){
      runner={...dest,a:Math.atan2(dest.x-runner.x,dest.y-runner.y)};
      track.push({...runner,start:frame});p.tone(204+(track.length%4)*15,.04);
    }
  }
  w.fixed(()=>{
    w.water(0,-2.32,0,160,160,'28215a');
    for(let i=0;i<48;i++){
      const a=i*tau/48,r=12+rnd()*12,x=r*sin(a),z=r*cos(a),h=3+rnd()*7;
      if(z>7&&Math.abs(x)<11)continue;
      post(x,h*.5-2.65,z,.698,h,base,0,'column');
      post(x,h-2.66,z,.87,.34,floor);
      post(x,h-3,z,.803,.18,trim);
      if(i%3)stone(x,h-1.63,z,.411,.85,.433,'7667ab',a);
      else for(let j=0;j<3;j++)bar([x,h-2.62,z],[x+sin(j)*.18,h-1.4+j*.27,z],.08,'fb8648',1);
    }
  });
  function pilgrim(q,ghost=-1) {
    const c=ghost<0?'d53548':colors[ghost],mask=ghost<0?'fff5e2':'d1f6ff';
    at(...P(q,.11+(q.pace||0)*.17),q.a,0,0,()=>{
      const a=(q.pace||0)*.38;
      for(const d of [-1,1])pebble(d*.157,.112,a*d,.13,.12,.159,'211d41');
      w.drum(0,.497,0,.371,.738,.345,c,0,0,0,ghost<0?0:1);
      w.drum(0,.236,0,.401,.073,.378,trim);
      ball(0,1.033,0,.429,.445,.43,mask);
      pebble(0,1.029,.304,.307,.25,.179,base);
      for(const i of [-1,1])ball(.121*i,1.044,.478,.046,.091,.026,'fff4a5',0,0,0,1);
      post(0,1.37,0,.579,.062,trim);
      w.cone(0,1.511,0,.557,.346,.557,c);
      for(let j=0;j<4;j++)box(.07*sin(j+p.time*5),.86+j*.04,-.317-j*.181,.176,.07,.237,c,0,0,0,3);
      if(ghost>=0)glow(0,.82,0,1.56,c,.66);
    });
  }
  function draw(){
    const t=p.time;
    w.begin(t?[1.43,20.62,15.84]:[-9.36,13.6,14.3],t?[0,.25,0]:[-.9,.27,.813],t?42.5:48);
    for(const q of tiles){
      const [x,y,z]=P(q);
      if(q.bridge!==undefined){
        const c=colors[q.bridge],up=runes[q.bridge].on;
        if(up){
          bevel(x,-.13,z,1.986,.44,1.986,tint(c,'fffffc',.25),0,0,0,4);
          w.pointLight(x,.81,z,2.17,c,.91);
        }else{
          for(let i=-1;i<=1;i++)for(const d of [-1,1]){
            box(x+i*.59,-.08,z+d*.78,.36,.048,.072,c,0,0,0,1);
            box(x+d*.78,-.08,z+.59*i,.072,.048,.36,c,0,0,0,1);
          }
          w.halo(x,.067,z,.491,.491,.491,c,0,pi/2,0,1);
        }
        for(let k=0;k<=q.bridge;k++)w.pebble(x+(k-q.bridge*.5)*.307,.18,z,.098,.09,.098,c,0,0,0,1);
      }else{
        box(x,-1.31,z,1.858,2.36,1.858,base,0,0,0,7);
        w.slab(x,-.229,z,2.012,.62,2.012,(q.x+q.y)%2?floor:'9693c4',0,0,0,7);
        box(x,-.511,z,2.02,.078,2.019,'b99663');
        for(const i of [-1,1])box(x+.844*i,.091,z+.844*i,.152,.026,.152,'f4c66b',pi/4);
        if(q===cp)w.circle(x,.112,z,.748,'fff0ce');
      }
    }
    for(const r of runes){
      const col=colors[r.id],[x,y,z]=P(r);
      post(x,.128,z,.786,.12,'332258');post(x,.202,z,.62,.055,r.on?col:'4b416f',1);
      w.circle(x,.24,z,.731,col);
      for(let j=0;j<=r.id;j++)box(x+(j-r.id*.5)*.33,.247,z,.202,.093,.202,r.on?'322250':col,pi/4,0,0,1);
      if(!r.on)w.shard(x,.953+sin(t*2+r.id)*.201,z,.616,col);
      else glow(x,.48,z,1.44,col,.68);
    }
    at(...P(goal),0,0,0,()=>{
      const c=runes.every(r=>r.on)?'aeffad':'ffc274';
      for(const i of [-1,1]){
        post(i*.891,1.24,0,.146,2.48,base);post(i*.89,2.449,0,.242,.184,trim);
        post(i*.891,.4,0,.193,.534,trim);
        glow(i*.898,2.62,0,.77,c,.9);
      }
      box(0,2.617,0,2.61,.21,.63,trim);box(0,2.829,0,2.93,.22,.88,'563069');
      w.ring(0,1.33,0,.763,1.095,.83,c,0,0,0,1);
      glow(0,1.24,0,1.02,c,.7,1.62);
    });
    for(const g of ghosts)pilgrim(g.avatar,ghosts.indexOf(g));
    for(let i=Math.max(1,track.length-18);i<track.length;i++){
      const a=track[i-1],b=track[i];
      for(let j=0;j<3;j++)pebble(...P({x:mix(a.x,b.x,j/3),y:mix(a.y,b.y,j/3)},.17),.059,.043,.061,'ffefb5',0,0,0,1);
    }
    const q=sample(track,track.length-1);
    pilgrim(q);
    for(let j=0;j<113;j++){
      const x=sin(78*j)*13,z=cos(j*183)*10,h=(j*3.72+t*.21)%6;
      glow(x,h,z,.059+.066*sin(j)**2,'ffdda9',.87);
    }
    w.finish();
    p.stats((room+1)+' / 4',ghosts.length+' / '+runes.length,w.clock(p.hard?95-t:t));
    if(!t)return;
    const active=runes.find(r=>near(q,r));
    if(active&&ghosts.length<runes.length){
      p.box(294,475,372,45,'#211632cf',14);
      p.text(tr('按空格让回声留在这里','Space leaves an echo here'),480,499,23,'#ffe28d');
    }else if(near(q,goal)&&!runes.every(r=>r.on))p.text(tr('门需要全部光印','Power every seal'),480,497);
    for(const r of runes){
      const [x,y,z]=P(r),v=w.project(x,1.77,z);
      p.dot(v.x,v.y,15,'#201830d9');
      p.text(r.ch,v.x,v.y,19,'#'+colors[r.id]);
    }
    for(const q of gate)if(!runes[q.bridge].on){
      const v=w.project(...P(q,.54));
      p.text(q.ch.toUpperCase(),v.x,v.y,17,'#'+colors[q.bridge]);
    }
  }
  return {draw,update};
});
})();
