/* Four voices of an original, eight-phrase nocturne. All cues use simulation time. */
(() => {
'use strict';
const {kit,pi,tau,sin,cos,limit,mix,ramp,tint,tone}=Arcade3D;
const abs=Math.abs;
const wkeys='LUDR',glyph='←↑↓→',colors=['44edca','ffb641','ff689b','93a2ff'];
const phrases=['02131203','21023210','01233212','10321020','32012132','01230123','31302130','23021010'];
const hz=n=>220*Math.pow(2,n/12);
Arcade.add('nocturne',p=>{
  const w=kit(p,{sky:'090922',horizon:'210c26',light:'ffc875',shade:'817299',sun:[-.42,.77,.44],
    glow:.31,clouds:0,radius:9,range:34,stars:1,grade:[.4,.81,1.09,.31]});
  const {at,post,box,bar,ball,pebble,glow,tr,bevel}=w;
  const bpm=p.hard?24:32,tolerance=p.hard?6:9,need=p.hard?.85:.7,chart=[];
  const flash=[0,0,0,0],touch=[0,0,0,0],miss=[0,0,0,0],keys=[0,3,7,10,12,15,17,19,22,24];
  const wood='562536',gold='ec9b41',ivory='fff2bd',ink='24152c';
  let frame=0,score=0,combo=0,best=0,perfect=0,wrong=0,feedback='',fade=0,feedbackColor='#fff5be';
  for(let i=0;i<64;i++){
    const phrase=Math.floor(i/8),lane=Number(phrases[phrase][i%8]);
    const beat=96+i*bpm;
    const base=[2,1,3,0,1,3,2,0][phrase];
    chart.push({t:beat,lane,f:hz(keys[lane+base])});
    if(p.hard&&i%4===2||!p.hard&&i%16===14)chart.push({t:beat+bpm*.5,lane:(lane+2)%4,f:hz(keys[lane+base+1])});
  }
  const end=chart.at(-1).t+55;
  function updated(label,col){
    feedback=label;feedbackColor=col;fade=.44;
  }
  function music(beat){
    const chord=[0,-5,-2,0,-5,-2,-7,0][Math.floor(beat/8)%8],root=hz(chord-12);
    if(beat%2===0)p.note(root,.67,'triangle',.051);
    if(beat%4===0){
      p.note(root*2,.96,'sine',.035);
      p.note(root*3,.93,'sine',.021);
    }
    p.note(root*(beat%2?6:4),.213,'sine',.023);
    p.note(beat%4?115:73,.142,'triangle',.058);
  }
  function play(j){
    touch[j]=.14;
    const cue=chart.find(q=>!q.judged&&q.lane===j&&Math.abs(q.t-frame)<=tolerance);
    if(!cue){
      miss[j]=.126;combo=0;wrong++;p.tone(143,.07,'triangle');
      updated(tr('再等一拍','Off beat'),'#ffb0af');return;
    }
    const centre=Math.abs(frame-cue.t)<=3;
    cue.judged=true;score++;combo++;if(centre)perfect++;
    best=Math.max(combo,best);flash[j]=.291;
    p.note(cue.f,.58,j%2?'sine':'triangle',.115);
    p.note(cue.f*2,.374,'sine',.033);
    updated(centre?tr('正拍','Perfect'):tr('命中','Good'),'#'+colors[j]);
    w.spark((j-1.5)*2.273,2.29,0,colors[j],7,1.32,2,.043);
  }
  function update(dt){
    w.update(dt);frame++;fade-=dt;
    if(frame===32||frame===64)p.note(740,.19,'sine',.065);
    if(frame>=96&&(frame-96)%bpm===0)music((frame-96)/bpm);
    if(p.pressed('X'))p.note(392,.31,'triangle',.081);
    for(let i=0;i<4;i++){
      flash[i]-=dt;miss[i]-=dt;touch[i]-=dt;
      if(p.pressed(wkeys[i]))play(i);
    }
    if(p.tap)play(limit(Math.floor((p.tap.x-96)/192),0,3));
    for(const q of chart){
      if(q.t===frame&&!q.judged)p.note(q.f,.32,'sine',.045);
      if(!q.judged&&frame>q.t+tolerance){
        q.judged=true;combo=0;miss[q.lane]=.217;
        updated(tr('漏拍','Miss'),'#fb9381');
      }
    }
    if(frame>=end){
      const rate=score/(chart.length+wrong);
      p.done(rate>=need,Math.floor(rate*100)+'%  ·  '+tr('正拍 ','Perfect ')+perfect+'  ·  '+tr('连击 ','Combo ')+best);
    }
  }
  function moth(i,t){
    const c=colors[i],accent=tint(c,'ffffff',.53),beat=ramp(flash[i]*4.51);
    const x=(i-1.5)*2.283,sw=sin(t*9+i)*.33;
    at(x,1.37+sw*.086+beat*.258,.067+abs(i-1.5)*-.178,-x*.106,0,sw*.121,()=>{
      for(const d of [-1,1])at(d*.125,.169,-.09,d*(.56+sw)+d*beat*.488,0,0,()=>{
        for(const row of [-1,1]){
          const a=d*(row>0?-.61:.71),y=row>0?.493:-.196;
          const r=row>0?.65:.49;
          pebble(d*.542,y,0,r*.581,r,.087,ink,0,0,a);
          pebble(d*.527,y,.058,r*.481,r*.952,.065,c,0,0,a);
          for(let j=0;j<5;j++){
            const v=(j-2)*.251;
            bar([d*.13,.167,.091],[d*(.707+v*.43),y+row*(.294-v*.46),.09],.017,ink);
          }
          const u=d*.65,V=y+.044*row;
          ball(u,V,.111,.139,.151,.039,ink);
          pebble(u,V,.139,.085,.085,.021,accent,0,0,0,1);
          pebble(u+d*.054,V+.048,.17,.024,.024,.022,'fff5cb',0,0,0,1);
        }
      });
      ball(0,.074,.022,.318,.51,.263,ink);
      for(let j=0;j<3;j++)pebble(0,-.104-j*.139,.035,.281-j*.04,.104,.194,accent);
      ball(0,.579,.13,.394,.379,.353,tint(c,'ffe6a2',.68));
      for(const d of [-1,1]){
        ball(d*.191,.61,.398,.109,.16,.073,ink);
        ball(d*.211,.667,.462,.034,.043,.021,ivory,0,0,0,1);
        bar([d*.147,.86,.136],[d*.322,1.136,.077],.021,gold);
        ball(.321*d,1.129,.075,.062,.073,.06,c,0,0,0,1);
        pebble(.115*d,.267,.299,.134,.088,.051,c,0,0,0,1);
        bar([.23*d,.162,.102],[.355*d,-.068+beat*.3,.55],.044,ink);
      }
      if(i===0){
        // A small barrel drum, two mallets.
        post(0,-.249,.64,.434,.458,wood);post(0,.004,.64,.457,.073,ivory);
        for(let j=0;j<8;j++)post(.439*sin(j*pi/4),-.241,.64+.439*cos(j*pi/4),.021,.467,gold);
        for(const d of [-1,1]){
          const y=.154+beat*.33+sw*d*.19;
          bar([d*.41,.11,.578],[d*.217,y,.872],.023,ivory);
          ball(d*.217,y,.872,.092,.089,.089,c);
        }
      }else if(i===1){
        // Cello.
        for(const d of [-1,1])ball(0,-.204+d*.166,.61,.263-d*.039,.264,.111,'bb4d21');
        box(0,.107,.61,.108,1.041,.091,wood,0,0,-.379);
        for(const d of [-1,1])bar([d*.042,-.52,.713],[.248+.04*d,.677,.613],.011,ivory);
        bar([-.611,-.156+beat*.287,.712],[.548,.022+beat*.144,.724],.022,ivory);
      }else if(i===2){
        // Horn.
        w.loop(.18,-.071,.522,.292,.312,.294,gold,0,0,0,4);
        w.cone(-.279,.034,.66,.273,.53,.271,gold,.11,-1.31,0,4);
        w.wheel(-.314,.103,.929,.218,.026,.214,wood,.11,-1.33);
      }else{
        bevel(0,-.191,.493,1.06,.296,.534,wood);
        for(let j=0;j<7;j++){
          const x=(j-3)*.132;
          box(x,-.021+(j===Math.floor(t*7)%7?-.041:0),.56,.111,.079,.438,ivory);
          if(j%3)box(x-.06,.039,.419,.061,.052,.236,ink);
        }
      }
    });
    if(beat>0){glow(x,1.57,.26,1.951,c,.462*beat);w.pointLight(x,2.29,1.17,2.47,c,beat*1.66);}
  }
  w.fixed(()=>{
    post(0,.133,0,5.71,.663,wood,0,'wheel');post(0,.462,0,5.69,.081,gold);
    post(0,.541,0,5.48,.113,'6e2435');
    w.ring(0,1.24,-3.12,5.345,4.112,4.18,gold);
    w.ring(0,1.22,-3.31,5.734,4.61,4.23,'822442');
    for(let i=0;i<=36;i++){
      const a=pi*i/36,x=5.34*cos(a),y=1.24+4.15*sin(a);
      ball(x,y,-2.99,.109,.109,.11,'ffdf8f',0,0,0,1);
      if(i%2===0)post(x,y*.473,-3.82,.123,y-.329,gold,4);
    }
    for(let i=0;i<4;i++){
      const x=(i-1.5)*2.28;
      post(x,.642,0,.92,.149,ink);post(x,.744,0,.872,.049,colors[i],1);
    }
    for(const d of [-1,1]){
      for(let j=0;j<8;j++){
        const x=d*(4.93+.372*j);
        post(x,3.43,-1.44+.321*sin(j*1.94),.392,7.12,j%2?'b42a3f':'782443',0,'drum');
        post(x,1.28,-1.44+.321*sin(j*1.94),.421,.216,gold);
      }
      for(let j=0;j<3;j++){
        const x=d*(1.17+j*1.46),h=4.04+.58*cos(j);
        bar([x,7,-1.26],[x,h,-1.26],.021,gold);
        w.cone(x,h,-1.26,.39,.334,.39,'a54628');
        ball(x,h-.22,-1.26,.195,.195,.195,'ffed9e',0,0,0,1);
      }
    }
    bevel(0,2.669,-2.41,4.226,2.348,.677,'5d2b31');
    bevel(0,2.62,-2.044,3.832,1.79,.313,'e29d4b');
    for(let j=-1;j<=1;j+=2){
      w.wheel(j*1.242,2.62,-1.817,.584,.125,.584,ink,0,pi/2);
      for(let k=1;k<=4;k++)w.halo(j*1.242,2.62,-1.745,k*.132,k*.132,.651,gold);
    }
    for(let i=0;i<13;i++)box((i-6)*.082,2.73,-1.83,.041,i%3?.151:.321,.054,ink);
  });
  function draw(){
    const t=p.time;
    w.begin(t?[.14*sin(t*.48),2.83,8.17]:[1.21,2.94,7.58],t?[0,.826,-.37]:[0,1.862,-.33],t?41:39);
    for(let i=0;i<4;i++)moth(i,t);
    for(let i=0;i<37;i++){
      const a=i/36*pi;
      glow(5.34*cos(a),1.24+4.15*sin(a),-2.88,.617,'ffbf6c',.57+.3*sin(t*5+i));
    }
    for(const d of [-1,1])for(let i=0;i<3;i++)glow(d*(1.17+i*1.46),3.74+.58*cos(i),-1.26,1.36,'ffbb4f',1);
    box(sin(t*1.12)*.434,2.66,-1.751,.039,.572,.034,'e22622',0,0,0,1);
    for(let i=0;i<63;i++){
      const a=i*17.34;
      glow(5.1*sin(a+.033*t),.72+(i*7.31+t*.23)%5.41,cos(a)*2.13,.063+.068*cos(i)**2,'ffdf65',.68);
    }
    w.finish();
    p.stats(score+' / '+chart.length,combo,Math.min(100,Math.floor(frame/end*100))+'%');
    if(!t)return;
    p.box(20,16,163,54,'#1e1428dc',13);
    p.text(score+' / '+chart.length,102,44,23);
    p.box(757,16,184,54,'#1e1428dc',13);p.text(tr('连击 ','Combo ')+combo,849,44,22);
    if(fade>0||frame<91){
      p.box(395,15,170,46,'#211632de',13);
      p.text(fade>0?feedback:Math.ceil((96-frame)/32),480,40,21,feedbackColor);
    }
    const start=291,hit=462,span=p.hard?66:86;
    const center=(j,u)=>480+(j-1.5)*(137+u*55);
    for(let i=0;i<4;i++){
      const col='#'+colors[i],x=center(i,1);
      const fill=p.shade(start,536,'#180e270d','#170e27b9','#170e27f8');
      p.poly(fill,center(i-.5,0),start,center(i+.5,0),start,x+93,540,x-93,540);
      p.line(col+'6e',1.8,center(i-.5,0),start,x-94,537);
      if(i===3)p.line(col+'6e',1.8,center(i+.5,0),start,x+94,537);
      if(flash[i]>0||touch[i]>0)p.glow(x,hit,112,col+'99');
      p.box(x-59,hit-6,118,12,miss[i]>0?'#ff624f':col,7);
      p.text(glyph[i],x,504,38,miss[i]>0?'#ff675c':col);
    }
    p.line('#ffc86c',3.5,87,hit,873,hit);
    for(const q of chart){
      const dt=q.t-frame;
      if(dt>span||q.judged)continue;
      const u=1-dt/span,x=center(q.lane,u),y=start+(hit-start)*u,r=10+u*9.3,col='#'+colors[q.lane];
      p.glow(x,y,r*2.8,col+'bc');
      p.dot(x,y,r+3.8,'#17152a');p.dot(x,y,r,col);
      p.text(glyph[q.lane],x,y-1,24,'#1a1028');
    }
    w.gauge(186,79,589,frame/end,'#ffdc7a');
  }
  return {draw,update};
});
})();
