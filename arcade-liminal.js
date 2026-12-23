/* Lost on a closed office floor. Scanning reveals the shortest actual walkable route. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,turn,ramp,tint,tone}=Arcade3D;
const {abs,hypot,floor,round}=Math;
Arcade.add('liminal',p=>{
  const w=kit(p,{sky:'050809',horizon:'100d16',light:'e5bf6e',shade:'6b5f4f',sun:[-.31,.72,.55],glow:0,
    range:25,radius:14,grade:[.6,.38,.85,.58]});
  const {tr,rnd,at,box,post,bar,ball,pebble,bevel,glow}=w;
  const map=[
    '#################',
    '#...#......#..3.#',
    '#.#...###..#.##.#',
    '#.##.##...##....#',
    '#..1..#.#....##.#',
    '###.#.#.#####.#.#',
    '#...#...#..2#...#',
    '#.#.###.#.#.##.##',
    '#.#...#...#.....#',
    '#.###.#.#####.#.#',
    '#...#...#...#.#.#',
    '#.#.#####.#...#.#',
    '#.#.....#.#.###.#',
    '#S..###...#....E#',
    '#################'
  ];
  const tile=3.65,wall=(x,z)=>map[z]?.[x]==='#';
  const terminals=[],light=[],exit={x:15*tile,z:13*tile};
  const me={x:tile,z:13*tile},shade={x:6*tile,z:4*tile};
  const key=(x,z)=>z*17+x,cell=q=>key(round(q.x/tile),round(q.z/tile));
  const coords=i=>({x:i%17*tile,z:floor(i/17)*tile});
  const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
  let power=100,a=0,active=0,scanner=0,pulse=0,react=0,scare=0,torch=true,walk=0,bob=0,drag;
  let route=[],current=-1,target=-1,shadowPath=[],shadowStep=0;
  const finish=()=>terminals[active]||exit;
  function shortest(from,to){
    const src=cell(from),end=cell(to),fifo=[src],prev=new Map([[src,null]]);
    while(fifo.length){
      const i=fifo.shift();
      if(i===end)break;
      for(const j of [i-17,i+1,i+17,i-1]){
        if(wall(j%17,floor(j/17))||prev.has(j))continue;
        prev.set(j,i);fifo.push(j);
      }
    }
    const path=[];
    for(let n=end;n!=null;n=prev.get(n))path.unshift(coords(n));
    return path;
  }
  function furniture(x,z,a,k){
    at(x,0,z,a,0,0,()=>{
      if(k%3===0){
        for(let j=-1;j<=1;j++){
          box(j*.724,.817,0,.702,1.634,.51,'6e725e');
          for(let i=0;i<4;i++){
            box(j*.724,.237+i*.391,.272,.65,.343,.046,'9c9c7d');
            box(j*.724,.256+i*.391,.313,.178,.037,.062,'252a29');
            box(j*.724,.329+i*.391,.302,.231,.062,.028,'c6b671');
          }
        }
      }else if(k%3===1){
        for(const side of [-1,1])box(side*.903,.343,0,.152,.706,.612,'594c3f');
        box(0,.774,0,2.15,.163,.796,'a77b48',0,0,0,8);
        bevel(.04,1.205,0,.682,.601,.46,'b3a489');
        box(.04,1.218,.233,.587,.489,.044,'1a201d');
        box(-.121,.871,.244,.65,.043,.278,'928675');
        for(let j=0;j<6;j++)box(-.761,.892+j*.039,-.024,.31,.033,.453,'dbc889',rnd()*.48);
      }else{
        box(0,1.174,0,1.244,2.348,.099,'4b3925');
        box(0,1.136,.045,1.062,2.272,.053,'82633c',0,0,0,8);
        box(0,1.61,.086,.677,.426,.051,'2a2c28');
        ball(.372,1.012,.16,.061,.071,.081,'dcaa36',0,0,0,4);
      }
    });
  }
  w.fixed(()=>{
    for(const [j,row] of map.entries())for(const [i,ch] of [...row].entries()){
      const x=i*tile,z=j*tile;
      if(ch==='#'){
        box(x,1.605,z,tile,3.21,tile,(i+j)%3?'e7c077':'cda664',0,0,0,12);
        box(x,.132,z,tile+.066,.266,tile+.066,'64482b',0,0,0,8);
        box(x,3.08,z,tile+.069,.18,tile+.069,'8b7a51');
        continue;
      }
      if('123'.includes(ch))terminals[Number(ch)-1]={x,z};
      box(x,-.152,z,tile,.301,tile,(i+j)%2?'957350':'906d48',0,0,0,6);
      for(const a of [-1,1])for(const b of [-1,1]){
        box(x+a*tile*.25,3.19,z+b*tile*.25,tile*.5-.028,.127,tile*.5-.028,'dbcfa1',0,0,0,7);
      }
      if((i+j)%3===0||i===1){
        const color=(i*7+j)%9?'fff9bc':'c1efe4';
        box(x,3.051,z,1.691,.14,.636,'444035');
        for(const b of [-1,1])box(x,2.976,z+.136*b,1.49,.082,.187,color,0,0,0,1);
        light.push({x,z,color});
      }
      if(i===1&&j===10||ch==='.'&&rnd()<.43){
        for(let k=0;k<4;k++)if(wall(i+[1,0,-1,0][k],j+[0,1,0,-1][k])){
          const a=-pi*.5-k*pi*.5;
          furniture(x-1.43*sin(a),z-1.43*cos(a),a,i+j);break;
        }
      }
      if(rnd()<.28){
        const n=1+floor(rnd()*6);
        for(let j=0;j<n;j++)box(x+rnd()-.5,.003+j*.0008,z+rnd()-.5,.216,.008,.304,'e7daa7',rnd()*3);
      }
    }
  });
  function recorder(q,i,t){
    at(q.x,0,q.z,0,0,0,()=>{
      const col=i<active?'59ffad':i===active?'ff7628':'7f655a';
      bevel(0,.654,0,.961,1.29,.796,'352f32');
      for(const j of [-1,1]){
        bar([j*.26,1,0],[j*.326,1.912,.062],.021,'8b8180');
        for(const k of [-1,1]){
          box(0,.819,k*.406,.786,.513,.056,'b59b72');
          w.wheel(.214*j,.87,k*.448,.174,.06,.174,'292929',t,pi/2);
          w.wheel(.214*j,.87,k*.49,.059,.05,.059,'d1aa7c',0,pi/2);
        }
      }
      post(0,1.44,0,.223,.359,col,1);
      if(i===active){glow(0,1.49,0,1.96,col,.85+.21*sin(t*6));w.pointLight(0,1.39,0,3.89,col,1.52);}
    });
  }
  function shadow(t){
    if(!active||scare>1.57)return;
    const a=Math.atan2(me.x-shade.x,me.z-shade.z);
    at(shade.x,.251+.079*sin(t*3),shade.z,a,0,0,()=>{
      const col='10101a';
      w.column(0,.911,0,.339,1.61,.238,col,0,0,0,1);
      ball(0,1.852,0,.211,.326,.219,'0b0b12',0,0,0,1);
      for(const k of [-1,1]){
        bar([.27*k,1.57,.05],[.37*k,.52,.15],.081,col,1);
        bar([.37*k,.52,.15],[.42*k,.133,.5],.047,col,1);
        ball(k*.079,1.891,.204,.023,.031,.035,'fff2a4',0,0,0,1);
      }
      for(let i=0;i<10;i++)box(.156*sin(t*8+i),.32+i*.168,.01,.66-.019*i,.1,.374,col,0,0,0,1);
    });
  }
  function move(q,dx,dz) {
    const pass=(x,z)=>!wall(round(x/tile),round(z/tile));
    const r=.783;
    if(pass(q.x+dx-r,q.z-r)&&pass(q.x+dx+r,q.z-r)&&pass(q.x+dx-r,q.z+r)&&pass(q.x+dx+r,q.z+r))q.x+=dx;
    if(pass(q.x-r,q.z+dz-r)&&pass(q.x+r,q.z+dz-r)&&pass(q.x-r,q.z+dz+r)&&pass(q.x+r,q.z+dz+r))q.z+=dz;
  }
  function update(dt){
    w.update(dt);scanner-=dt;pulse-=dt;scare-=dt;react-=dt;shadowStep-=dt;
    if(p.pressed('V')){torch=!torch;p.tone(torch?331:196);}
    if(p.pressed('X')&&scanner<=0&&power>3){
      scanner=6.8;pulse=4.82;scare=2.37;power-=2.82;p.tone(494,.542);
      if(dist(me,shade)<8.71){shade.x=tile;shade.z=tile;}
    }
    let forward=p.axis('D','U');
    a+=p.axis('L','R')*dt*pi*.75;
    if(p.tap)drag=p.tap;
    if(p.target&&drag){
      a+=(p.target.x-drag.x)*.0053;
      forward=limit(forward+(247-p.target.y)/125,-1,1);
      drag=p.target;
    }
    const speed=4.38*forward;
    move(me,sin(a)*dt*speed,-cos(a)*dt*speed);
    bob=mix(bob,Math.abs(forward),.16);walk+=dt*Math.abs(speed)*2.26;
    power-=dt*(torch?1.32:.826);
    if(dist(me,finish())<1.19){
      if(active===3){p.done(true,tr('安全离开  ','Escaped  ')+w.clock(p.time));return;}
      active++;power=Math.min(100,power+16);pulse=4;scare=2.6;scanner=0;
      p.say(active===3?tr('出口已亮起','Exit online'):tr('信号恢复 ','Signal online ')+active+' / 3');
      p.tone(622,.38);p.tone(934,.211);
    }
    if(cell(me)!==current||active!==target){
      current=cell(me);target=active;route=shortest(me,finish());
    }
    if(active&&scare<0){
      if(shadowStep<=0){
        shadowPath=shortest(shade,me);shadowStep=.46;
      }
      const d=shadowPath[1]||me,dx=d.x-shade.x,dz=d.z-shade.z;
      const v=dt*(p.hard?2.29:1.48)/(hypot(dx,dz)||1);
      move(shade,dx*v,dz*v);
      if(dist(me,shade)<1.23){
        react=.54;power-=19;scare=3.61;scanner=0;
        shade.x=tile;shade.z=tile;p.tone(58,.61,'triangle');p.say(tr('黑影靠近 · 用扫描驱离','Scan to repel the shadow'));
      }
    }
    if(power<=0||p.hard&&p.time>=95)p.done(false,active+' / 3');
  }
  function draw(){
    const t=p.time,{x,z}=me,ux=sin(a),uz=-cos(a);
    const y=1.543+.041*sin(walk)*bob;
    w.begin([x,y,z],[x+ux,y-.025,z+uz],t?72:62,.013*bob*cos(walk*.5),[x,1,z]);
    if(torch)w.pointLight(x+ux*1.95,1.45,z+uz*1.95,5.81,'fff4bd',1.17);
    for(const [i,q] of terminals.entries())recorder(q,i,t);
    at(exit.x,0,exit.z,0,0,0,()=>{
      const col=active===3?'65ffba':'e17042';
      box(0,1.47,0,2.367,2.93,.31,'122927');
      for(const side of [-1,1]){
        box(side*1.181,1.43,0,.141,2.92,.4,col,0,0,0,1);
        box(0,1.3,side*.181,1.467,.091,.141,metal);
        box(0,2.72,side*.181,1.058,.393,.098,col,0,0,0,1);
      }
      if(active===3)glow(0,1.44,0,3.146,col,.611);
    });
    shadow(t);
    const nearest=light.filter(q=>dist(me,q)<13.7&&(q.x-me.x)*ux+(q.z-me.z)*uz>-.6).sort((a,b)=>dist(me,a)-dist(me,b));
    for(let i=0;i<nearest.length;i++){
      const q=nearest[i],f=q.x+q.z+2.8*t;
      if(i<3)w.pointLight(q.x,2.714,q.z,5.624,q.color,1.16+sin(f)*.095);
      glow(q.x,2.88,q.z,1.38,q.color,.298,.463);
    }
    if(pulse>0)for(let i=1;i<Math.min(7,route.length);i++){
      const q=route[i],prev=route[i-1];
      for(let j=0;j<5;j++){
        const x=mix(prev.x,q.x,j*.2),z=mix(prev.z,q.z,j*.2);
        box(x,.021,z,.192,.023,.191,'74ffcf',pi/4,0,0,1);glow(x,.154,z,.64,'4afeb4',.53);
      }
    }
    w.finish();
    const d=dist(finish(),me);
    p.stats(active+' / 3',Math.max(0,Math.ceil(power))+'%',Math.round(d)+' m');
    if(!t)return;
    const near=route[1]||finish(),dir=Math.atan2(near.x-x,z-near.z)-a;
    const risk=active&&scare<=0?ramp(1-dist(me,shade)/9.6):0;
    const vignette=p.c.createRadialGradient(480,266,95,480,266,557);
    vignette.addColorStop(0,'#08082200');vignette.addColorStop(1,react>0?'#cf3246ab':risk>.52?'#631530b1':'#090f16a1');
    p.box(0,0,960,540,vignette);
    for(let j=0;j<108;j++)p.line('#15192c15',1,0,j*5,960,j*5);
    p.box(19,18,170,46,'#111613cf',6);
    p.dot(39,41,6,torch?'#97ffaf':'#f28a57');
    p.text(w.clock(p.hard?95-t:t),99,42,23,'#f5eabc');
    p.dot(871,86,59,'#0a1614d8');p.ring(871,86,59,'#dcd2a4',2);
    p.at(871,86,dir,1,()=>p.poly('#84ffd7',0,-51,11,-27,0,-33,-11,-27));
    p.text(Math.max(1,Math.ceil(dist(me,near)))+'m',872,87,20,'#ffefb8');
    w.gauge(28,501,178,1-scanner/6.8,'#9ffddb',scanner<=0?tr('扫描就绪','Scan ready'):Math.ceil(scanner)+' s');
    if(risk>.36){
      p.box(335,459,290,47,'#29161edf',8);
      p.text(tr('黑影距离  ','Shadow  ')+Math.ceil(dist(me,shade))+' m',480,484,24,'#ff9064');
    }
    if(pulse>0){
      // A survey is visible for only a few seconds after each ping.
      p.box(18,89,237,211,'#0a1919ed',11);
      for(let i=0;i<map.length;i++)for(let j=0;j<map[i].length;j++)if(!wall(j,i))p.box(26+j*13,96+i*13,13,13,'#41504c');
      for(const q of route)p.dot(32.5+q.x/tile*13,102.5+q.z/tile*13,3,'#66fecd');
      const point=(q,c)=>p.dot(32.5+q.x/tile*13,102.5+q.z/tile*13,5.13,c);
      point(finish(),'#ffd34e');point(me,'#fff');if(active)point(shade,'#ff4351');
    }
  }
  const metal='84766b';
  return {draw,update};
});
})();
