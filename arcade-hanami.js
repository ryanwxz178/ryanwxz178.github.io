/* Cat of Spring. A small open village with a river, three bridges and jumpable bell platforms. */
(() => {
'use strict';
const {kit,limit,mix,turn,sin,cos,ramp,tau,pi,tone}=Arcade3D;
Arcade.add('hanami',p=>{
  const w=kit(p,{sky:'999ce6',horizon:'ffddd4',light:'ffedcb',shade:'a695b6',sun:[-.58,.83,.51],
    radius:25,range:97,water:-.37,reflect:true,glow:.64,clouds:.52});
  const {tr,rnd,at,box,ball,bar,bush,pebble,post,bevel,stone,glow}=w;
  const wood='7a392b',red='cb301c',ink='303043',gold='ffb940',white='fff5e2',ginger='ec8529';
  const blooms=['ff96b6','ffadca','ffd0d9','ef79a0','ffb9c9'];
  const entry={x:0,y:0,z:12.6};
  const cat={...entry},trees=[],platforms=[],petals=[];
  const bells=[{x:-10,y:0,z:10},{x:-11,y:1.38,z:-4.8},{x:0,y:0,z:-13},{x:11,y:1.38,z:-4.8},{x:11,y:0,z:11}];
  let vx=0,vz=0,vy=0,heading=0,stride=0,collected=0,jumping=false,target=bells[0],zoom=0;
  function sakura(x,z,s){
    if(Math.abs(x)<16.5&&z>-17&&z<16)trees.push({x,z,r:.5*s});
    at(x,0,z,rnd()*tau,0,0,()=>{
      bar([0,-.1,0],[.23,1.54,0],.255,'664044',8,'column');
      for(let i=0;i<5;i++) {
        const a=i*1.27,u=cos(a),v=sin(a),h=1.66+rnd()*.8,len=1+rnd()*.6;
        bar([.17,1.24,0],[u*.82,h,v*.82],.154,'77443d',0,'column');
        bar([u*.82,h,v*.82],[u*len,h+.93,v*len],.095,'764344',0,'column');
        for(let j=0;j<5;j++){
          const q=.66+rnd()*.42,dx=u*len+(rnd()-.5)*1.69,dz=v*len+(rnd()-.5)*1.58;
          const col=blooms[Math.floor(rnd()*blooms.length)];
          bush(dx,h+.94+rnd()*.62,dz,q,.61*q,q*.94,col,rnd(),rnd()*.45,.1,3);
          if(j<3)stone(dx,h+1.5+rnd()*.38,dz,.65,.47,.57,'ffd1d6',rnd(),0,0,3);
        }
      }
      bush(.12,4,.1,1.57,.85,1.48,'ffb4c6',.35,0,0,3);
    },s);
  }
  function gateway(x,z,s=1) {
    at(x,0,z,0,0,0,()=>{
      for(const f of [-1,1]) {
        post(f*1.86,2.25,0,.235,4.6,red);
        post(f*1.86,.39,0,.269,.75,ink);
        post(f*1.86,.8,0,.25,.12,'eeb450');
        post(f*1.86,4.14,0,.31,.14,ink);
        box(f*2.97,4.72,0,1.39,.2,.93,ink,0,0,.19*f);
        box(f*2.88,4.55,0,1.22,.18,.84,red,0,0,.19*f);
        w.lamp(f*1.37,2.91,.06,1.15);
        bar([f*1.37,3.4,.06],[f*1.37,3.18,.06],.025,ink);
      }
      box(0,3.51,0,5.34,.24,.25,red);
      box(0,4.33,0,5.84,.28,.56,red);
      box(0,4.58,0,4.88,.2,.94,ink);
      box(0,3.89,.12,.67,.91,.15,'ca962a');
      box(0,3.89,.208,.54,.77,.052,'24273b');
      for(let i=0;i<3;i++)box(0,3.68+i*.19,.245,.15,.08,.05,'efb84b',0,0,.5-i*.35);
      for(let j=0;j<13;j++){
        const x=(j-6)*.24,y=2.72+.18*x*x;
        ball(x,y,.195,.175,.043,.041,'eabf69');
        if(j%2)box(x,y-.15,.19,.085,.29,.03,white,0,0,.27);
      }
    },s);
  }
  function shrine(x,z,yaw,size,floors){
    at(x,0,z,yaw,0,0,()=>{
      box(0,.19,0,5.4,.38,4.3,'828096',0,0,0,7);
      for(let n=0;n<floors;n++){
        at(0,.38+n*2.93,0,0,0,0,()=>{
          box(0,1.27,0,4.18,2.59,3.21,'ffe5c3');
          for(let side=0;side<4;side++){
            at(0,0,0,pi*side/2,0,0,()=>{
              const z=side%2?2.12:1.67;
              for(let i=-2;i<=2;i++) {
                const x=i*(side%2?.77:1);
                box(x,1.24,z,.14,2.55,.16,wood);
                if(i<2){
                  const X=x+(side%2?.385:.5);
                  box(X,1.28,z,.61,1.48,.07,ink);
                  box(X,1.28,z+.05,.54,1.32,.062,'ffbf61',0,0,0,9);
                  for(let j=-1;j<=1;j++)box(X,1.28+.32*j,z+.087,.57,.044,.04,wood);
                  box(X,1.28,z+.084,.04,1.42,.044,wood);
                }
              }
              box(0,2.24,z,side%2?4.31:5.04,.19,.21,red);
            });
          }
          const roof=n%2?'323756':'434761';
          for(const f of [-1,1]){
            box(0,2.82,1.22*f,5.62,.27,2.95,roof,0,f*.38);
            for(let i=-7;i<=7;i++)box(i*.39,2.98,f*1.23,.09,.09,2.99,'595a75',0,f*.38);
            box(0,2.24,f*2.55,5.77,.12,.23,ink);
            box(f*2.79,3.22,0,.24,1.4,1.4,roof,0,.78);
            w.lamp(f*1.83,1.6,2.13,.98,'ff5e37');
          }
          box(0,3.42,0,6.12,.25,.33,ink);
          box(0,.16,0,5.94,.32,4.5,wood);
        },1-n*.065);
      }
      if(floors>1) {
        post(0,floors*2.93+1.35,0,.14,3.3,gold);
        for(let j=0;j<5;j++)post(0,floors*2.93+1+j*.36,0,.58-j*.07,.19,ink,0,'drum');
      }
    },size);
  }
  function crate(x,z,h){
    const r=h>1?1.05:.68;
    platforms.push({x,z,h,r});
    box(x,h/2,z,r*2,h,r*2,'a75c30',0,0,0,8);
    for(let j=-2;j<=2;j++)box(x+j*.384*r,h+.014,z,r*.36,.042,r*1.88,'e8a357',0,0,0,8);
    for(const k of [-1,1]){
      box(x+k*r*.88,h/2,z,.12,h+.13,r*2.04,wood);
      box(x,h/2,z+k*r*.87,r*2.06,h+.13,.14,wood);
      box(x,h/2,z+k*r*1.01,r*1.95,.092,.05,'e6a457',0,0,k*.43);
    }
  }
  w.fixed(()=>{
    w.water(0,-.37,2,52,4.2,'2cc0c0');
    for(const i of [-1,1]) {
      box(0,-1.03,2+i*15.05,52,2,26,'96b965',0,0,0,6);
      for(let k=-12;k<=12;k++)box(k*2,-.35,2+i*2.09,1.94,.85,.36,'91766e',0,0,0,7);
      for(let j=-6;j<=6;j++){
        const x=j*3.88;
        if(!j&&i===-1)continue;
        sakura(x,2+i*(17.7+rnd()*1.68),.95+rnd()*.6);
        w.tree(x,0,2+i*21,4+rnd()*6,'58766b');
      }
      for(let k=0;k<6;k++){
        const z=k*6-16;
        if(k!==3)shrine(i*20,z,-i*pi*.5,.95,1);
        sakura(i*(16.05+rnd()*.84),z+1,1.12+rnd()*.42);
      }
      shrine(i*8.6,-19.7,-i*.04,1.39,1);
      shrine(i*11.4,19.3,pi,1.22,1);
      for(let k=-4;k<=4;k++){
        const v=14+rnd()*10;
        stone(k*10,0,i*(29+rnd()*8),18,v,10,'a0a7cc',rnd());
      }
      for(const z of [-10,-.9,5.6,13.7])sakura(i*6.6,z,z===13.7?.95:1.1);
      crate(i*11,-4.8,1.38);crate(i*11,-3,.58);
      for(let j=0;j<6;j++){
        const X=i*(2.27+(j%2)*11),Z=j<2?9:j<4?-1.05:-10;
        post(X,.65,Z,.18,1.41,'80706c',0,'column');
        post(X,1.42,Z,.39,.175,'66616c');
        w.lamp(X,1.82,Z,1.22);
        w.cone(X,2.36,Z,.62,.48,.62,ink);
      }
    }
    // Gravel paths and irregular paving stones.
    for(const x of [-11,0,11]){
      for(let j=-13;j<13;j++){
        const z=j*1.32;
        if(Math.abs(z-2)<2.57)continue;
        for(let k=-1;k<=1;k++)box(x+k*1.18,-.028,z,1.14,.072,1.25,['dec3aa','eccbaa','f1d6b9'][Math.floor(rnd()*3)],rnd()*.04,0,0,7);
      }
      for(let j=-7;j<=7;j++){
        const z=2+j*.316,y=.048+.34*cos(j*pi/14);
        box(x,y-.07,z,3.88,.14,.325,'a84d34',0,.21*sin(j*pi/14),0,8);
        for(const sign of [-1,1]){
          box(x+sign*1.86,y+.66,z,.14,.128,.4,red,0,.21*sin(j*pi/14));
          if(j%2===0){
            box(x+sign*1.86,y+.34,z,.145,.88,.145,red);
            ball(x+sign*1.86,y+.82,z,.134,.134,.134,gold);
          }
        }
      }
    }
    for(const z of [-12.9,10.5]){
      for(let j=-4;j<=4;j++){
        if(Math.abs(j)<=1)continue;
        box(j*1.8,-.015,z,1.72,.073,2.35,'e4caac',0,0,0,7);
      }
    }
    gateway(0,9.9,1.18);gateway(0,-8.5,.88);
    shrine(0,-21,0,1.37,4);
    for(let i=0;i<370;i++){
      const x=rnd()*35-17.5,z=rnd()*32-16;
      if(Math.abs(z-2)<2.22)continue;
      if(Math.min(Math.abs(x),Math.abs(Math.abs(x)-11))>2.1&&Math.abs(z-10.5)>1.45&&Math.abs(z+12.9)>1.36){
        w.grass(x,.01,z,.7+rnd()*.8);
        if(i%4===0)bush(x,.15,z,.43,.25,.35,'6a9e43',rnd(),0,.1,3);
      }
      stone(x,.05,z,.084,.019,.055,blooms[i%5],rnd());
    }
  });
  for(let i=0;i<106;i++)petals.push([rnd()*37,rnd()*9,rnd()*35,rnd()*6]);
  const ground=(x,z)=>{
    let h=Math.abs(z-2)<2.26?.048+.34*cos((z-2)*pi/4.52):0;
    for(const b of platforms)if(Math.abs(x-b.x)<=b.r&&Math.abs(z-b.z)<=b.r)h=b.h;
    return h;
  };

  function kitten(t,front){
    const pace=Math.min(1,Math.hypot(vx,vz)/4),gait=sin(stride)*pace;
    const bob=jumping?.03:.025*Math.cos(stride*2)*pace+.011*sin(t*3);
    at(cat.x,cat.y,cat.z,front?-2.55:heading,jumping?vy*.017:0,0,()=>{
      for(const f of [-1,1])for(const side of [-1,1]){
        const shift=gait*f*side,clr=f===side?ginger:ink;
        at(.174*side,.405,f*.278,0,jumping?-f*.75:shift*.61,0,()=>{
          pebble(0,-.125,0,.117,.225,.119,clr);
          pebble(0,-.304,-.036,.121,.103,.148,white);
        });
      }
      ball(0,.492+bob,0,.31,.31,.56,white);
      ball(-.078,.55+bob,.115,.285,.293,.392,ginger);
      ball(.132,.63+bob,-.014,.194,.192,.33,ink);
      ball(0,.644+bob,-.322,.35,.185,.287,'da3e31');
      ball(0,.525+bob,-.615,.107,.11,.102,gold);
      // Tapered, articulated tail and an ink-dipped tip.
      let last=[0,.52,.37];
      for(let j=0;j<11;j++){
        const u=j/10,bend=.47*sin(t*3.2+u*2)+.34;
        const next=[u*bend*.68,.57+u*.88+.09*sin(u*6+t*2),.45+.37*sin(u*2.6)];
        const r=.1-u*.024,color=j===5||j===6?white:j>8?ink:ginger;
        bar(last,next,r,color);pebble(...next,r,r,r,color);last=next;
      }
      at(0,.934+bob,-.426,.16*sin(t*1.22),-.032,.067*cos(t*1.5),()=>{
        ball(0,0,0,.463,.408,.409,white);
        ball(-.15,.116,.112,.344,.324,.329,ginger);
        ball(.18,.122,.065,.276,.309,.312,ink);
        for(const i of [-1,1]){
          const col=i<0?ginger:ink;
          w.cone(.297*i,.37,.002,.192,.444,.174,col,0,.011,-i*.21);
          w.cone(.312*i,.377,-.063,.121,.263,.135,'ef9589',0,-.28,-i*.18);
          ball(.207*i,.145,-.24,.166,.187,.11,col);
          const blink=t%4.4>4.26;
          ball(.189*i,.017,-.368,.064,blink?.012:.087,.036,'30273a');
          if(!blink)ball(.189*i-.012,.044,-.399,.018,.018,.014,'ffffff',0,0,0,1);
          ball(.076*i,-.109,-.372,.11,.09,.072,'fffefe');
          for(let j=0;j<2;j++)bar([.24*i,-.10-j*.056,-.35],[.55*i,-.08-j*.105,-.367],.009,'634548');
        }
        pebble(0,-.068,-.435,.047,.031,.042,'bf675c');
      });
    },front?1.2:1);
  }
  function draw(){
    const intro=p.time===0,t=p.time;
    const {x,y,z}=cat;
    w.options.cutaway=intro?0:2.15;
    w.begin(intro?[1.05,1.58,16.47]:[x,5.84+zoom*.24,z+6.03],
      intro?[-.76,1.09,11.79]:[x,.3+zoom*.24,z-1.24],intro?48:54,0,[x,y+.65,z]);
    for(const a of petals){
      const h=(a[1]+20-t*.69%10)%10;
      const px=(a[0]+t*.96)%37-18.5;
      stone(px+sin(h+a[3]),h,a[2]-17.5+sin(t+a[3])*.49,.064,.012,.047,'ffbccc',a[3],a[3]+t*2,h);
    }
    for(const bell of bells)if(!bell.found){
      const h=bell.y+1.23+sin(t*2.63)*.1;
      at(bell.x,h,bell.z,t*1.5,.14*sin(t*4.13),0,()=>{
        w.mesh('drum',0,0,0,.284,.449,.284,'ffb22e',0,0,0,4);
        ball(0,.14,0,.224,.22,.224,gold);
        post(0,-.227,0,.333,.068,'fff195');
        ball(0,-.298,0,.095,.095,.095,'da483c');
        box(0,-.55,0,.119,.32,.037,red);
        w.ring(0,.407,0,.127,.127,.127,gold);
        glow(0,0,.1,.91,gold,.71);
      });
      w.circle(bell.x,bell.y+.059,bell.z,.66,gold,.5+.5*sin(t*4));
    }
    if(collected===5)w.circle(entry.x,.08,entry.z,1.37,'ffb400');
    kitten(t,intro);
    w.finish();
    if(!intro&&!p.free){
      const dist=Math.hypot(target.x-x,target.z-z);
      w.marker(target.x,target.y+2.01,target.z,dist>1.82?Math.ceil(dist)+' m':'','#ffdf50',true);
      const mx=83,my=450,s=3.05;
      p.box(mx-65,my-65,130,130,'#112535c9',16);
      p.box(mx-60,my+1,120,12,'#579fb6');
      for(const j of [-1,0,1])p.box(mx+11*s*j-5,my-2,10,18,'#eb9e6a');
      for(const b of bells)if(!b.found)p.dot(mx+b.x*s,my+b.z*s,4.6,b===target?'#ffe252':'#ffd691');
      if(collected===5)p.ring(mx,my+entry.z*s,6,'#fcad50',3);
      p.dot(mx+x*s,my+z*s,5.1,'#ffffff');
    }
    p.stats(collected+' / 5',Math.round(Math.hypot(target.x-x,target.z-z))+' m',
      p.hard&&!p.free?w.clock(80-p.time):w.clock(p.time));
  }
  function update(dt){
    w.update(dt);
    const [dx,dz]=w.directions(p.target,0,56);
    vx=mix(vx,dx*5.05,dt*12);vz=mix(vz,dz*5.05,dt*12);
    if(dx||dz)heading=turn(heading,Math.atan2(-dx,-dz),dt*13);
    const speed=Math.hypot(vx,vz);
    stride+=dt*speed*3.34;
    if(p.pressed('X')&&!jumping){jumping=true;vy=5.85;p.tone(420,.135);}
    const prev={...cat};
    cat.x=limit(cat.x+vx*dt,-15.47,15.47);cat.z=limit(cat.z+vz*dt,-16.22,15.7);
    for(const b of trees)w.avoid(cat,b.x,b.z,b.r+.34);
    for(const [z,s] of [[9.9,1.18],[-8.5,.88]])for(const f of [-1,1])w.avoid(cat,f*1.86*s,z,.57);
    const lane=q=>Math.min(Math.abs(q),Math.abs(Math.abs(q)-11));
    if(Math.abs(cat.z-2)<2.11&&lane(cat.x)>1.56){
      if(Math.abs(prev.z-2)>=2.11)cat.z=prev.z;
      else cat.x=prev.x;
    }
    if(ground(cat.x,prev.z)>cat.y+.075)cat.x=prev.x;
    if(ground(cat.x,cat.z)>cat.y+.075)cat.z=prev.z;
    const h=ground(cat.x,cat.z);
    vy-=17.5*dt;cat.y+=vy*dt;
    if(cat.y<=h+.02&&vy<0){cat.y=h;vy=0;jumping=false;}
    zoom=mix(zoom,cat.y,dt*6);
    if(!p.free){
      for(const b of bells){
        if(b.found||Math.hypot(cat.x-b.x,cat.z-b.z)>.93||cat.y<b.y-.14)continue;
        b.found=true;collected++;
        w.spark(b.x,b.y+1.22,b.z,gold,26,2.2);p.tone(560+collected*90,.38);
        if(collected===5)p.say(tr('风铃齐了，回鸟居吧','All five bells! Return to the gate.'));
      }
      target=w.nearest(bells.filter(b=>!b.found),cat.x,cat.z)||entry;
      if(collected===5&&Math.hypot(cat.x-entry.x,cat.z-entry.z)<1.5)
        p.done(true,tr('五铃齐鸣 · ','Five bells · ')+w.clock(p.time));
      else if(p.hard&&p.time>=80)p.done(false,tr('收集 ','Bells ')+collected+' / 5');
    }
  }
  return {draw,update};
});
})();
