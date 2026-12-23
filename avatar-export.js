// Pose sampling for live playback, stills, contact sheets, animated GIF and glTF 2.0.
(() => {
'use strict';
const {cos,sin,PI}=Math;
const TAU=2*PI;
const expressions={
  relaxed:{}, smile:{smile:.85}, wink:{blinkL:1,smile:.65},
  surprise:{brows:.92,jaw:.68}, kiss:{pucker:.75}, puff:{cheeks:.78,pucker:.16},
  frown:{frown:.9}, laugh:{smile:1,jaw:.46,blinkL:.45,blinkR:.45}, closed:{blinkL:1,blinkR:1,smile:.28}
};
const pulse=(t,c,width)=>Math.abs(t-c)<width ? .5+.5*cos(PI*(t-c)/width) : 0;
function frame(state,t) {
  const {expression,strength,clip}=state,weights={};
  for(const [name,value] of Object.entries(expressions[expression]))weights[name]=strength*value;
  let yaw=state.yaw,nod=0,tilt=0;
  const add=(key,n)=>{weights[key]=Math.min(1,(weights[key]||0)+n);};
  const blink=n=>{add('blinkL',n);add('blinkR',n);};
  const arc=.5-.5*cos(TAU*t);
  switch(clip) {
    case 'greet':
      tilt=6*pulse(t,.39,.35); nod=8*pulse(t,.67,.16);
      yaw+=8*sin(TAU*t)*arc;
      blink(pulse(t,.23,.055));add('smile',arc*.75);add('brows',.25*pulse(t,.40,.24));
      break;
    case 'nod':
      nod=11*(pulse(t,.32,.18)+.84*pulse(t,.67,.17));blink(pulse(t,.29,.06));break;
    case 'look':
      yaw+=36*sin(TAU*t);tilt=3*sin(TAU*t);blink(pulse(t,.5,.058));break;
    case 'kiss':
      add('pucker',.86*pulse(t,.53,.34));tilt=-6*arc;blink(pulse(t,.47,.29));break;
    case 'talk':
      add('jaw',arc*(.38+.23*sin(TAU*t*6)+.14*sin(TAU*t*9)));
      add('brows',.45*pulse(t,.29,.22));add('pucker',.36*pulse(t,.58,.12));
      blink(pulse(t,.79,.05));nod=4*sin(2*TAU*t)*arc;break;
    case 'voice': {
      const {levels}=state.voice, sample=t*(levels.length-1),i=Math.floor(sample);
      const intensity=levels[i]+(levels[Math.min(i+1,levels.length-1)]-levels[i])*(sample-i);
      add('jaw',.74*intensity);add('brows',.19*intensity);
      const seconds=t*AvatarAudio.duration(state);
      tilt=1.8*sin(seconds*2.6)*arc;nod=2.5*arc*sin(seconds*3.45);
      blink(pulse(seconds%2.8,.82,.13));
      break;
    }
    case 'spin':yaw+=t*360;break;
  }
  return {yaw,pitch:state.pitch,tilt,nod,weights,mode:state.mode,zoom:state.zoom,scene:state.scene};
}
const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
async function still(g,state,encode,sheet=false) {
  const n=sheet?512:1024, count=sheet?3:1;
  const output=AvatarRender.canvas(n*count,n*count),ctx=output.getContext('2d');
  const source=AvatarRender.canvas(n*2,n*2),draw=AvatarRender.renderer(source);
  ctx.imageSmoothingQuality='high';
  for(let i=0;i<count*count;i++) {
    const options=sheet?{...state,expression:Object.keys(expressions)[i],strength:1,clip:'none',yaw:(i%3-1)*14,pitch:0,zoom:1}:state;
    draw(g,frame(options,sheet?0:state.time));
    ctx.drawImage(source,(i%count)*n,Math.floor(i/count)*n,n,n);
    if(sheet)await wait();
  }
  return encode(output,'image/png');
}
async function stickers(g,state,encode,zipStore,onProgress) {
  const source=AvatarRender.canvas(1024,1024),draw=AvatarRender.renderer(source);
  const output=AvatarRender.canvas(512,512),ctx=output.getContext('2d'),files=[];
  for(const expression of Object.keys(expressions)) {
    onProgress(files.length+1,Object.keys(expressions).length);
    draw(g,frame({...state,clip:'none',expression,strength:1,scene:'clear',zoom:1},0));
    ctx.clearRect(0,0,512,512);
    ctx.drawImage(source,0,0,512,512);
    const blob=await encode(output,'image/png');
    files.push([expression+'.png',new Uint8Array(await blob.arrayBuffer())]);
  }
  return zipStore(files);
}
async function gif(g,state,onProgress) {
  const n=384,total=36;
  const encoder=GifCodec.GIFEncoder(),source=AvatarRender.canvas(n*2,n*2),draw=AvatarRender.renderer(source);
  const ctx=AvatarRender.canvas(n,n).getContext('2d',{willReadFrequently:true});
  const options={...state,scene:state.scene==='clear'?'white':state.scene};
  for(let i=0;i<total;i++) {
    onProgress(i+1,total);await wait();
    draw(g,frame(options,i/total));
    ctx.drawImage(source,0,0,n,n);
    const pixels=ctx.getImageData(0,0,n,n).data;
    const palette=GifCodec.quantize(pixels,256,{format:'rgb444'});
    const delay=10*(Math.round((i+1)*300/total)-Math.round(i*300/total));
    encoder.writeFrame(GifCodec.applyPalette(pixels,palette,'rgb444'),n,n,{palette,delay,repeat:0});
  }
  encoder.finish();
  return new Blob([encoder.bytes()],{type:'image/gif'});
}
function quaternion({yaw,pitch}) {
  const a=yaw*PI/360,b=pitch*PI/360;
  return [sin(b)*cos(a),cos(b)*sin(a),sin(b)*sin(a),cos(b)*cos(a)];
}
// WebKit adds a new APP1 EXIF block (even to a canvas with no input file metadata).
// Keep texture bytes portable without carrying encoder-specific metadata into the GLB.
function textureBytes(data) {
  const parts=[data.subarray(0,2)];
  let i=2;
  while(i+4<data.length && data[i]===255 && data[i+1]>=224 && data[i+1]<=239) {
    const end=i+2+data[i+2]*256+data[i+3];
    if(end<=i+2 || end>data.length)break;
    if(data[i+1]===224 || data[i+1]===226)parts.push(data.subarray(i,end));
    i=end;
  }
  parts.push(data.subarray(i));
  const result=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let offset=0;
  for(const part of parts){result.set(part,offset);offset+=part.length;}
  return result;
}
async function glb(g,state,encode) {
  const accessors=[],bufferViews=[],chunks=[];
  let size=0;
  function view(array,target) {
    const index=bufferViews.length;
    bufferViews.push({buffer:0,byteOffset:size,byteLength:array.byteLength,target});
    const padding=(4-array.byteLength%4)%4;
    chunks.push(array,new Uint8Array(padding));size+=array.byteLength+padding;
    return index;
  }
  function accessor(array,type,target,bounds=false,sparse=false) {
    const dim={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type];
    const entry={componentType:array instanceof Uint16Array?5123:5126,count:array.length/dim,type};
    if(bounds) {
      entry.min=Array(dim).fill(Infinity);entry.max=Array(dim).fill(-Infinity);
      for(let i=0;i<array.length;i++) {
        const j=i%dim;
        entry.min[j]=Math.min(entry.min[j],array[i]);entry.max[j]=Math.max(entry.max[j],array[i]);
      }
    }
    if(sparse) {
      const indices=[],values=[];
      for(let i=0;i<array.length;i+=3)if(array[i]||array[i+1]||array[i+2]){
        indices.push(i/3);values.push(array[i],array[i+1],array[i+2]);
      }
      entry.sparse={count:indices.length,indices:{bufferView:view(Uint16Array.from(indices)),componentType:5123},
        values:{bufferView:view(Float32Array.from(values))}};
    } else entry.bufferView=view(array,target);
    return accessors.push(entry)-1;
  }
  const {map,indices,colors,uv}=g;
  const vertex=(fn)=> {
    const values=new Float32Array(map.length*3);
    for(let i=0;i<map.length;i++) for(let j=0;j<3;j++) values[i*3+j]=fn(3*map[i]+j,j);
    return values;
  };
  const normals=()=>vertex((i,k)=>{
    const j=i-k;
    if (!(g.normal[j]||g.normal[j+1]||g.normal[j+2]))return Number(k===1);
    return g.normal[i];
  });
  AvatarRender.pose(g,{});
  const normal=normals();
  const attributes={
    POSITION:accessor(vertex((i,k)=>(g.base[i]+(k===1?36:0))/1000),'VEC3',34962,true),
    NORMAL:accessor(normal,'VEC3',34962),
  };
  const primitive={attributes,indices:accessor(indices,'SCALAR',34963),material:0,targets:[]};
  const pbr={metallicFactor:0,roughnessFactor:.83};
  const asset={version:'2.0',generator:'Little Workshop · GNM avatar',
    copyright:AvatarHead.notice,extras:{license:AvatarHead.license}};
  const json={asset,scene:0,scenes:[{nodes:[0]}],accessors,bufferViews,materials:[{pbrMetallicRoughness:pbr}]};
  if(state.mode==='portrait') {
    attributes.COLOR_0=accessor(vertex(i=>Math.pow(Math.min(1,colors[i]/255),2.2)),'VEC3',34962);
    attributes.TEXCOORD_0=accessor(Float32Array.from(uv,(x,i)=>x/(i%2?g.baked.backing.height:g.baked.backing.width)),'VEC2',34962);
    const tile=AvatarRender.canvas(2048,2048);
    tile.getContext('2d').drawImage(g.baked.backing,0,0,2048,2048);
    const jpeg=await encode(tile,'image/jpeg',.955);
    json.images=[{bufferView:view(textureBytes(new Uint8Array(await jpeg.arrayBuffer()))),mimeType:'image/jpeg'}];
    json.textures=[{source:0}];pbr.baseColorTexture={index:0};
  } else pbr.baseColorFactor=[.76,.67,.56,1];
  const names=['smile','blinkL','blinkR','jaw','brows','pucker','cheeks','frown','nod','tilt'];
  for(const key of names) {
    AvatarRender.pose(g,key==='nod'?{nod:12}:key==='tilt'?{tilt:8}:{weights:{[key]:1}});
    const steps=vertex(i=>(g.position[i]-g.base[i])/1000);
    const n=normals();
    for(let i=0;i<n.length;i++)n[i]-=normal[i];
    primitive.targets.push({POSITION:accessor(steps,'VEC3',34962,true,true),NORMAL:accessor(n,'VEC3',34962,false,true)});
  }
  const weights=f=>names.map(k=>k==='nod'?f.nod/12:k==='tilt'?f.tilt/8:f.weights[k]||0);
  const initial=frame(state,0);
  json.meshes=[{name:'GNM Head',primitives:[primitive],weights:weights(initial),extras:{targetNames:names}}];
  json.nodes=[{name:'Avatar',mesh:0,rotation:quaternion(initial)}];
  const time=[],rotations=[],track=[];
  const duration=AvatarAudio.duration(state),frames=Math.ceil(duration*24);
  for(let i=0;i<=frames;i++) {
    const f=frame(state,i/frames);
    time.push(i*duration/frames);rotations.push(...quaternion(f));track.push(...weights(f));
  }
  const input=accessor(Float32Array.from(time),'SCALAR',undefined,true);
  json.animations=[{name:state.clip,samplers:[
    {input,output:accessor(Float32Array.from(rotations),'VEC4')},
    {input,output:accessor(Float32Array.from(track),'SCALAR')}],
    channels:['rotation','weights'].map((path,sampler)=>({sampler,target:{node:0,path}}))}];
  json.buffers=[{byteLength:size}];
  const data=new TextEncoder().encode(JSON.stringify(json));
  const pad=new Uint8Array((4-data.length%4)%4).fill(32),n=data.length+pad.length;
  const header=new Uint32Array([0x46546c67,2,28+n+size,n,0x4E4F534A]);
  return new Blob([header,data,pad,new Uint32Array([size,0x004E4942]),...chunks],{type:'model/gltf-binary'});
}
window.AvatarExport={expressions,frame,still,stickers,gif,glb};
})();
