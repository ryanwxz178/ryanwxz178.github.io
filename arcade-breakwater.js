/* Harbor Knockdown. Continuous aiming in camera space, substepped sphere / box contact,
   free tumbling storeys, elastic floor impacts and a limited supply of throws. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,ramp,mix,norm}=Arcade3D;
Arcade.add('breakwater',p=>{
  const w=kit(p,{horizon:'ffd59d',sky:'ea6d79',light:'ffcc9a',shade:'a294b8',sun:[.57,.44,.86],
    radius:25,range:100,clouds:.67,glow:.72,water:-1.42,reflect:true});
  const {bar,at,box,bevel,post,ball,pebble,glow,stone,tr,rnd,fx}=w;
  const navy='25365a',red='d73830',gold='ffbe12',ivory='fff6db',charcoal='423747';
  const colours=['418fa5','ba664a','6d76ba','329786'];
  const layouts=[
    [[-3.7,4,1],[3.7,5,2]],
    [[-5.8,5,2],[0,7,1],[5.8,4,1]],
    [[-7.7,7,3],[-2.5,4,1],[2.5,6,2],[7.7,5,1]]
  ];
  const origin=[0,1.06,13],gravity=17,fly=.53;
  let level=0,left=0,time=0,delay=0,aimX=0,aimY=0,ammo=0,last=false,won=0,shot=null,fire=0;
  const blocks=[],pieces=[];
  w.fixed(()=>{
    w.water(0,-1.42,-23,189,159,'4185af');
    box(0,-.61,0,23,1.22,9,'b49684',0,0,0,7);
    box(0,-.41,4.46,23,.9,.21,navy);
    for(let j=0;j<34;j++){
      const x=j*.67-11.06;
      box(x,-.49,4.59,.33,.713,.07,gold,0,0,-.39);
      box(x,.012,3.84,.36,.028,.09,'fff8d6');
    }
    for(let j=0;j<5;j++)box(j*4-8,.006,-.19,.06,.04,5.84,'ffeed7');
    for(let i=0;i<38;i++){
      const x=i%2?rnd()*65:-rnd()*57,h=rnd()*17+2,z=-31-rnd()*25;
      box(x,h*.5-1.4,z,4,h,4,i%3?'80677a':'b18d7a');
      for(let k=0;k<h/1.75;k++)box(x,k*1.47,z+2.01,3.56,.48,.06,k%3===0?'ffc573':'43425d');
      if(i%4===0)w.cloud(x,h+11,z,8+rnd()*6);
    }
    for(const s of [-1,1]){
      at(s*16,-1.4,-7,s*.45,0,0,()=>{
        for(const i of [-1,1]){
          for(const z of [-1,1])bar([i*2.12,0,z*2],[i*.51,11,z*.52],.24,'e16633');
          box(0,10.9,i*.47,19,.18,.15,'d14d35');
          box(0,11.6,i*.47,19,.18,.15,'de5d22');
        }
        post(0,11.21,0,.15,6.44,navy);
        for(let j=-9;j<=9;j++)box(j,11.2,0,.138,1.14,.97,'e76b27',0,0,(-1)**j*.92);
        for(const i of [-1,1])bar([0,14.46,0],[i*9,11.72,0],.046,navy);
        bar([-s*6,11.04,0],[-s*6,6.72,0],.039,navy);
        bevel(-s*6,6.59,0,.48,.59,.54,gold);
        bevel(0,10.37,0,2.05,1.41,1.69,'306177');
        bevel(0,4.95,0,.55,9.9,.79,'cb4a24');
      });
      for(let j=0;j<6;j++)post(10.88*s,-.42,3.16-j*1.32,.24,2.33,charcoal);
      for(let j=0;j<4;j++){
        w.cottage((14+j*6)*s,-.29,-17.7,-.49*s,1.95,'6e5061');
        box((14+j*6)*s,-.79,-18,6.09,1,5.48,'7f5443');
      }
    }
    for(let i=0;i<9;i++){
      const x=-24+6.45*i,z=-10-11*rnd();
      pebble(x,-1.25,z,.66,.5,1.68,'6b3454',.74);
      post(x,.61,z,.043,3.77,navy);
      for(let j=0;j<6;j++)box(x+.11*j,.1+(.25*j),z,.03,2.82-j*.44,.29,i%2?'ffdfa4':'f6e6da',1.3);
    }
    w.balloon(-9,11,-14,2.32,'d2423b');
  });
  function load(){
    blocks.length=pieces.length=0;won=0;ammo=p.hard?4:7;shot=null;
    time=delay=fire=0;last=false;
    layouts[level].forEach(([x,n,weak],building)=>{
      for(let j=0;j<=n;j++){
        const cap=j===n;
        blocks.push({x,y:.625+1.25*j,z:0,building,j,cap,weak:j===weak,
          w:cap?1.33:3.59,h:1.25,d:cap?1.41:2.19,col:cap?gold:j===weak?red:colours[(building+level)%4],
          loose:false,angle:0,spin:0,twist:0,age:0});
      }
    });
    aimX=layouts[level][0][0];aimY=layouts[level][0][2]*1.25+.625;
  }
  load();
  function eject(b,dx,dy,dz){
    b.loose=true;
    b.v=[dx,dy,dz];b.spin=(fx()-.5)*5.8;b.roll=(fx()-.5)*5.2;b.rest=false;
  }
  function impact(contact){
    const b=contact,sign=shot.v[0]<0?-1:1;
    w.spark(b.x,b.y,1.11,b.weak?'ff7536':'ffc443',30,4.56,12,.12);
    p.tone(b.weak?86:165,.21,'triangle');fire=.257;
    // Direct gold hits and weak supports release the upper stack. A glancing
    // impact on a reinforced floor only chips its facade.
    if(b.weak||b.cap){
      for(const o of blocks)if(!o.loose&&o.building===b.building&&o.j>=b.j){
        const k=o.j-b.j;
        eject(o,sign*(1.1+k*.48+fx()),1.16+fx()*2.54,-3.91+fx()*1.68+k*1.69);
        if(o===b&&!o.cap)o.hidden=true;
      }
    }else b.dent=true;
    for(let j=0;j<16;j++){
      const frag={x:b.x+(fx()-.5)*b.w,y:b.y+fx()-.5,z:1.19,w:.16+fx()*.45,h:.14+fx()*.46,
        d:.174+fx()*.39,col:j%3?b.col:ivory,age:0,angle:0,twist:0};
      eject(frag,fx()*9-4.5,fx()*6.27,fx()*7-2);pieces.push(frag);
    }
    shot=null;
  }
  function tumble(b,dt){
    if(b.rest||b.hidden)return;
    b.age+=dt;
    b.v[1]-=gravity*dt;
    b.x+=b.v[0]*dt;b.y+=b.v[1]*dt;b.z+=b.v[2]*dt;
    b.angle+=b.roll*dt;b.twist+=b.spin*dt;
    const h=Math.abs(b.z)>4.54||Math.abs(b.x)>11.6?-1.38:0;
    if(b.y<h+b.h*.5&&b.v[1]<0){
      b.y=h+b.h*.5;b.v[1]*=h<0?-.12:-.32;
      b.v[0]*=.67;b.v[2]*=.71;b.roll*=.57;b.spin*=.51;
      if(b.cap&&!b.scored){
        won++;b.scored=true;p.tone(604+won*100,.239);w.spark(b.x,b.y,b.z,gold,24,3.3,8);
      }
      if(b.v[1]<.54)b.rest=true;
    }
    if(b.age>1.59&&!b.cap)b.hidden=true;
  }
  const velocity=()=>[aimX/fly,(aimY-origin[1]+gravity*fly*fly/2)/fly,(1.46-origin[2])/fly];
  function update(dt){
    w.update(dt);
    fire=Math.max(0,fire-dt);time+=dt;
    const total=layouts[level].length;
    if(delay>0&&(delay-=dt)<=0){
      if(won<total){p.done(false,tr('金块 ','Gold ')+won+' / '+total);return;}
      if(level===2){p.done(true,tr('三座试验场已清空','All three yards cleared'));return;}
      level++;load();p.say(tr('试验场 ','Yard ')+(level+1)+' / 3',1);
    }
    const pt=p.tap||p.target;
    if(pt){
      const aim=w.onPlane(pt,2,1.46);
      if(aim){aimX=aim[0];aimY=aim[1];}
    }
    aimX=limit(aimX+p.axis('L','R')*dt*11,-10.8,10.8);
    aimY=limit(aimY+p.axis('D','U')*dt*8,.44,10.31);
    if(!shot&&!last&&delay<=0&&ammo>0&&(p.pressed('X')||p.tap)){
      ammo--;shot={q:[...origin],v:velocity()};p.tone(242,.093,'triangle');
    }
    for(let i=0;i<4&&shot;i++){
      const {q,v}=shot;
      q[0]+=v[0]*dt/4;q[1]+=v[1]*dt/4;q[2]+=v[2]*dt/4;v[1]-=gravity*dt/4;
      for(const b of blocks)if(!b.loose){
        const dx=Math.max(0,Math.abs(q[0]-b.x)-b.w*.5),dy=Math.max(0,Math.abs(q[1]-b.y)-b.h*.5),
          dz=Math.max(0,Math.abs(q[2]-b.z)-b.d*.5);
        if(dx*dx+dy*dy+dz*dz<.151){impact(b);break;}
      }
      if(shot&&(q[1]<.02||q[2]<-12)){
        w.spark(...q,'a6d9fb',12,2);shot=null;
      }
    }
    for(const q of blocks)if(q.loose)tumble(q,dt);
    for(const q of pieces)tumble(q,dt);
    if(!last&&!shot&&(won===total||ammo===0)){
      delay=won===total?.93:1.85;
      last=true;
    }
  }

  function tower(b) {
    if(b.hidden)return;
    const scale=b.loose&&b.age>1.16&&!b.cap?ramp((1.59-b.age)/.43):1;
    if(scale<=0)return;
    at(b.x,b.y,b.z,b.twist*.84,b.twist*.36,b.angle,()=>{
      bevel(0,0,0,b.w,b.h,b.d,b.col,0,0,0,b.cap?4:0);
      if(b.cap){
        for(const k of [-1,1]){
          box(k*.49,0,0,.083,1.27,1.42,'ffe46e');
          box(0,k*.49,0,1.295,.09,1.41,ivory);
        }
        stone(0,0,.71,.31,.367,.119,'fff5ad',0,0,0,1);
        glow(0,0,.78,1.71,gold,.37);
      }else if(b.weak) {
        for(const i of [-1,1]){
          box(i*1.45,0,0,.235,1.25,2.26,charcoal);
          for(let j=0;j<3;j++)box(i*1.45,j*.35-.37,1.145,.34,.122,.08,gold,0,0,.44);
        }
        for(let j=0;j<4;j++)w.wheel(0,0,1.13+j*.032,.56-.139*j,.071,.56-.139*j,j%2?red:ivory,0,pi*.5,0,1);
      }else{
        box(0,-.516,0,3.67,.179,2.27,ivory);
        for(let j=-2;j<=2;j++){
          box(.682*j,.085,1.116,.538,.669,.066,navy);
          box(.682*j,.19,1.169,.419,.319,.065,b.dent?'854144':(j+b.j)%4?'89dbdf':'ffcf71',0,0,0,1);
        }
        for(const k of [-1,1])box(k*1.79,.03,0,.06,.68,1.69,navy);
      }
    },scale);
  }
  function draw(){
    const intro=p.time===0,shake=fire*.34;
    w.begin(intro?[8.5,7.14,15.58]:[shake*sin(p.time*98),5.33+shake*cos(p.time*130),22.76],
      intro?[-1.46,3.87,.61]:[0,4.86,0],intro?36:33.5,0,[0,3,0]);
    for(const b of blocks)tower(b);
    for(const q of pieces)if(!q.hidden)box(q.x,q.y,q.z,q.w,q.h,q.d,q.col,q.twist,.1,q.angle);
    if(shot){
      ball(...shot.q,.389,.389,.389,gold,0,0,0,4);glow(...shot.q,.72,'ffa135',.42);
    }else if(!intro&&ammo>0&&!last){
      const v=velocity();
      for(let i=1;i<19;i++){
        const t=fly*i/19;
        ball(v[0]*t,origin[1]+v[1]*t-gravity*t*t/2,origin[2]+v[2]*t,.053,.053,.053,ivory,0,0,0,1);
      }
    }
    if(intro){
      ball(3,3.83,7.5,.71,.71,.71,'f36c29',0,0,0,4);
      for(let j=0;j<6;j++)w.ring(3+j*.29,3.84-.077*j,7.5+j*.28,.68-j*.069,.68-j*.069,.68-j*.069,ivory,.79,.14,0,1);
    }
    w.finish();
    if(!intro&&!last){
      const q=w.project(aimX,aimY,1.46);
      p.ring(q.x,q.y,22,'#0d2c4fba',5);p.ring(q.x,q.y,22,'#ecfffb',2);
      p.dot(q.x,q.y,3.3,'#ffffff');
      for(let j=0;j<4;j++)p.at(q.x,q.y,j*pi/2,1,()=>p.line('#ffffff',3,0,-29,0,-15));
    }
    p.stats((level+1)+' / 3',won+' / '+layouts[level].length,ammo);
  }
  return {draw,update};
});
})();
