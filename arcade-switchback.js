/* Starflower Pass. The road surface, scenery and car use the same 3D centreline. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,mix,ramp,limit,turn}=Arcade3D;
Arcade.add('switchback',p=>{
  const w=kit(p,{horizon:'6a94ad',sky:'152d60',light:'fff2b4',shade:'8094c3',sun:[-.34,.77,.55],
    glow:.08,range:164,radius:37,stars:1,painted:true,clouds:0});
  const {at,bar,box,post,pebble,ball,bush,bevel,slab,glow,stone,tr,rnd}=w;
  const butter='ffbb13',lemon='ffea64',ink='151e33',white='fff2d1',cherry='d63022',chrome='b7d2e1';
  const length=1200,goal=p.hard?12:8;
  const stars=[-2.55,2.42,2.59,0,-2.64,2.45,.35,-2.55,-2.51,2.54,-2.66,0,2.69,-2.6,2.57,-2.62].map((x,i)=>({x,d:48+i*72}));
  const curve=s=>16*sin(s/52)+8*sin(s/27+.4)+3*sin(s/16-.66);
  const slope=s=>16/52*cos(s/52)+8/27*cos(s/27+.4)+3/16*cos(s/16-.66);
  const yaw=s=>-Math.atan(slope(s));
  const level=s=>s*.012+2.57*sin(s/39)+1.11*sin(s/21);
  const bank=s=>limit((yaw(s+4)-yaw(s-4))*.51,-.088,.088);
  function onRoad(s,k=0,h=0){
    const a=yaw(s);
    return [curve(s)+k*cos(a),level(s)+bank(s)*k+h,-s-k*sin(a)];
  }
  let d=0,x=0,v=0,steer=0,drift=0,fuel=.31,score=0,next=0,hit=0,lit=0,boost=false;
  function sunflower(s,x,height,full){
    const pos=onRoad(s,x,-.21);
    const top=pos[1]+height,X=pos[0],Z=pos[2];
    bar(pos,[X,top,Z],.044,'387240');
    if(full) {
      for(const side of [-1,1])stone(X+side*.13,top-.62,Z,.26,.058,.13,'5a943a',0,.18,side*.53,3);
      const a=.62*Math.sign(-x);
      at(X,top,Z,a,0,0,()=>{
        for(let j=0;j<9;j++) {
          const t=j*tau/9;
          stone(.255*cos(t),.255*sin(t),0,.19,.088,.055,j%2?'ffab0e':'ffda14',0,0,t,1);
        }
        pebble(0,0,.034,.205,.205,.101,'713914');
      });
    }else{
      pebble(X,top,Z,.269,.247,.153,butter,0,0,0,1);
      stone(X,top,Z+.102,.164,.153,.066,'73331c');
    }
  }
  // Road patches run from far to near, preserving winding on right and left turns.
  for(let section=-1;section<22;section++){
    const start=section*60,mid=start+30,region=[...onRoad(mid),53];
    const lane=(a,b,y,col,kind=0)=>w.patch(1,36,(u,v)=>onRoad(start+60*(1-v),mix(a,b,u),y),col,kind,region);
    lane(-5.08,5.08,0,'364161',7);
    for(const side of [-1,1]){
      lane(4.7*side-.073,4.7*side+.073,.033,'fff3ad',1);
      lane(4.99*side-.126,4.99*side+.126,.039,'b88965');
    }
    w.patch(34,41,(u,v)=>{
      const s=start+60*(1-v),k=(u-.5)*54;
      return onRoad(s,k,-.094+Math.max(0,Math.abs(k)-9)*(.09+.17*sin(s*.1+k*.08)));
    },section%2?'547d42':'528447',6,region);
    w.fixed(()=>{
      for(let j=0;j<10;j++){
        const s=start+j*6+1.36,h=Math.atan((level(s+1)-level(s-1))*.5);
        box(...onRoad(s,0,.043),.108,.046,2.79,'ffedac',yaw(s),h,0,1);
        for(const side of [-1,1]){
          const a=onRoad(s,side*5.59,.01);
          post(a[0],a[1]+.43,a[2],.083,1.14,ink,0,'pole');
          box(...onRoad(s,side*5.59,.805),.214,.326,.15,j%2===0?'ffbd40':'f4f3c8',yaw(s),0,0,1);
          const b=onRoad(s+6,side*5.59,.52);
          bar(onRoad(s,side*5.59,.52),b,.098,'b49167',0,'pole');
          const k=side*(10+rnd()*8),t=onRoad(s,k,0);
          if(j%4===0){
            const r=rnd()*6+6;
            bush(t[0],t[1]+r*.38,t[2],r*.142,r*.63,r*.137,'183c42',rnd(),0,.07,3);
            bush(t[0]+1,t[1]+r*.3,t[2]+.71,r*.121,r*.46,r*.125,'24554d',rnd(),0,.08,3);
          }
          if(j%5===0&&side===(section%2?1:-1))w.cottage(t[0],t[1]-.47,t[2],-side*.93,1.36,'b44a31','fcbf71');
        }
      }
      for(const side of [-1,1]){
        for(let i=0;i<104;i++){
          const k=side*(6.07+rnd()*5.1),s=start+60*rnd();
          sunflower(s,k,1.02+rnd()*1.11,Math.abs(k)<7.92);
        }
        for(let j=0;j<4;j++){
          const s=start+j*17;
          stone(curve(s)+side*(35+rnd()*14),level(s)-6,-s,15+rnd()*13,12+rnd()*12,27,'173f69',.24);
        }
        const s=start+12;
        const pos=onRoad(s,6.33*side,.12);
        post(pos[0],pos[1]+1.93,pos[2],.11,4.52,ink);
        bar(onRoad(s,side*6.33,4.15),onRoad(s,side*5.03,4.48),.082,ink);
        ball(...onRoad(s,side*5.11,4.41),.349,.209,.346,'ffdc61',0,0,0,1);
      }
      if(section===20||section===-1){
        const s=section===20?length:-6;
        at(...onRoad(s),yaw(s),0,0,()=>{
          for(const j of [-1,1])box(5.54*j,2.51,0,.26,5.36,.37,cherry);
          box(0,5.12,0,11.46,1.09,.26,ink);
          for(let i=0;i<21;i++)box((i-10)*.529,4.85+(i%2)*.54,.01,.531,.54,.31,white);
        });
      }
    },region);
  }
  function car(t){
    bevel(0,.54,0,1.98,.68,3.94,butter,0,0,0,4);
    bevel(0,.812,-.1,1.99,.4,3.77,'ffbd14');
    bevel(0,1.16,.254,1.77,.915,2.38,'20456b',0,0,0,4);
    bevel(0,1.62,.26,1.75,.132,2.08,butter);
    bevel(0,1.74,.28,1.48,.116,1.63,ink);
    bevel(0,1.94,.36,1.15,.384,.82,'bb5031');
    for(const s of [-1,1]){
      for(const j of [-1,1]){
        const a=s*.94,z=j*1.26;
        w.wheel(a,.426,z,.424,.31,.425,'181b29',0,0,pi*.5);
        w.wheel(s*1.11,.426,z,.279,.091,.279,chrome,0,0,pi*.5,4);
        w.wheel(s*1.17,.426,z,.146,.041,.146,ink,0,0,pi*.5);
        for(let k=0;k<3;k++)box(s*1.17,.426,z,.034,.49,.041,white,0,d*2.36+k*pi/3);
        box(s*.838,1.25,j*1.035+.26,.111,.72,.144,butter,0,j*.18);
      }
      box(s*.867,1.24,.28,.071,.8,.101,ink);
      bevel(s*1.047,1.067,-.748,.32,.142,.279,butter);
      box(s*.694,.73,1.96,.46,.285,.088,ink);
      box(s*.701,.744,2.017,.39,.206,.061,'ff2816',0,0,0,1);
      glow(s*.714,.755,2.13,.58,'ff341c',.93);
      box(s*.335,1.055,-1.46,.198,.036,.791,white);
      box(s*.335,1.953,.36,.09,.401,.848,'673224');
      box(s*.335,.707,1.991,.172,.39,.043,white);
      bar([s*.58,.39,1.56],[s*.58,.39,2.059],.097,ink);
      if(boost)glow(s*.58,.394,2.24,.592,'58e9ff',1.22);
    }
    box(0,.38,2,1.73,.13,.142,chrome,0,0,0,4);
    box(0,.625,2.026,.626,.206,.059,'ffe4aa');
    for(let i=-2;i<=2;i++)box(i*.076,.619,2.061,.043,.117,.017,'273151');
    for(let j=0;j<4;j++)box(0,1.12+j*.082,1.46,1.48,.018,.03,'5285a7');
    bar([-.694,1.6,1.16],[-.71,2.34,1.56],.024,ink);
    ball(-.71,2.34,1.56,.048,.048,.048,cherry);
  }
  function star(s){
    at(...onRoad(s.d,s.x,1.24+.23*sin(p.time*3.6)),yaw(s.d)+sin(p.time*3)*.57,0,0,()=>{
      for(let i=0;i<5;i++){
        const a=i*tau/5;
        w.mesh('spire',.364*sin(a),.364*cos(a),0,.287,.79,.299,lemon,0,0,-a,1);
      }
      pebble(0,0,0,.37,.37,.26,butter,0,0,0,1);
      glow(0,0,.1,2.24,'ffc63c',.68);
    });
  }

  function draw(){
    const intro=p.time===0,h=Math.atan((level(d+1)-level(d-1))*.5);
    const camera=onRoad(d-6.93,x*.87,3.34);
    const target=onRoad(d+7.92,x*.75,1.41);
    const eye=intro?onRoad(-5.83,3.41,2.64):camera;
    w.begin(eye,intro?onRoad(1.43,-.71,1.53):target,intro?48:54+v*.28,bank(d)*.34-steer*.026,onRoad(d+7));
    const pos=onRoad(d,x,.079+.012*sin(d*3));
    at(...pos,yaw(d)-steer*.18,h,bank(d)-steer*.048*ramp(v/10),()=>car(p.time));
    for(const s of stars)if(s.d>d-1.45&&s.d<d+130&&!s.collected)star(s);
    for(let i=0;i<3;i++){
      const s=d+12-d%60+i*60;
      if(s>d-2)for(const j of [-1,1])glow(...onRoad(s,5.11*j,4.4),1.78,'ffd760',.79);
    }
    w.finish();
    if(!intro){
      w.gauge(25,44,138,fuel,'#ffdb43',tr('星能','BOOST'));
      if(next<stars.length){
        const s=stars[next];
        p.box(371,19,218,33,'#111831b3',16);
        p.line('#ebedff6c',3,390,35,570,35);
        p.dot(480+s.x*18,35,8.6,'#ffce22');
        p.ring(480+x*18,35,8.3,'#fff',2.7);
        p.text(Math.round(s.d-d)+' m',644,36,19,'#ffffff');
      }
      if(p.hard)p.text(w.clock(62-p.time),904,38,24,'#fff5c3');
      if(boost)for(let i=0;i<14;i++){
        const a=tau*i/14,k=397+36*sin(i+p.time*29);
        p.line('#ffdd7baf',2.16,480+cos(a)*k,270+sin(a)*k*.54,480+cos(a)*590,270+sin(a)*323);
      }
      if(hit>0)p.box(0,0,960,540,'#f54b2122');
      if(lit>0)p.ring(480,35,16+(1-lit)*14,'#ffed90',3);
    }
    p.stats(Math.round(v*3.6)+' km/h',score+' / 16',Math.floor(d)+' m');
  }
  function update(dt){
    w.update(dt);
    steer=mix(steer,p.target?limit((p.target.x-480)/267,-1,1):p.axis('L','R'),dt*7.9);
    const gas=p.key('U')||p.target,brake=p.key('D');
    boost=p.key('X')&&gas&&fuel>.01&&!brake;
    if(boost)fuel=Math.max(0,fuel-dt*.225);
    hit=Math.max(0,hit-dt);lit=Math.max(0,lit-dt);
    const max=boost?36.25:27.2;
    v=limit(v+dt*(brake?-21:gas?11-9*(v/max)**2:-3.6),0,Math.max(max,v-6.3*dt));
    // The loose gravel slows a car but must still let it pull away from rest.
    if(Math.abs(x)>4.13)v=Math.max(0,v-Math.min(14,v*1.32)*dt);
    p.drive=v/36.25;
    const arc=(yaw(d+2)-yaw(d-2))*.25;
    drift=mix(drift,steer*(3+v*.179)+arc*v*v*.087,dt*7.1);
    x+=drift*dt*ramp(v*.42);
    if(Math.abs(x)>4.66){
      x=Math.sign(x)*4.64;drift*=-.31;
      if(hit<=0){
        hit=.18;v*=.79;p.tone(93,.09,'triangle');
        w.spark(...onRoad(d,x,.38),'ffbe33',13,1.77);
      }
    }
    d=Math.min(length,d+v*dt/Math.sqrt(1+slope(d)**2));
    if(next<stars.length&&d>=stars[next].d){
      const s=stars[next++];
      if(Math.abs(s.x-x)<1.49){
        score++;s.collected=true;lit=.348;fuel=Math.min(1,fuel+.224);
        w.spark(...onRoad(d,s.x,.92),lemon,18,3.72);p.tone(680+score*21,.13);
      }
    }
    if(d===length||p.hard&&p.time>=62)
      p.done(d===length&&score>=goal,tr('星星 ','Stars ')+score+' / 16 · '+w.clock(p.time));
  }
  return {draw,update};
});
})();
