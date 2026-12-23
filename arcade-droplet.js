/* A damped marble simulation on a tilting table. Each crystal also sets a checkpoint. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tint,tone}=Arcade3D;
const {abs,hypot,round}=Math;
Arcade.add('droplet',p=>{
  const w=kit(p,{sky:'398eaa',horizon:'fff0ca',sun:[-.4,.79,.42],light:'ffe1bf',shade:'9d92b0',range:71,
    radius:13,water:-3.34,reflect:true,grade:[.41,.46,1.12,.27]});
  const {tr,at,box,post,bar,pebble,ball,glow,rnd,stone}=w;
  const names=[tr('雨林','Grove'),tr('蒸汽','Steam'),tr('星际','Orbit')];
  const patterns=[
    ['*..*..E','.  .  .','.  |  .','.  .  .','S..*...'],
    ['..*  *E','. .  . ','. .....','.  |  .','S..*...'],
    ['*... .E','.  .  .','.. *.|*',' . .  .',' S.....']
  ];
  const palettes=[
    ['79bb66','ffd78b','997454','c1d553','1f8275','a3eef7'],
    ['ac6940','ffcc79','773e31','ff8e39','4e4650','ffa17c'],
    ['283a62','659fd9','2e255b','51ffdf','101435','534d94']
  ];
  const R=.372,spacing=2;
  let stage=0,lives=p.hard?3:6,gems,path,target,checkpoint,x,z,vx=0,vz=0,gx=0,gz=0;
  let voidTime=0,frozen=0,spin=0,guard=0,n=0,wait=0;
  const trail=[];
  function restore(){
    x=checkpoint.x;z=checkpoint.z;vx=vz=gx=gz=0;voidTime=0;trail.length=0;guard=.94;
  }
  function reset(){
    gems=[];path=[];n=0;
    patterns[stage].forEach((row,i)=>[...row].forEach((ch,j)=>{
      if(ch===' ')return;
      const q={x:(j-3)*spacing,z:(i-2)*spacing,ch};
      path.push(q);
      if(ch==='S')checkpoint=q;else if(ch==='*')gems.push(q);else if(ch==='E')target=q;
    }));
    restore();
    const [,light,,,sky,horizon]=palettes[stage];
    Object.assign(w.options,{light:stage===2?'8beeff':'fff1c3',sky,horizon,stars:stage===2?.95:0,clouds:stage===2?0:.75});
  }
  reset();
  const floor=(x,z)=>patterns[stage][round(z/spacing)+2]?.[round(x/spacing)+3];
  const supported=()=>Boolean(floor(x,z)&&floor(x,z)!==' ');
  const marble=(o)=>hypot(o.x-x,o.z-z);
  const angle=()=>p.time*(p.hard?2.23:1.66);
  function update(dt){
    w.update(dt);guard-=dt;frozen-=dt;wait-=dt;
    if(p.hard&&p.time>=95){p.done(false,names[stage]+' · '+n+' / 3');return;}
    if(frozen>0)return;
    if(p.pressed('V')&&!voidTime){restore();return;}
    if(voidTime){
      voidTime+=dt;
      if(voidTime>.522){
        lives--;if(!lives){p.done(false,names[stage]+' · '+n+' / 3');return;}
        restore();p.tone(312,.223);
      }
      return;
    }
    const [dx,dz]=w.directions(p.target);
    const brake=p.key('X');
    gx=mix(gx,brake?0:dx,.142);gz=mix(gz,brake?0:dz,.142);
    vx=(vx+gx*dt*14.22)*(brake?.744:.968);vz=(vz+gz*dt*14.22)*(brake?.744:.968);
    const v=hypot(vx,vz);
    if(v>6.64){vx*=6.64/v;vz*=6.64/v;}
    x+=vx*dt;z+=vz*dt;
    spin+=v*dt/R;
    // A soft curb runs around the outside only. Missing inner tiles are holes.
    if(abs(x)>6.63){x=Math.sign(x)*6.63;vx*=-.38;}
    if(abs(z)>4.63){z=Math.sign(z)*4.63;vz*=-.38;}
    for(const q of path)if(q.ch==='|'&&guard<=0){
      const a=angle(),r=limit((x-q.x)*cos(a)-(z-q.z)*sin(a),-1.029,1.029);
      const dx=x-q.x-r*cos(a),dz=z-q.z+r*sin(a),d=hypot(dx,dz)||.001;
      if(d<.43){
        const fx=dx/d,fz=dz/d,force=Math.max(0,-fx*vx-fz*vz)*1.331+1.05;
        x+=fx*(.431-d);z+=fz*(.431-d);vx+=fx*force;vz+=fz*force;
        if(wait<=0){p.tone(194,.09);wait=.16;}
      }
    }
    if(!supported()){
      voidTime=dt;p.tone(114,.311);return;
    }
    for(const gem of gems)if(!gem.got&&marble(gem)<.742){
      gem.got=true;checkpoint=gem;n++;
      w.spark(gem.x,.76,gem.z,'fff498',16,2.541,5);p.note(440*2**(n/4),.62);
    }
    if(v>.38)trail.unshift({x,z});
    if(trail.length>18)trail.pop();
    if(marble(target)<.705&&n===gems.length){
      if(stage===2)p.done(true,tr('水晶 9 / 9','Crystals 9 / 9')+' · '+w.clock(p.time));
      else{stage++;reset();p.say(names[stage],.91);frozen=.44;p.tone(785,.333);}
    }
  }
  function cog(x,y,z,r,a,col){
    at(x,y,z,a,0,0,()=>{
      w.loop(0,0,0,r*.7,r*.7,r,col,0,pi/2,0,4);
      for(let j=0;j<14;j++){
        const theta=j*tau/14;
        box(r*.871*sin(theta),0,r*.871*cos(theta),r*.172,.31,r*.396,col,theta,0,0,4);
      }
      for(let j=0;j<3;j++)box(0,0,0,r*.16,.24,r*1.4,col,j*pi/3);
      post(0,0,0,r*.19,.47,col,4);
    });
  }
  const details=Array.from({length:64},(_,i)=>({x:sin(i*2.44)*(8+rnd()*9),z:cos(i*2.44)*(6+rnd()*7),r:.61+rnd()*2.37}));
  function surroundings(t,palette){
    if(stage!==2)w.water(0,-3.34,0,131,136,stage?'792d3a':'22abae');
    for(const [i,q] of details.entries()){
      const {x,z,r}=q;
      if(abs(x)<8.82&&abs(z)<6.61||z>3&&abs(x)<10.84)continue;
      if(stage===0){
        stone(x,-2.97,z,r,r*1.346,r,'59645c',i,0,.22,7);
        if(z<3.56||abs(x)>9.33){
          w.tree(x,-1.761,z,1.23+r*1.73,'388961');
          w.bush(x+.149,-1.13,z,.872,.719,1.027,'9ab841');
        }
      }else if(stage===1){
        if(i%3===0)cog(x,-1.76,z,r,-t*.42+i,i%2?'d2833d':'623231');
        else{
          post(x,-2.82,z,.417,r,'965028',4);
          post(x,-2.82+r*.5,z,.537,.213,'d28533',4);
        }
      }else{
        stone(x,-2+sin(t*.54+i),z,r*.81,r*.528,r*.77,i%2?'493366':'3f4a8c',i+t*.074,.32);
        glow(x,-1.21,z,.57,palette[3],.71);
      }
    }
    if(stage===2)for(let i=0;i<146;i++)glow(18*sin(i*1.52),-9.8,15*cos(i*6.72),.13,'fffddd',.91);
  }
  function draw(){
    const t=p.time,palette=palettes[stage],a=angle();
    const [face,gold,edge,col]=palette;
    const Y=R+.077-16*voidTime*voidTime;
    w.begin(t?[0,16.32,8.53]:[-10.12,9.61,11.84],t?[0,.352,.36]:[-1.01,.03,.261],t?39:43);
    surroundings(t,palette);
    at(0,0,0,0,gz*.112,-gx*.112,()=>{
      for(const q of path){
        const {x,z}=q;
        w.bevel(x,-.612,z,1.986,1.08,1.981,edge,0,0,0,7);
        w.slab(x,-.104,z,1.989,.317,1.984,face,0,0,0,stage===2?4:7);
        for(let i=0;i<4;i++){
          const dx=round(sin(pi/2*i)),dz=round(cos(pi/2*i)),ch=floor(x+dx*2,z+dz*2);
          if(ch&&ch!==' ')continue;
          const rail=abs(x+dx*2)>6||abs(z+dz*2)>4;
          box(x+dx*.934,rail?.157:.059,z+dz*.934,1.94,rail?.328:.056,.132,rail?gold:col,i*pi/2,0,0,stage===2?1:4);
        }
        if(q.ch==='|'){
          box(x,.278,z,2.21,.3,.184,'f26338',a);post(x,.243,z,.234,.58,edge);post(x,.564,z,.216,.11,gold);
        }
        if(q.ch==='*'){
          w.circle(x,.084,z,.612,q.got?'68ffb6':'ffe883');
          if(!q.got)w.shard(x,.795+.174*sin(t*3+x),z,1.034,'ff9826');
        }
        if(q.ch==='E'){
          const c=n===3?'6effd4':'526478';
          post(x,.093,z,.768,.081,'192659');
          for(let i=0;i<3;i++)w.ring(x,.172,z,.673-.18*i,.673-.18*i,.496,c,0,pi/2,0,1);
          if(n===3){glow(x,.824,z,1.11,c,.68,2.071);w.pointLight(x,1.17,z,4,c);}
          else for(let j=0;j<3;j++)bar([x-.5+j*.453,.189,z-.55],[x-.5+j*.453,.187,z+.55],.046,j<n?'55ffbe':'feb258');
        }
      }
      for(let i=2;i<trail.length;i+=2){
        const q=trail[i],r=.16-i*.007;
        pebble(q.x,.151,q.z,r,r*.54,r,'a5f4ff',0,0,0,14);
      }
      ball(x,Y,z,R,R,R,'1ab4fb',0,0,0,14);
      pebble(x-.094,Y+.229,z+.191,.081,.044,.091,'eeffff',0,.142,0,1);
      w.halo(x,Y,z,.412,.411,.411,'b5fbff',spin,.32,0,1);
      w.pointLight(x,Y+.14,z,1.86,'25e4ff',1.07);
      if(!voidTime&&p.key('X'))w.circle(x,.123,z,.612,'fff580');
    });
    w.finish();
    p.stats(names[stage]+' '+(stage+1),n+' / 3',lives);
    if(!t)return;
    p.box(17,18,141,51,'#142a39d9',15);
    p.text(w.clock(p.hard?95-t:t),88,45,23);
    p.dot(890,456,42,'#10243fba');p.ring(890,456,41,'#fff5cc',2);
    p.line('#d8faee',3,890,456,890+vx*4.6,456+vz*4.6);p.dot(890+gx*31,456+gz*31,6,'#7ff6ff');
    if(n===3)w.marker(target.x,.632,target.z,tr('泉眼','Spring'),'#70ffe6',true);
  }
  return {draw,update};
});
})();
