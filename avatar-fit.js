// Fixed, offline numerical kernels for the two MediaPipe models, followed by a GNM Head fit.
// Nothing from a user's file is interpreted as a graph. All inputs except image pixels are built in.
(() => {
'use strict';
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const unpack = async data => {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
};
async function graph(model) {
  const halves = new Uint16Array(await unpack(model.data));
  const weights = new Float32Array(halves.length);
  for (let i=0; i<halves.length; i++) {
    const v=halves[i], e=(v>>10)&31, f=v&1023;
    weights[i]=(v&32768?-1:1)*(e ? (1024+f)*2**(e-25) : f*2**-24);
  }
  const constants=[];
  for (const [id, [start,n]] of Object.entries(model.constants)) constants[id]=weights.subarray(start,start+n);
  return input => {
    const tensors=constants.slice();
    tensors[0]=input;
    for (const [op,id,inputs,shape,out,k,stride,pad] of model.layers) {
      const [a,b,c]=inputs.map(j=>tensors[j]);
      const [h,w,channels]=shape, [oh,ow,depth]=out;
      if (op==='RESHAPE') { tensors[id]=a; continue; }
      const y=tensors[id]=new Float32Array(out.reduce((l,r)=>l*r,1));
      switch (op) {
        case 'CONCATENATION': y.set(a); y.set(b,a.length); break;
        case 'RELU': for (let j=0;j<a.length;j++) y[j]=Math.max(0,a[j]); break;
        case 'PRELU': for (let j=0;j<a.length;j++) y[j]=a[j]<0?a[j]*b[j%channels]:a[j]; break;
        case 'ADD': for (let j=0;j<a.length;j++) y[j]=a[j]+b[j]; break;
        case 'PAD':
          for (let i=0;i<h*w;i++) for (let j=0;j<channels;j++) y[i*depth+j]=a[i*channels+j];
          break;
        case 'MAX_POOL_2D':
          for (let i=0;i<oh*ow;i++) {
            const p=(Math.floor(i/ow)*w+i%ow)*2*channels;
            for (let j=0;j<channels;j++) {
              const r=p+j, s=r+channels*w;
              y[i*channels+j]=Math.max(a[r],a[r+channels],a[s],a[s+channels]);
            }
          }
          break;
        case 'CONV_2D':
          if (k===1) {
            for (let i=0;i<h*w;i++) for (let d=0;d<depth;d++) {
              let sum=c[d];
              for (let j=0;j<channels;j++) sum+=a[i*channels+j]*b[d*channels+j];
              y[i*depth+d]=sum;
            }
            break;
          }
          // Input RGB and the two final prediction layers are the only dense spatial convolutions.
          for (let i=0;i<oh*ow;i++) {
            const top=Math.floor(i/ow)*stride-pad, left=(i%ow)*stride-pad;
            for (let d=0;d<depth;d++) {
              let sum=c[d];
              for (let u=0;u<k;u++) for (let v=0;v<k;v++) {
                if (top+u<0 || top+u>=h || left+v<0 || left+v>=w) continue;
                const ii=((top+u)*w+left+v)*channels, wi=((d*k+u)*k+v)*channels;
                for (let j=0;j<channels;j++) sum+=a[ii+j]*b[wi+j];
              }
              y[i*depth+d]=sum;
            }
          }
          break;
        case 'DEPTHWISE_CONV_2D':
          for (let i=0;i<oh*ow;i++) {
            const top=Math.floor(i/ow)*stride-pad, left=(i%ow)*stride-pad;
            y.set(c,i*depth);
            for (let u=0;u<k;u++) for (let v=0;v<k;v++) {
              if (top+u<0 || top+u>=h || left+v<0 || left+v>=w) continue;
              const ii=((top+u)*w+left+v)*channels, wi=(u*k+v)*channels;
              for (let j=0;j<channels;j++) y[i*channels+j]+=a[ii+j]*b[wi+j];
            }
          }
          break;
        default: throw Error('Invalid landmark model');
      }
    }
    return model.outputs.map(i=>tensors[i]);
  };
}
async function model(raw) {
  const buffer=await unpack(raw.data);
  let offset=0;
  function take(type,length) {
    const view=new type(buffer,offset,length);
    offset+=view.byteLength;
    return view;
  }
  const size=raw.vertices*3;
  const base=Float32Array.from(take(Int16Array,size),x=>x*.01);
  const triangles=take(Uint16Array,raw.indices), uv=take(Uint16Array,raw.seams*3);
  const parts=take(Uint8Array,raw.vertices), skin=take(Uint8Array,raw.vertices);
  const basis=raw.scales.map(s=>Float32Array.from(take(Int8Array,size),x=>s*x));
  const morph=Object.fromEntries(raw.names.map((key,i)=>[key,basis[i+raw.pcs]]));
  const identity=basis.slice(0,raw.pcs);
  const landmarks=points=>raw.landmarks.map(([a,wa,b,wb,c,wc])=>[0,1,2].map(i=>
    (points[a*3+i]*wa+points[b*3+i]*wb+points[c*3+i]*wc)/(wa+wb+wc)));
  // Derive three semantic controls in the same GNM identity space. Normalise each measure
  // by its standard deviation, then minimise unintended changes to the other measurements.
  const sensitivities=identity.map(delta=>{
    const p=landmarks(delta);
    return [p[16][0]-p[0][0],p[12][0]-p[4][0],p[27][1]-p[8][1],
      p[30][2]-(p[31][2]+p[35][2])/2,p[45][0]-p[36][0],p[54][0]-p[48][0],p[57][1]-p[8][1]];
  });
  function control(target,amplitude) {
    const rows=target.map((goal,j)=>{
      const column=sensitivities.map(row=>row[j]),length=Math.hypot(...column);
      return [[...column.map(n=>n/length),goal],1];
    });
    const coeff=leastSquares(rows,identity.map(()=>.2));
    const result=new Float32Array(size);
    const scale=amplitude/Math.hypot(...coeff);
    for(let i=0;i<coeff.length;i++)for(let k=0;k<size;k++)result[k]+=identity[i][k]*coeff[i]*scale;
    return result;
  }
  const controls={width:control([1,.8,0,0,.1,0,0],2.5),chin:control([0,0,.7,0,0,0,1],2.2),
    nose:control([0,0,0,1,0,0,0],2)};
  return {base,triangles,uv,parts,skin,morph,identity,landmarks,controls};
}
let ready;
function load() {
  if (!ready) ready=Promise.all([model(window.AvatarHead),graph(window.AvatarLandmarks.detector),
    graph(window.AvatarLandmarks.mesh)]).then(([head,detect,mesh])=>({head,detect,mesh}));
  return ready;
}
function pixels(image,n,x,y,side,angle,detector) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#000'; ctx.fillRect(0,0,n,n);
  ctx.translate(n/2,n/2); ctx.rotate(-angle); ctx.scale(n/side,n/side);
  ctx.drawImage(image,-x,-y);
  const rgba=ctx.getImageData(0,0,n,n).data;
  const input=new Float32Array(n*n*3);
  for (let i=0;i<n*n;i++) for (let j=0;j<3;j++) {
    input[i*3+j]=detector ? rgba[i*4+j]/127.5-1 : rgba[i*4+j]/255;
  }
  return input;
}
const sigmoid=x=>1/(1+Math.exp(-x));
function faces(image,detect) {
  const {width:w,height:h}=image, side=Math.max(w,h), scale=side/128;
  const [boxes,scores]=detect(pixels(image,128,w/2,h/2,side,0,true));
  const found=[];
  for (let i=0;i<scores.length;i++) {
    const confidence=sigmoid(scores[i]);
    if (confidence<.57) continue;
    // Two anchors per cell at stride 8 and six at stride 16. Box and six keypoints are in pixels.
    const stride=i<512?8:16, cell=i<512?i>>1:Math.floor((i-512)/6);
    const bx=((cell%(128/stride)+.5)*stride-64)*scale+w/2;
    const by=((Math.floor(cell/(128/stride))+.5)*stride-64)*scale+h/2;
    const x=bx+boxes[i*16]*scale,y=by+boxes[i*16+1]*scale,size=boxes[i*16+2]*scale;
    if (size<32 || x<0 || y<0 || x>w || y>h) continue;
    const angle=Math.atan2(boxes[16*i+7]-boxes[16*i+5],boxes[16*i+6]-boxes[16*i+4]);
    found.push({x,y,size,angle,confidence});
  }
  found.sort((a,b)=>b.confidence-a.confidence);
  const group=[];
  for (const box of found) {
    let face=group.find(f=>Math.hypot(f.x-box.x,f.y-box.y)<.45*(f.size+box.size));
    if (!face) { group.push({...box,total:box.confidence}); continue; }
    const ratio=box.confidence/(face.total+=box.confidence);
    for (const key of ['x','y','size','angle']) face[key]+=ratio*(box[key]-face[key]);
  }
  return group.sort((a,b)=>b.size*b.confidence-a.size*a.confidence);
}
// Correspondences in the order of google/GNM gnm/shape/data/landmarks/head_sparse_68.txt.
const MP68=[234,93,132,58,172,136,150,176,152,400,379,365,397,288,361,323,454,
  70,63,105,66,107,336,296,334,293,300,168,197,5,1,98,97,2,326,327,
  33,160,158,133,153,144,362,385,387,263,373,380,
  61,40,37,0,267,270,291,321,314,17,84,91,78,81,13,311,308,402,14,178];
function findLandmarks(image,net) {
  const boxes=faces(image,net.detect);
  if (!boxes.length) return null;
  if (boxes.length>1 && boxes[1].confidence>.7) return {multiple:true};
  const {x,y,size,angle}=boxes[0];
  const side=size*1.5, c=Math.cos(angle),s=Math.sin(angle);
  const [coords,score]=net.mesh(pixels(image,192,x,y,side,angle,false));
  if (!(score[0]>.35)) return null;
  const pts=MP68.map(i=>{
    const u=(coords[i*3]/192-.5)*side, v=(coords[i*3+1]/192-.5)*side;
    return [x+c*u-s*v,y+s*u+c*v];
  });
  const eyeSpan=distance(pts[36],pts[45]);
  if (eyeSpan<30 || !pts.every(p=>p.every(Number.isFinite))) return null;
  return {pts,confidence:boxes[0].confidence,score:score[0]};
}
function locate(image,net) {
  const first=findLandmarks(image,net);
  if(first?.multiple || first && (first.score>=18 || first.confidence>=.84))return first;
  // A sideways portrait is handled by the eye angle. For an upside-down shot the detector can
  // instead return the chin as a forehead. Only try the opposite orientation on weak matches.
  const other=document.createElement('canvas'),w=other.width=image.width,h=other.height=image.height;
  const ctx=other.getContext('2d',{willReadFrequently:true});
  ctx.setTransform(-1,0,0,-1,w,h);ctx.drawImage(image,0,0);
  const second=findLandmarks(other,net);
  other.width=other.height=1;
  if(second?.multiple)return second;
  if(second && (!first || (second.score>first.score+4 && second.confidence>first.confidence))) {
    second.pts=second.pts.map(([x,y])=>[w-x,h-y]);
    return second;
  }
  return first;
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// Positive definite normal equations. Pose terms and a Gaussian prior keep single views well conditioned.
function leastSquares(rows,prior) {
  const n=prior.length, m=Array.from({length:n},()=>new Float64Array(n+1));
  for (const [r,weight] of rows) for (let i=0;i<n;i++) {
    const w=r[i]*weight;
    for (let j=0;j<=n;j++) m[i][j]+=r[j]*w;
  }
  for (let i=0;i<n;i++) {
    m[i][i]+=prior[i];
    for (let j=n;j>=i;j--) m[i][j]/=m[i][i];
    for (let k=0;k<n;k++) if (k!==i) {
      const f=m[k][i];
      for (let j=i;j<=n;j++) m[k][j]-=m[i][j]*f;
    }
  }
  return m.map(r=>r[n]);
}
const mean=(points,...indices)=>[0,1].map(i=>indices.reduce((s,j)=>s+points[j][i],0)/indices.length);
const pins=pts=>[mean(pts,36,39,37,38,40,41),mean(pts,42,45,43,44,46,47),mean(pts,62,66)];
function manualPoints(head,markers,original) {
  const [a,b,lip]=markers, span=distance(a,b);
  const co=(b[0]-a[0])/span, si=(b[1]-a[1])/span, cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2;
  const height=(lip[1]-cy)*co-(lip[0]-cx)*si, drift=(lip[0]-cx)*co+(lip[1]-cy)*si;
  if (span<24 || co<.62 || height<span*.5 || height>span*1.9 || Math.abs(drift)>span*.62) return null;
  // If the detector had a usable fit, keep its individual brow, lip and jaw detail.
  // Map the triangle formed by the two eyes and the mouth onto the new anchors.
  if(original) {
    const [[x0,y0],[x1,y1],[x2,y2]]=pins(original);
    const dx=x1-x0,dy=y1-y0,mx=x2-x0,my=y2-y0,area=dx*my-dy*mx;
    if(area>1) return original.map(([x,y])=>{
      const u=((x-x0)*my-(y-y0)*mx)/area,v=(dx*(y-y0)-dy*(x-x0))/area;
      return [a[0]+u*(b[0]-a[0])+v*(lip[0]-a[0]),a[1]+u*(b[1]-a[1])+v*(lip[1]-a[1])];
    });
  }
  return head.landmarks(head.base).map(([x,y])=>{
    const u=x*span/62+drift*(1-y)/69, v=(1-y)*height/69;
    return [cx+co*u-si*v,cy+si*u+co*v];
  });
}
function fit(head,pts,manual=false) {
  const [l,r]=pins(pts), scale=distance(l,r)/62;
  const cx=(l[0]+r[0])*.5,cy=(l[1]+r[1])*.5, co=(r[0]-l[0])/(scale*62),si=(r[1]-l[1])/(scale*62);
  const target=pts.map(([x,y])=>[((x-cx)*co+(y-cy)*si)/scale,((x-cx)*si-(y-cy)*co)/scale]);
  const base=head.base.slice(), delta=head.morph;
  const gap=manual?0:clamp((distance(pts[62],pts[66])/scale-1.8)/15,0,.85);
  for (let i=0;i<base.length;i++) base[i]+=delta.seal[i]+gap*delta.jaw[i];
  const anchors=head.landmarks(base);
  const bases=head.identity.map(head.landmarks);
  const rows=[];
  anchors.forEach(([x,y,z],i)=>{
    // Image-plane similarity, yaw and pitch to first order about the eye plane, followed by GNM identity.
    const weight=i<17?.53:i<27?.22:i<31?.6:i<48?1:i<60?.54:.2;
    rows.push([[1,0,x,-y,z-83,0,...bases.map(b=>b[i][0]),target[i][0]-x],weight]);
    rows.push([[0,1,y,x,0,z-83,...bases.map(b=>b[i][1]),target[i][1]-y],weight]);
  });
  const solution=leastSquares(rows,[.1,.1,460,2900,1900,4600,...bases.map(()=>manual?240:36)]);
  const [tx,ty,zoom,roll,yaw,pitch]=solution;
  const factors=solution.slice(6).map(x=>clamp(x,-2.4,2.4));
  for (let j=0;j<factors.length;j++) {
    const weight=factors[j], values=head.identity[j];
    for (let i=0;i<base.length;i++) base[i]+=weight*values[i];
  }
  const project=(x,y,z)=>[tx+(1+zoom)*x-roll*y+yaw*(z-83),ty+(1+zoom)*y+roll*x+pitch*(z-83)];
  const fitted=head.landmarks(base);
  const offsets=fitted.map(([x,y,z],i)=>{
    const [u,v]=project(x,y,z);
    const weight=i<17?.16:i<27?.44:1;
    return [x,y,z,clamp(target[i][0]-u,-13,13),clamp(target[i][1]-v,-12,12),weight];
  });
  const xy=new Float32Array(head.parts.length*2);
  // Small local corrections match lids and lips to their texture without putting the photograph on the rear.
  for (let i=0;i<head.parts.length;i++) {
    const j=3*i, x=base[j], y=base[j+1], z=base[j+2];
    const [u,v]=project(x,y,z);
    let sx=0,sy=0,sw=.000001;
    if (z>6 && y>-132) {
      for (let k=0;k<offsets.length;k++) {
        const o=offsets[k], d=(x-o[0])**2+(y-o[1])**2+.18*(z-o[2])**2+5;
        const w=o[5]/(d*d);
        sx+=o[3]*w; sy+=o[4]*w; sw+=w;
      }
    }
    const a=u+sx/sw,b=v+sy/sw;
    xy[2*i]=cx+scale*(co*a+si*b);
    xy[2*i+1]=cy+scale*(si*a-co*b);
  }
  return {head,base,xy,factors,scale,gap,yaw,pitch,pts,manual};
}
window.AvatarFit={load,locate,pins,manualPoints,fit};
})();
