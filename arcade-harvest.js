/* Terrace neighbours exchange grain and housing. The whole island runs at human scale. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tint,tone}=Arcade3D;
const {abs,floor,hypot}=Math;
Arcade.add('harvest',p=>{
  const w=kit(p,{sky:'67d2fa',horizon:'ffeac6',light:'ffedc2',sun:[-.45,.92,.45],
    shade:'9a99a2',radius:17,range:92,water:0,swell:.22,reflect:true,grade:[.41,.28,1.09,.15]});
  const {at,box,post,bar,ball,bush,pebble,rnd,tr,bevel,stone}=w;
  const titles=[tr('农田','Farm'),tr('民居','House'),tr('风车','Mill'),tr('空地','Clear')];
  const coats=['e34e30','3095ae','f39b35','6a64a3'],seasons=[tr('春','Spring'),tr('夏','Summer'),tr('秋','Autumn'),tr('冬','Winter')];
  const n=p.hard?54:36,space=3.91,heights=[2.78,2.19,1.62,1.15],roofs=['c74b22','297884','e58338','ac3d34'];
  const plots=Array.from({length:20},(_,i)=>({i,x:(i%5-2)*space,z:(floor(i/5)-1.5)*space,
    y:heights[floor(i/5)],type:3,size:1,near:[],prev:3}));
  const villagers=Array.from({length:58},(_,i)=>({x:1.94,z:7.65,to:0,job:i,phase:rnd()*7,v:.93+rnd()*.78}));
  for(const o of plots)o.near=plots.filter(q=>Math.round(hypot(o.x-q.x,o.z-q.z)/space*10)===10);
  const sample=[2,0,3,1,0,0,1,0,2,1,1,0,1,0,3,3,2,0,1,1];
  const start=[3,3,3,3,3,3,1,0,3,3,3,3,3,2,3,3,3,3,3,3];
  for(const [i,o] of plots.entries())o.type=start[i];
  let population=4,food=0,beds=0,cursor=11,tool=1,season=0,growth=0,day=0,celebrate=0;
  const direction=()=>p.step('L','R')+p.step('U','D')*5;
  function stats(){
    food=0;beds=0;
    for(const o of plots){
      o.boost=o.near.some(q=>q.type===(o.type===0?2:0)&&q.size>.96);
      o.value=o.type===0?(o.boost?10:5):o.type===1?(o.boost?7:4):0;
      if(o.size>=.96){if(o.type===0)food+=o.value;else if(o.type===1)beds+=o.value;}
    }
  }
  stats();
  function apply(o){
    if(o.type===tool){p.say(tr('这里已经是','Already ')+titles[tool],.73);return;}
    o.prev=o.type;o.type=tool;o.size=.07;
    if(tool!==3)w.spark(o.x,o.y+.42,o.z,'fff5b6',8,2.07,7,.073);
    p.tone([514,643,766,280][tool],.15);
    stats();
  }
  function ground(z){
    const t=limit(z/space+1.5,0,3),i=Math.min(floor(t),2);
    return mix(heights[i],heights[i+1],ramp((t-i-.32)*3))+.169;
  }
  function update(dt){
    w.update(dt);
    day=p.time/17;season=floor(day)%4;celebrate-=dt;
    if(p.pressed('V')){tool=(tool+1)%4;p.tone(388);}
    const step=direction();
    if(step!==0){cursor=(cursor+20+step)%20;p.tone(410,.041);}
    if(p.tap){
      let nearest,dist=1e5;
      if(p.tap.y>461){const k=floor((p.tap.x-177)/152);if(k>=0&&k<4){tool=k;p.tone(420);}}
      else{
        for(const q of plots){
          const v=w.ground(p.tap,q.y+.28);
          if(v&&Math.max(abs(v[0]-q.x),abs(v[2]-q.z))<space*.5){nearest=q;break;}
          const m=w.project(q.x,q.y+.98,q.z);
          const d=hypot(p.tap.x-m.x,p.tap.y-m.y);
          if(d<dist&&d<52){dist=d;nearest=q;}
        }
        if(nearest){cursor=nearest.i;apply(nearest);}
      }
    }else if(p.pressed('X'))apply(plots[cursor]);
    for(const o of plots)o.size=Math.min(1,o.size+dt*.83);
    stats();
    const available=Math.min(beds,food);
    const mills=plots.filter(q=>q.type===2).length;
    if(available>population){
      growth+=dt*(1.03+.38*Math.min(3,mills));
      if(growth>=1){
        population++;growth-=1;
        if(population%6===0){p.tone(748,.23);celebrate=.72;}
      }
    }
    if(population>=n&&!p.free)p.done(true,tr('居民 ','People ')+population+'  ·  '+w.clock(p.time));
    if(p.hard&&!p.free&&p.time>=85&&population<n)p.done(false,population+' / '+n);
    for(let j=0;j<Math.min(villagers.length,population);j++){
      const q=villagers[j];
      if(!q.to){
        const targets=plots.filter(o=>o.type<3);
        const home=targets[floor(w.fx()*targets.length)]||plots[j%20];
        q.to={x:home.x+(home.x>0?-1:1)*1.93,z:home.z+1.87};
      }
      const dx=q.to.x-q.x,dz=q.to.z-q.z,step=q.v*dt;
      if(abs(dx)>step){q.x+=Math.sign(dx)*step;q.a=pi*.5*Math.sign(dx);}
      else if(abs(dz)>step){q.z+=Math.sign(dz)*step;q.a=dz<0?pi:0;}
      else q.to=null;
      q.phase+=dt*q.v*9;
    }
  }
  w.fixed(()=>{
    for(let j=0;j<27;j++){
      const x=(rnd()-.5)*78,z=-34+rnd()*11;
      stone(x,-.51,z,6,rnd()*8+3,6,'63857c',x);
      for(let i=0;i<5;i++)w.tree(x+i-2,.44,z+4,1.71+rnd()*2.13,'327165');
    }
    for(let j=0;j<96;j++){
      const x=(j%2?1:-1)*(9.4+rnd()),z=(rnd()-.5)*16.54;
      const Y=ground(z);
      stone(x,.12,z,1.05,Y,1.11,'9f7951',j,0,0,7);
      if(j%5===0)w.tree(x,Y*.85,z,1.07+rnd()*2.51);
    }
    for(const row of [0,1,2,3]){
      const y=heights[row],z=space*(row-1.5);
      bevel(0,y*.49-.29,z,19.43,y+.63,4.49,'ba834e',0,0,0,7);
      w.slab(0,y-.14,z,19.46,.36,4.15,'8fb245',0,0,0,6);
      w.slab(0,y+.053,z+1.85,19.43,.092,.483,'e3bc7a');
      for(let k=-2;k<=2;k++){
        const x=space*k;
        box(x+1.91,y+.055,z,.46,.101,3.98,'e2b875');
        if(row<3)for(let i=0;i<6;i++)box(x+1.91,y+.057-i*.098,z+1.76+i*.155,.54,.127,.176,'a0774d');
      }
    }
    for(let j=0;j<23;j++){
      const x=9.72-rnd()*19.45;
      w.tree(x,2.18,-7.89,2+rnd()*2.75);
      stone(x,.27,8.13,.951,.76,.73,'bfa279',j);
    }
    for(let j=0;j<16;j++){
      const z=7.99+j*.234;
      box(1.96,.97,z,1.61,.124,.217,'ab683a',0,0,0,8);
      if(j%5===0)for(const x of [1.23,2.71])post(x,.49,z,.081,1.37,'66392a');
    }
    w.water(0,0,0,235,232,'279fb7');
  });
  function mill(t){
    w.column(0,1.06,0,.76,2.12,.76,'fff2cf',0,0,0,7);
    post(0,.12,0,.812,.253,'8a4735');post(0,1.94,0,.704,.139,'8e4335');
    box(0,.396,.687,.481,.8,.18,'74341b');
    w.cone(0,2.55,0,.898,1.192,.89,'c64725',0,0,0,13);
    at(0,1.96,.856,0,0,t*1.29,()=>{
      for(let i=0;i<4;i++)at(0,0,0,0,0,i*pi/2,()=>{
        box(0,.84,0,.098,1.68,.1,'754125');
        box(.188,1.048,0,.337,1.19,.082,'fff5cd');
        for(let k=0;k<5;k++)box(.18,.47+k*.29,.062,.414,.049,.044,'a97143');
      });
      ball(0,0,.036,.19,.19,.19,'fcb829');
    });
  }
  function field(o,t){
    w.slab(0,.112,0,3.21,.18,3.18,'9a5b27',0,0,0,8);
    for(let i=0;i<5;i++){
      const z=-1.24+i*.582;
      const height=.27+.118*sin(i*7+o.i+t*.78);
      for(let j=-3;j<=3;j++){
        const x=.417*j;
        w.bush(x,.249,z,.223,height,.246,['c3d849','76ba38','f9c743','e3c492'][season],i,0,0,3);
        if(j%2)pebble(x,.28+height*.72,z,.09,.098,.095,season===2?'ff6f1e':'ffed7e');
      }
    }
    for(const x of [-1.606,1.606]){
      for(const z of [-1.46,0,1.46])post(x,.38,z,.055,.57,'a06436',0,'pole');
      box(x,.444,0,.083,.142,2.97,'efba6c');
    }
  }
  function garden(o,type,t) {
    const winter=season===3;
    const leaf=['ffadbc','64a634','ed8328','e8f9ef'][season];
    const flower=['f77276','ffef58','ff954a','eefaff'][season];
    if(type===0)field(o,t);
    if(type===1){
      w.cottage(-.15,.15,-.266,(o.i%2?-.11:.12),1.024,winter?'edf5f9':roofs[o.i%4]);
      box(-.12,.1,1.16,.62,.073,1.45,'f1c481');
      for(let i=-3;i<=3;i++)if(i){
        box(i*.442,.43,1.415,.141,.57,.098,'f5dcb0');
        box(i*.442,.434,1.44,.469,.123,.072,'f5dcb0');
      }
      for(let i=0;i<3;i++){
        const k=(t*.42+i*.33+o.i)%1;
        const r=.13+k*.16;
        bush(.77+k*k,2.45+k,-.57,r,r,r,'ffeee1',k*6,0,0,2.5);
      }
    }
    if(type===2)mill(t+o.i);
    if(type===3||type===1){
      const x=type===3?-.65:1.27,z=-1.04;
      post(x,.612,z,.132,1.26,'904922',0,'column');
      bush(x,1.5,z,.706,.812,.708,leaf,o.i,0,0,3);
      bush(x-.42,1.41,z+.14,.442,.557,.447,tint(leaf,'f1de44',.19),.5,0,0,3);
      for(let j=0;j<6;j++){
        const a=sin(o.i+j*7.6)*1.317;
        w.grass(a,.12,1.06+j*.024,1.1);
        pebble(a,.34,1.11,.11,.092,.108,flower);
      }
    }
  }
  function draw(){
    const t=p.time;
    const dusk=.5-.5*cos(day*tau);
    w.options.shade=tint('a399ab','7674a5',dusk);
    w.options.light=tint('ffecca','ffb277',dusk);
    w.options.sun=[-.58+.91*dusk,.92-dusk*.65,.36];
    w.begin(t?[1.5,24.4,23.6]:[12.11,14.15,18.34],t?[0,1.27,.32]:[-.54,2.77,.38],t?44:42);
    for(const o of plots){
      const type=t?o.type:sample[o.i];
      const selected=o.i===cursor&&t;
      const x=o.x,z=o.z,y=o.y;
      if(season===3)w.slab(x,y+.069,z,3.42,.061,3.33,'e0eee5');
      if(selected){
        for(const j of [-1,1]){
          box(x+j*1.73,y+.202,z,.096,.102,3.46,'ffed88',0,0,0,1);
          box(x,y+.202,z+j*1.73,3.46,.102,.096,'ffed88',0,0,0,1);
        }
        w.pointLight(x,y+2.1,z,4,'ffe787',.53);
      }
      at(x,y,z,0,0,0,()=>garden(o,type,t),t?o.size:1);
    }
    for(let j=0;j<Math.min(villagers.length,t?population:16);j++){
      const q=villagers[j],{phase}=q;
      at(t?q.x:(j%5-1.5)*space,ground(t?q.z:j%11-5),t?q.z:j%11-5,q.a||0,0,0,()=>{
        for(const i of [-1,1])box(i*.069,.103,.033*i*sin(phase),.083,.211,.092,'544057',0,sin(phase)*.51*i);
        pebble(0,.294,0,.151,.159,.132,coats[j%4]);ball(0,.521,0,.134,.154,.141,'ffd18a');
        post(0,.65,0,.182,.07,'b97438',0,'pole');post(0,.714,0,.126,.091,'eab350',0,'pole');
      });
    }
    for(const i of [-1,1])at(i*(10.46+1.8*sin(t*.14)),.28+.052*sin(t*2),i*4.7+4.16*sin(t*.19),t*.14,0,.071*sin(t),()=>{
      w.drum(0,0,0,.514,.53,1.31,'7c4021');post(0,.87,0,.041,1.46,'584057');
      box(-.277,.94,0,.53,.92,.061,'ffdd83');box(.212,.77,0,.34,.69,.042,'fa5d39');
    });
    for(let i=0;i<41;i++){
      const a=i*21.9+t*.39;
      if(season===3||season===0)pebble(10*sin(a),8-(i*6.59+t*.84)%6.55,8*cos(i*7.1),.068,.036,.078,season?'ffffff':'faaaaf',a,a,0,1);
    }
    w.finish();
    p.stats(population+' / '+n,food,beds);
    if(!t)return;
    const o=plots[cursor],built=o.type!==3;
    const info=built?titles[o.type]+(o.value?' +'+o.value:'')+(o.boost&&o.value?' ★':''):titles[3];
    w.marker(o.x,o.y+(o.type===2?3.42:o.type===1?2.68:1.8),o.z,info,'#fff286',true);
    p.box(13,14,173,47,'#132f39e6',12);
    p.text(seasons[season]+'  '+w.clock(p.hard&&!p.free?85-t:t),99,38,21);
    const hint=population>=food?tr('需要农田','Need food'):population>=beds?tr('需要民居','Need homes'):tr('新居民到来','Growing');
    p.box(733,14,213,47,'#132f39e6',12);p.text(hint,840,37,20,celebrate>0?'#ffcf40':'#fff5cc');
    for(let i=0;i<4;i++){
      const x=181+i*152;
      p.box(x,468,143,56,i===tool?'#ffe880':'#142c36e5',13);
      const col=i===tool?'#16353b':'#fffae7';
      p.text(titles[i],x+72,496,23,col);
    }
  }
  return {draw,update};
});
})();
