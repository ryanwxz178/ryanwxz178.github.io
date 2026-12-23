// A small software 3D renderer. The preview and all exports share the same fitted surface, UVs and pose.
// Orthographic rasterization works in a file:// bundle and on devices with WebGL disabled.
(() => {
'use strict';
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
const {sin,cos,PI}=Math, rad=PI/180;
const W=1536,H=1728;
const mix=(a,b,t)=>a.map((x,j)=>x+(b[j]-x)*t);
const paint=(a,w)=>a.map(x=>x*w);
function canvas(w,h) {
  const c=document.createElement('canvas');c.width=w;c.height=h;
  return c;
}
function normals(points,indices,map,result) {
  result.fill(0);
  for (let i=0;i<indices.length;i+=3) {
    const a=map[indices[i]]*3,b=map[indices[i+1]]*3,c=map[indices[i+2]]*3;
    const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
    const u=points[c]-points[a],v=points[c+1]-points[a+1],w=points[c+2]-points[a+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    result[a]+=nx; result[a+1]+=ny; result[a+2]+=nz;
    result[b]+=nx; result[b+1]+=ny; result[b+2]+=nz;
    result[c]+=nx; result[c+1]+=ny; result[c+2]+=nz;
  }
  for (let i=0;i<result.length;i+=3) {
    const len=Math.hypot(result[i],result[i+1],result[i+2])||1;
    result[i]/=len;result[i+1]/=len;result[i+2]/=len;
  }
  return result;
}
function texture(fit,cut='swept') {
  const {head,base,xy,photo,pts,scale}=fit;
  const {width:w,height:h,data:rgba}=photo;
  const sample=(x,y)=> {
    const i=(clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1))*4;
    return [rgba[i],rgba[i+1],rgba[i+2]];
  };
  // Skin and hair colours are taken from this portrait. Projected source pixels fade before the silhouette.
  function patch(x,y,r) {
    const sum=[0,0,0];
    for(let u=-2;u<=2;u++) for(let v=-2;v<=2;v++) {
      const c=sample(x+u*r*.5,y+v*r*.5);
      for(let j=0;j<3;j++)sum[j]+=c[j]/25;
    }
    return sum;
  }
  const between=(a,b,t)=>mix(pts[a],pts[b],t);
  const skin=mix(patch(...between(2,31,.58),scale*5),patch(...between(14,35,.58),scale*5),.5);
  const forehead=between(8,27,1.77);
  const dark=patch(...forehead,scale*5);
  const hair=dark[0]<skin[0]*.7 ? mix(dark,[26,22,25],.26):[53,39,37];
  // Keep the iris in the eyeball chart. Project the lid skin just beyond the measured eye opening.
  // The upper lid then shows skin as its real GNM vertices sweep down over the eyeball.
  const local=xy.slice(), lids=new Float32Array(head.parts.length);
  for(const i of [36,42]) {
    const [x0,y0]=pts[i], [x1,y1]=pts[i+3], span=Math.hypot(x1-x0,y1-y0);
    const dx=(x1-x0)/span,dy=(y1-y0)/span;
    const vertical=([x,y])=>(y-y0)*dx-(x-x0)*dy;
    const top=Math.min(vertical(pts[i+1]),vertical(pts[i+2]));
    const bottom=Math.max(vertical(pts[i+4]),vertical(pts[i+5]));
    const mid=(top+bottom)/2;
    for(let v=0;v<head.parts.length;v++) {
      const j=2*v;
      if(base[v*3+2]<55)continue;
      const u=((xy[j]-x0)*dx+(xy[j+1]-y0)*dy)/span;
      if(u<0 || u>1)continue;
      const t=vertical([xy[j],xy[j+1]]);
      const bell=4*u*(1-u);
      const lid=mid*bell;
      const edge=lid+(t<lid?top-mid:bottom-mid)*Math.pow(bell,.84)*1.08;
      if(head.parts[v]===0 && Math.abs(t-lid)<span*.40 &&
          (t<lid ? t>edge : t<edge)) {
        const upper=t<lid;
        const beyond=upper?-1:1;
        const shift=edge-t+beyond*scale*1.4;
        lids[v]=smooth(0,4,Math.abs(t-edge)/scale)*bell;
        local[j]-=shift*dy;local[j+1]+=shift*dx;
      }
      if(head.parts[v]===5) {
        local[j]+=scale*dy*.48;local[j+1]-=scale*dx*.48;
      }
    }
  }
  const size=head.parts.length, fade=new Float32Array(size);
  const scalp=new Float32Array(size), shaded=base.slice(), col=new Float32Array(size*3);
  const map=new Uint16Array(head.uv.length/3), uv=new Float32Array(map.length*2);
  const colors=[skin,[70,29,34],[130,56,52],[230,220,203],[157,73,76], [255,255,255],skin];
  const backing=canvas(W,H),ctx=backing.getContext('2d'),pixels=ctx.createImageData(W,H), atlas=pixels.data;
  for (let i=0;i<size;i++) {
    const j=i*3, x=base[j], y=base[j+1], z=base[j+2], part=head.parts[i];
    const az=Math.abs(Math.atan2(x,z+3))*smooth(109,67,y);
    // A brushed-back hairstyle follows the scalp of the fitted head, including the rear profile.
    const hairline=59-10*smooth(.1,.72,az)-22*smooth(.66,1.06,az)-47*smooth(1.05,1.54,az)-60*smooth(1.45,2.55,az);
    const hairMask=part===0 && cut!=='shaved' ? smooth(-3,5,y-hairline+(cut==='crop'?5:0)):0;
    scalp[i]=hairMask;
    if(hairMask) {
      const depth=hairMask*(cut==='crop'?.022:.084+.01*sin(az*5+y*.03));
      shaded[j]+=x*depth; shaded[j+1]+=(y-8)*depth; shaded[j+2]+=z*depth;
    }
    // Below the collar the source scan includes shoulders. Taper that hidden part inside the sweater.
    if (y < -115) {
      const taper=smooth(-121,-156,y);
      shaded[j]*=1-.68*taper;
      shaded[j+2]=(z+30)*(1-.68*taper)-30;
    }
    const edge=Math.abs(x)/(1-.003*Math.max(-y-48,0));
    const mixWeight=smooth(23,55,z)*smooth(72,53,edge)*smooth(-111,-96,y)*smooth(58,44,y);
    fade[i]=(part===0 ? mixWeight : 0)*Math.min(1,smooth(0,7,xy[2*i])*smooth(w,w-7,xy[2*i])*
      smooth(0,7,xy[2*i+1])*smooth(h,h-7,xy[2*i+1]));
    const neckLight=.97-.4*Math.exp(-((y+120)**2/500))*smooth(-50,38,z);
    const colour=part===6?paint(mix(skin,[178,90,70],.14),.93):part===0?paint(skin,neckLight):colors[part];
    col.set(colour,j);
  }
  // Skin has its original unwrapped tile. The eyeballs have two small, independent charts below it.
  for (let i=0;i<map.length;i++) {
    const a=map[i]=head.uv[i*3];
    if (a<12466) {
      uv[2*i]=head.uv[3*i+1]/65535*W;uv[2*i+1]=(1-head.uv[3*i+2]/65535)*W;
    } else if (head.parts[a]===5) {
      const side=base[a*3]<0?0:1;
      uv[2*i]=180+side*380+(base[a*3]-(side?31:-31))*5;
      uv[2*i+1]=W+100-(base[a*3+1]-3)*5;
    } else {uv[2*i]=W-8;uv[2*i+1]=H-8;}
  }
  // Bake only visible facial samples into the atlas. No photo, background, filename or EXIF in the model.
  for (let i=0;i<head.triangles.length;i+=3) {
    const a=head.triangles[i],b=head.triangles[i+1],c=head.triangles[i+2];
    const v0=map[a],v1=map[b],v2=map[c],eye=head.parts[v0]===5;
    if (v0>=12466 && !eye) continue;
    const ax=uv[2*a],ay=uv[2*a+1], bx=uv[2*b],by=uv[2*b+1],cx=uv[2*c],cy=uv[2*c+1];
    const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(W-1,Math.ceil(Math.max(ax,bx,cx)));
    const y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(H-1,Math.ceil(Math.max(ay,by,cy)));
    const area=(cx-ax)*(by-ay)-(cy-ay)*(bx-ax);
    if (Math.abs(area)<.0001 || eye && area<0) continue;
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      const k=((cx-ax)*(y-ay)-(cy-ay)*(x-ax))/area;
      const m=((x-ax)*(by-ay)-(y-ay)*(bx-ax))/area;
      const l=1-k-m;
      if(l<-.0001 || k<-.0001 || m<-.0001) continue;
      const off=4*(y*W+x);
      let t=eye?1:l*fade[v0]+k*fade[v1]+m*fade[v2];
      const u=clamp(l*local[2*v0]+k*local[2*v1]+m*local[2*v2],0,w-1.001);
      const v=clamp(l*local[2*v0+1]+k*local[2*v1+1]+m*local[2*v2+1],0,h-1.001);
      if(!eye && t>.001) {
        // Avoid background leaking onto the jawline, particularly on a narrow or slightly turned face.
        for(let side=0;side<=1;side++) {
          for(let q=0;q<8;q++) {
            const a=pts[side?16-q:q],b=pts[side?15-q:q+1];
            if(v>=a[1] && v<b[1]) {
              const edge=a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]);
              t*=smooth(2,13,(side?edge-u:u-edge)/scale);
              break;
            }
          }
        }
      }
      const j=((v|0)*w+(u|0))*4, du=u-(u|0),dv=v-(v|0);
      const lid=l*lids[v0]+k*lids[v1]+m*lids[v2];
      const mask=l*scalp[v0]+k*scalp[v1]+m*scalp[v2];
      let spec=0;
      if (mask>0) {
        const line=(x/W-.5)*Math.pow(Math.max(.04,y/W+.01),.54)*1680;
        spec=cut==='crop'?12*sin(x*78.1+y*53.4+19*cos(y+3*x))+5*sin(3*x+.6*y):4*sin(line)+3*cos(2.4*line)+3*sin(5.3*line+y*.06)+4*sin(.19*line)+3*sin(.77*line+y*.025);
      }
      for(let q=0;q<3;q++) {
        const fallback=l*col[3*v0+q]+k*col[3*v1+q]+m*col[3*v2+q];
        const color=(rgba[j+q]*(1-du)+rgba[j+q+4]*du)*(1-dv)+(rgba[j+q+4*w]*(1-du)+rgba[j+q+4*w+4]*du)*dv;
        const blended=(1-t)*fallback+t*color;
        atlas[off+q]=((1-lid)*blended+lid*skin[q]*.76)*(1-mask)+mask*(hair[q]+spec);
      }
      atlas[off+3]=255;
    }
  }
  // Bleed UV islands into their gutters before texture filtering to keep seams invisible.
  for (let pass=0;pass<4;pass++) {
    for(let j=4*(W+1);j<atlas.length-4*(W+1);j+=4) {
      if(atlas[j+3])continue;
      let d=0;
      if(atlas[j-1]===255)d=-4;
      else if(atlas[j+7]===255)d=4;
      else if(atlas[j+3-W*4]===255)d=-W*4;
      else if(atlas[j+3+W*4]===255)d=W*4;
      if(d) {
        atlas[j]=atlas[j+d];atlas[j+1]=atlas[j+1+d];atlas[j+2]=atlas[j+2+d];atlas[j+3]=254;
      }
    }
    for(let j=3;j<atlas.length;j+=4)if(atlas[j]===254)atlas[j]=255;
  }
  for(let j=0;j<atlas.length;j+=4)if(!atlas[j+3])atlas[j]=atlas[j+1]=atlas[j+2]=atlas[j+3]=255;
  ctx.putImageData(pixels,0,0);
  // Colours on the other charts and on accessories multiply a plain white texture swatch.
  for(let i=0;i<size;i++)if(i<12466 || head.parts[i]===5)col.fill(255,i*3,i*3+3);
  return {atlas,backing,points:shaded,map,uv,col,cut};
}

function geometry(fit,baked,style) {
  const base=Array.from(baked.points), colors=Array.from(baked.col), map=Array.from(baked.map),uv=Array.from(baked.uv);
  const indices=Array.from(fit.head.triangles);
  const anchor=base.length/3;
  for(const [key,delta] of Object.entries(fit.head.controls)) {
    const weight=style[key]/100;
    if(!weight)continue;
    for(let i=0;i<base.length;i++)base[i]+=weight*delta[i];
  }
  function vertex(x,y,z,colour) {
    map.push(base.length/3);base.push(x,y,z);colors.push(...colour);
    uv.push(W-8,H-8);return map.length-1;
  }
  // Parametric ring surfaces. The vertical section runs from bottom to top.
  function rings(rows,n,point) {
    const start=map.length;
    for (let i=0;i<rows;i++) for(let j=0;j<n;j++) {
      point(i,j*2*PI/n,j);
      if(i) {
        const a=start+(i-1)*n+j,b=start+(i-1)*n+(j+1)%n;
        indices.push(a,b,a+n,b,b+n,a+n);
      }
    }
  }
  const shirt=({teal:[26,91,98],rust:[174,77,42],blue:[51,94,163],ink:[40,43,52],sand:[211,188,151]})[style.coat] || [26,91,98];
  const top=[[-238,169,109],[-202,159,96],[-181,150,88],[-169,137,83],[-161,122,81],[-154,96,75],
    [-145,78,72],[-139,73,70],[-121,71,68],[-119,70,67],[-119,65,62],[-129,58,56],[-145,42,35]];
  rings(top.length,128,(i,t,j)=>{
    const [y,w,d]=top[i],rib=i>=6 && i<=10 ? .85*cos(64*t):0;
    const sh=i>9?.58:i>5?.97+rib*.1:i===5?.83:.95+.04*cos(17*t+i*.35);
    vertex((w+rib)*sin(t),y-9*Math.max(0,cos(t))**3,-30+(d+rib)*cos(t),paint(shirt,sh));
  });
  if(style.hat) {
    // Compress the fitted hair under the cap. Hair and cranium share one surface.
    for(let i=0;i<12466;i++) {
      const x=base[i*3],y=base[i*3+1],z=base[i*3+2];
      const t=smooth(-10,30,y-z*.34);
      base[3*i]=x*(1-.13*t);base[3*i+1]=y*(1-.12*t);base[3*i+2]=z*(1-.13*t);
    }
    const hat=[[-2,62,76],[-4,93,113],[4,96,115],[22,96,114],[25,96,114],[27,89,110],
      [36,90,107],[57,86,99],[77,79,90],[93,69,80],[107,57,66],[117,42,47],[124,22,27],[126,0,0]];
    rings(hat.length,192,(i,t)=>{
      const [y,w,d]=hat[i],rib=cos(80*t),fold=(i<5?1:.5)*rib;
      vertex((w+fold)*sin(t),y+40*cos(t)*Math.max(0,1-(i-1)/11),-2+(d+fold)*cos(t),
        paint([214,94,48],(i===5?.68:i<5?1:.91)+fold*.12));
    });
  }
  if(style.glasses) {
    function tube(n,centre,radius,colour) {
      const at=k=>centre(k/(n-1));
      rings(n,10,(i,t)=>{
        const a=at(i),b=at(Math.min(n-1,i+1)),c=at(Math.max(0,i-1));
        const tangent=b.map((x,k)=>x-c[k]),length=Math.hypot(...tangent);
        const [dx,dy,dz]=tangent.map(x=>x/length);
        const m=Math.hypot(dx,dy)||1, u=-dy/m,v=dx/m;
        const r=radius*cos(t),s=radius*sin(t);
        vertex(a[0]+r*u-s*v*dz,a[1]+r*v+s*u*dz,a[2]+s*m,colour);
      });
    }
    const ink=[42,40,42],bronze=[184,115,62];
    for(const side of [-1,1]) {
      tube(81,t=>[side*(34+26*cos(t*PI*2)),1+21*sin(t*PI*2),100-6*cos(t*PI*2)],1.75,ink);
      tube(22,t=>[side*(60+21*Math.sin(t*1.75)),4+t*2,94-99*t],1.7,ink);
      tube(8,t=>[side*(60+4*t),4+t,94-12*t],2,bronze);
    }
    tube(18,t=>[-9+18*t,6+3*sin(t*PI),106+sin(t*PI)*4],1.55,bronze);
  }
  const points=new Float32Array(base),count=points.length/3;
  const arrays=()=>new Float32Array(points.length);
  return {fit,baked,base:points,colors:new Float32Array(colors),map:new Uint16Array(map),uv:new Float32Array(uv),
    indices:new Uint16Array(indices),anchor,count,posed:arrays(),position:arrays(),normal:arrays(),light:arrays()};
}
function pose(g,settings) {
  const {base,posed,position,fit,anchor,count,normal,colors,indices,map,light}=g;
  posed.set(base);
  for(const [key,weight] of Object.entries(settings.weights||{})) {
    const delta=fit.head.morph[key];
    if(!weight || !delta)continue;
    for(let i=0;i<delta.length;i++)posed[i]+=delta[i]*weight;
  }
  const a=(settings.yaw||0)*rad,b=(settings.pitch||0)*rad,c=(settings.nod||0)*rad,d=(settings.tilt||0)*rad;
  const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),cc=cos(c),sc=sin(c),cd=cos(d),sd=sin(d);
  for(let i=0;i<count;i++) {
    const j=3*i;
    let x=posed[j],y=posed[j+1],z=posed[j+2];
    if(c || d) {
      const t=i<anchor?fit.head.skin[i]/255:y>-110?1:0;
      const v=cc*(y+88)-sc*(z+12);
      const nx=cd*x-sd*v,ny=sd*x+cd*v-88,nz=sc*(y+88)+cc*(z+12)-12;
      x+=t*(nx-x); y+=t*(ny-y); z+=t*(nz-z);
    }
    const rx=ca*x+sa*z,rz=-sa*x+ca*z;
    position[j]=rx;position[j+1]=cb*y-sb*rz;position[j+2]=sb*y+cb*rz;
  }
  normals(position,indices,map,normal);
  const clay=settings.mode==='clay',wire=settings.mode==='wire';
  for(let i=0;i<count;i++) {
    const j=i*3,nx=normal[j],ny=normal[j+1],nz=normal[j+2];
    const lit=Math.max(0,-.48*nx+.58*ny+.66*nz);
    const rim=Math.max(0,.88*nx+.35*ny-.32*nz)**3;
    const highlight=Math.max(0,-.27*nx+.34*ny+.901*nz)**22;
    const photo=i<anchor && (fit.head.parts[i]===0 || fit.head.parts[i]===5) && !clay;
    const diffuse=photo ? .81+.25*lit:.52+.58*lit;
    const gloss=highlight*(photo?5:15)+rim*(photo?33:57);
    if (wire) {
      light[j]=20+20*lit;light[j+1]=49+55*lit;light[j+2]=64+60*lit;
    } else {
      light[j]=(clay?224:colors[j])*diffuse+gloss;
      light[j+1]=(clay?210:colors[j+1])*diffuse+gloss;
      light[j+2]=(clay?194:colors[j+2])*diffuse+gloss;
    }
  }
  return g;
}
const scenes={
  breeze:[[185,216,213],[235,240,226]],
  apricot:[[243,192,150],[255,236,204]],
  night:[[31,45,68],[75,105,117]],
  white:[[255,255,255],[255,255,255]],
};
function renderer(canvas) {
  const ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height, image=ctx.createImageData(w,h),rgb=image.data,z=new Float32Array(w*h);
  const bg=new Uint8ClampedArray(rgb.length);
  let scene='';
  function background(name) {
    if(name===scene)return;
    scene=name;
    if(name==='clear'){bg.fill(0);return;}
    const [a,b]=scenes[name]||scenes.breeze;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const u=x/w-.42,v=y/h-.57,r=clamp(1-Math.hypot(u,v)*1.25);
      const j=4*(w*y+x);
      for(let k=0;k<3;k++) bg[j+k]=a[k]+(b[k]-a[k])*r;
      bg[j+3]=255;
    }
  }
  return (g,settings)=>{
    background(settings.scene||'breeze');
    rgb.set(bg); z.fill(-1e6);
    const {position:p,indices:idx,light:col,map,uv,baked}=pose(g,settings);
    const tex=baked.atlas,wire=settings.mode==='wire',textured=!wire && settings.mode!=='clay';
    const size=Math.min(w,h)/335*(settings.zoom||1);
    for(let i=0;i<p.length;i+=3) {
      p[i]=w*.5+p[i]*size;
      p[i+1]=h*.5-(p[i+1]+36)*size;
    }
    for(let i=0;i<idx.length;i+=3) {
      const v0=idx[i],v1=idx[i+1],v2=idx[i+2],a=map[v0]*3,b=map[v1]*3,c=map[v2]*3;
      const ax=p[a],ay=p[a+1],bx=p[b],by=p[b+1],cx=p[c],cy=p[c+1];
      const area=(cx-ax)*(by-ay)-(cy-ay)*(bx-ax);
      if (area<.001) continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
      const e0=wire?.52*Math.hypot(cx-bx,cy-by)/area:0;
      const e1=wire?.52*Math.hypot(cx-ax,cy-ay)/area:0;
      const e2=wire?.52*Math.hypot(bx-ax,by-ay)/area:0;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++) {
        const k=((cx-ax)*(y-ay)-(cy-ay)*(x-ax))/area;
        const m=((x-ax)*(by-ay)-(y-ay)*(bx-ax))/area, l=1-k-m;
        if(k<-.00001 || m<-.00001 || l<-.00001) continue;
        const q=w*y+x, off=4*q,depth=l*p[a+2]+k*p[b+2]+m*p[c+2];
        if(depth<=z[q])continue;
        z[q]=depth;rgb[off+3]=255;
        if(wire && (l<e0 || k<e1 || m<e2)) {
          rgb[off]=136;rgb[off+1]=222;rgb[off+2]=216;
          continue;
        }
        let ti=0;
        if(textured) {
          const u=l*uv[v0*2]+k*uv[v1*2]+m*uv[v2*2];
          const v=l*uv[v0*2+1]+k*uv[v1*2+1]+m*uv[v2*2+1];
          ti=4*(W*Math.round(v)+Math.round(u));
        }
        for(let j=0;j<3;j++) {
          const value=l*col[a+j]+k*col[b+j]+m*col[c+j];
          rgb[off+j]=textured?value*tex[ti+j]/255:value;
        }
      }
    }
    ctx.putImageData(image,0,0);
  };
}
window.AvatarRender={texture,geometry,pose,renderer,normals,canvas};
})();
