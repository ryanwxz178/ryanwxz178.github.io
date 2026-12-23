/* Tidepool Triples. Construct a playable order on an overlapping reef, then
   deal triples along that order. Tides never put a completed school back. */
(() => {
'use strict';
const {abs,min,sin,cos,floor}=Math;
const outlines=['#b75018','#006e96','#c3334e','#5b3791','#247750','#c04976','#b17a1d','#2657a4','#197f85'];
const tints=['#ff9037','#31c9e8','#f24e4b','#9464da','#53af62','#f37fb7','#ffcc32','#4777cd','#23b595'];
const counts=[[18,9],[24,13,8],[35,14,9,5],[35,19,13,9,5]];
// Four-row reefs interleaved with half-offset three-row terraces. Each
// silhouette is read from the sea floor up, then flanked by two currents.
const ruins=[
  ['.##.##./#######/#######/##...##','##..##/.####./##..##',
   '.#...#./.##.##./.##.##./.......','....../.#..#./......'],
  ['###.###/#######/#######/###.###','##..##/######/##..##',
   '.##.##./##...##/##...##/.##.##.','.#..#./#....#/.#..#.',
   '......./.#...#./.#...#./.......'],
  ['#######/#######/#######/#######','######/######/######',
   '#.###.#/#######/#######/#.###.#','##..##/######/##..##',
   '.#...#./.#####./.#####./.#...#.','.#..#./..##../.#..#.']
];
Arcade.add('yulegeyu',p=>{
  const {c,text,box,dot,poly,line,at,shade,ring,tr}=p;
  const daily=p.course==='daily', tour=daily||p.course==='challenge';
  const random=p.seed(daily?329101+Math.imul(p.day,618071):(tour?936101:932503)+p.round*4139);
  const mode=tour?0:p.dive?.mode||0;
  const title=tour?tr(['双帆门','镜珊港','沉星殿'],['Twin Sails','Mirror Bay','Star Hall']):
    tr(['浅滩','暖礁','沉船','深沟','自在潜水'],['Shallows','Corals','Shipwreck','Trench','Custom']);
  const ruin=daily?1+Math.floor(random()*2):0;
  let pearls=daily?2:3,used=0,shine=0;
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
  // Interleave schools all the way across the ruin. A pair must be ready
  // to clear before using the penultimate slot. This supplies a legal
  // witness for every deal without making the visible tops into triplets.
  function mixSchools(pool){
    const remaining=Array(kinds).fill(0),inRack=Array(kinds).fill(0);
    const species=[...remaining.keys()];
    for(const k of pool.slice(0,solution.length/3))remaining[k]+=3;
    let n=0;
    for(const id of solution){
      const choices=species.filter(k=>{
        if(!remaining[k])return false;
        if(inRack[k]===2)return true;
        if(n>=slots-1)return false;
        return n<slots-2||inRack[k]===1||inRack.includes(2);
      });
      const fresh=choices.filter(k=>inRack[k]<2);
      const group=fresh.length&&random()<.54?fresh:choices;
      const k=group[floor(random()*group.length)];
      cards[id].k=k;remaining[k]--;n++;
      if(++inRack[k]===3){inRack[k]=0;n-=3;}
    }
  }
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
    if(tour){
      mixSchools(pool);
      if(!reuse){
        // One earnable pearl per sector. Rewinds never replenish it twice.
        for(let j=0;j<3;j++){
          const pick=floor((j+.17+random()*.56)*solution.length/3);
          cards[solution[pick]].gold=true;
        }
      }
      cursor=solution[0];
      return;
    }
    let i=0;
    while(i<solution.length){
      const band=min(floor((slots-1)/2),depth===2?2:3,(solution.length-i)/3);
      const pack=pool.splice(0,band);
      for(const k of shuffled([...pack,...pack,...pack]))cards[solution[i++]].k=k;
    }
    cursor=solution[0];
  }
  function temple(){
    const plan=ruins[daily?ruin:level];
    depth=plan.length;kinds=daily?9:7+level;slots=daily?5:[7,6,6][level];
    function add(x,y,z,side=0){
      const t={id:cards.length,x,y,z,above:[],state:0,side};
      for(const q of cards)if(q.z<z&&overlaps(q,t))q.above.push(t.id);
      cards.push(t);
    }
    plan.forEach((layer,z)=>layer.split('/').forEach((row,y)=>{
      for(let x=0;x<row.length;x++)if(row[x]==='#')
        add(480+(x-(row.length-1)*.5)*63,99+(y+z%2*.5)*63-z*2,z);
    }));
    let drift=14+(daily?7:level*3);
    while((cards.length+drift)%3)drift++;
    for(const side of [-1,1]){
      const n=floor((drift+(side===1?1:0))/2);
      for(let j=0;j<n;j++)add(480+side*(188-129*j/(n-1)),369,depth+j,side);
    }
    deal();
  }
  function build(){
    cards=[];history=[];delay=0;invalid=-1;
    if(tour)return temple();
    depth=mode===5?p.dive.depth:level+2;
    kinds=mode===5?p.dive.kinds:[4,6,7,9][level];
    slots=mode===5?p.dive.slots:[8,7,7,6][level];
    const W=depth<4?6:7,H=depth===2?3:depth===3?4:5;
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
  function pay(n){
    if(!tour)return true;
    if(pearls<n){
      p.tone(142);p.say(tr('珍珠不足 · 需要 ','Need ')+n+tr(' 颗',' pearls'),.9);
      return false;
    }
    pearls-=n;used+=n;
    return true;
  }
  function undo(){
    if(!history.length){p.say(tr('还没有拿牌','No moves yet'),.7);return;}
    if(!pay(1))return;
    const prev=history.pop();
    for(const t of cards){t.state=prev.states[t.id];t.k=prev.faces[t.id];}
    ({rack,solution,cursor}=prev);flights=[];foam=[];hint=-1;invalid=-1;p.tone(296);
  }
  function tide(){
    if(!pay(3))return;
    save();deal(true);dives++;p.say(tr('潮汐洗牌 · 已消组保留','Tide · cleared sets kept'),.88);
    p.note(294,.44);p.note(440,.69);
  }
  function suggest(){
    const available=cards.filter(selectable),freq=k=>rack.filter(i=>cards[i].k===k).length;
    if(!available.length||tour&&hint!==-1||!pay(1))return;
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
      for(const i of triple){
        cards[i].state=2;
        if(cards[i].gold){
          cards[i].gold=false;pearls++;shine=.95;
          p.burst(653,32,'#fff3aa',13,80,116);p.note(987,.58);
        }
      }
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
      if(tour&&(daily||level===2)){
        const stars=used===0?'★★★':used<=3?'★★':'★';
        p.done(true,stars+' · '+cleared+tr(' 组 · 余珠 ',' sets · pearls ')+pearls);
      }else if(mode||level===3)p.done(true,cleared+tr(' 组 · 洗牌 ',' sets · tides ')+dives);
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
    shine-=dt;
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
  function moonlit({box,dot,poly,line,ring,shade,glow,at,c}){
    const rnd=p.seed(1024);
    box(0,0,960,540,shade(0,540,'#176987','#0c425e','#132552','#211a48'));
    glow(480,-40,456,'#4ffdd995');
    for(let i=0;i<18;i++){
      const x=i*71-79,b=x-225+rnd()*48;
      poly(shade(0,384,'#d4fff72a','#caffef00'),x,0,x+4+rnd()*61,0,b+72,416,b,416);
    }
    for(let i=0;i<150;i++){
      const x=rnd()*960,y=rnd()**2*38-10;
      dot(x,y,3+rnd()*39,'#88fff232',rnd()*4);
    }
    // Broken submerged colonnades, with shafts and fan coral in silhouette.
    for(let i=0;i<10;i++){
      const x=i*110-20,y=70+rnd()*179;
      at(x,y,(rnd()-.5)*.22,.8+rnd()*.52,()=>{
        box(-24,0,48,407,'#021d4082',3);
        for(let j=-16;j<22;j+=10)box(j,2,4,383,'#75ded21e');
        for(let j=0;j<3;j++)box(-30-j*4,-7-j*10,60+j*8,10,j===2?'#286482':'#0e395c',3);
        for(let j=0;j<4;j++){
          const x=rnd()*60-30;
          line('#103049',4,x,-25,x-2,-36,x+2,-40-rnd()*20);
        }
      });
    }
    for(let i=0;i<50;i++){
      const x=rnd()*980-10,y=393+68*sin(i*4.1)+rnd()*45;
      poly('#0d2044',x-56,540,x-28,y+19,x,y,x+28,y+11,x+74,540);
    }
    for(let i=0;i<34;i++){
      const x=i%2?rnd()*256:960-rnd()*256,col=['#ef5b83','#9e63bc','#0da298','#327ba0'][i%4];
      at(x,555,(rnd()-.5)*.64,.4+rnd(),()=>{
        function fork(x,y,length,a){
          const u=x+sin(a)*length,v=y-cos(a)*length;
          line(col,length*.14,x,y,u,v);
          if(length<16){dot(u,v,2.1,'#ffc59a');return;}
          fork(u,v,length*.61,a-.25-rnd()*.34);
          fork(u,v,length*.71,a+.21+rnd()*.39);
        }
        fork(0,0,39+rnd()*36,0);
      });
    }
    for(let i=0;i<62;i++){
      const x=rnd()*960,y=515+rnd()*32;
      dot(x,y,36,'#101b3b',20);
      dot(x,y-18,20,'#263363',5);
    }
    for(let i=0;i<220;i++){
      const x=rnd()*960,y=rnd()*540;
      if(i%7===0)glow(x,y,9,'#62fded82');
      dot(x,y,.3+rnd()*1.7,'#cbfff0a1');
    }
    box(243,61,474,346,'#021c3852',35);
    c.setLineDash([23,6,3,7]);c.strokeStyle='#99e4de46';c.lineWidth=1.5;
    c.beginPath();c.roundRect(248,66,464,337,32);c.stroke();
  }
  const lagoon=p.layer(tour?moonlit:({box,dot,line,poly,ring,shade,at})=>{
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
  function pearl(x,y,r){
    dot(x,y+1,r+2,'#885022');dot(x,y,r+1,'#ffb52e');
    dot(x,y,r*.8,'#ffe57c');dot(x-r*.23,y-r*.29,r*.48,'#fffef7');
  }
  function tile(k,x,y,scale=1,shadow=false,marked=false,gold=false){
    at(x,y,0,scale,()=>{
      box(-30,-26,60,62,'#0d2549af',12);
      box(-30,-29,60,61,shadow?'#113b65':'#c28650',12);
      box(-30,-32,60,60,shadow?'#5298a5':marked?'#ffe071':'#fff4d6',12);
      box(-27,-29,54,54,shadow?'#8fc2bc':marked?'#fff4b4':'#fffcf0',10);
      if(shadow)c.globalAlpha*=.54;
      creature(k);
      if(shadow)box(-30,-32,60,61,'#10356655',12);
      if(gold){
        c.globalAlpha=shadow?.65:1;
        poly('#f49218',-30,-10,-30,-27,-24,-32,-8,-32);
        pearl(-21,-23,7);
      }
    });
  }
  function bell(x,y,phase){
    const wave=p.time*1.7+phase;
    at(x+sin(wave*.91)*12,y+cos(wave)*9,sin(wave*.72)*.23,.76,()=>{
      p.glow(0,-2,86,'#8efff64a');
      for(let i=-2;i<=2;i++){
        c.beginPath();c.moveTo(i*10,0);
        for(let j=1;j<=17;j++)c.lineTo(i*10+sin(j*.38+wave*2+i)*j*.78,j*(5-abs(i)));
        c.strokeStyle=i%2?'#ffc8f6b5':'#7ff7ffa1';c.lineWidth=i%2?3.5:2.2;c.stroke();
      }
      const w=38+4*sin(wave*2);
      c.fillStyle=shade(-32,8,'#d5ffffea','#aa8df8c2','#eb8bff8a');
      c.beginPath();c.ellipse(0,0,w,35,0,Math.PI,2*Math.PI);
      c.quadraticCurveTo(0,20,-w,0);c.fill();
      dot(0,2,w,7,'#ffc4ffee');dot(0,3,w-4,4,'#975bc4c7');
      dot(-12,-22,9,'#ffffffb3',4);dot(5,-27,3,'#ffffffb3');
    });
  }
  const mapDate=daily?new Date(p.day*86400000).toISOString().slice(5,10).replace('-',' / '):'';
  function instruments(){
    const stage=daily?ruin:level;
    if(!p.compact){
      bell(137,63,-1.2);bell(825,47,1.3);
      box(32,146,158,242,'#061a40d6',28);
      text(daily?mapDate:tr('遗珠远征','Expedition'),111,179,20,'#ffe393');
      for(let i=0;i<3;i++){
        const y=221+i*49,active=i===stage;
        if(active)box(40,y-19,141,38,'#99f7e0',12);
        text(!daily&&i<stage?'✓':i+1,61,y,18,active?'#19334a':'#ffde7b');
        text(title[i],128,y,17,active?'#123552':'#b1c4e5');
      }
      text(used===0?'★ ★ ★':used<=3?'★ ★':'★',111,362,21,'#ffdb7f');
      for(let i=0;i<3;i++){
        const y=207+i*79;
        const cost=i===2?3:1,possible=pearls>=cost&&(i!==1||history.length);
        box(767,y-32,177,65,'#09193ee5',18);
        box(776,y-22,38,44,possible?'#9cf4dc':'#637391',10);
        text('HVE'[i],795,y+1,19,'#112847');
        text([tr('提示','Hint'),tr('撤销','Undo'),tr('洗牌','Shuffle')][i],852,y+1,17,possible?'#fffef5':'#b1bdce');
        pearl(902,y,8);text(cost,923,y+1,18,'#ffe392');
      }
    }
    box(262,9,436,44,'#08193bd6',22);
    text(daily?tr('每日 · ','Daily · ')+mapDate:title[stage],283,31,20,'#e8fffc','left');
    text((cleared+complete())+tr(' 组',' sets'),504,31,20,'#92efeb');
    pearl(608,30,shine>0?14+3*sin(shine*13):12);
    text('× '+pearls,657,31,23,'#ffdf87');
    const drift=cards.filter(t=>!t.state&&t.side);
    for(const side of [-1,1]){
      const x=480+side*184,y=369;
      box(x-(side>0?161:29),y-32,190,64,'#021532c2',14);
      const n=drift.filter(t=>t.side===side).length;
      if(n){
        box(480+side*229-13,y-15,26,30,'#071b3eec',9);
        text(n,480+side*229,y,17,'#e7feff');
      }
      else text('✓',480+side*116,y,26,'#74edce');
      for(let i=-1;i<=1;i+=2){
        const s=side*16;
        line('#79eadb',2.9,480+s,y+7*i,480+side*8,y);
      }
    }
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
    if(tour)instruments();
    else{
      if(!p.compact)cabinet();
      box(311,10,338,44,'#0b3556cd',18);
      text(title[mode===5?4:level]+'   ·   '+depth+tr(' 层',' layers')+'   ·   '+kinds+tr(' 种',' kinds'),480,32,21);
    }
    const hover=p.hover&&cards.findLast(t=>!t.state&&abs(t.x-p.hover.x)<30&&abs(t.y-p.hover.y)<31);
    for(const t of cards)if(!t.state){
      const up=selectable(t),chosen=up&&!p.cover&&p.time&&(t.id===cursor||t===hover);
      const shake=t.id===invalid&&flash>0?sin(flash*69)*4:0;
      tile(t.k,t.x+shake,t.y,1,!up,chosen,t.gold);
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
      if(id!=null&&!flights.some(f=>f.t.id===id))tile(cards[id].k,x,y,.856,false,false,cards[id].gold);
      else if(id==null&&i%3===2)dot(x,y,4,urgent?'#febfa0':'#72cac3');
    }
    for(const f of flights){
      const [x,y]=toSlot(f.index),u=1-(1-f.age/.177)**2;
      tile(f.t.k,p.mix(f.t.x,x,u),p.mix(f.t.y,y,u)-58*sin(u*Math.PI),1-u*.14,false,false,f.t.gold);
    }
    for(const a of foam){
      c.globalAlpha=min(1,a.life*2.56);
      ring(a.x,a.y,4+(1-a.life/.57)*42,tints[a.k],5);c.globalAlpha=1;
    }
    p.stats(daily?'1 / 1':tour?(level+1)+' / 3':mode===5?tr('自选','Custom'):(level+1)+' / 4',left(),rack.length+' / '+slots);
  }
  return {draw,update,portrait:{x:223,y:0,w:514,h:540}};
});
})();
