/* Tidepool Triples. Construct a playable order on an overlapping reef, then
   deal triples along that order. Tides never put a completed school back. */
(() => {
'use strict';
const {abs,min,sin,cos,floor}=Math;
const outlines=['#b75018','#006e96','#c3334e','#5b3791','#247750','#c04976','#b17a1d','#2657a4','#197f85'];
const tints=['#ff9037','#31c9e8','#f24e4b','#9464da','#53af62','#f37fb7','#ffcc32','#4777cd','#23b595'];
const counts=[[18,9],[24,13,8],[35,14,9,5],[35,19,13,9,5]];
Arcade.add('yulegeyu',p=>{
  const {c,text,box,dot,poly,line,at,shade,ring,tr}=p;
  const random=p.seed(932503+p.round*4139),mode=p.dive?.mode||0;
  const title=tr(['浅滩','暖礁','沉船','深沟','自在潜水'],['Shallows','Corals','Shipwreck','Trench','Custom']);
  const shuffled=items=>{
    const a=items.slice();
    for(let i=a.length-1;i>0;i--){
      const j=floor(random()*(i+1));
      [a[j],a[i]]=[a[i],a[j]];
    }
    return a;
  };
  let level=p.cover?2:mode&&mode<5?mode-1:0,depth,kinds,slots,cards,rack,solution,cursor,hint=-1;
  let delay=0,invalid=-1,flash=0,dives=0,cleared=0,history=[],flights=[],foam=[];
  const left=()=>cards.reduce((n,t)=>n+(t.state===0),0);
  const selectable=t=>t&&t.state===0&&t.above.every(j=>cards[j].state!==0);
  const overlaps=(a,b)=>abs(a.x-b.x)<60&&abs(a.y-b.y)<60;
  const toSlot=i=>[480+(i-(slots-1)*.5)*58,469];
  const complete=()=>cards.filter(t=>t.state===2).length/3;
  function deal(reuse=false){
    rack=[];hint=-1;solution=[];flights=[];foam=[];
    // Remove legal tops from a shadow of the pile. Emptying each batch
    // needs at most 2*n+1 slots, irrespective of the order inside it.
    const under=new Set(cards.filter(t=>t.state===2).map(t=>t.id));
    const active=cards.filter(t=>t.state!==2);
    for(const t of active)t.state=0;
    while(under.size<cards.length){
      const tops=active.filter(t=>!under.has(t.id)&&t.above.every(i=>under.has(i)));
      const t=tops[floor(random()*tops.length)];
      solution.push(t.id);under.add(t.id);
    }
    // Existing sets are dealt again intact when shuffling, so the mix of
    // creatures never changes underneath the player.
    let pool=[];
    if(reuse){
      for(let k=0;k<kinds;k++){
        const n=active.filter(t=>t.k===k).length;
        for(let j=0;j<n;j+=3)pool.push(k);
      }
      pool=shuffled(pool);
    }else while(pool.length<solution.length/3)pool.push(...shuffled([...Array(kinds).keys()]));
    let i=0;
    while(i<solution.length){
      const band=min(floor((slots-1)/2),depth===2?2:3,(solution.length-i)/3);
      const pack=pool.splice(0,band);
      for(const k of shuffled([...pack,...pack,...pack]))cards[solution[i++]].k=k;
    }
    cursor=solution[0];
  }
  function build(){
    depth=mode===5?p.dive.depth:level+2;
    kinds=mode===5?p.dive.kinds:[4,6,7,9][level];
    slots=mode===5?p.dive.slots:[8,7,7,6][level];
    const W=depth<4?6:7,H=depth===2?3:depth===3?4:5;
    cards=[];history=[];delay=0;invalid=-1;
    // Offset odd layers by half a tile. Every raised tile has real support.
    for(let z=0;z<depth;z++){
      const candidates=[],cols=W-z%2,rows=H-z%2;
      for(let x=0;x<cols;x++)for(let y=0;y<rows;y++){
        const t={x:480+(x-(cols-1)*.5)*66,y:229+(y-(rows-1)*.5)*66-z*2,z,state:0,above:[]};
        if(!z||cards.some(q=>q.z===z-1&&overlaps(t,q)))candidates.push(t);
      }
      const n=counts[depth-2][z];
      const layer=z?shuffled(candidates):candidates;
      for(const t of layer.slice(0,n)){
        t.id=cards.length;
        for(const q of cards)if(q.z<z&&overlaps(q,t))q.above.push(t.id);
        cards.push(t);
      }
    }
    deal();
  }
  build();
  function save(){
    history.push({states:cards.map(t=>t.state),faces:cards.map(t=>t.k),rack:rack.slice(),
                  solution:solution.slice(),cursor});
    if(history.length>120)history.shift();
  }
  function undo(){
    const prev=history.pop();
    if(!prev){p.say(tr('还没有拿牌','No moves yet'),.7);return;}
    for(const t of cards){t.state=prev.states[t.id];t.k=prev.faces[t.id];}
    ({rack,solution,cursor}=prev);flights=[];foam=[];hint=-1;invalid=-1;p.tone(296);
  }
  function tide(){
    save();deal(true);dives++;p.say(tr('潮汐洗牌 · 已消组保留','Tide · cleared sets kept'),.88);
    p.note(294,.44);p.note(440,.69);
  }
  function suggest(){
    const available=cards.filter(selectable),freq=k=>rack.filter(i=>cards[i].k===k).length;
    if(!available.length)return;
    const same=k=>available.filter(t=>t.k===k).length;
    const target=solution.length?cards[solution[0]]:available.slice().sort((a,b)=>freq(b.k)-freq(a.k)||
      same(b.k)-same(a.k))[0];
    if(!solution.length&&3-freq(target.k)>slots-rack.length)p.say(tr('余位不足，可撤销或洗牌','Try undo or shuffle'),.91);
    hint=cursor=target.id;p.note(587,.37);
  }
  function collect(t){
    if(!selectable(t)){
      if(t){invalid=t.id;flash=.28;p.tone(155);p.say(tr('先拿上层亮牌','Pick the bright tiles first'),.88);}
      return;
    }
    save();hint=-1;t.state=1;
    if(t.id===solution[0])solution.shift();
    else solution=[];
    let index=rack.findLastIndex(i=>cards[i].k===t.k);
    index=index===-1?rack.length:index+1;
    rack.splice(index,0,t.id);
    flights.push({t,index,age:0});
    const triple=rack.filter(i=>cards[i].k===t.k);
    if(triple.length===3){
      for(const i of triple)cards[i].state=2;
      rack=rack.filter(i=>cards[i].state===1);
      const [x,y]=toSlot(index-1);
      foam.push({x,y,k:t.k,life:.57});
      p.burst(x,y,'#fff3aa',17,164,158);
      p.note(392*2**(t.k/12),.48);p.note(587*2**(t.k/12),.42);
    }else p.tone(346+32*t.k,.093);
    const tops=cards.filter(selectable);
    cursor=tops.sort((a,b)=>p.dist(a,t)-p.dist(b,t))[0]?.id??-1;
    if(!tops.length){
      cleared+=complete();
      if(mode||level===3)p.done(true,cleared+tr(' 组 · 洗牌 ',' sets · tides ')+dives);
      else{delay=.68;p.say(title[level]+tr(' · 清空',' · clear'),.63);p.tone(880,.31);}
    }else if(rack.length===slots){
      p.done(false,tr('槽位已满 · 消掉 ','Rack full · ')+(cleared+complete())+tr(' 组',' sets cleared'));
    }
  }
  function steer(dx,dy){
    const start=cards[cursor];if(!start)return;
    let nearest=Infinity,id=cursor;
    for(const t of cards)if(t!==start&&selectable(t)){
      const x=t.x-start.x,y=t.y-start.y;
      const steps=x*dx+y*dy,cross=abs(x*dy-y*dx);
      const cost=(steps>4?steps:1100+steps)+cross*2.31;
      if(cost<nearest){nearest=cost;id=t.id;}
    }
    cursor=id;hint=-1;
  }
  function update(dt){
    if(delay>0){
      if((delay-=dt)<=0){level++;build();}
      return;
    }
    flash-=dt;
    flights=flights.filter(f=>(f.age+=dt)<.177);
    foam=foam.filter(f=>(f.life-=dt)>0);
    if(p.pressed('V'))return undo();
    if(p.pressed('H'))return suggest();
    if(p.pressed('E'))return tide();
    const dx=p.step('L','R'),dy=p.step('U','D');
    if(dx||dy)steer(dx,dy);
    if(p.tap){
      if(!p.compact&&p.tap.x>771&&p.tap.x<934&&p.tap.y>=168&&p.tap.y<413){
        if(p.tap.y<250)suggest();else if(p.tap.y<329)undo();else tide();
        return;
      }
      const hit=cards.findLast(t=>!t.state&&abs(t.x-p.tap.x)<=30&&abs(t.y-p.tap.y)<=31);
      if(hit)collect(hit);
    }else if(p.pressed('X'))collect(cards[cursor]);
  }

  // The dive window uses the same coordinates on the wall cabinet and on a phone.
  const lagoon=p.layer(({box,dot,line,poly,ring,shade,at})=>{
    const rnd=p.seed(52);
    box(0,0,960,540,shade(0,540,'#3ad8ce','#169dba','#0d5c8a','#0a2859'));
    for(let j=0;j<13;j++){
      const x=98+j*85;
      poly(j%2?'#c3fff612':'#d1fff922',x,-10,x+16+rnd()*71,-10,x-124,426,x-256,426);
    }
    for(let j=0;j<45;j++)dot(rnd()*960,rnd()*26-9,12+rnd()*71,'#c4ffea42',rnd()*9+3);
    for(let k=0;k<3;k++)for(let j=0;j<19;j++){
      const x=j*57,y=421+k*73-abs(x-480)*.34;
      dot(x,y+50+rnd()*128,61,['#0b7790','#095878','#123967'][k],86+rnd()*153);
    }
    for(let j=0;j<22;j++){
      const x=j%2?rnd()*183:780+rnd()*180;
      at(x,567,(rnd()-.5)*.94,.7+rnd()*.9,()=>{
        const col=['#139994','#ff8566','#ef5177','#51d99b','#237d97'][j%5];
        line(col,12,0,0,4,-76,0,-151);
        for(let i=-1;i<=1;i+=2)for(let j=0;j<3;j++){
          const y=-46-j*33;
          line(col,8,0,y,i*18,y-14,i*21,y-40);
          line(col,6,i*17,y-14,i*37,y-23,i*38,y-37);
          dot(i*21,y-40,5,'#fffaab');
        }
      });
    }
    for(let j=0;j<32;j++){
      const x=rnd()*960,y=552+rnd()*13;
      dot(x,y,64,j%2?'#0c2950':'#113563',19+rnd()*33);
    }
    for(let j=0;j<40;j++){
      const x=70+rnd()*830,y=146+rnd()*261;
      at(x,y,.13,.35+rnd()*.55,()=>{
        dot(0,0,15,'#00587966',6);poly('#00587966',12,0,25,-9,24,9);
      });
    }
    for(let i=0;i<22;i++)ring(rnd()*960,rnd()*540,3+rnd()*6,'#daecff52',1.4);
  });
  function creature(k){
    const ink='#162d49',t=tints[k],d=outlines[k];
    const face=(dy,gap=8)=>{
      for(const s of [-1,1]){
        dot(s*gap,dy,2.54,ink,3.15);dot(s*gap+.5,dy-1,1,'white');
        dot(s*(gap+3),dy+5,2.27,'#ff9396',1.4);
      }
      line(ink,1.55,-2.7,dy+4,0,dy+6,2.7,dy+4);
    };
    if(k===0){
      poly(d,-6,6,-9,18,10,15,5,2);poly(t,7,0,22,-13,22,13);
      dot(-4,0,18,d,15);dot(-4,-1,17,t,14);
      for(const j of [-6,5])dot(j,-1,3,'#fff4c3',12-abs(j)*.42);
      dot(-13,-4,3.24,ink);dot(-13,-5,.96,'white');line(ink,1.5,-19,2,-16,3);
    }else if(k===1){
      for(const s of [-1,1])poly(d,s*5,4,s*23,-4,s*21,8,s*9,15);
      poly(t,0,-11,-8,-23,-1,-21,4,-14,10,-21,11,-14,3,-6);
      dot(0,2,17,d,18);dot(0,2,15,t,16);dot(0,8,14,'#fff8dc',10);
      face(1,9);
    }else if(k===2){
      for(const s of [-1,1]){
        for(let j=0;j<3;j++)line(d,3,s*9,j*5+1,s*18,j*5+2,s*20,j*5+6);
        line(d,3,s*10,3,s*17,-9);dot(s*15,-10,7.4,t,9);
        poly('#fff2cc',s*16,-9,s*11,-20,s*18,-20);
        line(d,3,s*7,0,s*8,-9);dot(s*8,-10,4,t);
      }
      dot(0,5,16,d,10);dot(0,4,16,t,10);face(3);
    }else if(k===3){
      for(let i=-2;i<=2;i++)line(d,4,i*6,2,i*6-1,11,i*6+2,16,i*6,20);
      dot(0,-4,17,d,15);box(-18,-5,36,13,d,6);
      dot(0,-5,16,t,14);box(-16,-6,32,11,t,5);dot(-6,-13,4,'#ecc9ff',2);face(-6,7);
    }else if(k===4){
      for(const s of [-1,1]){
        dot(17*s,-5,5,t,8);dot(14*s,13,5,t,6);
      }
      dot(0,4,16,d,15);dot(0,4,13,'#9ad54c',12);
      for(let i=-1;i<=1;i++)dot(8*i,7+abs(i)*-3,3.8,'#3d9051',5);
      dot(0,-10,11,t,10);face(-12,5);
    }else if(k===5){
      for(let i=-3;i<=3;i++)at(0,13,i*.315,1,()=>{
        dot(0,-17,7,d,15);dot(0,-16,5.2,t,14);line('#ffb6cc',2,0,-4,0,-26);
      });
      dot(0,13,16,d,6);dot(0,5,11,'#d786b6');dot(0,3,10,'#fff6eb');
      dot(-4,-1,3,'#c7e9ff');dot(3,8,4,'#efd0f6',2);
    }else if(k===6){
      for(let i=0;i<5;i++)at(0,0,i*p.tau/5,1,()=>{
        poly(d,-12,-4,0,-24,12,-4,0,6);poly(t,-10,-4,0,-21,10,-4,0,8);
      });
      dot(0,0,13,t);face(-2,6);
    }else if(k===7){
      ring(0,-14,6,d,4);line(d,6,0,-6,0,19);line(t,5,-11,-5,11,-5);
      for(const s of [-1,1]){
        line(d,5,0,18,s*14,12,s*18,4);
        poly(t,s*11,7,s*21,-1,s*21,11);
      }
    }else{
      for(const s of [-1,1]){
        for(let i=0;i<3;i++)at(s*(5+i*4),7,s*i*.19,1,()=>{
          line(i%2?t:d,5,0,10,0,-18+i*5);
          line(i%2?t:d,4,0,-2,s*5,-8+i, s*5,-11+i);
        });
      }
      box(-16,13,32,7,d,3);dot(0,-12,5,'#ffae44');
    }
  }
  function tile(k,x,y,scale=1,shadow=false,marked=false){
    at(x,y,0,scale,()=>{
      box(-30,-26,60,62,'#0d2549af',12);
      box(-30,-29,60,61,shadow?'#113b65':'#c28650',12);
      box(-30,-32,60,60,shadow?'#5298a5':marked?'#ffe071':'#fff4d6',12);
      box(-27,-29,54,54,shadow?'#8fc2bc':marked?'#fff4b4':'#fffcf0',10);
      if(shadow)c.globalAlpha*=.54;
      creature(k);
      if(shadow)box(-30,-32,60,61,'#10356655',12);
    });
  }
  function cabinet(){
    box(34,122,158,269,'#092d4fcb',26);
    text(tr('海域','REEFS'),113,154,21,'#a4fff6');
    for(let i=0;i<4;i++){
      const y=203+i*48,active=i===level&&mode!==5;
      if(active)box(44,y-20,138,39,'#a4fff6',15);
      text(!mode&&i<level?'✓':i+1,64,y,19,active?'#103866':'#ffdf64');
      text(title[i],129,y,18,active?'#103866':'#f6f9ff');
    }
    text(tr('三张成组','MATCH 3'),853,131,21,'#edffef');
    for(let i=0;i<3;i++){
      const y=207+i*79;
      box(774,y-28,158,63,'#092a54ce',18);
      box(783,y-21,43,49,i===2?'#ffe07f':'#a3f4e1',12);
      text('HVE'[i],804,y+3,23,'#163051');
      text([tr('提示','Hint'),tr('撤销','Undo'),tr('洗牌','Shuffle')][i],874,y+3,20);
    }
  }
  function draw(){
    lagoon();
    for(let j=0;j<22;j++){
      const y=551-(p.time*(15+j%5*5)+j*82)%573,x=480+462*sin(j*2.08)+sin(p.time*.8+j)*9;
      ring(x,y,3+j%8,'#b2f9ff66',1.46);dot(x-1,y-2,1.25,'#daffffab');
    }
    if(!p.compact)cabinet();
    box(311,10,338,44,'#0b3556cd',18);
    text(title[mode===5?4:level]+'   ·   '+depth+tr(' 层',' layers')+'   ·   '+kinds+tr(' 种',' kinds'),480,32,21);
    const hover=p.hover&&cards.findLast(t=>!t.state&&abs(t.x-p.hover.x)<30&&abs(t.y-p.hover.y)<31);
    for(const t of cards)if(!t.state){
      const up=selectable(t),chosen=up&&!p.cover&&p.time&&(t.id===cursor||t===hover);
      const shake=t.id===invalid&&flash>0?sin(flash*69)*4:0;
      tile(t.k,t.x+shake,t.y,1,!up,chosen);
      if(hint===t.id){
        ring(t.x,t.y-2,27+2*sin(p.time*11),'#ff9523',4);
        dot(t.x+19,t.y-21,9,'#fc771d');
      }
    }
    const urgent=rack.length>=slots-1;
    box(480-slots*29-9,425,slots*58+18,91,urgent?'#a83e52':'#0b2c4e',21);
    for(let i=0;i<slots;i++){
      const [x,y]=toSlot(i);
      box(x-26,y-30,52,62,urgent?'#7c2d45':'#174870',10);
      const id=rack[i];
      if(id!=null&&!flights.some(f=>f.t.id===id))tile(cards[id].k,x,y,.856);
      else if(id==null&&i%3===2)dot(x,y,4,urgent?'#febfa0':'#72cac3');
    }
    for(const f of flights){
      const [x,y]=toSlot(f.index),u=1-(1-f.age/.177)**2;
      tile(f.t.k,p.mix(f.t.x,x,u),p.mix(f.t.y,y,u)-58*sin(u*Math.PI),1-u*.14);
    }
    for(const a of foam){
      c.globalAlpha=min(1,a.life*2.56);
      ring(a.x,a.y,4+(1-a.life/.57)*42,tints[a.k],5);c.globalAlpha=1;
    }
    p.stats(mode===5?tr('自选','Custom'):(level+1)+' / 4',left(),rack.length+' / '+slots);
  }
  return {draw,update,portrait:{x:223,y:0,w:514,h:540}};
});
})();
