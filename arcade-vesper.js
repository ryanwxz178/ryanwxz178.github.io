/* Moonbell Knight. Enemy attacks lock onto a world position before the hit. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,ramp,mix,turn,tint,tone}=Arcade3D;
Arcade.add('vesper',p=>{
  const w=kit(p,{sky:'151232',horizon:'341d55',light:'f2d7ff',shade:'9694bd',sun:[.73,.65,-.4],
    range:67,radius:19,glow:.08,clouds:0});
  const {ball,pebble,stone,box,bevel,at,ring,bar,halo,glow,post,rnd,tr}=w;
  const night='17152e',onyx='242140',slate='51466a',pearl='e5effd',gold='ffb752',jade='68fbef',red='ff3366';
  const glass=['15bade','5455ff','af5ddd','ec607e','ffc257','f67c99','9b5aea','4882ff'];
  const candles=[],motes=[],ghosts=[],sigils=[];
  const hero={x:0,z:1,angle:0,step:0,hp:8,walk:0};
  let inv=0,dash=0,ready=0,dx=0,dz=0,swing=0,attack=0,delay=0,combo=0,guard=0,hurt=0;
  const guardians=[-7.5,-19,-30].map((z,i)=>{
    const max=(p.hard?10:7)+i*3;
    return {x:0,z,home:z,hp:max,max,angle:pi,reach:2.38+.25*i,step:0,walk:0,cool:.66,charge:0,hit:0,land:0,fell:0,spells:0};
  });
  // Two intersecting arcs form each lancet arch.
  function arch(x,y,z,width,r,col,trim=false){
    const base=width*.67,s=base+width;
    for(const i of [-1,1]){
      let a=[x+i*width,y,z];
      for(let j=1;j<=9;j++){
        const theta=j/9*Math.acos(base/s),b=[x+i*(cos(theta)*s-base),y+sin(theta)*s,z];
        bar(a,b,r,col);
        if(trim)bar([a[0],a[1],z+r],[b[0],b[1],z+r],r*.2,'cc925e');
        a=b;
      }
    }
  }
  function rose(cx,cy,z,r,offset){
    at(cx,cy,z,0,0,0,()=>{
      w.wheel(0,0,0,1.02,.13,1.02,night,0,pi*.5);
      for(let i=0;i<20;i++){
        const a=tau*i/20;
        at(0,0,0,0,0,a,()=>{
          w.mesh('spire',0,.665,.071,.122,.58,.053,glass[(i+offset)%8],pi*.25,0,pi,1);
          w.mesh('spire',0,.794,.072,.115,.211,.041,glass[(i+offset+1)%8],pi*.25,0,0,1);
          if(i%2===0){
            bevel(0,.349,.09,.145,.29,.03,i%4?'ff936f':'79beff',0,0,0,1);
            ring(0,.348,.107,.09,.161,.1,gold,0,0,0,1);
          }
          pebble(0,.925,.068,.064,.05,.039,i%3?'ffe267':'87ffff',0,0,0,1);
        });
      }
      for(const k of [1,.893,.514,.205])halo(0,0,.108,k,k,k,gold,0,0,0,1);
      ring(0,0,0,1.059,1.059,1.059,slate);
      w.wheel(0,0,.106,.194,.039,.194,'fff4ad',0,pi*.5,0,1);
      pebble(.059,.036,.147,.147,.149,.031,'7e55d1',0,0,0,1);
    },r);
  }
  function candle(x,y,z,h){
    post(x,y+.5*h,z,.067,h,'f3b379');
    post(x,y+.042,z,.126,.084,gold);
    candles.push([x,y+h+.116,z]);
  }
  w.fixed(()=>{
    box(0,-.39,-18,20,.62,56,night);
    for(let i=-40;i<=9;i++){
      for(let j=-9;j<=9;j++){
        const col=(i+j)%2?'434062':'302c4e';
        box(j,-.072,i,.98,.141,.98,col,0,0,0,4);
      }
    }
    box(0,.019,-15,4,.04,49,'8a1b48');
    for(const i of [-1,1]){
      for(const a of [1.68,1.91])box(i*a,.047,-15,.049,.019,49,gold);
      for(let j=-36;j<=6;j+=2){
        box(i*1.8,.064,j,.146,.016,.146,gold,pi*.25);
        box(i*5.75,.22,j,.46,.44,2.02,slate);
      }
      box(i*9.7,8,-16,1,22,51,night);
    }
    for(const q of guardians){
      w.circle(0,.074,q.home,3.3,'e8a251');w.circle(0,.076,q.home,3.61,'a86d54');
      for(let j=0;j<24;j++){
        const a=j*pi/12;
        box(3.46*sin(a),.087,q.home+3.46*cos(a),.154,.021,.154,gold,a+pi/4);
      }
    }
    for(let k=0;k<9;k++){
      const z=6-k*5.58;
      if(k%2===0)arch(0,6.8,z,6.2,.31,'665478',true);
      for(const i of [-1,1]){
        const x=i*6.21;
        post(x,3.55,z,.73,7.2,'494063',7,'column');
        for(let j=0;j<7;j++){
          const u=tau*j/7;
          post(x+cos(u)*.65,3.47,z+.65*sin(u),.148,6.8,'706282',7,'pole');
        }
        for(const h of [.54,.81,5.55,6.51,6.81]){
          post(x,h,z,.93,h===.54?1.1:.216,slate);
          post(x,h+.123,z,.952,.065,'c68e59');
        }
        for(let j=0;j<4;j++)candle(i*(4.46+j*.268),0,z+.346*cos(j*2.42),.34+.44*rnd());
        at(i*8.99,0,z-2.77,-i*pi/2,0,0,()=>{
          arch(0,6,0,2.07,.19,slate,true);
          for(let j=-3;j<=3;j++){
            const height=7.64-.77*Math.abs(j);
            box(j*.546,1.31+height*.5,-.045,.46,height,.13,glass[(k+Math.abs(j))%8],0,0,0,1);
            for(let m=1;m<7;m++){
              const a=m*.92+1.28;
              if(a>height+1.05)break;
              box(j*.546,a,.029,.341,.341,.06,glass[(m+Math.abs(j)*2+k)%8],0,0,pi/4,1);
              box(j*.546,a-.44,.049,.502,.044,.05,onyx);
            }
          }
          rose(0,6.81,.2,1.04,k+2);
        });
        // Polished patches of window colour falling across the stones.
        for(let m=0;m<4;m++)for(let j=0;j<7;j++){
          const col=glass[(m+j+k)%8];
          box(i*(2.38+m*.76),.009,z-1.11-j*.46-.146*m,.69,.013,.398,tint('252342',col,.41),0,0,0,1);
        }
      }
    }
    box(0,14.6,-16,21,.85,52,night);
    for(const z of [-9.4,-21,-37.5]){
      for(const i of [-1,1])box(4.63*i,6.43,z,3.72,13,.81,onyx);
      box(0,10.17,z,12.7,7.86,.82,onyx);
      arch(0,2.81,z+.43,2.79,.26,slate,true);
      for(const i of [-1,1]){
        post(i*2.89,1.46,z+.56,.304,2.94,slate);
        post(i*2.89,.34,z+.56,.436,.69,'76637a');
        post(i*2.89,2.77,z+.56,.394,.17,gold);
        for(let n=0;n<3;n++){
          const h=4.6-Math.abs(n-1)*.84;
          box(i*(3.76+n*.75),h*.5+2.1,z+.418,.54,h,.083,glass[n*2],0,0,0,1);
          w.mesh('spire',i*(3.76+n*.75),2.31+h,z+.454,.39,.56,.024,glass[n*2],pi*.25,0,0,1);
          for(let j=0;j<6;j++)box(i*(3.76+n*.75),2.4+j*.59,z+.498,.56,.07,.07,slate);
        }
        for(let j=0;j<5;j++)candle(i*(3.28+j*.29),0,z+.72+.43*rnd(),.4+rnd()*.91);
      }
      rose(0,9.38,z+.81,2.82,z===-9.4?1:3);
      for(const i of [-1,1])rose(4.53*i,8.66,z+.69,1.34,2);
      sigils.push(z);
    }
    box(0,7,-39,18,16,.75,night);
    for(let j=0;j<4;j++)post(0,j*.18,-35.2,2.21-j*.34,.26,slate);
  });
  for(let j=0;j<200;j++)motes.push([rnd()*11-5.5,rnd()*9,rnd()*47-40]);

  function firelight(t){
    for(const [x,y,z] of candles)if(z<hero.z+7&&z>hero.z-15){
      const f=1+.16*sin(t*11+z+x*4);
      pebble(x,y,z,.057,.173*f,.057,'fff198',0,0,.12*sin(t*8+x),1);
      glow(x,y,z,.89*f,'ff7433',.74,1.33*f);
    }
    for(const [x,y,z] of motes)if(Math.abs(z-hero.z)<14){
      const u=x+.25*sin(t+x+z),h=(y+t*.36)%9;
      pebble(u,h,z,.019,.022,.021,'fff4ac',0,0,0,1);
      glow(u,h,z,.096,'ffd272',.66);
    }
    for(const z of sigils){
      glow(0,9.38,z+1.51,4.72,'bd54ea',.49);
      glow(0,9.38,z+1.52,2.42,'ffc950',.52);
      for(const i of [-1,1]){
        glow(i*4.52,4,z+.58,2.42,'5284fc',.52,6);
        glow(i*4.52,8.66,z+1.13,2.43,'63aafe',.48);
      }
    }
    for(const i of [-1,1])for(let k=0;k<9;k++){
      const z=3.22-5.58*k;
      glow(i*8.77,4,z,4.51,'695fff',.66,8.6);
      if(z<hero.z+2)glow(i*4.6,.25,z,2.5,'773bcb',.33,.84);
    }
    at(0,2.31,-35.18,0,0,sin(t*2)*.11,()=>{
      w.column(0,-.1,0,.891,1.35,.891,gold);
      ball(0,.52,0,.63,.51,.63,gold,0,0,0,4);
      post(0,-.82,0,1.04,.18,'ffe285',1);
      ball(0,-1,0,.21,.21,.21,pearl);
      ring(0,1.11,0,.32,.32,.32,gold);
      halo(0,0,0,1.86,1.86,1.86,'ffe18a',0,0,0,1);
      glow(0,0,0,5.1,gold,.66);
    });
  }
  function blade(hostile,amt,slash){
    const edge=hostile?red:jade,h=hostile?1.48:1.24;
    at(.54,.88,-.24,(.91-amt*2.32)*slash,.56-amt*.6,-.14,()=>{
      w.wheel(0,0,.12,.068,.594,.068,'4c3650',0,pi*.5);
      bevel(0,0,-.12,.74,.126,.14,gold);
      box(0,0,-.15-h*.5,.224,.095,h,edge,0,0,0,1);
      box(0,.054,-.15-h*.5,.09,.022,h,pearl,0,0,0,1);
      w.mesh('spire',0,0,-.15-h-.15,.145,.325,.097,edge,0,-pi*.5,0,1);
      glow(0,0,-h,.77,edge,.44);
    });
  }
  function knight(q,i,pose=0){
    const enemy=q!==hero,t=p.time;
    const armor=enemy?['514486','523051','372e5e'][i]:'a6c7e3';
    const c=enemy&&q.hit>.14?'ffb9bd':armor,tie=enemy?['7242d5','991833','352956'][i]:'df2846';
    const edge=enemy?red:jade,s=enemy?1.25+i*.086:1;
    const run=q.walk,lift=run*Math.abs(sin(q.step))*.073+sin(t*3+i)*.024;
    const falling=q.fell>0?ramp(1-q.fell/.72):0;
    const phase=enemy?(q.land>0?.85:q.charge>0?0:.088):ramp(1-swing/.29);
    const moving=enemy?q.land>0:swing>0;
    at(q.x,.118+lift-falling*.34,q.z,pose||q.angle,falling*1.28+(!enemy&&dash>0?-.59:0),0,()=>{
      post(0,.774,0,.341,.592,c,4,'drum');
      post(0,.58,0,.353,.115,gold);
      bevel(0,.976,-.078,.74,.32,.566,c,0,0,0,4);
      bevel(0,1.167,0,.777,.194,.636,tie);
      post(0,1.41,0,.426,.514,c,4);
      ball(0,1.66,0,.431,.267,.423,c,0,0,0,4);
      post(0,1.61,0,.444,.081,gold);
      bevel(0,1.407,-.347,.672,.338,.246,night);
      for(const j of [-1,1]){
        const step=sin(q.step)*run*j;
        const f=[j*.181,.103+Math.max(0,-cos(q.step)*j*run)*.179,-.294*step];
        bar([j*.157,.581,0],f,.135,onyx);
        bevel(...f,.284,.235,.44,c,.07*j);
        bevel(j*.151,1.438,-.474,.155,.071,.046,edge,0,0,-j*.17,1);
        ball(j*.395,1.46,0,.117,.147,.129,gold);
        if(enemy){
          bar([j*.36,1.643,0],[j*.59,1.882,.09],.137,gold);
          w.cone(j*.614,2.022,.106,.137,.55,.137,gold,0,.31,-j*.15);
          if(i===2)w.cone(j*.257,1.95,0,.113,.47,.113,red,0,0,-j*.194,1);
        }
        const arm= j===1&&moving?-.33:.09*step-.135;
        ball(j*.445,1.04,0,.257,.207,.246,c,0,0,0,4);
        bar([j*.424,1.09,0],[j*.538,.79,arm],.119,night);
        bevel(j*.533,.796,arm,.212,.26,.248,c);
      }
      if(!enemy){
        ball(0,1.968,.21,.117,.248,.444,tie,0,.16);
        pebble(0,1.833,.489,.102,.141,.417,'f56447',0,.51);
        bevel(0,1.39,-.492,.063,.373,.053,gold);
      }
      // The tabard is attached at the neck. Layers trail with the body motion.
      for(let j=0;j<6;j++){
        const a=j/6,k=a*(.072*sin(t*5-a*4)+(.29*run));
        box(0,1.092-a*.92,.32+k+a*.258,.746+a*.27,.223,.123,j===5?'f19e3f':tie,0,-.21-k,.046*sin(t*5+2*a));
      }
      box(0,.85,.489,.128,.39,.046,gold,0,0,.029);
      box(0,.95,.49,.252,.088,.056,gold);
      blade(enemy,moving?phase:.116,enemy||combo%2===1?1:-1);
      if(enemy||!moving){
        w.wheel(-.56,.832,-.355,.396,.14,.38,enemy?onyx:'286096',0,pi*.5,0,4);
        ring(-.56,.832,-.431,.363,.363,.363,gold);
        box(-.56,.832,-.463,.262,.262,.037,edge,0,0,pi*.25,1);
      }
      if(moving)for(let j=0;j<7;j++){
        const a=(phase*2.56-j*.108-1.21)*(combo%2||enemy?1:-1),r=1.93;
        ball(sin(a)*r,.83+j*.048,-cos(a)*r,.094,.044,.233,edge,a+pi*.5,0,0,1);
      }
      glow(0,1.42,-.537,.84,edge,.42);
    },s*(1-falling*.87));
  }
  function telegraph(q){
    const d=ramp(1-q.charge/q.duration),r=q.reach;
    w.circle(q.tx,.148,q.tz,r,red);
    w.circle(q.tx,.149,q.tz,r*d+.011,'ffb55f');
    for(let j=0;j<21;j++){
      const a=tau*j/21,t=p.time*1.9+a;
      box(q.tx+r*sin(t),.161,q.tz+r*cos(t),.34,.042,.16,'ff5462',t,0,0,1);
      glow(q.tx+r*sin(a),.159,q.tz+r*cos(a),.89,red,.42,.43);
    }
    glow(q.tx,.27,q.tz,3.6,red,d*.93,.86);
  }
  function draw(){
    const intro=p.time===0,q=guardians[guard],a=hero.x,z=hero.z,t=p.time;
    const shake=hurt>.21?.128*sin(t*72):0;
    const eye=intro?[1.57,1.31,4.69]:[a*.71+shake,4.31+shake,z+6.16];
    const look=intro?[-.82,2.413,-1.1]:[a*.72,1.22,z-2.01];
    w.begin(eye,look,intro?61:56+(dash>0?3:0),0,[a,1.19,z]);
    firelight(t);
    for(let i=0;i<3;i++){
      const u=guardians[i];
      if(u.hp<=0&&u.fell<=0)continue;
      knight(u,i);
      if(u.charge>0)telegraph(u);
      if(u.land>0){
        const r=u.reach+.13-u.land*4;
        w.circle(u.tx,.181,u.tz,r,'ff6e50');
        glow(u.tx,.38,u.tz,4.4,red,u.land*3,1.3);
      }
    }
    for(const q of ghosts){
      glow(q.x,1,q.z,.889,jade,q.life*2.2,1.67);
      ring(q.x,1,q.z,.43,.85,.42,jade,q.a,0,0,1);
    }
    if(inv>.02)w.circle(a,.128,z,.985,jade);
    knight(hero,0,intro?pi+.96:0);
    if(guard===3&&z> -33)w.circle(0,.12,-34.24,1.58,jade);
    w.finish();
    if(!intro){
      w.gauge(24,51,168,hero.hp/8,'#fa5775',tr('体力','HEALTH')+'    '+hero.hp+' / 8');
      w.gauge(24,88,122,1-ready/1.05,'#6dfff1',tr('闪避','DODGE'));
      if(q){
        const k=w.project(q.x,3.48+guard*.23,q.z);
        if(k.d>0&&k.y>41&&k.y<511){
          const x=limit(k.x,100,855);
          w.gauge(x-63,k.y,126,q.hp/q.max,'#ff405d',tr('守护者 ','GUARD ')+(guard+1));
        }
        if(q.charge>0){
          p.box(407,458,146,44,'#861636ec',18);
          p.text(tr('重击将至','INCOMING'),480,481,22,'#fff');
        }
      }else w.marker(0,4.23,-35.2,tr('月钟','Moon bell'));
      if(hurt>.09)p.box(0,0,960,540,'#f5233227');
    }
    p.stats(hero.hp+' / 8',guard+' / 3',w.clock(t));
  }

  function constrain(q){
    q.z=limit(q.z,-35.1,3.51);
    const narrow=sigils.some(z=>Math.abs(q.z-z)<1.39);
    q.x=limit(q.x,narrow?-2.26:-4.68,narrow?2.26:4.68);
  }
  function defeat(q){
    q.charge=0;q.fell=.72;
    w.spark(q.x,1.61,q.z,gold,46,3.56,8.76,.128);
    guard++;
    p.tone(515+guard*109,.39);
    if(!p.hard)hero.hp=Math.min(8,hero.hp+2);
    if(guard===3)p.say(tr('长廊已打通，去敲响月钟','The way is clear. Ring the moon bell.'));
    else p.say(tr('击败守护者，向前进','Guardian down. Advance!'),1.18);
  }
  function update(dt){
    w.update(dt);
    ready=Math.max(0,ready-dt);dash=Math.max(0,dash-dt);inv=Math.max(0,inv-dt);
    delay=Math.max(0,delay-dt);swing=Math.max(0,swing-dt);
    hurt=Math.max(0,hurt-dt);
    for(const q of guardians)q.fell=Math.max(0,q.fell-dt);
    for(const u of ghosts)u.life-=dt;
    while(ghosts[0]?.life<0)ghosts.shift();
    const [u,v]=w.directions(p.target,0,88),moving=Math.hypot(u,v);
    if(p.pressed('V')&&ready<=0){
      dx=moving?u:-sin(hero.angle);dz=moving?v:-cos(hero.angle);
      dash=.204;inv=.39;ready=1.05;
      p.tone(261,.11,'triangle');
    }
    if(dash>0){
      ghosts.push({x:hero.x,z:hero.z,a:hero.angle,life:.168});
      hero.x+=dx*dt*14;hero.z+=dz*dt*14;
    }else{
      hero.x+=u*dt*4.91;hero.z+=v*dt*4.91;
    }
    hero.step+=moving*dt*11;
    hero.walk=mix(hero.walk,moving,dt*14);
    const q=guardians[guard];
    if(q)hero.z=Math.max(q.home-1.23,hero.z);
    constrain(hero);
    const range=q?Math.hypot(hero.x-q.x,hero.z-q.z):Infinity;
    const attacking=p.key('X')||p.pressed('X')||p.tap;
    if(range<3.66&&(attacking||swing||moving===0))hero.angle=turn(hero.angle,Math.atan2(hero.x-q.x,hero.z-q.z),dt*22);
    else if(moving)hero.angle=turn(hero.angle,Math.atan2(-u,-v),dt*17);
    if(attacking&&delay<=0&&dash<=0){
      swing=.29;delay=combo%3===2?.52:.346;attack=.087;
      combo++;p.tone(126+combo%3*34,.067,'triangle');
    }
    if(attack>0&&(attack-=dt)<=0&&range<=2.56){
      const dmg=combo%3===0?2:1;
      q.hp=Math.max(0,q.hp-dmg);q.hit=.251;
      w.spark(q.x,1.15,q.z,jade,10*dmg,2.81,9);
      p.tone(405,.094);
      if(q.hp===0){defeat(q);return;}
    }
    if(!q){
      if(Math.hypot(hero.x,hero.z+35.2)<2.31){
        w.spark(0,2,-35.1,gold,45,4);
        p.done(true,tr('月钟长鸣 · ','The moon bell rings · ')+w.clock(p.time));
      }
      return;
    }
    q.cool-=dt;q.hit-=dt;q.land=Math.max(0,q.land-dt);
    const imminent=q.charge>0;
    const follow=range>1.92&&!imminent&&q.land<=0&&range<11.2;
    q.walk=mix(q.walk,follow?1:0,dt*9);
    if(!imminent&&q.land<=0)q.angle=turn(q.angle,Math.atan2(q.x-hero.x,q.z-hero.z),dt*9.6);
    if(follow){
      const speed=(p.hard?2.88:2.3)+guard*.34;
      q.x-=sin(q.angle)*speed*dt;
      q.z-=cos(q.angle)*speed*dt;
      q.step+=dt*6.9;
      constrain(q);
    }else if(imminent){
      q.charge=Math.max(0,q.charge-dt);
      if(q.charge===0){
        q.land=.35;q.cool=(p.hard?.97:1.39)-guard*.074;
        w.spark(q.tx,.22,q.tz,red,23,2.87,10);
        p.tone(82,.178,'triangle');
        if(Math.hypot(hero.x-q.tx,hero.z-q.tz)<q.reach&&inv<=0){
          hero.hp=Math.max(0,hero.hp-(guard===2||p.hard?2:1));
          hurt=.318;inv=.46;
          if(hero.hp===0){
            p.done(false,tr('已击败 ','Defeated ')+guard+' / 3 · '+w.clock(p.time));return;
          }
        }
      }
    }else if(range<=2.65&&q.cool<=0){
      q.duration=(p.hard?.73:.98)-guard*.073;
      q.charge=q.duration;q.tx=hero.x;q.tz=hero.z;q.spells++;
      p.tone(177,.125,'triangle');
    }
    if(dash<=0&&!inv){w.avoid(hero,q.x,q.z,1.39);constrain(hero);}
  }
  return {draw,update};
});
})();

