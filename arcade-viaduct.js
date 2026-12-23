/* Twin elevated tracks, a driver's cab and a headlight-lit cutting. Distances in metres. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,turn,ramp,tone,tint}=Arcade3D;
Arcade.add('viaduct',p=>{
  const w=kit(p,{sky:'6585c3',horizon:'ffb182',light:'ffd69a',shade:'9193aa',sun:[.48,.224,-.89],
    clouds:.44,glow:.84,range:202,radius:33,water:0,reflect:true,grade:[.34,.49,1.07,.21]});
  const {at,tr,rnd,box,bar,post,pebble,glow,bevel}=w;
  const stops=[158,367,583,819],names=[tr('虹桥','Arc Bridge'),tr('美术馆','Arts'),tr('山丘公园','Hill Park'),tr('东站','East Gate')];
  const total=p.hard?4:3,margin=p.hard?3:7,brake=5.7;
  const iron='34354b',cream='fff1cf',sea='067578',rail='aaabac';
  const path=s=>7*sin(s*.024)+3.1*sin(s*.042),slope=s=>.168*cos(s*.024)+.1302*cos(s*.042);
  const angle=s=>-Math.atan(slope(s)),atS=(s,fn)=>at(path(s),8,-s,angle(s),0,0,fn);
  const tunnels=[[239,299],[674,747]],inTube=s=>tunnels.some(([l,r])=>s>=l&&s<=r);
  let pos=0,speed=0,cab=0,station=0,doors=0,boarded=0,accuracy=0,grip=0,actualCab=false;
  const distance=()=>stops[Math.min(total-1,station)]-pos;
  const opening=()=>Math.min(ramp((2.7-doors)*2),ramp(doors*2));
  const people=Array.from({length:90},(_,i)=>({top:['ca6542','457b9e','40415b','efae37','af4d67','20716b'][i%6],
    skin:['e7a473','ffcb8d','9c5944'][Math.floor(rnd()*3)],hat:rnd()>.6,x:rnd(),y:rnd(),car:i%3}));
  function rider(person,x,y,z,move,back){
    at(x,y,z,back,0,0,()=>{
      const s=sin(move*9)*.34;
      for(const i of [-1,1]){
        box(.12*i,.36,.12*s*i,.145,.72,.18,'29273e',0,s*i);
        box(.261*i,.92,.18*s*i,.11,.48,.16,person.top,0,-s*i);
        box(.12*i,.058,.051+.2*s*i,.16,.12,.29,'492d36');
      }
      bevel(0,.958,0,.449,.706,.296,person.top);
      pebble(0,1.48,0,.212,.265,.215,person.skin);
      pebble(0,1.61,-.032,.231,.173,.222,person.hat?person.top:'402836');
      box(0,1,-.217,.31,.424,.162,'854538');
    });
  }
  function tower(x,z,h){
    at(x,0,z,.44,0,0,()=>{
      const C='5c3a47';
      function r(k){return .9+(1-k)**3*14.3+(1-k)*2.1;}
      for(let i=0;i<15;i++){
        const a=r(i/15),b=r((i+1)/15),y=i*5;
        for(const s of [-1,1])for(const d of [-1,1]){
          bar([a*s,y,a*d],[b*s,y+5,b*d],.84-i*.034,C);
          bar([a*s,y,a*d],[b*s,y+5,-b*d],.24,C);
          bar([a*s,y,a*d],[-b*s,y+5,b*d],.21,C);
          if(i%2===0)bar([a*s,y,a*d],[-a*s,y,a*d],.15,C);
          post(a*s,y,a*d,.31,.52,'ffdc78',1,'pole');
        }
        if([3,6,13].includes(i)){
          box(0,y,0,a*2.52,1.85,a*2.52,C);
          box(0,y+.1,0,a*2.58,.43,a*2.58,'fdb257',0,0,0,1);
        }
      }
      post(0,75,0,1.69,4,C);post(0,81,0,.31,11,C);post(0,86.6,0,.67,.86,'ff5f26',1);
    },h);
  }
  function city(x,z,side,s){
    const base=['dbaf86','f8cc94','df9373','eabb9a','a97464'][Math.floor(rnd()*5)],H=8+Math.floor(rnd()*4)*3;
    at(x,0,z,-side*pi/2,0,0,()=>{
      box(0,H/2,0,10.45,H,8.31,base,0,0,0,7);
      box(0,H,0,10.85,.67,8.75,'f5c594');
      box(0,H+1.46,0,10.2,2.75,7.47,'48445e');
      for(const j of [-1,1]){
        box(0,H+1.47,3.77*j,10.66,.32,3.56,'655264',0,j*1.13,0,13);
        box(3*j,H+3.37,-.2,1.02,2.73,.75,'914c3f');
        box(3*j,H+4.65,-.2,1.14,.4,.89,'cd9664');
      }
      for(let j=H-1.85;j>2;j-=3){
        box(0,j-1.13,4.26,10.53,.24,.64,'fed7a6');
        for(let i=-2;i<=2;i++){
          box(i*1.92,j,4.165,1.04,1.91,.09,rnd()<.3?'ffce78':'514256',0,0,0,1);
          box(i*1.92,j,4.23,.083,1.93,.13,base);
        }
      }
      for(let i=-1;i<=1;i++)box(i*3.27,H+1,4.11,1.32,1.57,.82,'bb8b74');
    });
    if(s%3){
      const xx=x-side*7;
      post(xx,2,z,.22,4,'6a4439',0,'pole');
      w.bush(xx,4.25,z,2.48,3.1,2.6,s%2?'71804e':'c06b36');
    }
  }
  w.fixed(()=>{
    tower(-23,-67,.87);tower(43,-509,1.12);
    for(const side of [-1,1]){
      box(side*61,.74,-455,68,1.8,1060,'b58571');
      box(side*27,1.51,-455,.43,1.16,1060,'ffe6c2');
    }
    for(let i=-1;i<=12;i++){
      const z=-i*81-16;
      if(inTube(-z))continue;
      box(0,3.78,z,55,.83,7.9,'c79878');
      for(let j=-2;j<=2;j++){
        box(j*10,1.37,z,2.26,4.8,8.38,'cfa581');
        for(const s of [-1,1]){
          box(j*10+s*2.04,2.55,z,3.52,1.15,8.09,'cfa581',0,0,s*.54);
          post(j*10,5.47,z+s*3.61,.071,2.7,iron,0,'pole');
          pebble(j*10,6.9,z+s*3.61,.24,.51,.24,'fff49d',0,0,0,1);
        }
      }
    }
    w.water(0,0,-422,117,1060,'59698e');
  });
  for(let j=-2;j<24;j++){
    const start=j*44;
    w.fixed(()=>{
      for(let i=0;i<4;i++)for(const s of [-1,1]){
        const z=-start-i*11;
        city(s*(36+rnd()*2),z,s,i);
        box(53*s,1,z,16,24+rnd()*38,13,'806784');
      }
      for(let i=0;i<22;i++){
        const q=start+i*2;
        atS(q,()=>{
          box(-2.25,-.64,0,9.11,.77,2.3,'594457');
          for(const x of [-4.5,0]){
            for(const s of [-1,1]){
              box(x+s*.824,-.086,0,.153,.189,2.17,rail,0,0,0,4);
              box(x,-.209,.69*s,2.49,.126,.213,'745449');
            }
            box(x,-.21,0,2.49,.13,.21,'886151');
          }
          for(const x of [-6.61,2.11]){
            box(x,.13,0,.16,.96,2.23,'74434a');
            box(x,.641,0,.19,.1,2.23,'ffc786');
          }
          if(i%6===0){
            box(-2.25,-4,0,1.7,7.33,2.02,'795868');
            box(-2.25,-1.34,0,9.2,.81,1.23,'936967');
            for(const s of [-1,1])bar([-2.25,-5,0],[-2.25+4*s,-1.27,0],.51,'79505b');
          }
          if(inTube(q)){
            box(-2.25,6.13,0,10.61,.82,2.22,'252232');
            for(const x of [-7.23,2.72]){
              box(x,2.81,0,.71,6.21,2.21,'3c3651',0,0,0,12);
              box(x+(x>0?-.4:.4),1.25,0,.16,.166,2.16,'ea782f');
            }
            if(i%3===0)box(-2.25,5.61,0,8.12,.16,.26,'fff0a7',0,0,0,1);
          }
        });
      }
    },[0,7,-start-22,55]);
  }
  for(const [i,s] of stops.entries())w.fixed(()=>{
    for(let j=-19;j<=8;j++){
      atS(s+j*2,()=>{
        box(5.77,.48,0,8.16,1.1,2.35,'bf9278');
        box(5.77,1.07,0,8.3,.18,2.32,'eac399',0,0,0,5);
        box(2.04,1.18,0,.32,.04,2.28,'ffcb3e',0,0,0,1);
        box(9.41,1.82,0,.2,1.56,2.41,iron);
        if(j<5){
          box(5.9,5.48,0,8.56,.46,2.28,sea,0,0,.08);
          box(3.22,4.85,0,.22,.18,2.27,'fff9ae',0,0,0,1);
        }
        if(j%4===0){
          post(6.12,2.97,0,.13,4.34,iron);
          box(6.12,4.91,0,6.83,.23,.36,iron,0,0,.08);
          box(6.1,3.63,.31,3.6,.88,.21,'15546b');
          for(let k=0;k<=i;k++)box(4.99+k*.69,3.63,.45,.45,.41,.04,'ffdc61',0,0,0,1);
          box(6.1,1.69,1.07,2.69,.33,.76,'ae4831');
        }
      });
    }
    atS(s,()=>{box(0,.038,0,3.37,.049,.37,'ffc046',0,0,0,1);post(2.33,2.39,0,.084,3.1,iron);});
  },[0,9,-s+10,46]);
  function car(q,opp,idx) {
    const c=opp?'bc4840':sea;
    atS(q,()=>at(opp?-4.5:0,0,0,opp?pi:0,0,0,()=>{
      bevel(0,.8,0,2.57,.69,11.9,iron);
      bevel(0,2.37,0,2.97,2.66,11.86,cream);
      box(0,1.51,0,3.04,.84,11.83,c);
      bevel(0,3.71,0,2.95,.4,11.88,'d6c8ab');
      for(const sign of [-1,1]){
        box(0,2.71,sign*5.948,2.62,1.41,.15,'184353');
        box(0,2.72,sign*6.031,.091,1.37,.072,cream);
        box(0,3.27,sign*6.042,1.23,.26,.041,'ffc04e',0,0,0,1);
        for(const r of [-1,1]){
          const col=sign<0?'fff1ab':'ff3324';
          box(r*1.01,1.59,sign*5.94,.49,.334,.23,iron);
          w.wheel(r*1.01,1.59,sign*6.087,.113,.06,.113,col,0,pi/2,0,1);
          if(sign===-1||idx===2)glow(r*1.01,1.59,sign*6.15,.92,col,.69);
          for(const dz of [3.27,4.41])w.pole(sign*1,.446,r*dz,.45,.56,.45,iron,0,0,pi/2);
        }
        box(0,4.01,sign*3.14,1.73,.24,2.55,'85929b');
        for(let j=-4;j<=4;j++)box(0,4.155,sign*3.14+j*.239,1.38,.04,.1,'555e68');
        box(sign*1.498,3.46,0,.044,.25,11.34,c);
        for(let j=-4;j<=4;j++){
          const z=j*1.28;
          if(j%3!==0){
            box(sign*1.49,2.68,z,.044,1.078,1.12,'2d515c');
            box(sign*1.523,3.04,z,.025,.22,1.07,'fcd09b',0,0,0,1);
            for(const r of [-1,1]){
              pebble(sign*1.515,2.46,z+r*.244,.072,.16,.14,'664247');
              box(sign*1.521,2.24,z+r*.244,.045,.21,.34,'523f4a');
            }
          }else{
            box(sign*1.532,2.21,z,.04,2.24,1.64,'382d42');
            for(const r of [-1,1]){
              const dz=z+r*(.416+(!opp&&sign===1?opening()*.76:0));
              box(sign*1.58,2.2,dz,.052,2.21,.8,c);
              box(sign*1.617,2.67,dz,.013,.98,.58,'ffcf8a',0,0,0,1);
            }
          }
        }
      }
    }));
  }
  function update(dt){
    w.update(dt);
    if(p.pressed('V')){actualCab=!actualCab;p.tone(494,.086);}
    cab=mix(cab,actualCab?1:0,.19);
    const d=distance();
    if(doors>0){
      doors-=dt;
      if(doors<=0){
        doors=0;station++;boarded+=10+station*3;accuracy+=Math.abs(d);
        p.tone(824,.21);
        if(station===total){
          p.done(true,tr('平均误差 ','Mean error ')+(accuracy/total).toFixed(1)+' m  ·  '+w.clock(p.time));return;
        }
        p.say(tr('下一站  ','Next  ')+names[station],1.4);
      }
    }else{
      const axis=p.axis('D','U');
      const reverse=(d<0||speed<0)&&p.key('L');
      let intent=p.target?(p.target.y>275?-1:1):axis;
      if(reverse&&speed<.04)intent=-2;
      if(intent===-2)speed=Math.max(-5.2,speed-3.87*dt);
      else if(intent<0||speed<0)speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-brake*dt);
      else if(intent>0)speed=Math.min(28,speed+(3.62-.042*speed)*dt);
      else speed=Math.max(0,speed-.42*dt);
      grip=mix(grip,intent,.15);
      pos=Math.max(0,pos+speed*dt);
      if(d<-12&&speed>0&&!p.key('U'))speed=Math.max(0,speed-4.9*dt);
      if(pos>stops[station]+48){pos=stops[station]+48;speed=0;}
      if(p.pressed('X')){
        if(Math.abs(d)<=margin&&Math.abs(speed)<.36){
          speed=0;doors=2.7;p.tone(628,.35);
        }else p.say(Math.abs(d)>margin?tr('请对准停车线','Align with the marker'):tr('请先停稳','Stop before opening'),.9);
      }
    }
    p.drive=Math.abs(speed)/28;
    if(p.hard&&p.time>=95)p.done(false,tr('停靠 ','Calls ')+station+' / '+total);
  }
  function display() {
    const d=distance(),v=speed;
    const estimate=v*Math.abs(v)/(2*brake);
    const x=480,r=344;
    const ready=Math.abs(d)<=margin&&Math.abs(v)<.36,over=d< -margin;
    const warn=estimate+1.2>=d&&v>0;
    let cue=doors?tr('乘客上车','Boarding'):ready?tr('空格开门','Open doors'):over?(speed>0?tr('刹车','Brake'):tr('按住左倒车','Hold left to reverse')):
      warn?tr('刹车','Brake'):v<0?tr('松开倒车','Release reverse'):tr('向上加速','Accelerate');
    p.box(17,17,211,61,'#112435df',14);
    p.dot(50,48,20,'#ffc14e');p.text(station+1,50,48,22,'#10233e');
    p.text(names[station]||names[total-1],84,49,22,'#ffffff','left');
    p.box(772,17,171,61,'#112435df',14);
    p.text(w.clock(p.hard?95-p.time:p.time),856,48,26,p.hard&&p.time>78?'#ff7762':'#fff6be');
    p.box(x-r,440,r*2,83,'#122538e8',18);
    p.text(Math.round(Math.abs(v)*3.6)+' km/h',164,465,23,'#fff','left');
    p.text(cue,480,465,23,warn?'#ff936a':ready||doors?'#82f3c8':'#ffe89e');
    p.text(d.toFixed(1)+' m',799,465,23,'#fff','right');
    const off=distance=>limit(480+distance*3.03,166,794);
    p.line('#5e758c',5,168,499,792,499);
    p.box(off(-margin),491,6.06*margin,16,'#ce9c45',4);
    p.line('#ffd447',4,480,485,480,513);
    p.dot(off(-d),499,6,'#61e1d8');
    if(doors)w.gauge(313,494,334,1-doors/2.7,'#69efc7');
    else{const X=off(estimate-d);p.line('#fff',4,X,485,X,511);p.poly('#fff',X-6,485,X+6,485,X,492);}
  }
  function draw(){
    const t=p.time,s=pos,b=path(s),a=angle(s),d=distance();
    const vib=sin(s*3.1)*.013*speed/28;
    const view=[path(s-21)+5.45,16.52,-s+21],aim=[path(s+13),9.03,-s-13];
    const eye=t?[mix(view[0],b,cab),mix(view[1],10.74,cab)+vib,mix(view[2],-s-.25,cab)]:[b+8.1,14.5,-s+17.9];
    const target=t?[mix(aim[0],path(s+16),cab),mix(aim[1],10.38,cab)+grip*.19,mix(aim[2],-s-16,cab)]:[b+1.6,11.62,-s-1.42];
    const coverTunnel=tunnels.some(([start,end])=>s>=start-9&&s<end+26);
    const dark=tunnels.reduce((k,[l,r])=>Math.max(k,ramp((s-l+3)/7)*ramp((r-s+4)/7)),0);
    w.options.shade=tint('9791ad','3c3753',dark);
    if(coverTunnel||cab>.48) {
      // A chase camera would otherwise intersect the tunnel roof.
      eye[0]=b;eye[1]=10.74;eye[2]=-s-.25;target[0]=path(s+16);target[1]=10.38;target[2]=-s-16;
    }
    const inside=coverTunnel||cab>.48;
    w.begin(eye,target,t?49+cab*12+speed*.13:39,sin(s*.048)*speed*.0013,[b,9,-s]);
    if(!inside)for(let j=0;j<3;j++)car(s-6.12-j*12.17,false,j);
    if(inside){
      atS(s,()=>{
        bevel(0,1.5,-.68,3.41,1.55,.86,'183346');
        for(const side of [-1,1])box(side*1.42,2.81,-1.06,.15,3.31,.26,'162b3e',0,0,side*.05);
        box(0,3.78,-1.28,3.44,.43,.46,'253547');
        w.pointLight(0,2,-6,13,'ffe5aa',1.64);
      });
    }
    const express=s+((85-s-t*14.4+3770)%377+103)%377-103;
    if(Math.abs(s-express)<153)for(let j=0;j<3;j++)car(express+j*12.11,true,j);
    for(let k=0;k<stops.length;k++){
      const q=stops[k],near=Math.abs(q-s);
      if(near>100)continue;
      atS(q,()=>{
        const col=k<station?'6cfe95':'ff3d23';
        post(2.33,4.13,0,.29,.81,iron);
        w.wheel(2.33,4.16,.27,.205,.063,.205,col,0,pi/2,0,1);
        glow(2.33,4.16,.33,1,col,.96);
      });
      const n=13+k*3;
      if(near<65&&station<=k)for(let i=0;i<n;i++){
        const person=people[i+k*20],u=doors&&k===station?ramp((2.5-doors)*.91-person.x*.43):0;
        if(u===1)continue;
        const z=q-person.car*12.17-6+(i%3-1)*3.84+(person.y-.5)*4.6*(1-u)-(k===station?d*u:0);
        atS(z,()=>rider(person,mix(2.32+person.x*2.77,1.29,u),1.19,0,u*1.35,-1.29));
      }
    }
    for(let j=0;j<7;j++){
      const q=s+((145+j*19-s*.35+t*2)%147);
      const x=(j%2?1:-1)*(13+j*.88);
      w.drum(x,.13,-q,1.47,.8,4.62,'563347');
      box(x,.881,-q,2.04,.999,4.12,'fff4d9');box(x,1.474,-q,2.38,.183,4.52,'c4513f');
    }
    w.finish();
    if(t){
      if(inside){
        p.poly('#0e1829',0,0,47,0,17,540,0,540);
        p.poly('#0e1829',960,0,913,0,943,540,960,540);
        p.poly('#0f2134',0,486,198,429,762,429,960,486,960,540,0,540);
      }
      display();
    }
    p.stats(Math.round(speed*3.6)+' km/h',d.toFixed(1)+' m',boarded);
  }
  return {draw,update};
});
})();
