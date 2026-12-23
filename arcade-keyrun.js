/* Keycap Orbit. Collision uses the tops of the moving keys, with coyote time and buffered jumps. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,mix,limit,ramp,turn}=Arcade3D;
Arcade.add('keyrun',p=>{
  const w=kit(p,{horizon:'453473',sky:'0b0630',shade:'9392bf',light:'ffe3fa',sun:[-.42,.76,.55],
    clouds:0,glow:.07,stars:1,range:142,radius:26});
  const {tr,rnd,at,bar,box,pebble,stone,ball,bevel,post,halo,glow}=w;
  const cyan='38fbff',lemon='ffd35a',blue='2b67cf',navy='181834',ice='daedff',pink='ff499b';
  const glyph={
    A:[14,17,17,31,17,17,17],S:[15,16,16,14,1,1,30],D:[30,17,17,17,17,17,30],
    F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,14],H:[17,17,17,31,17,17,17],
    J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],
    C:[15,16,16,16,16,16,15],P:[30,17,17,30,16,16,16],U:[17,17,17,17,17,17,14],
    T:[31,4,4,4,4,4,4],R:[30,17,17,30,20,18,17],E:[31,16,16,30,16,16,31],
    N:[17,25,25,21,19,19,17],O:[14,17,17,17,17,17,14],B:[30,17,17,30,17,17,30],
    I:[31,4,4,4,4,4,31]
  };
  const keys=[
    [0,0,0,'GO',6], [0,5.3,.21,'A'],[-2.7,10.1,.7,'S'],[-3.55,15.7,.97,'C'],
    [0,20.8,.34,'TAB',6.7],[2.6,26.5,.76,'D',3.8,1],[2.5,32.1,1.38,'F'],[0,37.8,1.8,'P'],
    [-2.65,43,1,'SHIFT',6],[-3.02,48.7,1.16,'G',3.5,1.2],[0,54.3,1.6,'H',3.5,.86],
    [3.54,59.5,2.03,'J'],[3.65,65.62,2.45,'U'],[.9,71,1.44,'RETURN',6.6],
    [-1.94,77.1,2,'K',3.5,1.12],[.85,83.4,2.53,'L'],[0,90.1,2.9,'ENTER',7.8]
  ].map(([x,d,h,label,width=3.89,amp=0],i)=>({x,base:x,z:-d,h,width,label,amp,r:width>5?2.14:1.81,
    save:width>5,chip:[3,7,12].includes(i),picked:false,press:0}));
  const pilot={x:0,z:0,y:0};
  let vx=0,vy=0,vz=0,heading=0,jumps=0,land=0,check=0,furthest=0,lives=p.hard?3:6;
  let chips=0,grace=.1,buffer=0,follow=0;
  const lights=[];
  w.fixed(()=>{
    for(let i=0;i<250;i++){
      const x=(rnd()>.5?1:-1)*(11+rnd()*63),z=18-rnd()*186;
      const y=-11-rnd()*24,wide=1+rnd()*4,h=12+rnd()*27;
      const glow=i%3===0?cyan:i%3===1?pink:'916afe';
      box(x,y-h*.48,z,wide,h,wide,i%2?'263071':'242357');
      box(x,y+.02,z,wide,.12,wide,glow,0,0,0,1);
      for(let j=0;j<4;j++)box(x+wide*.5,y-h*.5,z+(j-1.5)*.18*wide,.073,h*.91,.07,'6961bb',0,0,0,1);
      if(i%2===0)for(let k=0;k<6;k++){
        box(x,y-1.4-k*1.3,z+wide*.501,wide*.78,.17,.062,glow,0,0,0,1);
      }
      if(i%3===0){
        const top=rnd()*7;
        post(x,y+top*.5,z,.054,top,'5d5094',0,'pole');
        ball(x,y+top,z,.14,.14,.14,pink,0,0,0,1);
      }
    }
    for(const sign of [-1,1]){
      for(let j=0;j<20;j++){
        const x=sign*(9+rnd()*8),z=-j*6.18;
        box(x,-5,z,2.91,.31,2.94,'7146ae',.1);
        box(x,-4.8,z,2.7,.18,2.73,'473572',.1);
        if(j%4===0)halo(x,-2,z,1.15,1.15,1.15,sign===1?cyan:pink,.23,.2,0,1);
      }
    }
    for(let j=0;j<18;j++){
      const z=-j*6.8,clr=j%2?'392269':'442570';
      box(0,-10,z,17,.11,6.69,clr);
      for(let k=-4;k<=4;k++){
        box(k*2,-9.88,z,.042,.031,6.8,'9470d8',0,0,0,1);
        box(k*2,-9.88,z,2,.031,.04,'9260d7',0,0,0,1);
      }
    }
  });
  for(let i=0;i<232;i++)lights.push([rnd()*87-43.5,rnd()*50-12,-rnd()*130,rnd()*5]);
  function planet(x,y,z,s){
    at(x,y,z,.22,-.23,.33,()=>{
      ball(0,0,0,1,1,1,'dc6894');
      for(let i=0;i<4;i++){
        const r=1.36+i*.093,c=i===1?'f8a3e6':'bb97fa';
        halo(0,.13,0,r,r,r,c,0,pi*.5,0,1);
      }
      for(let j=-3;j<=3;j++){
        const h=j*.21,r=Math.sqrt(1-h*h);
        halo(0,h,0,r,r,r,j%2?'e68595':'efada3',0,pi*.5,0,1);
      }
      glow(0,0,0,2.67,'e662d2',.64);
    },s);
  }
  function letters(text,size,colour) {
    for(let j=0;j<text.length;j++)for(let row=0;row<7;row++)for(let col=0;col<5;col++){
      if(!(glyph[text[j]][row]&(1<<(4-col))))continue;
      const a=(j-(text.length-1)/2)*6+col-2;
      box(a*size,.027,(row-3)*size,size*1.025,.029,size*1.025,colour,0,0,0,1);
    }
  }
  function keycap(k,i){
    const h=k.h-k.press;
    const glowColor=k.chip&&!k.picked?lemon:k.save?cyan:i%3===0?'ff6eb9':'c884ff';
    const top=k.save?blue:k.chip&&!k.picked?'ffab47':'e1e3ff';
    at(k.x,h,k.z,0,0,0,()=>{
      const dx=k.width,dz=k.r*2;
      bevel(0,-1.67,0,dx+.13,.47,dz+.14,'231747');
      bevel(0,-1.38,0,dx,.22,dz,glowColor,0,0,0,1);
      bevel(0,-.965,0,.7*dx,.81,dz*.74,'594686');
      bevel(0,-.619,0,dx,.76,dz,'7b7da8');
      bevel(0,-.23,0,dx*.945,.46,dz*.92,top);
      for(const j of [-1,1]){
        box(dx*.474*j,-1.66,0,.061,.12,dz*.88,glowColor,0,0,0,1);
        glow(dx*.46*j,-1.28,dz*.5,.86,glowColor,.51);
      }
      box(0,-.7,dz*.5,.42,.076,.046,glowColor,0,0,0,1);
      letters(k.label,k.label.length>1?Math.min(.192,(dx-1.12)/(6*k.label.length)):.25,k.save?ice:navy);
      if(k.chip&&!k.picked){
        at(0,1.56+.19*sin(p.time*3),0,p.time*1.59,0,.23,()=>{
          bevel(0,0,0,.88,.88,.17,'ffbb2c',0,0,0,4);
          box(0,0,0,.61,.61,.21,navy);
          box(0,0,0,.39,.39,.25,lemon,0,0,0,1);
          for(let a=-1;a<=1;a++)for(const side of [-1,1]){
            box(a*.234,side*.51,0,.088,.21,.109,lemon,0,0,0,1);
            box(side*.51,a*.234,0,.21,.088,.109,lemon,0,0,0,1);
          }
          glow(0,0,0,1.43,lemon,.66);
        });
      }
      if(i===keys.length-1) {
        w.ring(0,2,-1.35,2.24,2.24,2.24,chips===3?cyan:pink,0,0,0,1);
        for(let j=0;j<3;j++)halo(0,2,-1.47-.43*j,2.13,2.13,2.13,'ffffff',0,0,0,1);
      }
    });
  }
  function robot(intro){
    const t=p.time,step=land>=0?Math.min(1,Math.hypot(vx,vz)/6)*sin(t*14):.57;
    const {x,y,z}=pilot;
    at(x,y,z,intro?-2.64:heading,0,0,()=>{
      for(const s of [-1,1]){
        at(s*.238,.52,0,0,step*s,0,()=>{
          w.pole(0,-.17,0,.095,.35,.095,navy);
          bevel(0,-.323,-.052,.38,.29,.48,'ffa628');
          bevel(0,-.436,-.052,.39,.122,.5,navy);
          if(land<0)glow(0,-.56,0,.46,cyan,.98,.86);
        });
        at(s*.424,.998,0,0,-step*s,(intro&&s>0?2.35:land<0?1.4:.25)*s,()=>{
          pebble(0,0,0,.151,.151,.15,navy);
          w.post(0,-.24,0,.118,.36,ice);
          pebble(0,-.472,0,.164,.19,.19,lemon);
        });
      }
      bevel(0,.837,0,.776,.747,.551,'ffa630');
      box(0,.859,-.29,.41,.178,.07,navy);
      box(0,.86,-.334,.29,.089,.049,cyan,0,0,0,1);
      bevel(0,.925,.324,.62,.63,.23,navy);
      for(const s of [-1,1]){
        w.post(s*.176,.89,.439,.106,.57,ice);
        w.post(s*.176,.604,.439,.092,.14,cyan,1);
        glow(s*.176,.56,.445,.237,cyan,.54);
      }
      at(0,1.57+.029*cos(t*5),0,0,.104,.035*sin(t*3),()=>{
        bevel(0,0,0,1.161,.894,.897,ice);
        bevel(0,-.009,-.354,1.12,.749,.39,navy);
        for(const s of [-1,1]){
          bevel(s*.213,.026,-.555,.12,t%4>3.89?.036:.266,.065,cyan,0,0,0,1);
          glow(s*.213,.026,-.59,.282,cyan,.47);
          w.wheel(s*.591,-.046,-.05,.227,.171,.227,lemon,0,0,pi/2);
          box(s*.27,0,.46,.253,.072,.056,blue);
        }
        w.post(0,.577,0,.048,.296,navy);
        ball(0,.776,0,.143,.143,.143,pink,0,0,0,1);
        glow(0,.776,0,.48,pink,.84);
      });
    });
  }

  function draw(){
    const {x,y,z}=pilot,t=p.time,intro=t===0;
    w.begin(intro?[2.08,1.95,4.32]:[x*.77,follow+5.52,z+5.54],
      intro?[-.83,1.14,-.425]:[x*.91,follow+.73,z-3.34],intro?45:59,0,[x,1,z-7]);
    if(intro)planet(-54,5,z-36,8.7);
    else planet(-34,-1.8,z-42,5.8);
    planet(33,1.3,z-41,3.9);
    for(const [a,b,d,seed] of lights){
      if(d>z+8||d<z-67)continue;
      const size=.052+.037*cos(seed+t);
      stone(a,b,d,size,size,size,seed<2?cyan:ice,0,0,0,1);
      glow(a,b,d,size*4,seed<2?cyan:lemon,.44);
    }
    for(let i=0;i<keys.length;i++)if(Math.abs(z-keys[i].z)<46)keycap(keys[i],i);
    for(const k of keys){
      if(Math.abs(x-k.x)<=k.width*.5&&Math.abs(z-k.z)<=k.r&&y>=k.h-.1){
        w.circle(x,k.h+.069-k.press,z,.62,land<0?'03c0b4':'a8fbff');
      }
    }
    robot(intro);
    w.finish();
    if(!intro){
      for(let j=0;j<3;j++){
        p.box(29+j*28,29,20,20,j<chips?'#ffe55b':'#0b113eaa',4);
        p.box(34+j*28,34,10,10,j<chips?'#261258':'#bbbbff',2);
      }
      const next=keys[Math.min(furthest+1,keys.length-1)];
      if(furthest>=check&&-pilot.z<-next.z-3.28)w.marker(next.x,next.h+(next.chip?2.7:.83),next.z,'','#fff058',true);
      if(land<0&&jumps<2)p.text(tr('可二段跳','Jump again'),474,55,22);
    }
    p.stats(chips+' / 3',lives,Math.floor(furthest*100/(keys.length-1))+'%');
  }
  function restart(){
    const k=keys[check];
    Object.assign(pilot,{x:k.x,z:k.z,y:k.h});
    land=check;jumps=0;buffer=0;vx=vz=vy=0;follow=k.h;
  }
  function update(dt){
    w.update(dt);
    for(const [i,q] of keys.entries()){
      const prev=q.x;
      q.x=q.base+q.amp*sin(p.time*(p.hard?2.61:1.44)+i);
      if(land===i)pilot.x+=q.x-prev;
      q.press*=.86;
    }
    const [x,z]=w.directions(p.target,0,66);
    const a=land>=0?17:10.7;
    vx=mix(vx,x*6.37,dt*a);vz=mix(vz,z*6.37,dt*a);
    if(x||z)heading=turn(heading,Math.atan2(-x,-z),dt*15);
    if(p.pressed('X'))buffer=.116;
    else buffer=Math.max(0,buffer-dt);
    if(land>=0)grace=.106;
    else if((grace-=dt)<0&&jumps===0)jumps=1;
    if(buffer>0&&jumps<2){
      buffer=grace=0;jumps++;land=-1;vy=8.21;
      w.spark(pilot.x,pilot.y,pilot.z,jumps===1?cyan:lemon,11,2.12,4,.049);
      p.tone(jumps===1?464:753,.12);
    }
    const old=pilot.y;
    pilot.x+=vx*dt;pilot.z+=vz*dt;
    vy-=20.3*dt;pilot.y+=vy*dt;
    const prevLand=land;land=-1;
    if(vy<=0)for(const [i,k] of keys.entries()){
      if(Math.abs(pilot.x-k.x)>k.width*.5+.064||Math.abs(pilot.z-k.z)>k.r+.066)continue;
      if(old<k.h-.008||pilot.y>k.h)continue;
      land=i;pilot.y=k.h;vy=0;jumps=0;furthest=Math.max(i,furthest);
      if(prevLand!==land){
        k.press=.136;
        if(k.chip&&!k.picked){
          k.picked=true;chips++;
          w.spark(k.x,k.h+1.4,k.z,lemon,25,3.31);p.tone(867,.23);
        }else p.tone(222,.078,'triangle');
        if(k.save&&i>check&&i<keys.length-1){
          check=i;p.say(tr('记录点 · ','Checkpoint · ')+k.label,.77);
        }
        if(i===keys.length-1){
          if(chips===3)p.done(true,tr('芯片已送达 · ','Chips delivered · ')+w.clock(p.time));
          else{
            const missing=keys.findIndex(e=>e.chip&&!e.picked);
            check=keys.slice(0,missing).findLastIndex(e=>e.save);
            p.say(tr('还有芯片未收集','Missing a chip'));restart();
          }
        }
      }
      break;
    }
    follow=mix(follow,keys[furthest].h+limit(pilot.y-keys[furthest].h,-2,3)*.24,dt*7);
    if(pilot.y< -4){
      if(--lives<=0){p.done(false,tr('到达 ','Route ')+Math.floor(100*furthest/16)+'%');return;}
      restart();p.say(tr('回到 ','Back to ')+keys[check].label,.9);p.tone(156,.19,'triangle');
    }
  }
  return {draw,update};
});
})();
