/* Twelve local players, swept paint shots, angled cover and a single contested pad. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,turn,tone,tint}=Arcade3D;
const {abs,hypot}=Math;
Arcade.add('paintball',p=>{
  const w=kit(p,{sky:'4aa6e1',horizon:'ffe1b5',light:'ffe1b4',shade:'9b9fb1',sun:[-.55,.83,.5],
    glow:.48,range:83,radius:21,cutaway:1,grade:[.41,.51,1.22,.15]});
  const {at,box,post,pebble,ball,bush,bevel,bar,tr,rnd,glow}=w;
  const hues=['179deb','ed4336'],caps=['62e6ff','ffd450'],dark='272847',white='fffee8',ground='e6d4a6';
  const teams=[],ammo=[],marks=[],squares=[],score=[0,0],num=[0,0],goal=p.hard?80:60;
  const hero=()=>teams[0],range=3.87,br=14,walkway=12.6;
  const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
  let sprint=0,dash=0,axis=[0,-1],hurt=0,kill=0,hits=0,control=-1,auto=null,stuck=0,hinted=false;
  function start(b){
    const side=b.team?-1:1;
    Object.assign(b,{x:[0,-3,3,-7,7,0][b.j]*side,z:(b.j===5?12.4:10.4)*side,
      a:b.team?pi:0,shield:1.14,hp:b.hero?7:4,cd:.35+b.j*.077,out:0,vx:0,vz:0,flash:0,life:0,step:0,head:null});
  }
  for(let i=0;i<12;i++){
    const b={j:i%6,team:i>=6?1:0,hero:i===0,strafe:i%2?1:-1};
    start(b);teams.push(b);
  }
  for(const s of [-1,1]){
    for(const [x,z,a,b] of [[-3.7,6.15,1.46,1.05],[3.22,7.59,1.24,.89],[7.35,3,1.31,1.65],
      [-9.32,7.14,1.82,.812],[9.52,9.22,.93,1.46],[5.71,-1.78,1.03,.961],[.18,-5.17,.82,.65]]){
      squares.push({x:x*s,z:z*s,a,b,h:a>1.41?2.36:1.54,c:s>0?0:1});
    }
  }
  function block(x,z,r=0){
    return squares.find(q=>abs(x-q.x)<q.a+r&&abs(z-q.z)<q.b+r);
  }
  function visible(a,b) {
    const n=Math.ceil(dist(a,b)/.34);
    for(let i=1;i<n;i++)if(block(mix(a.x,b.x,i/n),mix(a.z,b.z,i/n),.02))return false;
    return true;
  }
  function collide(b){
    for(const c of squares){
      const x=b.x-c.x,z=b.z-c.z,dx=c.a+.397-abs(x),dz=c.b+.397-abs(z);
      if(dx>0&&dz>0){if(dx<dz)b.x+=Math.sign(x||1)*dx;else b.z+=Math.sign(z||1)*dz;}
    }
    b.x=limit(b.x,-walkway,walkway);b.z=limit(b.z,-br,br);
  }
  // Waypoints at the four expanded corners let bots round obstacles without oscillating.
  const nodes=[];
  for(const q of squares)for(const x of [-1,1])for(const z of [-1,1]){
    const v={x:q.x+x*(q.a+.62),z:q.z+z*(q.b+.62)};
    if(!block(v.x,v.z,.52))nodes.push(v);
  }
  function clearPath(a,b){
    const count=Math.ceil(dist(a,b)/.3);
    for(let j=1;j<count;j++)if(block(mix(a.x,b.x,j/count),mix(a.z,b.z,j/count),.425))return false;
    return true;
  }
  const links=nodes.map(a=>nodes.map(b=>a!==b&&clearPath(a,b)?dist(a,b):Infinity));
  function via(b,target){
    if(clearPath(b,target))return target;
    const costs=nodes.map(q=>clearPath(q,target)?dist(target,q):Infinity),seen=new Set();
    let next=null,best=Infinity;
    for(let step=0;step<nodes.length;step++){
      let min=best,k=-1;
      for(let i=0;i<nodes.length;i++)if(costs[i]<min&&!seen.has(i)){k=i;min=costs[i];}
      if(k===-1)break;
      if(min+dist(b,nodes[k])<best&&clearPath(b,nodes[k])){best=min+dist(b,nodes[k]);next=nodes[k];}
      seen.add(k);
      for(let i=0;i<nodes.length;i++)costs[i]=Math.min(costs[i],min+links[k][i]);
    }
    return next||target;
  }
  function mark(x,z,c,r=1){
    marks.push({x,z,c,r,a:w.fx()*tau});
    if(marks.length>99)marks.shift();
  }
  function tag(b,shot) {
    b.hp--;b.flash=.119;
    if(b.hero){hurt=.32;p.tone(136,.098);}
    if(shot.source.hero){hits++;p.tone(632,.051);}
    w.spark(b.x,1,b.z,hues[shot.source.team],9,2.59,8,.119,false);
    if(b.hp>0)return;
    mark(b.x,b.z,hues[shot.source.team],1.51);
    score[shot.source.team]+=2;
    if(shot.source.hero){kill++;p.say(tr('标记对手  +2','Tagged  +2'),.536);}
    b.out=b.hero?2.22:(p.hard&&b.team?2.38:3.23);
    if(b.hero){p.say(tr('正在返场','Respawning'),1.9);p.tone(93,.42);}
  }
  function update(dt){
    w.update(dt);hurt-=dt;sprint-=dt;dash-=dt;
    num.fill(0);auto=null;
    for(const b of teams){
      if(b.out>0){b.out-=dt;if(b.out<=0)start(b);continue;}
      b.life+=dt;b.shield-=dt;b.cd-=dt;b.flash-=dt;
      const team=b.team,foes=teams.filter(q=>q.team!==team&&q.out<=0&&q.shield<=0&&dist(q,b)<15.6&&visible(q,b))
        .sort((c,d)=>dist(c,b)-dist(d,b));
      const foe=foes[0];
      let dx,dz,v;
      if(b.hero){
        [dx,dz]=w.directions(p.target,0,94);auto=foe;
        if(p.pressed('V')&&sprint<=0){
          axis=hypot(dx,dz)>.3?[dx,dz]:[-sin(b.a),-cos(b.a)];
          sprint=3.65;dash=.224;b.shield=.231;p.tone(392,.11);
        }
        if(dash>0)[dx,dz]=axis;
        v=dash>0?16.5:6.5;
        if(!hinted){
          const blocked=block(b.x+dx*.32,b.z+dz*.32,.396);
          stuck=blocked&&hypot(dx,dz)>.4?stuck+dt:0;
          if(stuck>.68){
            hinted=true;
            p.say(tr('绕过箱子，占领中央圆圈','Go around cover to take the centre'),1.6);
          }
        }
      }else{
        const k=team?1:-1,j=b.j,t=p.time;
        const probe=b.life<1.09&&(j===3||j===4);
        const radius=probe?7.5:j>=4?4.63:j===3?3.46:2.46;
        const a=j*2.396+t*.394*b.strafe+team*pi;
        if(!b.head||t>b.think||dist(b,b.head)<.36){
          b.think=t+.54;
          const goal=probe?{x:j===3?-8*k:8*k,z:-4*k}:{x:radius*cos(a),z:radius*sin(a)};
          b.head=via(b,block(goal.x,goal.z,.53)?{x:goal.x*.65,z:goal.z*.65}:goal);
        }
        dx=b.head.x-b.x;dz=b.head.z-b.z;
        const m=Math.max(.59,hypot(dx,dz));dx/=m;dz/=m;
        v=team?(p.hard?4.73:4.32):4.09;
      }
      b.vx=mix(b.vx,dx*v,b.hero&&dash>0?.68:.23);b.vz=mix(b.vz,dz*v,b.hero&&dash>0?.68:.23);
      b.step+=dt*hypot(b.vx,b.vz)*2.68;
      b.x+=b.vx*dt;b.z+=b.vz*dt;
      for(const o of teams)if(b!==o&&o.out<=0&&dist(b,o)<.812)w.avoid(b,o.x,o.z,.813);
      collide(b);
      if(hypot(b.x,b.z)<range)num[team]++;
      let direction=hypot(dx,dz)>.071?Math.atan2(-dx,-dz):b.a;
      if(foe){
        const span=dist(b,foe)/(b.hero?25:17);
        const lead=b.hero?.883:team&&p.hard?.58:.39;
        direction=Math.atan2(b.x-foe.x-foe.vx*span*lead,b.z-foe.z-foe.vz*span*lead);
      }
      b.a=turn(b.a,direction,b.hero?.372:.278);
      if(b.cd<=0&&(b.hero?p.key('X')||p.target:foe)){
        const a=direction+(b.hero?0:(w.fx()-.5)*(team&&p.hard?.154:.38));
        const speed=b.hero?25:17;
        ammo.push({x:b.x,z:b.z,vx:-sin(a)*speed,vz:-cos(a)*speed,source:b,t:.91});
        b.cd=b.hero?.165:team&&p.hard?.68:.813;
        if(b.hero)p.tone(308,.057,'triangle');
      }
    }
    for(let i=ammo.length-1;i>=0;i--){
      const q=ammo[i];
      q.t-=dt;let dead=q.t<=0;
      for(let j=0;j<2&&!dead;j++){
        q.x+=q.vx*dt*.5;q.z+=q.vz*dt*.5;
        if(block(q.x,q.z)||abs(q.x)>walkway||abs(q.z)>br){
          w.spark(q.x,.91,q.z,hues[q.source.team],3,1.32,6,.091,false);
          mark(q.x,q.z,hues[q.source.team],.541);dead=true;break;
        }
        const target=teams.find(b=>b.out<=0&&b.shield<=0&&b.team!==q.source.team&&dist(q,b)<.571);
        if(target){tag(target,q);dead=true;}
      }
      if(dead)ammo.splice(i,1);
    }
    control=num[0]===num[1]?-1:num[0]>num[1]?0:1;
    if(control!==-1)score[control]+=dt*2.39;
    if(Math.max(...score)>=goal||p.time>=96)
      p.done(score[0]>score[1]&&score[0]>=goal,tr('标记 ','Tags ')+kill+'  ·  '+tr('命中 ','Hits ')+hits);
  }
  w.fixed(()=>{
    box(0,-.286,0,28,.571,30,ground,0,0,0,7);
    for(let j=-6;j<=6;j++)for(const a of [0,pi/2]){
      const off=j*2;
      box(a?off:0,.004,a?0:off,.042,.012,26,'fff8da',a);
    }
    for(const k of [-1,1]){
      const c=k===1?hues[0]:hues[1];
      box(0,.503,14.62*k,27,1.196,.42,c);
      box(0,.006,12.56*k,26,.019,3.74,tint(c,ground,.42));
      box(13.29*k,.511,0,.554,1.26,29,white);
      for(let j=-6;j<=6;j++){
        const h=4+rnd()*14;
        for(const a of [0,pi/2])at(0,0,0,a,0,0,()=>{
          box(4.2*j,-4,k*(24+rnd()*7),4.17,h+15,6,j%2?'9070b8':'6197ce');
          // The following camera crosses the near end line. Keep floodlights
          // on the far and side walls, outside its route back to the spawn.
          const near=!a&&k>0;
          box(3*j,near?.56:2.18,17*k,2.967,near?1.18:4.44,.66,j%2?'65bcdc':'e0a05f');
          if(near)return;
          post(3*j,4.57,k*15.331,.09,9.52,dark,0,'pole');
          if(j%3===0){
            box(3*j,7.461,15.331*k,1.78,1.031,.48,dark);
            for(let i=-1;i<=1;i++)box(3*j+i*.544,7.461,k*15.051,.372,.761,.11,'fff3be',0,0,0,1);
          }
        });
      }
      if(k<0)for(let j=0;j<8;j++)box(0,1.139+j*.465,14.61*k,27,.023,.028,'364065');
    }
    for(const {x,z,a,b,h,c} of squares){
      bevel(x,h*.5,z,2*a,h,2*b,hues[c]);
      box(x,h*.722,z,2*a+.031,.231,2*b+.033,white);
      box(x,h+.011,z,2*a-.233,.084,2*b-.233,tint(hues[c],white,.3));
      for(const i of [-1,1]){
        box(x+i*(a-.23),h*.5,z,.149,h*.83,2*b+.081,dark);
        for(const k of [-1,1])box(x,h*.39,z+k*(b+.011),.428,.432,.032,caps[c],0,0,pi*.25);
      }
    }
    for(let j=0;j<21;j++){
      const a=rnd()*tau,r=10+rnd()*3.4;
      for(let i=0;i<6;i++)pebble(cos(a)*r+rnd(),.022,sin(a)*r+rnd(),.286,.018,.272,hues[j%2]);
    }
  });
  function runner(b,t){
    const colour=b.flash>0?white:hues[b.team],top=b.hero?yellow:caps[b.team];
    at(b.x,.021+abs(sin(b.step))*.039,b.z,b.a,0,0,()=>{
      for(const i of [-1,1]){
        const s=sin(b.step)*i*.214;
        bar([i*.146,.645,0],[i*.167,.104,s],.113,dark);
        bevel(i*.167,.118,s-.066,.241,.2,.352,top);
      }
      bevel(0,.852,0,.67,.694,.491,colour);
      bevel(0,.862,.287,.511,.507,.246,dark);
      box(0,.904,.423,.342,.181,.039,top);
      for(const v of [-1,1]){
        bar([.351*v,1.03,0],[.26*v,.817,-.329],.111,colour);
        bar([.263*v,.846,-.316],[.211,.92,-.513],.09,dark);
      }
      bevel(.276,.97,-.639,.227,.279,.741,dark);
      w.pole(.276,1,-1.008,.11,.313,.106,colour,0,pi*.5);
      ball(.276,1.169,-.734,.164,.118,.168,top);
      ball(0,1.427,0,.417,.41,.432,colour);
      pebble(0,1.39,-.24,.438,.201,.296,dark,0,0,0,4);
      ball(0,1.391,-.317,.396,.119,.241,top,0,0,0,4);
      box(0,1.448,-.544,.196,.032,.01,white,0,0,.192,1);
      for(const d of [-1,1])pebble(d*.391,1.403,.006,.082,.187,.188,'f9efd2');
      if(b.hero){
        bevel(0,1.781,0,.19,.204,.678,yellow,0,.06);
        for(let i=0;i<3;i++)post(i*.122-.122,1.928,0,.048,.284,yellow,0,'pole');
      }
      if(b.shield>0&&t>0)w.circle(0,.044,0,.746,top);
    });
  }
  const yellow='ffdc29';
  function draw(){
    const t=p.time,b=hero(),focus=t?[b.x,1,b.z]:[0,1,5];
    const cam=t?[b.x*.88,8.77,b.z+8.24]:[-4.54,3.62,14.17];
    w.begin(cam,t?[.851*b.x,.792,b.z-Math.min(3.317,b.z*.384+1.83)]:[.51,1.37,6.15],t?56:41,hurt>0?.016*sin(t*81):0,focus);
    const col=control<0?'fff1ac':hues[control];
    post(0,.044,0,range,.065,tint(col,ground,.64));
    w.circle(0,.089,0,range,col);
    for(let i=0;i<12;i++){
      const a=i*pi/6;
      post(sin(a)*range,.155,cos(a)*range,.137,.34,col,1,'pole');
    }
    for(const m of marks){
      pebble(m.x,.097,m.z,.68*m.r,.021,.46*m.r,m.c,m.a);
      for(let i=0;i<3;i++)pebble(m.x+sin(m.a+i)*m.r*.666,.093,m.z+cos(m.a+i)*m.r*.666,.226*m.r,.019,.17*m.r,m.c,m.a);
    }
    for(const q of teams)if(q.out<=0&&(t||q.j>0))runner(q,t);
    if(!t){
      runner({...b,x:-1.42,z:9.16,a:2.3,step:.92},0);
      runner({...teams[8],x:1.72,z:8.167,a:3.42,step:1.32},0);
    }
    if(b.out<=0&&t)w.circle(b.x,.115,b.z,.657,'fff9e3');
    for(const q of ammo){
      const c=hues[q.source.team];
      ball(q.x,.968,q.z,.154,.153,.142,c,0,0,0,1);
      bar([q.x,.968,q.z],[q.x-.031*q.vx,.968,q.z-.031*q.vz],.043,c,1);
      glow(q.x,.966,q.z,.54,c,.602);
    }
    w.finish();p.stats(Math.floor(score[0]),Math.floor(score[1]),Math.max(0,b.hp));
    if(!t)return;
    for(const actor of teams)if(actor.out<=0&&!actor.hero){
      const v=w.project(actor.x,2.23,actor.z);
      if(v.d<1.31||v.y<76||v.y>519||v.x<7||v.x>953||v.x>782&&v.y<163)continue;
      p.box(v.x-19,v.y,38,7,'#283552',3);
      p.box(v.x-18,v.y+1,9*actor.hp,5,actor.team?'#ff6546':'#56dfed',3);
      if(actor===auto)p.ring(v.x,v.y+v.s*.878,Math.max(9,v.s*.685),'#fff9da',2);
    }
    p.box(317,17,326,54,'#182040e0',15);
    p.text(Math.floor(score[0]),359,46,28,'#66e7ff');p.text(Math.floor(score[1]),602,46,28,'#ff7958');
    p.text(control<0?tr('争夺中','Contested'):control?tr('红队占领','Red holds'):tr('蓝队占领','Blue holds'),480,46,20);
    p.box(797,19,141,141,'#19243fcf',16);
    p.dot(868,89,18,'#'+col+'77');
    for(const q of squares)p.box(868+(q.x-q.a)*4.5,89+(q.z-q.b)*4.5,q.a*9,q.b*9,'#8687a5');
    for(const q of teams)if(q.out<=0)p.dot(868+q.x*4.5,89+q.z*4.5,q.hero?6:3.91,q.hero?'#fff':q.team?'#ff6733':'#30cdff');
    if(b.out>0){p.box(387,239,186,62,'#181929e5',14);p.text(tr('返场  ','Return  ')+Math.ceil(b.out),480,271,25);}
    else if(hurt>0){
      const g=p.c.createRadialGradient(480,270,212,480,270,555);g.addColorStop(0,'#ff402000');g.addColorStop(1,'#f5322059');
      p.box(0,0,960,540,g);
    }
    p.box(17,18,138,51,'#151d37dc',14);p.text(w.clock(96-t),88,43,22);
    w.gauge(22,502,179,b.hp/7,'#66f0bf',tr('护甲','Armour'));w.gauge(235,502,162,1-sprint/3.65,'#ffdf50',tr('冲刺','Dash'));
  }
  return {draw,update};
});
})();
