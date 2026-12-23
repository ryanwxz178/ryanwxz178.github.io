/* A sail sets a speed, the gun crews lead moving targets, and reefs block both sides. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,turn,ramp,tone,tint}=Arcade3D;
const {hypot,abs}=Math;
Arcade.add('corsair',p=>{
  const w=kit(p,{sky:'237cb9',horizon:'ffe3b0',sun:[-.61,.49,-.55],shade:'9592a3',
    light:'ffe0a0',range:126,radius:28,water:0,swell:1.13,reflect:true,grade:[.33,.5,1.08,.19]});
  const {at,box,bar,bush,post,pebble,ball,rnd,tr,mesh,glow,stone}=w;
  const reefs=[[-23,-19,7],[22,-28,6],[-38,9,6],[34,10,7],[4,-47,5],[-14,35,7],[17,39,4],[-44,-39,7],[43,35,6]];
  const copper='fabe57',ivory='ffecba',dark='36263a',mahogany='794329',rope='bf9257';
  const count=p.hard?5:3,sea=[],balls=[],boxes=[],smoke=[],wake=[];
  const ship=(x,z,a,hero=false)=>({x,z,a,v:0,vx:0,vz:0,hp:hero?100:p.hard?9:7,hit:0,cd:0,hero});
  const me=ship(0,12,.04,true);
  let sail=.48,roll=0,boost=0,wind=1.3,sunk=0,lock,shake=0,face=0;
  function foe(i){
    const [x,z,a]=[[-8,-14,1.12],[29,-4,-1.63],[-32,24,.6],[8,-32,-2.2],[30,27,-.7]][i];
    sea.push({...ship(x,z,a),cd:2+i*.63,side:i%2?-1:1,mark:i});
  }
  foe(0);foe(1);if(p.hard)foe(2);
  const water=(x,z,t)=>(sin(x*.43+z*.32+t*2)*.12+cos(z*.74-x*.11+t*1.68)*.08+sin(z*1.4+t*3.2)*.04)*1.13;
  const cloth=(u,v)=>[(u-.5)*(1-v*.09),v-.5+.052*(2*u-1)**2,-.25*sin(v*pi)*(.52+.47*sin(u*pi))];
  w.shape('sail',16,8,cloth);
  w.shape('stripe',4,8,(u,v)=>cloth(.375+u*.25,v));
  w.shape('pennant',12,2,(u,v)=>[u*.19+.14*sin(u*8),v*(1-.59*u)-.46+.14*sin(u*4),u]);
  w.shape('keel',20,6,(u,v)=>{
    const a=u*tau,d=cos(a);
    return [sin(a)*(1+d*.24)*(.46+.56*v),.06+.88*v+.22*d*d,.22+(2.76+v*.73)*d];
  });
  function palm(x,y,z,s) {
    at(x,y,z,rnd()*tau,0,(rnd()-.5)*.42,()=>{
      for(let j=0;j<6;j++)w.column(.032*j,.27+.46*j,0,.16-j*.007,.49,.16-j*.007,'905730',0,0,-.07);
      for(let j=0;j<9;j++){
        const a=j*tau/9,h=rnd();
        w.bush(.2+cos(a)*.82,2.96+h*.48,-sin(a)*.82,1.22,.123,.35,j%2?'4d9841':'abc743',a,0,h*.6-.08,3);
        if(j%2)bush(.18+cos(a)*1.63,2.78+h*.66,-sin(a)*1.63,.64,.09,.26,'70b945',a,0,-.4,3);
      }
    },s);
  }
  function fort(x,y,z,a,s){
    at(x,y,z,a,0,0,()=>{
      w.drum(0,2,0,2.51,4,2.51,'d6ab74',0,0,0,7);
      post(0,4,0,2.35,.43,'995643');
      post(0,4.24,0,2.41,.23,'ffd89b');
      for(let i=0;i<12;i++){
        const a=i*tau/12;
        box(2.13*sin(a),4.59,2.13*cos(a),.72,.5,.53,'e4bc7e',a);
        box(2.27*sin(a),2.94,2.27*cos(a),.36,.71,.34,'472a30',a);
      }
      post(0,6.1,0,.07,4,'442830');
      mesh('pennant',0,7.5,0,1.2,1.25,2,'b23034',.81,0,0,11);
    },s);
  }
  w.fixed(()=>{
    for(let i=0;i<33;i++){
      const a=i*tau/33,d=75+rnd()*32;
      const x=d*cos(a),z=d*sin(a),h=2+13*rnd();
      stone(x,2,z,18,h,15,'56536d',a,0,.3,7);
      bush(x+2,1+h*.72,z,10,h*.39,12,'497775');
      if(i%4===1)w.cloud(x,h+9,z,12);
    }
    for(const [x,z,r] of reefs){
      bush(x,-1.7,z,r*1.24,2.71,r*1.27,'ffdb81',0,0,0,7);
      for(let j=0;j<14;j++){
        const a=rnd()*tau,h=.5+rnd()*3,t=r*(.3+rnd()*.58);
        const xx=x+t*cos(a),zz=z+t*sin(a);
        stone(xx,.16,zz,h*.77,h,h*.95,'805447',a,0,.27,7);
        if(j%3===1)palm(xx,1.1,zz,1+rnd());
        else bush(xx,h*.59,zz,1.4,.91,1.4,'52833a',a);
      }
      bush(x,1.42,z,r*.74,2,r*.76,'aa744c',.5,0,0,7);
      bush(x,3.05,z,r*.7,.84,r*.71,'93b74d');
      if(r>=6){
        fort(x,3.24,z,0,r*.16);
        for(let j=0;j<3;j++)w.cottage(x-3+j*2.3,2,z+3.46,j*.3,.85,'bd4733');
      }else palm(x,3.5,z,1.45);
      for(let i=0;i<50;i++){
        const a=rnd()*tau,d=r*1.24+rnd()*.87;
        pebble(x+sin(a)*d,.03,z+cos(a)*d,.34+rnd(),.071,.17,'c3ffff',a);
      }
    }
  });
  w.patch(158,158,(u,v)=>[(u-.5)*149,0,(v-.5)*149],'0a9398',2);
  function vessel(b) {
    const {x,z,a,hero}=b,t=p.time;
    const red=b.hit>0?'ff7741':hero?'1f5870':'922a32',canvas=hero?'fff1c2':'ce473b';
    const y=water(x,z,t)-.21;
    at(x,y,z,-a,.034*sin(2.23*t+x)+b.v*.003,.045*cos(t*1.63+z)+(hero?roll:0),()=>{
      mesh('keel',0,-.65,0,1.22,2,1,mahogany,0,0,0,8);
      for(let i=0;i<15;i++){
        const u=i/14*1.92-.96,r=Math.sqrt(1-u*u)*(1+.24*u),h=u*u*.41;
        box(0,h+1.22,u*3.38+.21,r*2.34,.23,.51,i%2?'d29756':'e7ab6c',0,0,0,8);
        for(const s of [-1,1]){
          const xx=s*r*1.18,zz=u*3.38+.2;
          box(xx,.9+h,zz,.14,.48,.55,red,-s*u*.27);
          box(xx,1.41+h,zz,.11,.12,.55,copper,-s*u*.27);
          box(xx,.61+h,zz,.14,.083,.53,copper);
          if(i%2===0)post(xx,1.23+h,zz,.055,.48,dark,0,'pole');
        }
      }
      for(const s of [-1,1])for(const z of [-1.29,-.39,.52,1.41]){
        w.pole(s*1.19,1.11,z,.135,.75,.135,dark,0,0,pi/2);
        w.pole(s*1.52,1.11,z,.14,.094,.14,copper,0,0,pi/2);
      }
      bar([0,1.2,-2.24],[0,2.63,-4.9],.081,mahogany);
      w.bevel(0,.81,2.91,1.59,1.13,1.04,mahogany);
      box(0,1.81,2.42,1.96,1.02,1.62,red);
      for(let k=-2;k<=2;k++){
        box(k*.35,1.91,3.251,.265,.36,.055,'ffd878',0,0,0,1);
        box(k*.35,2.39,3.21,.33,.15,.17,copper);
      }
      box(0,2.29,2.48,2.21,.19,1.79,mahogany);
      for(const s of [-1,1]){
        w.lamp(s*.93,2.67,3.22,.61);
        glow(s*.93,2.67,3.22,.59,'ff9624',.72);
        for(const to of [-2.15,.45,2.54])bar([s,1.43,to],[0,6.83,.83],.022,rope);
      }
      for(const [base,H,r] of [[-1.5,6.47,3.01],[.84,7.68,3.94]]){
        post(0,H*.53,base,.085,H*.94,'663427',0,'column');
        post(0,H-.55,base,.358,.34,mahogany,0,'drum');
        post(0,H-.43,base,.39,.061,copper);
        const yaw=.22*sin(a-wind)+.23;
        for(let i=0;i<2;i++){
          const width=r*(1-i*.22),length=(H-2.96)*.49,top=H-.83-i*(length+.12);
          at(0,top,base,yaw,0,0,()=>{
            bar([-width*.55,0,0],[width*.55,0,0],.066,mahogany);
            mesh('sail',0,-length*.54,-.02,width,length,length,canvas,0,0,0,11);
            if(hero){
              mesh('stripe',0,-length*.54,.019,width,length,length,red,0,0,0,11);
              for(const s of [-1,1])box(s*width*.484,-length*.52,-.12,.04,length,.04,rope);
            }
            for(const s of [-1,1])bar([s*width*.52,0,0],[0,.61,0],.019,rope);
          });
        }
        mesh('pennant',0,H-.23,base,1.1,.64,1.46,hero?'e74528':'2a2036',.76+.26*sin(t*2+a),0,0,11);
        ball(0,H+.09,base,.128,.128,.128,copper);
      }
      bar([0,6.46,-1.52],[0,2.55,-4.91],.026,rope);
      bar([0,6.44,-1.54],[0,7.6,.81],.023,rope);
      if(b.hp<=(hero?33:2)){
        for(let i=0;i<6;i++){
          const h=(i*.41+t*1.7)%2.6;
          bush(.4+h*.31,2.3+h,2+h*.48,.25+h*.11,.33,.41,i===0?'fd6f23':'554752',h);
        }
      }
    },hero?1:.83);
  }
  const dist=(a,b)=>hypot(b.x-a.x,b.z-a.z);
  function sight(a,b) {
    const dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz;
    return !reefs.some(([x,z,r])=>{
      const f=ramp(((x-a.x)*dx+(z-a.z)*dz)/(d||1));
      return hypot(a.x+dx*f-x,a.z+dz*f-z)<r+.4;
    });
  }
  function volley(b,to){
    const hero=b.hero,d=dist(b,to),angle=Math.atan2(to.x-b.x,b.z-to.z);
    const side=abs(sin(angle-b.a))>.65,n=hero?(side?4:2):1;
    const span=d/(hero?32:p.hard?23:17)+.13;
    b.cd=hero?1.96:p.hard?3.37:4.2;
    for(let i=0;i<n;i++){
      const offset=(i-(n-1)/2)*.67;
      const x=b.x+cos(angle)*offset,z=b.z+sin(angle)*offset;
      const X=to.x+to.vx*span*(hero?.96:.51)+offset*.74,Z=to.z+to.vz*span*(hero?.96:.51);
      balls.push({x,z,X,Z,hero,span,age:-i*.039});
      smoke.push({x:x+sin(angle)*1.35,z:z-cos(angle)*1.35,y:1.54,t:.69});
    }
    p.tone(hero?88:64,.22,'triangle');
    if(hero)shake=.11;
  }
  const target=()=>sea.filter(b=>!b.dead).sort((a,b)=>dist(a,me)+(sight(a,me)?0:30)-dist(b,me)-(sight(b,me)?0:30))[0];
  const clear=b=>b&&dist(b,me)<34&&sight(me,b);
  function update(dt){
    w.update(dt);boost-=dt;shake=Math.max(0,shake-dt);wind=p.time*.21+1.3;
    const steer=p.target?limit((p.target.x-480)/161,-1,1):p.axis('L','R');
    if(p.pressed('V')&&boost<=0){boost=8;p.tone(395,.28);}
    sail=ramp(sail+dt*p.axis('D','U')*.86);
    me.a+=steer*dt*(1.64-me.v*.035);
    roll=mix(roll,-steer*.15,.083);
    face=turn(face,me.a,.11);
    me.v=mix(me.v,boost>6?15:sail*(7+1.85*cos(me.a-wind)),.036);
    p.drive=me.v/12;
    for(const b of [me,...sea]){
      b.cd-=dt;b.hit-=dt;
      if(b.dead)continue;
      if(!b.hero){
        const d=dist(me,b),toward=Math.atan2(me.x-b.x,b.z-me.z);
        let a=toward+b.side*(d<13?2.05:d<23?1.3:.18);
        for(const [x,z,r] of reefs)if(hypot(b.x-x,b.z-z)<r+4.4)a=Math.atan2(b.x-x,z-b.z)+b.side*1.15;
        if(hypot(b.x,b.z)>43)a=Math.atan2(-b.x,b.z);
        b.a=turn(b.a,a,.035);b.v=(p.hard?4.18:3.23)*(d>28?1.4:1);
        if(d<32&&b.cd<=0&&sight(b,me))volley(b,me);
      }
      b.vx=b.v*sin(b.a);b.vz=-b.v*cos(b.a);
      b.x+=dt*b.vx;b.z+=dt*b.vz;
      for(const [x,z,r] of reefs)if(w.avoid(b,x,z,r+2)){
        if(!b.hero)b.a+=dt*b.side*.69;b.v*=.76;
      }
      const edge=hypot(b.x,b.z);
      if(edge>50){b.x*=50/edge;b.z*=50/edge;if(b.hero&&b.v>2)p.say(tr('转舵返回海湾','Turn back into the bay'),.55);}
      for(const o of sea)if(o!==b&&!o.dead)w.avoid(b,o.x,o.z,4.2);
      if(b.v>1&&w.fx()<.56)wake.push({x:b.x-sin(b.a)*2.4,z:b.z+cos(b.a)*2.4,a:b.a,t:1.18});
    }
    lock=target();
    if((p.key('X')||p.target)&&me.cd<=0&&clear(lock))volley(me,lock);
    for(let j=balls.length-1;j>=0;j--){
      const q=balls[j];
      if((q.age+=dt)<q.span)continue;
      balls.splice(j,1);
      const hit=(q.hero?sea:[me]).find(b=>!b.dead&&hypot(b.x-q.X,b.z-q.Z)<(q.hero?2.68:2.18));
      if(!hit){w.spark(q.X,0,q.Z,'defbff',9,2.13,8);continue;}
      hit.hit=.15;hit.hp-=q.hero?1:9;
      w.spark(q.X,.91,q.Z,'ffac2c',10,3,7);
      if(hit.hero){shake=.24;p.tone(102,.3,'sawtooth');}
      if(hit.hp>0||hit.hero)continue;
      hit.dead=true;sunk++;boxes.push({x:hit.x,z:hit.z});
      w.spark(hit.x,2,hit.z,'ffb135',38,5,8,.17);
      if(sea.length<count)foe(sea.length);
      p.tone(620,.29);
    }
    for(const list of [smoke,wake])for(let i=list.length-1;i>=0;i--)if((list[i].t-=dt)<0)list.splice(i,1);
    for(const b of boxes)if(!b.used&&dist(me,b)<4.2){
      b.used=true;me.hp=Math.min(100,me.hp+28);w.spark(b.x,1,b.z,'64ffbd');p.tone(871);
    }
    if(sunk>=count||me.hp<=0||p.time>98)
      p.done(sunk>=count&&me.hp>0,tr('击沉 ','Ships sunk ')+sunk+' / '+count+'  ·  '+w.clock(p.time));
  }
  function draw(){
    const t=p.time,{x,z}=me,h=shake*sin(t*102)*1.22;
    const a=face-.116;
    w.begin(t?[x-16.2*sin(a),10.3+h,z+16.2*cos(a)]:[12,5.92,23.5],
      t?[x+7.6*sin(face),1.04,z-7.6*cos(face)]:[-2.1,3.55,10],t?49+me.v*.39:34,h*.067,[x,1,z]);
    for(let j=0;j<9;j++){
      const a=j*1.31+t*.2,xx=cos(a)*18,zz=sin(a)*14-8,yy=7+j*.74;
      for(const s of [-1,1])pebble(xx+s*.35,yy,zz,.42,.059,.135,'ffeecc',0,0,s*.46*sin(t*6+j));
    }
    vessel(me);for(const b of sea)if(!b.dead)vessel(b);
    for(const b of boxes)if(!b.used){
      const y=.66+water(b.x,b.z,t);
      w.bevel(b.x,y,b.z,1.3,1.3,1.3,'c67633',.62);
      for(const j of [-1,1])box(b.x,y+.45*j,b.z,1.39,.14,1.39,'ffed85',.62);
      w.shard(b.x,y+1.34,b.z,1,'59ffc6');w.circle(b.x,.31,b.z,2.15,'5effce');
    }
    for(const s of smoke){
      const f=.71-s.t;
      bush(s.x+f,s.y+f*1.8,s.z,.44+s.t*.35,s.t,.53,'d5c299',f,0,.5);
      if(s.t>.5){glow(s.x,s.y,s.z,2,'ff9a4b',s.t*2);w.pointLight(s.x,s.y,s.z,4,'fb812a',s.t);}
    }
    for(const b of balls)if(b.age>=0){
      const k=ramp(b.age/b.span),X=mix(b.x,b.X,k),Y=1.2-k*.88+sin(k*pi)*b.span*3.5,Z=mix(b.z,b.Z,k);
      ball(X,Y,Z,.22,.22,.22,b.hero?'fdf6bb':'ff4d23',0,0,0,1);glow(X,Y,Z,1.3,b.hero?'ffbb44':'ff491d');
      if(!b.hero)w.circle(b.X,.27,b.Z,2.2,'ff562f',k);
    }
    for(const b of wake){
      const r=1.2-b.t;
      for(const s of [-1,1]){
        const a=b.a+.31*s;
        pebble(b.x+cos(a)*s*(.95+r),.144,b.z+sin(a)*s*(.95+r),.16*b.t,.095*b.t,.47*b.t,'baf8fb',-a,0,0,1);
      }
    }
    if(t&&lock){
      const col=clear(lock)?'7affbc':'ffbf59';
      w.circle(lock.x,.28,lock.z,3.5,col);
      if(clear(lock))for(let i=3;i<17;i++)pebble(mix(x,lock.x,i/20),.38,mix(z,lock.z,i/20),.104,.08,.104,col,0,0,0,1);
    }
    w.finish();
    p.stats(Math.max(0,me.hp)+'%',sunk+' / '+count,Math.round(me.v*1.94)+' kn');
    if(!t)return;
    if(lock){
      const broad=abs(sin(Math.atan2(lock.x-x,z-lock.z)-me.a))>.65;
      w.marker(lock.x,6.7,lock.z,(clear(lock)?(broad?'×4':'×2')+'  ·  ':'')+Math.round(dist(me,lock))+' m  ·  '+lock.hp+' HP',clear(lock)?'#79ffbc':'#ffcb55',true);
    }
    p.box(16,15,180,65,'#0c203ad9',14);p.text(w.clock(98-t),69,39,25);
    p.text(tr('风向','Wind'),130,41,17);
    p.at(170,42,wind-face,1,()=>p.poly('#f9cc5b',0,-14,8,9,0,4,-8,9));
    w.gauge(29,60,154,sail,'#ffcf54');
    w.gauge(25,506,168,1-me.cd/1.96,'#8afadb',tr('火炮','Cannon'));
    if(boxes.some(b=>!b.used))p.text(tr('绿标 · 修补船体','Green · repairs'),669,509,18,'#c5ffcd');
    w.gauge(223,506,168,1-boost/8,'#ffc365',tr('满帆','Gust'));
    const u=868,v=451;
    p.dot(u,v,73,'#112944c4');p.ring(u,v,73,'#f3d9a6',2);
    p.at(u,v,-face,1,()=>{
      for(const [X,Z,r] of reefs)p.dot(X*1.32,Z*1.32,r*1.32,'#b5bb77');
      for(const b of boxes)if(!b.used)p.dot(b.x*1.32,b.z*1.32,4,'#6cfeaa');
      for(const b of sea)if(!b.dead)p.dot(b.x*1.32,b.z*1.32,5,'#ff6337');
      p.at(x*1.32,z*1.32,me.a,1,()=>p.poly('#fffae8',0,-9,5,6,0,4,-5,6));
    });
  }
  return {update,draw};
});
})();
