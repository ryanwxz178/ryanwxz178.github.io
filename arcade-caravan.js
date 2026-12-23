/* Walking Post. A steam-powered post office in a mountain meadow. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,mix,limit,ramp,turn,norm,minus,dot}=Arcade3D;
Arcade.add('caravan',p=>{
  const w=kit(p,{sky:'228fde',horizon:'ffedc9',sun:[.69,.65,.38],light:'ffdfb5',shade:'a399b3',range:126,radius:34,clouds:.44});
  const {tr,rnd,at,post,bar,box,pebble,stone,ball,bush,bevel,glow}=w;
  const iron='273445',rust='914124',brass='eea336',red='bd3426',lemon='ffdc69',ivory='fff2d6';
  const stops=[{x:-6,z:-32},{x:7,z:-71},{x:-3,z:-118}],rocks=[];
  const trail=z=>-6.7*sin(-z*.069)+.66*cos(z*.09);
  const height=(x,z)=>-z*.077+1.27*sin(-z*.092)+.66*sin(x*.31-z*.09)+.26*cos(.43*z+x*.13)-Math.max(0,Math.abs(x)-14)**1.52*.73;
  const body={x:0,z:0};
  const legs=[],cranks=[];
  const foot=(x,z)=>[x,height(x,z)+.19,z];
  let count=0,hold=0,dx=0,dz=0,yaw=0,pitch=0,bank=0,travel=0;
  let y=height(0,0)+2.72;
  for(const side of [-1,1])for(const end of [-1,1]){
    const point=foot(side*1.82,end*1.33);
    legs.push({side,end,point,start:point,goal:point,phase:1,clock:0});
  }
  function windmill(x,z,s){
    const h=height(x,z);
    at(x,h-.22,z,0,0,0,()=>{
      w.column(0,3.6,0,2.07,7.4,2.07,'fce4b1');
      w.cone(0,8.12,0,2.1,2.87,2.1,'486780');
      post(0,4.1,0,2.32,.26,'775637');
      for(let i=0;i<9;i++){
        const a=i*tau/9;
        box(sin(a)*1.72,4.91,cos(a)*1.72,.61,1.11,.17,'4b4d55',a);
      }
      box(0,1.14,2.02,1.08,2.22,.26,'88382a');
    },s);
    cranks.push([x,h+6.01*s,z+s*2.27,s]);
  }
  // The three gravel strips follow the same continuous field as the contact points.
  for(let band=0;band<7;band++){
    const z0=-166+band*28,mid=z0+14,bounds=[0,height(0,mid),mid,27];
    w.patch(48,34,(u,v)=>{
      const x=(u-.5)*42,z=z0+28*v;
      return [x,height(x,z),z];
    },band%2?'95b646':'9db946',6,bounds);
    for(const [offset,span,base,col] of [[0,4.58,.07,'c99b5b'],[-1,1.18,.106,'ebc37e'],[1,1.18,.106,'ebc37e']]){
      w.patch(6,52,(u,v)=>{
        const z=z0+28*v,x=trail(z)+offset+span*(u-.5)+.11*sin(z*1.33+u);
        return [x,height(x,z)+base,z];
      },col,7,bounds);
    }
    w.fixed(()=>{
      for(const s of [-1,1]){
        for(let i=0;i<35;i++){
          const x=s*(10.8+rnd()*5.4),z=z0+rnd()*28,h=height(x,z);
          if(stops.some(b=>Math.hypot(x-b.x,z-b.z)<8))continue;
          if(i%3===0)w.tree(x,h-.15,z,2.45+rnd()*4.49,i%2?'286856':'399178');
          else bush(x,h,z,.55+rnd(),.5+rnd(),.56+rnd(),'729935',rnd(),0,0,3);
        }
        for(let i=0;i<8;i++){
          const x=s*(27+11*rnd()),z=z0+28*rnd(),h=height(0,z);
          stone(x,h-8,z,10+rnd()*9,10+rnd()*18,rnd()*8+7,'708197',rnd());
          w.tree(x*.71,h-5,z,5+rnd()*9,'315d53');
        }
        for(let j=0;j<4;j++){
          const x=s*(6.9+rnd()*3.5),z=z0+rnd()*28,r=.89+rnd()*.91;
          if(Math.abs(x-trail(z))<4.8||stops.some(b=>Math.hypot(x-b.x,z-b.z)<7)||z>0)continue;
          rocks.push({x,z,r});
          stone(x,height(x,z)+.09,z,r*1.2,r,r*1.12,'827264',.23,.14,0,7);
          stone(x+r*.7,height(x,z),z+r*.2,r*.72,r*.59,r*.66,'9b896f',.36,0,0,7);
        }
      }
      for(let j=0;j<235;j++){
        const x=rnd()*27-13.5,z=z0+28*rnd(),h=height(x,z);
        if(Math.abs(x-trail(z))<2.48)continue;
        w.grass(x,h,z,1.1+rnd()*.87,'80a534');
        if(j%2){
          const col=['ffbf23','fff7d5','ea624a','ffffff'][j%5%4];
          stone(x,h+.32,z,.115,.095,.114,col,rnd(),0,.3,3);
        }
      }
      for(let j=0;j<4;j++){
        const z=z0+7*j,x=trail(z)+3.63,h=height(x,z);
        if(stops.some(s=>Math.abs(s.z-z)<5))continue;
        box(x,h+.62,z,.12,1.46,.12,'784727');
        box(x,h+1.33,z,.4,.28,.08,'ffc74f',-.25);
        w.mesh('spire',x+.26,h+1.33,z,.179,.29,.179,'de4e27',0,0,pi*.5);
      }
    },bounds);
  }
  w.fixed(()=>{
    windmill(-10,-16,1.11);windmill(10,-49,.85);windmill(-10,-93,1.1);windmill(11,-122,1.05);
    for(const s of [-1,1]){
      for(let j=0;j<12;j++){
        const x=s*(44+rnd()*25),z=12-15*j,h=height(0,z)+5;
        const r=rnd()*16+18;
        w.spruce(x,h,z,r,r*1.6,r,'7d95b6',j*.7);
        w.spruce(x,h+r*.52,z,r*.37,r*.62,r*.37,'fff4de',j*.7);
        w.cloud(x*.56,h+14+rnd()*10,z,4+rnd()*12);
      }
    }
    for(const [i,q] of stops.entries()){
      const u=q.x>0?1:-1,X=q.x+u*5,Z=q.z,Y=height(X,Z);
      w.cottage(X,Y,Z,-u*.33,1.9,['d6522a','327983','932943'][i]);
      post(X-u*2.23,Y+1.27,Z+1.58,.135,3,'6f4e3e');
      box(X-u*2.23,Y+2.72,Z+1.58,1.28,.92,.128,red);
      box(X-u*2.23,Y+2.72,Z+1.65,.82,.51,.05,ivory);
      for(const f of [-1,1])box(X-u*2.23+f*.2,Y+2.8,Z+1.68,.49,.059,.034,red,0,0,f*.54);
      for(let j=0;j<29;j++){
        const a=j*tau/29,x=q.x+sin(a)*3.15,z=q.z+cos(a)*3.15;
        ball(x,height(x,z)+.21,z,.13,.13,.13,'fff1c3',0,0,0,1);
      }
    }
    w.balloon(11,9,-23,2.08,'e66d33');
    w.balloon(-16,19,-88,3.5,'2898a6');
  });
  function cabin(){
    bevel(0,0,0,3.73,.39,3.12,iron);
    bevel(0,.23,0,3.92,.18,3.3,brass);
    w.cottage(0,.34,0,0,1.39,red,'ffe4a8');
    for(const f of [-1,1]){
      box(0,1.82,f*1.36,3.68,.138,.16,rust);
      box(f*1.65,.56,0,.19,.94,2.29,rust);
      box(f*1.76,1.12,0,.16,.08,2.43,lemon);
      for(const j of [-1,1]){
        box(f*1.51,1.28,j*1.12,.17,2.06,.17,'783b28');
        box(f*.99,.98,j*1.237,.95,.31,.32,rust);
        for(let k=-1;k<=1;k++){
          pebble(f*.99+.29*k,1.18,1.24*j,.19,.14,.19,'507d33');
          pebble(f*.99+.29*k,1.31,1.25*j,.099,.099,.095,k===0?lemon:'ff5833');
        }
      }
      w.wheel(1.83*f,.74,0,.51,.28,.51,iron,0,0,pi*.5,4);
      w.ring(2.01*f,.74,0,.38,.38,.38,brass,pi*.5,0,0,4);
      bar([1.74*f,.73,.37],[1.74*f,2.16,.37],.14,brass,4);
    }
    w.wheel(0,2.33,1.31,.45,.31,.45,brass,0,pi*.5,0,4);
    w.wheel(0,2.33,1.49,.367,.085,.367,'fff6bf',0,pi*.5);
    box(0,2.44,1.55,.055,.273,.06,iron);
    box(.105,2.34,1.55,.24,.054,.06,iron,0,0,-.49);
    post(-.81,3.09,.37,.18,1.31,iron);
    post(-.81,3.74,.37,.255,.19,brass,4);
    post(-.81,3.44,.37,.219,.11,brass,4);
    for(const i of [-1,1])w.lamp(1.65*i,.08,1.57,.88,'ff9923');
    box(0,.57,1.55,1.03,.51,.26,'b92e25');
    box(0,.59,1.71,.62,.076,.08,iron);
    post(0,3.52,0,.044,1.2,brass);
    for(let j=0;j<6;j++)box(.048+j*.137,3.9+.061*sin(p.time*4-j*.7),0,.138,.36,.076,red);
  }

  function pose(fn){at(body.x,y,body.z,yaw,pitch,bank,fn);}
  function stance(leg,t){
    const {side,end}=leg;
    const x=side*1.94,z=end*1.35;
    return foot(body.x+x*cos(yaw)+z*sin(yaw)+dx*t,body.z+z*cos(yaw)-x*sin(yaw)+dz*t);
  }
  // A diagonal pair moves at a time. During stance the foot is stationary in world space.
  function step(leg,dt){
    const {side,end}=leg;
    const idle=stance(leg,0),error=Math.hypot(leg.point[0]-idle[0],leg.point[2]-idle[2]);
    const beat=(travel+(side===end?.5:0))%1;
    leg.clock+=dt;
    if(leg.phase===1&&((beat<.4&&error>.35)||error>1.42||leg.clock>.43&&error>.58)){
      leg.start=leg.point;
      leg.goal=stance(leg,.275);
      leg.phase=0;leg.clock=0;
    }
    if(leg.phase<1){
      leg.phase=Math.min(1,leg.phase+dt/.277);
      const t=leg.phase,s=t*t*(3-2*t);
      leg.point=leg.start.map((v,i)=>mix(v,leg.goal[i],s));
      leg.point[1]+=sin(pi*t)*.68;
      if(t===1&&end===1)p.tone(74,.077,'triangle');
    }
  }
  function limb(leg){
    const {side,end,point:ankle}=leg;
    let hip;
    pose(()=>{hip=w.location(side*1.4,-.06,end*.99);});
    const axis=minus(ankle,hip),d=Math.max(.001,Math.hypot(...axis)),line=norm(axis);
    const pole=[side,.12,end*.28],parallel=dot(line,pole);
    const outward=norm(pole.map((v,i)=>v-line[i]*parallel));
    const upper=1.92,lower=2.03;
    const reach=(upper*upper-lower*lower+d*d)/(2*d),bend=Math.sqrt(Math.max(0,upper*upper-reach*reach));
    const knee=hip.map((a,i)=>a+line[i]*reach+outward[i]*bend);
    const piston=knee.map((v,i)=>mix(v,ankle[i],.52));
    bar(hip,knee,.27,rust,4,'column');
    bar(knee,ankle,.132,iron,4);bar(ankle,piston,.237,brass,4,'post');
    bar(hip,piston,.073,'d3e1d5',4);
    for(const loc of [hip,knee]){
      pebble(...loc,.333,.333,.333,iron);
      w.wheel(loc[0]+side*.212,loc[1],loc[2],.255,.23,.255,brass,0,0,pi*.5,4);
      w.wheel(loc[0]+side*.333,loc[1],loc[2],.131,.06,.131,iron,0,0,pi*.5);
    }
    bevel(...ankle,.76,.33,1.05,iron,yaw);
    bevel(ankle[0],ankle[1]+.123,ankle[2],.788,.137,1.01,rust,yaw);
    pebble(ankle[0],ankle[1]+.23,ankle[2],.235,.29,.239,'bcc0a4');
  }
  function draw(){
    const intro=p.time===0,t=p.time,{x,z}=body;
    w.options.cutaway=intro?0:3.75;
    w.begin(intro?[7.94,5.31,9.63]:[x*.98,y+4.92,z+12.47],
      intro?[-1.34,3.36,-.16]:[x,y+.34,z-5.1],intro?47:54,0,[x,y+.67,z]);
    pose(()=>{
      cabin();
      for(let i=0;i<8;i++){
        const age=(t*.56+i/8)%1,r=(.131+age*.38)*ramp((1-age)*3.35);
        bush(-.81+age*age*2.32,3.93+age*2.34,.37+age*.61,r,r*.93,r,'ffe2bf',age,0,0,2.5);
      }
    });
    legs.forEach(limb);
    for(const [x,y,z,s] of cranks)at(x,y,z,0,0,t*.79,()=>{
      for(let j=0;j<4;j++)at(0,0,0,0,0,j*pi/2,()=>{
        box(0,2.3,0,.14,4.8,.17,rust);box(.46,3.13,0,.84,3.43,.13,ivory);
        for(let i=0;i<5;i++)box(.49,1.73+i*.68,.067,.97,.063,.048,rust);
      });
      ball(0,0,.05,.39,.39,.44,red);
    },s);
    const target=stops[count];
    if(target) {
      const q=target;
      for(let j=0;j<17;j++){
        const a=j*tau/17+t*.9,u=q.x+sin(a)*3.07,v=q.z+cos(a)*3.07;
        const h=height(u,v)+.43;
        glow(u,h,v,.51,'ffe049',.59);
        ball(u,h,v,.11,.11,.11,lemon,0,0,0,1);
      }
      if(!intro)w.marker(q.x,height(q.x,q.z)+2.16,q.z,Math.ceil(distance())+' m', '#ffcc47',true);
    }
    w.finish();
    if(target&&distance()<3.22&&!intro){
      p.box(305,34,350,67,'#212436ce',14);
      p.text(Math.hypot(dx,dz)>.52?tr('松开方向键停车','Release arrows to stop'):tr('按住投递 / 空格','Hold Deliver / Space'),480,58,22);
      w.gauge(336,78,288,hold/.71,'#ffd654');
    }
    p.stats(count+' / 3',target?Math.ceil(distance())+' m':'—',p.hard&&!p.free?w.clock(85-p.time):w.clock(p.time));
  }
  function distance(){
    const goal=stops[count];
    return goal?Math.hypot(body.x-goal.x,body.z-goal.z):0;
  }
  function update(dt){
    w.update(dt);
    const [x,z]=w.directions(p.target,0,57);
    dx=mix(dx,x*4.58,dt*7.4);dz=mix(dz,z*5.1,dt*7.4);
    body.x=limit(body.x+dx*dt,-10.8,10.8);
    body.z=limit(body.z+dz*dt,-134,6);
    for(const b of rocks)w.avoid(body,b.x,b.z,b.r+1.36);
    for(const [x,,z] of cranks)w.avoid(body,x,z,3.89);
    for(const q of stops)w.avoid(body,q.x+Math.sign(q.x)*5,q.z,3.5);
    const speed=Math.hypot(dx,dz),s=ramp(speed*.21);
    p.drive=s;
    travel+=dt*(1.07+.52*s);
    yaw=turn(yaw,-dx*.114,dt*5);
    pitch=mix(pitch,Math.atan((height(body.x,body.z-1.3)-height(body.x,body.z+1.3))/2.6)*.47,dt*7);
    bank=mix(bank,Math.atan((height(body.x+1,body.z)-height(body.x-1,body.z))/2)*.48+sin(travel*tau)*s*.035,dt*7);
    y=mix(y,height(body.x,body.z)+2.73+s*cos(travel*tau*2)*.131,dt*12);
    legs.forEach(q=>step(q,dt));
    if(p.free)return;
    if(distance()<3.22&&speed<.52&&p.key('X')){
      hold+=dt;
      if(hold>=.71){
        count++;hold=0;w.spark(body.x,y+3,body.z,lemon,31,4.29);
        p.tone(713,.32);
        if(count===3)p.done(true,tr('三封信都送到了 · ','Three deliveries · ')+w.clock(p.time));
        else p.say(tr('投递成功','Letter delivered')+' · '+count+' / 3');
      }
    }else hold=0;
    if(p.hard&&p.time>=85)p.done(false,tr('已送达 ','Delivered ')+count+' / 3');
  }
  return {draw,update};
});
})();
