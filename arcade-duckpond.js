/* Duckling Cove. Rescued birds follow arc-length samples of the mother's wake
   so that each one goes around the same side of a reed bed. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,turn,ramp,mix,limit}=Arcade3D;
Arcade.add('duckpond',p=>{
  const w=kit(p,{horizon:'caf4fa',sky:'48a4df',sun:[.44,.85,-.72],shade:'b4c4ce',light:'fff0b5',
    water:0,range:77,reflect:true,radius:26,clouds:.6});
  const {rnd,tr,post,bar,box,bush,stone,pebble,ball,glow,at}=w;
  const gold='ffb713',snow='fff8dd',bill='ff8726',eye='182033',cream='ffed7d';
  const nest={x:0,z:10.42},duck={...nest,a:0},rocks=[],pollen=[],wake=[],path=[{...nest}];
  const chicks=[[-10,8],[-15,-2],[-7,-10],[8,-9],[15,-1],[10,8]].map(([x,z],i)=>({x,z,a:i*1.68,order:0}));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  let count=0,vx=0,vz=0,call=0,sub=0;
  let target=chicks[0],targetDistance=distance(duck,target);
  function willow(x,z,h){
    at(x,0,z,rnd(),0,0,()=>{
      post(0,1.6,0,.29,3.74,'755335',8,'column');
      for(let j=0;j<7;j++){
        const a=j*tau/7,h=2.71+.79*rnd();
        bar([0,1.63,0],[cos(a)*1.49,h,sin(a)*1.49],.16,'795b35',8,'column');
        bush(cos(a)*1.42,h,sin(a)*1.42,1.5,1.21,1.51,'91bb3a',a,.26,0,3);
        for(let k=0;k<4;k++){
          const b=a+k*.218,len=.84+rnd()*.72;
          bush(cos(b)*2.44,h-len*.46,sin(b)*2.44,.45,len,.45,k%2?'96cc4a':'75af37',b,.17,0,3);
        }
      }
      bush(0,3.94,0,1.96,1.37,1.94,'accc38',0,0,0,3);
    },h);
  }
  function lotus(x,z,r,bloom){
    w.pad(x,.041,z,r,rnd()*3);
    if(!bloom)return;
    for(let i=0;i<8;i++){
      const a=i*.785;
      pebble(x+sin(a)*r*.24,.144,z+cos(a)*r*.24,r*.124,r*.127,r*.27,i%2?'ffadbb':'fff3f1',a,-.52);
    }
    ball(x,.21,z,r*.179,.145,r*.17,gold);
  }
  function reeds(x,z,s){
    for(let i=0;i<9;i++){
      const a=rnd()*tau,h=s*(.52+.53*rnd());
      const u=x+cos(a)*rnd()*.56,v=z+sin(a)*rnd()*.56;
      bar([u,-.13,v],[u+.14,h,v],.028,'699142');
      if(i%3===0)pebble(u+.14,h,v,.072,.225,.072,'b46528',0,0,-.131);
      else stone(u,h*.32,v,.085,h*.54,.132,'85aa46',a,.167,0,3);
    }
  }
  w.fixed(()=>{
    w.water(0,0,0,64,57,'23bfa7');
    for(let i=0;i<58;i++){
      const a=i*tau/58,x=22.9*cos(a),z=17.36*sin(a);
      bush(x,-.68,z,3.93,1.74,3.28,'b7d855',a*.12,0,0,6);
      for(let j=0;j<4;j++)stone(x*.89+rnd()*1.02,.13,z*.89+rnd()*.88,.59+rnd(),.39+rnd()*.55,.82+rnd(),j%2?'ac9d82':'d1b289',rnd());
      if(i%5===0&&(z< -7||Math.abs(x)>20||z>15))willow(x*1.1,z*1.11,.91+rnd()*.56);
      else if(i%2===1&&(z< -5||Math.abs(x)>20||z>14))w.tree(x*1.28,.29,z*1.35,6+rnd()*4,'5ba37e');
      if(i%3===0){
        stone(x*1.96,0,z*2.1,7+rnd()*7,6+rnd()*11,8+rnd()*5,'629789',a);
        reeds(x*.88,z*.88,1.37);
      }
      if(i%2===0)lotus(x*.78,z*.75,rnd()*.58+.52,i%4===0);
    }
    for(let i=-4;i<=4;i++)w.cottage(i*3.6,1.14,-17.67,-i*.09,1.38,i%2?'e97037':'277a9d');
    for(const [x,z,r] of [[-6,3,1.48],[5.6,4.4,1.39],[.15,-5.57,1.66],[-10.7,-4.8,1.12],[10.7,-4.2,1.34]]){
      rocks.push({x,z,r});
      bush(x,.038,z,r,.78*r,r,'979483',rnd(),0,0,7);
      bush(x+.5*r,r*.48,z,.53*r,.41*r,.61*r,'9fc244',rnd(),0,0,6);
      stone(x-.78*r,.16,z,.54*r,.55*r,.63*r,'c5b594',.33);
      reeds(x+.44,z+.57,1.27);
      for(let j=0;j<4;j++)lotus(x+rnd()*1.89-1,z+r+.51+rnd()*2.12,.29+rnd()*.49,j===0);
    }
    for(let i=0;i<15;i++){
      const x=(i-7)*.64;
      box(x,.32,14.1,.61,.22,3.38,i%2?'cf914f':'b7773e',0,0,0,8);
    }
    for(const i of [-1,1]){
      for(const x of [-4.52,-2.22,2.22,4.52])post(x,.11,14.14+i*1.53,.18,1.42,'714531');
      reeds(i*4.98,12.49,1.64);
    }
    w.cottage(0,.43,15.24,pi,2.12,'df6340');
    w.cottage(-19.3,.42,-9.31,.89,1.63,'bd4f3f');
    for(let j=0;j<4;j++)w.cloud(-22+j*14,8+rnd()*6,-36,6+rnd()*5);
    w.balloon(-11,6.6,-21,1.59,'e35b33');
    for(let j=0;j<51;j++){
      const x=17*sin(j*2.64),z=12*cos(j*1.75);
      if(Math.hypot(x,z-10)<3||chicks.some(q=>Math.hypot(q.x-x,q.z-z)<1.37))continue;
      lotus(x,z,.38+rnd()*.52,j%4===0);
    }
  });
  for(let i=0;i<40;i++)pollen.push([rnd()*37-18.5,rnd()*4,rnd()*28-14]);
  function bird(x,z,a,s,young,t){
    const body=young?'ffcf38':snow,feather=young?'ffac22':'f4dca6';
    at(x,.24*s+.042*cos(t*4+s),z,a,.022*sin(t*4),.036*sin(t*3.2),()=>{
      ball(0,.19,.105,.649,.532,.877,body);
      pebble(0,.456,.78,.27,.178,.468,body,0,-.58);
      for(const i of [-1,1])pebble(i*.493,.226,.19,.213,.312,.587,feather,i*.085,-.17,i*.074);
      if(!young){
        ball(0,.697,-.398,.458,.19,.448,'e85336');
        pebble(.31,.632,-.126,.182,.15,.278,'e53c23',.7,-.36);
        ball(0,.548,-.765,.094,.111,.103,gold);
      }
      at(0,.99,-.464,.156*sin(t*1.9),.083+.18*cos(t*2.71)+(call>.75?.16:0),0,()=>{
        ball(0,0,0,.582,.545,.534,body);
        for(const i of [-1,1]){
          ball(i*.277,.033,-.443,.075,t%4.31>4.19?.014:.113,.069,eye);
          if(t%4.31<=4.19)ball(i*.277-.013,.073,-.502,.026,.028,.023,'ffffff',0,0,0,1);
          ball(i*.351,-.119,-.391,.086,.044,.048,'ffac7a');
        }
        ball(0,-.131,-.58,.286,.11,.281,bill);
        ball(0,-.215-(call>.74?.089:0),-.544,.25,.081,.245,'e56b24');
        for(const i of [-1,1])pebble(i*.103,-.051,-.687,.026,.023,.043,'834023');
        pebble(0,.491,.195,.152,.25,.079,body,0,.763);
        if(!young){
          w.post(0,.443,.059,.627,.088,'ffbb40');
          w.post(0,.573,.059,.391,.252,'ffd163',0,'drum');
          w.post(0,.527,.06,.405,.088,'ca422c');
          for(let i=0;i<6;i++)pebble(.408,.51+.095*sin(i*pi/3),.19+.095*cos(i*pi/3),.055,.072,.069,'fff8da');
          ball(.454,.51,.188,.075,.075,.075,'f08023');
        }
      });
    },s);
    w.halo(x,.026,z,.84*s,1.11*s,.49,'b5fff2',a,pi*.5,0,1);
  }
  const skiff=t=>({x:10.9*sin(t*.52),z:-1.26+1.13*sin(t*.93)});
  function draw(){
    const intro=p.time===0,t=p.time;
    const {x,z}=duck;
    w.begin(intro?[1.45,1.93,5.84]:[x*.95,8.35,Math.min(z+6.81,12.23)],
      intro?[.21,1.12,10.56]:[x,0,Math.min(z-.47,9.32)],intro?47:56,0,[x,1.23,z]);
    const b=skiff(t);
    at(b.x,.16+sin(t*3)*.053,b.z,pi*.5,0,.069*cos(t*2),()=>{
      pebble(0,0,0,.591,.322,1.626,'b8552b');
      box(0,.178,0,1,.142,2.52,'ffdfa6');
      post(0,1.25,0,.036,2,'5c3b23');
      for(let i=0;i<8;i++)box(0,.49+.19*i,.01+.064*i,.045,.21,1.18-.129*i,i%3?snow:'ef6247');
      box(0,2.17,-.214,.062,.229,.51,'ff6436');
    });
    for(const [X,h,Z] of pollen)glow(X+.87*sin(t*.8+Z),h+.34*cos(t*2+X),Z,.125,'fff7af',.83);
    w.circle(nest.x,.041,nest.z,2.16,count===6?'ffb142':'fdedb1');
    for(const q of wake){
      const age=q.t,r=.51+age*.67;
      w.halo(q.x,.034,q.z,r,r,.42,'9af1de',0,pi*.5,0,1);
    }
    if(call>0)w.circle(x,.08,z,4.24*(1-call)+.54,'fff7a2',.36);
    if(intro){
      bird(-1.74,10.05,-.89,.68,true,.3);
      bird(1.51,10.65,.71,.61,true,.77);
    }
    for(let i=0;i<chicks.length;i++){
      const q=chicks[i];
      bird(q.x,q.z,q.order?q.a:q.a+sin(t*.67)*.47,.57,true,t+i*.43);
      if(!q.order&&q===target&&!intro){
        w.circle(q.x,.054,q.z,1.07,'ffff5a',.52+.46*cos(t*5));
        glow(q.x,1.21,q.z,.67,'fff655',.52);
      }
    }
    bird(x,z,intro?-.13:duck.a,1,false,t);
    w.finish();
    if(!intro&&!p.free){
      const near=targetDistance<4.08;
      w.marker(target.x,1.57,target.z,near&&count<6?tr('呼唤','Call'):Math.ceil(targetDistance)+' m','#ffe056',true);
      const cx=847,cy=88,k=4.14;
      p.dot(cx,cy,89,'#103638b8',66);
      for(const rock of rocks)p.dot(cx+rock.x*k,cy+rock.z*k,k*rock.r,'#aeaea0');
      p.box(cx+b.x*k-6,cy+b.z*k-3,12,6,'#ed8952',2);
      p.box(cx-8,cy+nest.z*k,16,6,'#eba873',2);
      for(const q of chicks)if(!q.order)p.dot(cx+q.x*k,cy+q.z*k,4.5,'#ffde56');
      p.ring(cx+target.x*k,cy+target.z*k,8.7,'#fff38e',2.6);
      p.dot(cx+x*k,cy+z*k,5.9,'#113242');
      p.dot(cx+x*k,cy+z*k,4.5,'#ffffff');
    }
    p.stats(count+' / 6',Math.round(targetDistance)+' m',p.hard&&!p.free?w.clock(75-t):w.clock(t));
  }

  function update(dt){
    w.update(dt);
    const [ax,az]=w.directions(p.target,0,28);
    const current=(p.hard?.95:.31)*sin(p.time*.59+duck.z*.52);
    vx=mix(vx,ax*5.13+current,dt*5.5);vz=mix(vz,az*5.13,dt*5.5);
    duck.x+=vx*dt;duck.z+=vz*dt;
    if(Math.hypot(vx,vz)>.69)duck.a=turn(duck.a,Math.atan2(-vx,-vz),dt*10);
    const b=skiff(p.time);
    w.avoid(duck,b.x,b.z,1.98);
    for(const q of rocks)w.avoid(duck,q.x,q.z,q.r+.63);
    const edge=Math.hypot(duck.x/18.57,duck.z/12.79);
    if(edge>1){duck.x/=edge;duck.z/=edge;}
    if(duck.z>11.4&&Math.abs(duck.x)<5)duck.z=11.4;
    if(distance(duck,path[0])>.104){
      path.unshift({x:duck.x,z:duck.z});
      if(path.length>85)path.pop();
    }
    if((sub-=dt)<0){
      sub=.21;
      wake.push({x:duck.x+.44*sin(duck.a),z:duck.z+.44*cos(duck.a),t:0});
    }
    for(const q of wake)q.t+=dt;
    if(wake[0]?.t>.77)wake.shift();
    call=Math.max(0,call-dt);
    if(p.key('X')&&call===0){
      call=1;p.tone(649,.146,'triangle');
      for(const q of chicks){
        if(!q.order&&distance(q,duck)<4.08){
          q.order=++count;
          p.tone(727+42*count,.34);w.spark(q.x,.85,q.z,cream,17,2.67,6,.066);
          if(count===6)p.say(tr('到齐啦，回湖边小屋','All six! Return to the boathouse.'));
        }
      }
    }
    for(const q of chicks)if(q.order){
      let length=0,j=1;
      const stop=q.order*1.26;
      while(j<path.length-1&&length<stop){
        length+=distance(path[j],path[j-1]);j++;
      }
      const a=path[j-1],x=a.x-q.x,z=a.z-q.z;
      if(x*x+z*z>.01)q.a=turn(q.a,Math.atan2(-x,-z),dt*8);
      const k=Math.min(dt*7,dt*7.55/Math.max(.02,Math.hypot(x,z)));
      q.x+=x*k;q.z+=z*k;
    }
    target=w.nearest(chicks.filter(q=>!q.order),duck.x,duck.z)||nest;
    targetDistance=distance(duck,target);
    if(!p.free){
      if(count===6&&targetDistance<2.18)p.done(true,tr('一家团聚 · ','Reunited · ')+w.clock(p.time));
      else if(p.hard&&p.time>=75)p.done(false,tr('找到 ','Rescued ')+count+' / 6');
    }
  }
  return {draw,update};
});
})();
