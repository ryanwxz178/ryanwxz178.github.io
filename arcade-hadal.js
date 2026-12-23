/* Lumen Trench. Bearing and depth are independent, even when coasting. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,turn,ramp,tint}=Arcade3D;
Arcade.add('hadal',p=>{
  const w=kit(p,{sky:'14cbe9',horizon:'041945',light:'e5fefa',shade:'819ac9',sun:[.34,.82,-.43],
    radius:33,range:43,underwater:true,glow:.12,clouds:0,cutaway:1.48});
  const {at,bar,box,bevel,ball,bush,pebble,stone,post,halo,ring,glow,rnd,tr}=w;
  const yellow='ffb01b',ivory='fff0c9',navy='142747',aqua='61fff4',blue='179ce5',gold='ffdb45';
  const stations=[[0,7,-4],[19,12,-17],[5,5,-31],[-21,10,-19],[-19,4.4,9],[0,7,29]];
  const fleet=[],jellies=[],shoals=[],plankton=[],reef=[],vents=[];
  let x=0,y=7,z=18,yaw=0,pitch=0,bank=0,speed=0,depthRate=0,index=0,flash=0,prop=0;
  const bed=(x,z)=>.49*cos(.31*x+.19*z)+.63*sin(z*.23-x*.12)+.29*cos(z*.41-.53*x);
  const distance=([a,b,c])=>Math.hypot(a-x,b-y,c-z);
  function fan(a,b,c,s,color){
    at(a,b,c,rnd()*tau,0,0,()=>{
      for(let i=-2;i<=2;i++){
        const h=1.3-.17*Math.abs(i)+rnd()*.27;
        const base=[i*.14,.39,i*.081],top=[i*.37,h,i*.147];
        bar([0,0,0],base,.09,color);bar(base,top,.074,color);
        bar(top,[top[0],h+.31,top[2]],.07,color);
        pebble(top[0],h+.34,top[2],.082,.103,.082,'ffd8ed',0,0,0,1);
        if(i!==0)bar([i*.32,h-.22,i*.14],[i*.48,h-.03,i*.16],.052,color);
      }
    },s);
  }
  w.patch(93,98,(u,v)=>{
    const a=(u-.5)*115,c=(v-.5)*120;
    return [a,bed(a,c),c];
  },'3d7f93',6);
  function reefRock(a,c,r,h){
    const b=bed(a,c);
    if(r>2.1)reef.push({x:a,z:c,r:r*.83,h:h+b});
    stone(a,b-.2,c,r,h,r,'184369',.32,.11,.15,7);
    bush(a-.14*r,b+.49*h,c+.25*r,.74*r,h*.42,.73*r,'205477',.35,0,.19,7);
    for(let i=0;i<8;i++){
      const angle=i*.785,d=(.38+rnd()*.89)*r;
      const u=a+d*cos(angle),v=c+d*sin(angle),f=Math.max(0,1-d/r);
      const top=bed(u,v)+f*h*.87-.26;
      if(i%3===0)fan(u,top,v,.68+rnd()*.83,i===0?'ff5f8d':i===3?'da71ff':'ff7450');
      else if(i%3===1)for(let j=0;j<3;j++){
        const l=.47+rnd()*.76;
        post(u+j*.23,top+l*.5,v+j*.09,.18,l,'9744d6',0,'column');
        post(u+j*.23,top+l,v+j*.09,.134,.044,'f886ff',1,'column');
      }
      else for(let j=-2;j<3;j++){
        w.spruce(u+j*.11,top+.49,v,.17,1.12+rnd(),.095,j%2?'0ca185':'42e1b9',j,.2,-j*.33,3);
      }
    }
    vents.push([a,b+h*.82,c]);
  }
  w.fixed(()=>{
    for(let i=0;i<38;i++){
      const t=i*tau/38,u=cos(t)*39,v=sin(t)*45;
      stone(u,-2,v,6,8+rnd()*16,7,i%2?'09395a':'123665',t,.22,.13,7);
    }
    for(const [a,c,r,h] of [[-8,7,4.2,6.3],[8,3,4.6,6.2],[13,-27,3.4,7],[-12,-26,3.5,10],
      [-10,-5,3.7,8.6],[5,-16,3.6,8.1],[-6,24,3.1,5.4],[14,18,3.7,9.6],[-28,-4,4.6,10]])reefRock(a,c,r,h);
    for(let i=0;i<72;i++){
      const a=(rnd()-.5)*69,c=rnd()*74-40;
      if(stations.some(q=>Math.hypot(a-q[0],c-q[2])<3))continue;
      reefRock(a,c,.7+rnd()*1.2,.6+rnd()*1.45);
    }
    for(let i=0;i<360;i++){
      const a=(rnd()-.5)*82,c=(rnd()-.5)*82,r=.13+rnd()*.62;
      stone(a,bed(a,c)-.04,c,r,.52*r,r*.79,i%2?'24527a':'499899',r*13);
    }
    // Immobile pod with four braced legs and a hatch.
    at(...stations[5],0,0,0,()=>{
      ball(0,0,0,2.3,2.4,2.3,blue,0,0,0,4);
      post(0,0,0,2.46,.71,ivory);
      post(0,2.09,0,1.26,.61,navy);
      post(0,2.46,0,1.11,.15,aqua,1);
      ring(0,-.04,-2.33,1.21,1.21,1.21,ivory);
      ball(0,0,-2.29,1.14,1.14,.46,'10407b',0,0,0,4);
      for(const i of [-1,1])for(const j of [-1,1])bar([i*1.5,-.37,j*1.5],[i*2.64,-8,j*2.64],.19,'336690');
    });
  });
  for(let i=0;i<17;i++)jellies.push([rnd()*50-25,rnd()*11+3,rnd()*55-30,rnd()*.7+.59]);
  jellies.unshift([-4.3,8,10.5,1.27],[5.3,6.8,10.4,1.05],[-2.9,5.2,8,.66],
    [-6,8.4,14.26,1.31],[-3.88,6.5,14.5,.72],[-7.5,9.12,24.3,1.16]);
  for(let i=0;i<15;i++)shoals.push([rnd()*52-26,rnd()*10+3,rnd()*61-34]);
  shoals.unshift([0,9.51,6.94]);
  for(let i=0;i<530;i++)plankton.push([rnd()*36,rnd()*22,rnd()*36,rnd()*.023+.012]);
  function submarine(){
    at(x,y+.052*sin(p.time*3),z,yaw,pitch,bank,()=>{
      ball(0,0,0,.82,.76,1.37,yellow,0,0,0,4);
      ball(0,0,-.665,.77,.668,.71,navy);
      ball(0,.011,-.91,.712,.632,.765,'136095',0,0,0,4);
      ring(0,.016,-.936,.727,.651,.69,ivory);
      ball(.37,.345,-1.396,.069,.041,.142,'ade5ff',.93,.57,0,1);
      w.wheel(0,0,.44,.802,.246,.753,ivory,0,pi*.5);
      ball(0,.054,1.47,.42,.42,.205,'345075');
      w.wheel(0,0,1.16,.495,.336,.495,navy,0,pi*.5);
      bevel(0,.77,0,.73,.53,.84,yellow);
      bevel(0,.98,0,.72,.12,.77,ivory);
      post(0,1.2,.054,.087,.49,navy);w.wheel(0,1.407,-.028,.127,.344,.127,gold,0,pi*.5);
      w.wheel(0,1.407,-.197,.099,.04,.1,aqua,0,pi*.5,0,1);
      for(const i of [-1,1]){
        bevel(i*.746,0,.75,1.29,.083,.498,yellow,i*.25,0,.16*i);
        ball(i*.88,-.197,.34,.213,.242,.814,'e97714');
        w.wheel(i*.88,-.19,1,.237,.31,.239,navy,0,pi*.5);
        ring(i*.88,-.19,1.166,.214,.214,.214,aqua,0,0,0,1);
        glow(i*.88,-.19,1.23,.57+speed*.091,aqua,.68);
        w.wheel(i*.766,0,-.26,.255,.104,.255,ivory,0,0,pi*.5);
        ball(i*.824,0,-.26,.067,.19,.19,'184870',0,0,0,4);
        bevel(i*.5,-.791,-.019,.142,.139,1.82,navy);
        for(const j of [-1,1])bar([i*.53,-.761,j*.52],[i*.518,-.312,j*.52],.057,ivory);
        ball(i*.417,-.387,-1.05,.176,.146,.159,'ffed8c',0,0,0,1);
        glow(i*.417,-.387,-1.24,1.354,'fff5bd',.71);
      }
      ring(0,0,1.53,.535,.535,.535,'d9e6ee');
      for(let i=0;i<3;i++){
        const a=prop+i*tau/3;
        ball(-.24*sin(a),.24*cos(a),1.694,.103,.265,.054,i?'ff9423':'ffc944',0,.23,a);
      }
      ball(0,0,1.75,.115,.115,.123,ivory);
    });
  }

  function life(t){
    for(let i=0;i<jellies.length;i++){
      const [a,b,c,s]=jellies[i],f=t*2.7+i;
      if(Math.hypot(a-x,c-z)>31)continue;
      const color=['ff71d9','48d4ff','ba8cff'][i%3],h=b+.48*sin(t*.7+i)+.14*sin(f);
      at(a+.58*sin(t*.39+i),h,c,0,.13*cos(f*.46),.15*sin(t+i),()=>{
        const r=.75+.078*sin(f);
        ball(0,.24,0,r,.48+.077*cos(f),r,color,0,0,0,9);
        ring(0,.051,0,r*.915,r*.915,r*.915,'fff8f1',0,pi*.5,0,1);
        for(let j=0;j<7;j++){
          const u=j*tau/7;
          let pt=[cos(u)*.49,0,sin(u)*.49];
          for(let k=1;k<=4;k++){
            const q=[cos(u)*(.49+.14*sin(f-k))-.069*k*sin(f*.61-k),-.32*k*(j%2?1:1.4),sin(u)*(.47+.16*cos(f-k))];
            bar(pt,q,.049-k*.005,k%2?color:'ffe3ff',1);
            pt=q;
          }
        }
        glow(0,.05,.05,2.12*s,color,.58);
      },s);
    }
    for(let g=0;g<shoals.length;g++){
      const [a,b,c]=shoals[g],angle=t*.41+g*1.1;
      if(Math.hypot(a-x,c-z)>34)continue;
      for(let j=0;j<12;j++){
        const u=angle-j*.087,r=4.27+1.43*sin(j*13+g);
        const pos=[a+r*sin(u),b+.67*sin(j*1.7+t)+j*.056,c+r*cos(u)];
        if(distance(pos)<2.14)continue;
        at(...pos,u-pi*.5,0,.16*sin(t*4+g),()=>{
          const hue=['ffc844','3bd3cc','ff7143','a0a6ff'][g%4];
          pebble(0,0,0,.09,.16,.35,hue);
          pebble(0,0,.063,.098,.165,.066,'ffece3');
          stone(.09*sin(j+t*13),0,.39,.08,.148,.143,hue);
          for(const i of [-1,1])stone(.072*i,.049,-.183,.033,.035,.033,navy);
        });
      }
    }
    for(let j=0;j<plankton.length;j++){
      const [a,b,c,s]=plankton[j];
      const u=x+(a-x+126)%36-18,v=(b+t*.31)%22,h=z+(c-z+126)%36-18;
      stone(u,v,h,s,s,s,j%4?'78c4db':'efffff',0,0,0,1);
      if(j%7===0)glow(u,v,h,s*10,aqua,.35);
    }
    for(const [a,b,c] of vents)if(Math.hypot(a-x,c-z)<19){
      for(let j=0;j<6;j++){
        const f=(j*1.245+t)%7.7,r=.035+.042*mix(.5,1,sin(a+j*12));
        pebble(a+.18*cos(j*24+f),b+f,c+.3*sin(j+f),r,r,r,aqua,0,0,0,4);
      }
    }
    for(const part of fleet){
      const r=part.t*.072;
      pebble(part.x,part.y,part.z,r,r,r,'bcfffc',0,0,0,4);
    }
  }
  function beacon(q,i){
    const [a,b,c]=q;
    if(distance(q)>45)return;
    const col=i===5?aqua:index===i?gold:index>i?'4bffd0':'26a0b4';
    if(i<5){
      post(a,b*.5-.71,c,.099,b+.77,'5379a5');
      post(a,b-.61,c,.58,.37,navy);
      post(a,b-.47,c,.612,.094,col,1);
      for(let j=0;j<3;j++){
        const u=tau*j/3+p.time*.42;
        bar([a,b-.74,c],[a+.84*sin(u),b+.5,c+.84*cos(u)],.08,'ebae32');
      }
      ball(a,b,c,.43,.53,.43,col,0,0,0,1);
      glow(a,b,c,2.9,col,.72);
    }
    if(i===index&&!p.free){
      const r=2.19+.14*sin(p.time*4);
      halo(a,b,c,r,r,r,col,yaw,.14,0,1);
      w.circle(a,b-1.12,c,1.5,col);
      glow(a,b,c,4.2,col,.39);
    }
  }
  function guidance(){
    const q=stations[index],dy=q[1]-y;
    const heading=Math.atan2(x-q[0],z-q[2]);
    const offset=turn(yaw,heading,1)-yaw;
    const col=index===5?'#61fff4':'#ffdb45',meters=Math.ceil(distance(q));
    w.marker(q[0],q[1]+1.34,q[2],index===5?tr('返回','Return')+' · '+meters+' m':meters+' m',col);
    // The exact bearing is still visible when the beacon is behind the sub.
    p.box(350,16,260,42,'#04192ec4',21);
    p.line('#64a7ba',2,375,36,585,36);
    for(let i=-3;i<=3;i++)p.line('#ddf7fd',2,480+i*35,33,480+i*35,40);
    p.dot(480-offset*104/pi,36,7,col);
    p.ring(480,36,10,'#ffffff',2);
    p.box(19,323,58,164,'#04192ec4',28);
    p.line('#97ceec',2,48,344,48,438);
    p.dot(48,438-(q[1]-2)*7.2,8,col);
    p.ring(48,438-(y-2)*7.2,10,'#ffffff',2.5);
    p.text(Math.abs(dy)<.9?'OK':dy>0?tr('上浮','UP'):tr('下潜','DN'),48,461,18,'#fff');
    if(p.hard)p.text(w.clock(90-p.time),900,37,25,'#fff');
  }
  function draw(){
    const intro=p.time===0;
    const eye=intro?[5.33,8.12,14.34]:[x+sin(yaw)*6.96,y+2.07-depthRate*.29,z+cos(yaw)*6.96];
    const look=intro?[-.9,7.12,17.6]:[x-sin(yaw)*4,y+.74+depthRate*.18,z-cos(yaw)*4];
    w.begin(eye,look,intro?47:57+speed*.32,bank*.11,[x,y,z]);
    life(p.time);stations.forEach(beacon);
    submarine();
    if(flash>0){
      const [a,b,c]=stations[index-1],r=1+(1-flash)*6;
      halo(a,b,c,r,r,r,aqua,yaw,0,0,1);
    }
    w.finish();
    if(!intro&&!p.free)guidance();
    p.stats(index+' / 5',Math.round(19-y)+' m',p.free?'–':Math.ceil(distance(stations[index]))+' m');
  }
  function update(dt){
    w.update(dt);
    const steering=p.target?limit((p.target.x-480)/220,-1,1):p.axis('L','R');
    const dv=p.target?limit((270-p.target.y)/134,-1,1):p.axis('D','U');
    const thrust=p.key('X')||p.target;
    yaw-=steering*dt*1.81;
    speed=mix(speed,thrust?6.4:0,dt*(thrust?2.2:5.6));
    p.drive=speed/6.4;
    const beacon=stations[index];
    if(!p.free&&!steering&&thrust){
      const a=Math.atan2(x-beacon[0],z-beacon[2]);
      if(Math.abs(turn(yaw,a,1)-yaw)<.23)yaw=turn(yaw,a,dt*3.6);
    }
    depthRate=mix(depthRate,dv*4.36,dt*7.5);
    pitch=mix(pitch,depthRate*.079,dt*4);
    bank=mix(bank,-steering*.26,dt*5);
    prop+=dt*(3.8+speed*4.16);
    x=limit(x-dt*speed*sin(yaw),-32,32);
    z=limit(z-dt*speed*cos(yaw),-38,32);
    y=limit(y+dt*depthRate,Math.max(2.55,bed(x,z)+2.23),15);
    for(const q of reef){
      if(y>q.h+1.2)continue;
      const d=Math.max(.001,Math.hypot(x-q.x,z-q.z)),r=q.r*Math.sqrt(ramp(1-((y-1)/(q.h+1.2))**2))+.87;
      if(d<r){x+=(x-q.x)*(r/d-1);z+=(z-q.z)*(r/d-1);}
    }
    if(speed>2&&w.fx()<.51)fleet.push({x:x+1.8*sin(yaw)+(w.fx()-.5)*1.84*cos(yaw),y:y-.15,z:z+1.8*cos(yaw),t:1});
    for(const q of fleet){q.t-=dt;q.y+=dt*.82;}
    while(fleet[0]?.t<0)fleet.shift();
    flash=Math.max(0,flash-dt);
    if(p.free)return;
    if(distance(beacon)<(index===5?3.97:2.69)){
      if(index===5){p.done(true,tr('信标全亮 · ','All beacons lit · ')+w.clock(p.time));return;}
      w.spark(...beacon,'ffe889',29,2.35,1.9);
      p.tone(550+index*77,.27);flash=1;
      index++;
      if(index===5)p.say(tr('扫描完成，返回蓝色潜水舱','Scans complete. Return to the blue diving bell.'));
    }
    if(p.hard&&p.time>=90)p.done(false,tr('已扫描 ','Scanned ')+index+' / 5');
  }
  return {draw,update};
});
})();

