/* The 3D arcade runs entirely from this folder. Coordinates are Y up, forward is -Z.
   Every mesh is local geometry. Static scenery is uploaded once, moving parts are instanced. */
(() => {
'use strict';
const pi=Math.PI, tau=pi*2, sin=Math.sin, cos=Math.cos, {hypot}=Math;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const d=hypot(...a)||1;return [a[0]/d,a[1]/d,a[2]/d];};
const limit=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const ramp=x=>limit(x,0,1);
const mix=(a,b,t)=>a+(b-a)*t;
const turn=(a,b,k)=>a+Math.atan2(sin(b-a),cos(b-a))*k;
const palette=new Map();
function rgb(c) {
  if(typeof c!=='string')return c;
  if(palette.has(c))return palette.get(c);
  const n=parseInt(c[0]==='#'?c.slice(1):c,16);
  const col=[(n>>16)/255,(n>>8&255)/255,(n&255)/255];
  palette.set(c,col);return col;
}
function tone(c,k) {const t=rgb(c);return [t[0]*k,t[1]*k,t[2]*k];}
function tint(a,b,k){a=rgb(a);b=rgb(b);return a.map((v,i)=>mix(v,b[i],k));}
const transforms=()=>[1,0,0,0,1,0,0,0,1,0,0,0];
function pose(x,y,z,yaw,pitch,roll,w,h,d) {
  const v=sin(yaw), u=cos(yaw), a=sin(pitch),b=cos(pitch), c=sin(roll),e=cos(roll);
  return [(u*e+v*a*c)*w,b*c*w,(u*a*c-v*e)*w,(v*a*e-u*c)*h,b*e*h,(v*c+u*a*e)*h,v*b*d,-a*d,u*b*d,x,y,z];
}
function compose(m,k){
  const r=[];
  for(let i=0;i<12;i+=3){
    const a=k[i],b=k[i+1],c=k[i+2];
    r.push(a*m[0]+b*m[3]+c*m[6],a*m[1]+b*m[4]+c*m[7],a*m[2]+b*m[5]+c*m[8]);
  }
  r[9]+=m[9]; r[10]+=m[10]; r[11]+=m[11]; return r;
}

// Face normals for cut stone, interpolated normals for enamel and rounded bodies.
function geometry(kind) {
  const v=[];
  const vertex=(p,n)=>v.push(...p,...n);
  function tri(a,b,c,n){
    const unit=n||norm(cross(minus(b,a),minus(c,a)));
    vertex(a,unit);vertex(b,unit);vertex(c,unit);
  }
  function face(a,b,c,d,n){tri(a,b,c,n);tri(c,d,a,n);}
  if(kind==='box'||kind==='bevel'||kind==='slab'){
    const t=kind==='bevel'?.09:kind==='slab'?.032:0;
    const slices=t?[-.5,-.5+t,.5-t,.5]:[-.5,.5];
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
      function point(i,j){
        const p=[];p[axis]=.5*sign;p[(axis+1)%3]=slices[i];p[(axis+2)%3]=slices[j];
        const q=p.map(x=>limit(x,t-.5,.5-t)),n=norm(minus(p,q));
        return q.map((x,k)=>x+n[k]*t);
      }
      for(let i=0;i<slices.length-1;i++)for(let j=0;j<slices.length-1;j++){
        const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
        if(sign>0)face(a,b,c,d);else face(d,c,b,a);
      }
    }
  } else if(kind==='stone'||kind==='bush'||kind==='ball'||kind==='pebble'){
    const k=(1+Math.sqrt(5))/2;
    const pts=[[-1,k,0],[1,k,0],[-1,-k,0],[1,-k,0],[0,-1,k],[0,1,k],[0,-1,-k],[0,1,-k],[k,0,-1],[k,0,1],[-k,0,-1],[-k,0,1]].map(norm);
    const mid=(a,b)=>norm([a[0]+b[0],a[1]+b[1],a[2]+b[2]]);
    function divide(a,b,c,n){
      if(n){
        const ab=mid(a,b),bc=mid(b,c),ac=mid(a,c);
        divide(a,ab,ac,n-1);divide(ab,b,bc,n-1);divide(ac,bc,c,n-1);divide(ab,bc,ac,n-1);
      }else if(kind==='ball'||kind==='pebble'){
        vertex(a,a);vertex(b,b);vertex(c,c);
      }else tri(a,b,c);
    }
    for(const f of [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
                    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]])
      divide(...f.map(j=>pts[j]),kind==='ball'?2:kind==='stone'?0:1);
  } else if(kind==='quad'){
    face([-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]);
  } else if(kind==='ring'||kind==='halo'||kind==='loop'){
    const w=kind==='ring'?.066:kind==='halo'?.018:.15;
    const at=(i,j)=>{
      const a=i*tau/48,t=j*tau/8,r=1+w*cos(t);
      return [r*cos(a),r*sin(a),w*sin(t)];
    };
    for(let i=0;i<48;i++)for(let j=0;j<8;j++)face(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1));
  } else {
    const count={spruce:7,pole:7,cone:12,column:10,post:20,drum:16,spire:4,gem:6,wheel:28}[kind];
    if(!count)throw Error('Unknown primitive '+kind);
    const k={spruce:0,cone:0,column:.71,drum:.85,spire:0,gem:.45}[kind]??1;
    const pt=(i,s,h)=>[s*cos(tau*i/count),h,s*sin(tau*i/count)];
    for(let i=0;i<count;i++){
      const a=pt(i,1,-.5),b=pt(i+1,1,-.5),c=pt(i+1,k,.5),d=pt(i,k,.5);
      tri([0,-.5,0],a,b);tri(a,d,b);
      if(k){tri([0,.5,0],c,d);tri(b,d,c);}
    }
  }
  return new Float32Array(v);
}

const vertexShader=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 a;
layout(location=3) in vec3 b;
layout(location=4) in vec3 c;
layout(location=5) in vec3 offset;
layout(location=6) in vec4 paint;
uniform vec3 eye, rightV, upV, forwardV, center, lightR, lightU, sun;
uniform float focal, radius, clockTime, swell;
uniform highp int pass;
out vec3 pos, n, local, shadeAt;
out vec4 albedo;
out float dist;
void main() {
  pos=offset+mat3(a,b,c)*position;
  local=position;
  albedo=paint;
  if(paint.w==3.) {
    float f=sin(clockTime*1.6+pos.x*.75+pos.z*.6);
    pos.x+=.075*f*(.52+position.y);
    pos.z+=.025*cos(clockTime*2.3+pos.x*2.);
  }
  if(paint.w==2. && swell>0.) {
    vec2 q=pos.xz;
    pos.y+=swell*(sin(q.x*.43+q.y*.32+clockTime*2.)*.12+
                  cos(q.y*.74-q.x*.11+clockTime*1.68)*.08+sin(q.y*1.4+clockTime*3.2)*.04);
  }
  if(paint.w==11.) {
    float t=clockTime*4.4+pos.y*2.+pos.x*.82;
    pos.z+=.036*sin(t)+.021*cos(t*1.85);
  }
  n=normalize(mat3(a/max(dot(a,a),1.e-9),b/max(dot(b,b),1.e-9),c/max(dot(c,c),1.e-9))*normal);
  vec3 q=pos-center;
  shadeAt=vec3(dot(q,lightR),dot(q,lightU),-.38*dot(q,sun))/radius;
  vec3 delta=pos-eye;
  dist=dot(forwardV,delta);
  gl_Position=pass==1?vec4(shadeAt,1.):vec4(dot(rightV,delta)*focal*.5625,dot(upV,delta)*focal,dist*1.00038-.20,dist);
}`;
const skyVertex=`#version 300 es
out vec3 ray;
uniform vec3 rightV,upV,forwardV;
uniform float focal;
void main(){
  vec2 xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(xy,1.,1.);
  ray=forwardV+(xy.x*1.777778*rightV+xy.y*upV)/focal;
}`;
const header=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform vec3 eye,sun,sky,horizon,lightTint,shadowTint;
uniform vec4 weather;
uniform float clockTime,range,waterline,underwater;
uniform highp sampler2D noiseMap;
out vec4 outColor;
float noise(vec2 p){return texture(noiseMap,p/128.).r;}
float cloud(vec2 q){
  return noise(q)*.53+noise(q*2.17)*.27+noise(q*4.35)*.14+noise(q*9.)*.06;
}
vec3 haze(vec3 r) {
  if(underwater>.5){
    float depth=smoothstep(-.59,.81,r.y);
    return mix(horizon,sky,depth*depth)+vec3(.03,.12,.13)*pow(max(0.,dot(sun,r)),8.);
  }
  float strength=clamp(dot(r,sun),0.,1.);
  return mix(horizon,sky,smoothstep(-.085,.62,r.y)) + lightTint*weather.x*pow(strength,9.)*.42;
}
// Parallel shafts of light drift with the surface and fade in the deeper water.
vec3 shafts(vec3 r){
  vec2 uv=(r.xz-sun.xz*r.y)*vec2(14.,6.)+eye.xz*.25;
  float l=cloud(uv+clockTime*.19);
  return vec3(.17,.72,.8)*pow(l,3.)*smoothstep(-.45,.78,r.y);
}
`;
const skyFragment=header+`
in vec3 ray;
uniform float painted;
vec3 starField(vec3 r,vec3 base){
  // Lay short, tangent strokes around two rotating eddies on the sky dome.
  vec2 p=vec2(atan(r.x,-r.z),asin(clamp(r.y,-1.,1.)));
  vec2 q=p;
  for(int i=0;i<3;i++){
    vec2 hub=i==0?vec2(.24,.25):i==1?vec2(-.53,.36):vec2(.96,.16);
    vec2 d=q-hub;
    float spin=(i==0?1.:-1.)*4.2*exp(-dot(d,d)*12.);
    q=hub+mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*d;
  }
  q.y+=.049*sin(q.x*7.+clockTime*.04);
  float bands=.5+.5*sin(q.y*81.+sin(q.x*5.+q.y*2.));
  float fibre=noise(q*vec2(44.,267.)+vec2(clockTime*.13,0.));
  vec3 col=mix(vec3(.04,.088,.244),vec3(.18,.55,.79),.32*bands+.44*fibre+.19*sin(q.y*26.));
  col+=vec3(.26,.46,.49)*smoothstep(.65,.94,bands*.44+fibre*.54);
  for(int i=0;i<13;i++){
    float k=float(i);
    vec2 d=p-vec2(-1.73+k*.284,.15+.32*fract(sin(k*3.36)*84.82));
    float t=length(d);
    float b=i==8?.067:.008+.009*fract(1.94*k);
    float ring=.56+.44*sin(t*406.+atan(d.y,d.x)*2.+fibre*2.);
    col+=vec3(1.,.74,.16)*(1.-smoothstep(b*.78,b,t)+(.29+.4*ring)*exp(-t/(b*1.58)));
  }
  return mix(base,col,smoothstep(-.12,.066,p.y));
}
void main() {
  vec3 r=normalize(ray);
  vec3 color=haze(r);
  if(underwater>.5){
    vec2 uv=eye.xz+r.xz*max(2.,19.-eye.y)/max(.02,r.y);
    float b=cloud(uv*.27+clockTime*.27);
    outColor=vec4(color+shafts(r)+smoothstep(.36,1.,r.y)*b*b*vec3(.41,.65,.76),1.);
    return;
  }
  float s=max(0.,dot(r,sun));
  color+=lightTint*weather.x*(.5*pow(s,94.)+.86*smoothstep(.9984,.99868,s));
  if(weather.z>0.&&r.y>0.){
    vec2 uv=(r.xz/(r.y+.62))*520.;
    float t=texture(noiseMap,(floor(uv)+.5)/128.).r;
    color+=weather.z*smoothstep(.992,.999,t)*(1.-smoothstep(.02,.42,length(fract(uv)-.5)))*smoothstep(.0,.22,r.y);
    float aurora=sin(r.x*5.+r.z*5.+clockTime*.055);
    color+=weather.z*vec3(.024,.14,.19)*smoothstep(.7,1.,aurora)*smoothstep(.0,.4,r.y);
    if(weather.z>1.){
      float a=atan(r.x,-r.z),b=a+.09*sin(clockTime*.18);
      for(int j=0;j<3;j++){
        float k=float(j);
        float d=r.y-.145-.106*k-.089*sin(5.*b+k)-.046*cos(b*12.-2.*k+clockTime*.13);
        float rays=.51+.32*noise(vec2(120.*b,13.*k))+.17*noise(vec2(428.*b,k));
        color+=mix(vec3(.08,.76,.55),vec3(.44,.12,.76),k*.41+smoothstep(0.,.32,d)*.17)
             *rays*exp(-max(0.,d)*8.)*smoothstep(-.024,.013,d)*smoothstep(0.,.13,r.y);
      }
    }
  }
  if(r.y>0.&&weather.y>0.){
    vec2 uv=r.xz/(r.y+.08)*2.7+clockTime*.024;
    float f=cloud(uv);
    float cover=smoothstep(.49,.71,f)*weather.y*smoothstep(0.,.2,r.y);
    color=mix(color,mix(horizon,lightTint*1.14,smoothstep(.48,.78,f)),cover);
  }
  if(painted>.5)color=starField(r,color);
  outColor=vec4(color,1.);
}`;
const frag=header+`
in vec3 pos,n,local,shadeAt;
in vec4 albedo;
in float dist;
uniform highp int pass;
uniform sampler2DShadow shadowMap;
uniform highp sampler2D mirror;
uniform vec2 invSize;
uniform float shadowPx;
uniform vec3 center;
uniform float cutaway, swell;
uniform vec4 lamps[4];
uniform vec3 bulbs[4];
uniform int numLights;
float shadow(float direct) {
  if(direct<.01 || pass==2) return 1.;
  float border=max(max(abs(shadeAt.x),abs(shadeAt.y)),abs(shadeAt.z));
  if(border>.995) return 1.;
  vec3 p=shadeAt*.5+.5;
  p.z-=(.34+.87*(1.-direct))*shadowPx;
  vec3 e=vec3(.56*shadowPx,0.,0.);
  float d=(texture(shadowMap,p+e.xyy+e.yxy)+texture(shadowMap,p+e.xyy-e.yxy)+
           texture(shadowMap,p-e.xyy+e.yxy)+texture(shadowMap,p-e.xyy-e.yxy))*.25;
  return mix(d,1.,smoothstep(.8,.995,border));
}
void main(){
  if(pass==2&&pos.y<waterline-.02)discard;
  if(pass==0&&cutaway>0.){
    vec3 toCamera=eye-center;
    float t=dot(pos-center,toCamera)/dot(toCamera,toCamera);
    if(underwater>.5 && t>.27){
      // Never let a nearby rock or kelp forest eclipse the chase camera.
      float d=length(pos-center-t*toCamera);
      if(t>.66 || d<cutaway*(1.68+.24*noise(floor(gl_FragCoord.xy)+.5)))discard;
    }else if(underwater<.5 && t>.19&&pos.y>center.y-.2){
      float d=length(pos-center-t*toCamera)/cutaway/max(.34,1.-t);
      if(d<1.07&&d<.97+noise(floor(gl_FragCoord.xy)+.5)*.10)discard;
    }
  }
  vec3 v=normalize(eye-pos);
  if(albedo.w==10.){
    float f=clamp(1.-length(local.xy),0.,1.);
    outColor=vec4(albedo.rgb*(f*f*.86+.14*smoothstep(.85,1.,f))*min(1.,dist*.75),1.);
    return;
  }
  vec3 N=normalize(n), base=albedo.rgb;
  float direct=max(0.,dot(N,sun)), s=shadow(direct);
  vec3 ambient=shadowTint*(.87+.13*N.y);
  vec3 fill=ambient+lightTint*(.5*direct*s+.09*max(0.,N.y));
  float edge=1.-max(0.,dot(N,v));
  vec3 h=normalize(sun+v);
  float spec=pow(max(0.,dot(N,h)),34.)*s;
  if(albedo.w==5.){
    vec3 a=abs(N);
    vec2 uv=(a.y>.6?pos.xz:a.z>.6?pos.xy:pos.zy)*2.2;
    vec2 b=abs(fract(uv)-.5);
    float grout=smoothstep(.43,.49,max(b.x,b.y));
    base=mix(base*(.88+.21*noise(floor(uv)+.5)),vec3(.94,.93,.84),grout*.38);
    spec*=2.5;
  } else if(albedo.w==6.){
    base*=.77+.23*noise(pos.xz*.56)+.1*noise(pos.xz*3.8);
  } else if(albedo.w==7.||albedo.w==8.){
    vec2 uv=pos.xz+pos.y*vec2(.18,1.);
    if(albedo.w==8.)uv*=vec2(.6,7.);
    base*=.88+.2*noise(uv*4.);
  } else if(albedo.w==3.){
    base*=1.+local.y*.18;
  } else if(albedo.w==11.){
    N=faceforward(N,-v,N);
    base*=.96+.04*noise(pos.xy*52.);
    fill=shadowTint*.92+lightTint*(.32+.17*abs(dot(N,sun)));
  } else if(albedo.w==12.){
    // Fibrous wallpaper and wide seams between the rolls.
    vec2 uv=vec2(abs(N.x)>.6?pos.z:pos.x,pos.y);
    vec2 woven=fract(uv*vec2(6.,3.))-.5;
    base*=.91+noise(uv*vec2(44.,3.))*.12
         +.08*smoothstep(.27,.42,abs(woven.x)+abs(woven.y))
         -.14*smoothstep(.485,.5,abs(fract(uv.x*.67)-.5));
  } else if(albedo.w==13.){
    // Ceramic roof shingles in staggered courses.
    vec2 uv=vec2(abs(N.x)>abs(N.z)?pos.z:pos.x,pos.y)*vec2(4.,6.);
    uv.x+=.5*floor(uv.y);
    base*=(.77+.18*noise(floor(uv)+.5)+.14*fract(uv.y))*(1.-.16*smoothstep(.36,.5,abs(fract(uv.x)-.5)));
  }
  vec3 col=base*fill+lightTint*(spec*.1+.072*edge*edge*weather.x);
  if(albedo.w==1.)col=base;
  if(albedo.w==4.)col+=lightTint*(spec*.52+.17*edge*edge)+horizon*.075;
  if(albedo.w==14.){
    // Curved, polished glass with a soft studio strip reflected on the surface.
    vec3 r=reflect(-v,N);
    float fresnel=pow(edge,2.4);
    col=mix(base*(.6+.37*direct),haze(r),.13+.68*fresnel)
       +vec3(.55,.7,.94)*pow(abs(r.y),17.)*.43+lightTint*(spec*.9+.36*fresnel)
       +base*pow(max(0.,dot(-N,sun)),4.)*.64;
  }
  if(albedo.w==9.)col=base*(.86+.14*sin(clockTime*2.+pos.x));
  if(albedo.w==2.5){
    col=mix(horizon*.75,vec3(1.,.99,.935),smoothstep(-.75,.85,N.y*.6+dot(N,sun)*.38+local.y*.4));
  }
  if(albedo.w==2.){
    vec2 q=pos.xz, t=clockTime*vec2(.45,-.32);
    vec2 u=vec2(noise(q*vec2(.8,1.8)+t),noise(q*vec2(1.3,2.2)-t.yx));
    vec2 slope=(u-.5)*.24+vec2(.02*cos(2.*q.x+t.x),.05*sin(q.y*1.2+t.y*4.));
    slope+=swell*vec2(.07*cos(q.x*.43+q.y*.32+clockTime*2.),-.095*sin(q.y*.74-q.x*.11+clockTime*1.68));
    vec3 w=normalize(vec3(slope.x,1.,slope.y));
    float fr=pow(1.-clamp(dot(w,v),0.,1.),3.);
    vec3 refl=haze(reflect(-v,w));
    if(weather.w>.5) refl=texture(mirror,gl_FragCoord.xy*invSize+slope*.12).rgb;
    float caustic=1.-smoothstep(.01,.061,abs(noise(q*1.45+t*.38)-noise(q*1.62-t*.27)));
    float glint=pow(max(0.,dot(w,h)),350.)+smoothstep(.978,.999,noise(q*vec2(1.1,5.)+t));
    col=mix(base*(.77+.24*u.x+caustic*.13)*(.72+s*.33),refl,.24+.64*fr);
    col+=s*lightTint*glint*.9;
    if(swell>0.){
      float foam=smoothstep(.14,.25,(pos.y-waterline)/swell+u.x*.12-.07);
      col=mix(col,vec3(.8,1.,.98),foam*(.54+.4*noise(q*5.)));
    }
  }
  for(int i=0;i<4;i++){
    if(i>=numLights) break;
    vec3 dir=lamps[i].xyz-pos;
    float weight=max(0.,1.-length(dir)/lamps[i].w);
    float l=max(0.,dot(N,normalize(dir)));
    col+=bulbs[i]*weight*weight*(base*(.18+l*1.26)+.22*pow(max(0.,dot(N,normalize(normalize(dir)+v))),24.));
  }
  float fade=smoothstep(.09,1.15,dist/range);
  if(underwater>.5 && albedo.w!=1.){
    vec2 uv=pos.xz+sun.xz*pos.y;
    float k=noise(uv*.89+clockTime*.24)-noise(uv*1.06-clockTime*.18);
    col+=vec3(.26,.68,.8)*.34*(1.-smoothstep(.01,.075,abs(k)))*direct*s;
  }
  col=mix(col,haze(-v),fade*.985);
  if(underwater>.5)col+=shafts(-v)*min(1.,dist*.041);
  outColor=vec4(col,1.);
}`;
const depthFragment=`#version 300 es
precision highp float;
void main(){}`;

// A short, paired depth filter. Opposing depth slopes on a flat plane cancel.
// Reject large discontinuities so a foreground object cannot darken the sky.
const gradeFragment=`#version 300 es
precision highp float;
uniform highp sampler2D imageMap,depthMap;
uniform vec2 texel;
uniform vec4 grade;
out vec4 outColor;
float depthAt(vec2 uv){return .1/(1.00019-texture(depthMap,uv).x);}
float vicinity(vec2 uv,vec2 axis,float z){
  vec2 ab=(z-vec2(depthAt(uv-axis),depthAt(uv+axis)))/z;
  vec2 t=clamp(ab*26.,-.95,.95)*(1.-smoothstep(.045,.18,abs(ab)));
  return max(0.,t.x+t.y-.025);
}
void main(){
  vec2 uv=gl_FragCoord.xy*texel;
  float z=depthAt(uv);
  vec3 col=texture(imageMap,uv).rgb;
  if(z<200.){
    vec2 r=texel*clamp(.009/texel.y,3.,11.);
    float ao=vicinity(uv,vec2(r.x,0.),z)+vicinity(uv,vec2(0.,r.y),z)
            +vicinity(uv,r*.61,z)+vicinity(uv,r*vec2(-1.,1.)*.9,z)
            +vicinity(uv,r*vec2(1.8,.5),z)+vicinity(uv,r*vec2(-.57,1.73),z);
    col*=1.-grade.x*min(1.,ao*.18);
  }
  vec3 bloom=vec3(0.);
  for(int i=0;i<8;i++){
    float a=float(i)*2.4;
    vec2 off=vec2(cos(a),sin(a))*(1.4+float(i)*1.97);
    vec3 c=texture(imageMap,uv+texel*off).rgb;
    bloom+=max(c-.74,0.);
  }
  col+=bloom*grade.y*.125;
  vec2 edge=uv-.5;
  col=mix(vec3(dot(col,vec3(.26,.63,.11))),col,grade.z);
  col=(col-.43)*1.037+.43;
  col*=1.-grade.w*smoothstep(.08,.53,dot(edge,edge));
  outColor=vec4(col,1.);
}`;

function gpu(canvas) {
  const g=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:false,powerPreference:'default'});
  if(!g||g.isContextLost())throw Error('WebGL 2 is unavailable');
  function program(vs,fs){
    const id=g.createProgram(),locations=new Map();
    for(const [kind,text] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
      const s=g.createShader(kind);g.shaderSource(s,text);g.compileShader(s);
      if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
      g.attachShader(id,s);g.deleteShader(s);
    }
    g.linkProgram(id);
    if(!g.getProgramParameter(id,g.LINK_STATUS))throw Error(g.getProgramInfoLog(id));
    const loc=name=>{
      if(!locations.has(name)) locations.set(name,g.getUniformLocation(id,name));
      return locations.get(name);
    };
    return {
      bind(){g.useProgram(id);},
      int:(name,num)=>g.uniform1i(loc(name),num),
      float:(name,num)=>g.uniform1f(loc(name),num),
      v2:(name,x,y)=>g.uniform2f(loc(name),x,y),
      v3:(name,t)=>g.uniform3fv(loc(name),t),v4:(name,t)=>g.uniform4fv(loc(name),t)
    };
  }
  const programs=[program(vertexShader,frag),program(vertexShader,depthFragment),program(skyVertex,skyFragment)];
  function texture(width,height,fmt,kind,precision,data,repeat=false) {
    const tex=g.createTexture(),target=g.TEXTURE_2D;
    g.bindTexture(target,tex);
    g.texImage2D(target,0,fmt,width,height,0,kind,precision,data);
    g.texParameteri(target,g.TEXTURE_MIN_FILTER,g.LINEAR);
    g.texParameteri(target,g.TEXTURE_MAG_FILTER,g.LINEAR);
    for(const param of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])
      g.texParameteri(target,param,repeat?g.REPEAT:g.CLAMP_TO_EDGE);
    return tex;
  }
  const noise=new Uint8Array(128*128);
  let seed=378;
  for(let i=0;i<noise.length;i++) {seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed>>>24;}
  g.activeTexture(g.TEXTURE0);
  texture(128,128,g.R8,g.RED,g.UNSIGNED_BYTE,noise,true);
  const small=matchMedia('(max-width: 960px)').matches, size=small?1024:2048;
  function target(){
    const fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fb);return fb;
  }
  const check=()=>{if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Unsupported WebGL framebuffer');};
  const shadow=target();
  g.activeTexture(g.TEXTURE1);
  const depth=texture(size,size,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,null);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,depth,0);
  g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);check();
  const reflection=target(),rw=small?448:672,rh=rw*9/16;
  g.activeTexture(g.TEXTURE2);
  const mirror=texture(rw,rh,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,null);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,mirror,0);
  const z=g.createRenderbuffer();
  g.bindRenderbuffer(g.RENDERBUFFER,z);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,rw,rh);
  g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,z);
  check();
  // Allocate only for scenes which request colour grading. Reuse across rounds.
  let post=null, grade;
  function picture(w,h){
    if(post&&post.w===w&&post.h===h)return post;
    if(!grade)grade=program(skyVertex,gradeFragment);
    if(post){
      for(const fb of [post.fb,post.resolved])if(fb)g.deleteFramebuffer(fb);
      for(const rb of post.ms)g.deleteRenderbuffer(rb);
      for(const tex of post.images)g.deleteTexture(tex);
    }
    const ms=[],images=[],resolved=target();
    g.activeTexture(g.TEXTURE3);
    const color=texture(w,h,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,null);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,color,0);
    g.activeTexture(g.TEXTURE4);
    const zmap=texture(w,h,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,null);
    for(const mode of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,mode,g.NEAREST);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,zmap,0);
    images.push(color,zmap);check();
    const aa=Array.from(g.getInternalformatParameter(g.RENDERBUFFER,g.RGBA8,g.SAMPLES));
    const samples=Array.from(g.getInternalformatParameter(g.RENDERBUFFER,g.DEPTH_COMPONENT24,g.SAMPLES))
      .find(n=>n<=4&&aa.includes(n));
    const fb=samples?target():null;
    if(samples){
      for(const [format,attachment] of [[g.RGBA8,g.COLOR_ATTACHMENT0],[g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT]]){
        const rb=g.createRenderbuffer();ms.push(rb);
        g.bindRenderbuffer(g.RENDERBUFFER,rb);
        g.renderbufferStorageMultisample(g.RENDERBUFFER,samples,format,w,h);
        g.framebufferRenderbuffer(g.FRAMEBUFFER,attachment,g.RENDERBUFFER,rb);
      }
      check();
    }
    post={w,h,ms,images,resolved,fb,finish(style){
      if(fb){
        g.bindFramebuffer(g.READ_FRAMEBUFFER,fb);
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER,resolved);
        g.blitFramebuffer(0,0,w,h,0,0,w,h,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST);
      }
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      grade.bind();
      grade.int('imageMap',3);grade.int('depthMap',4);
      grade.v2('texel',1/w,1/h);grade.v4('grade',style);
      g.disable(g.DEPTH_TEST);g.drawArrays(g.TRIANGLES,0,3);g.enable(g.DEPTH_TEST);
    }};
    return post;
  }
  g.bindFramebuffer(g.FRAMEBUFFER,null);
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);
  const primitives=new Map();
  function makeBuffer(data,usage=g.STATIC_DRAW){
    const buf=g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER,buf);
    g.bufferData(g.ARRAY_BUFFER,data,usage);return buf;
  }
  const blocks=new Set();
  function block(type,data,dynamic) {
    const custom=type instanceof Float32Array;
    if(!custom&&!primitives.has(type)) {
      const vertices=geometry(type);
      primitives.set(type,[makeBuffer(vertices),vertices.length/6]);
    }
    const [mesh,count]=custom?[makeBuffer(type),type.length/6]:primitives.get(type),vao=g.createVertexArray();
    g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,mesh);
    function attr(i,n,stride,start,divisor) {
      g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,g.FLOAT,false,stride*4,start*4);
      if(divisor)g.vertexAttribDivisor(i,1);
    }
    attr(0,3,6,0,false);attr(1,3,6,3,false);
    const buf=makeBuffer(data,dynamic?g.DYNAMIC_DRAW:g.STATIC_DRAW);
    for(let j=0;j<5;j++)attr(2+j,j===4?4:3,16,j*3,true);
    g.bindVertexArray(null);
    const obj={vao,buf,count,instances:data.length/16,size:data.length,own:custom?mesh:null};
    blocks.add(obj);return obj;
  }
  return {g,programs,canvas,shadow,reflection,rw,rh,size,block,picture,
    clear(){
      for(const b of blocks){g.deleteVertexArray(b.vao);g.deleteBuffer(b.buf);if(b.own)g.deleteBuffer(b.own);}
      blocks.clear();
    },
    upload(b,data){
      g.bindBuffer(g.ARRAY_BUFFER,b.buf);
      if(data.length>b.size){g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW);b.size=data.length;}
      else g.bufferSubData(g.ARRAY_BUFFER,0,data);
      b.instances=data.length/16;
    }
  };
}

let device;
function scene(p,settings={}) {
  const canvas=document.getElementById('world');
  if(!device||device.canvas!==canvas||device.stale){
    device=gpu(canvas);
    const current=device;
    canvas.addEventListener('webglcontextlost',()=>{current.stale=true;},{once:true});
  }
  const {g,programs,shadow,reflection,rw,rh,size}=device;
  device.clear();
  const options={sky:'53b9eb',horizon:'ffecce',light:'ffe3ba',shade:'9094a7',sun:[-.5,.78,-.38],
    glow:.62,clouds:.82,stars:0,range:160,radius:32,water:-99,reflect:false,...settings};
  const groups=[],moving=new Map(),ID=transforms(),shapes=new Map(),lights=[];
  let batches=moving,transform=ID,camera,light,center,focal,frameTime,draws=0;
  let quality=1,slow=0,good=0,last=0,frame=0,screenWidth=0;
  const visible=[];
  function record(name,a,c,mat) {
    const kind=mat===10?2:mat===2?1:0,tag=name+':'+kind;
    let batch=batches.get(tag);
    if(!batch) {
      batch={name:shapes.get(name)||name,kind,data:new Float32Array(16*32),i:0,block:null};batches.set(tag,batch);
    }
    if(batch.i+16>batch.data.length) {
      const bigger=new Float32Array(batch.data.length*2);
      bigger.set(batch.data);batch.data=bigger;
    }
    const col=rgb(c),v=batch.data,idx=batch.i;
    v.set(a,idx);
    v[idx+12]=col[0];v[idx+13]=col[1];v[idx+14]=col[2];v[idx+15]=mat;batch.i+=16;
  }
  function mesh(name,x,y,z,w,h,d,c,yaw=0,pitch=0,roll=0,mat=0) {
    if(w===0||h===0||d===0)return;
    const a=yaw||pitch||roll?pose(x,y,z,yaw,pitch,roll,w,h,d):[w,0,0,0,h,0,0,0,d,x,y,z];
    record(name,transform===ID?a:compose(transform,a),c,mat);
  }
  function at(x,y,z,yaw,pitch,roll,fn,scale=1){
    const prev=transform,m=pose(x,y,z,yaw,pitch,roll,scale,scale,scale);
    transform=prev===ID?m:compose(prev,m);
    fn();transform=prev;
  }
  function location(x,y,z){
    const a=transform;
    return [a[0]*x+a[3]*y+a[6]*z+a[9],a[1]*x+a[4]*y+a[7]*z+a[10],a[2]*x+a[5]*y+a[8]*z+a[11]];
  }
  function bar(a,b,r,c,m=0,shape='pole'){
    const [x,y,z]=minus(b,a),len=hypot(x,y,z);
    if(len<.0001)return;
    mesh(shape,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,len,r,c,Math.atan2(x,z),Math.acos(limit(y/len,-1,1)),0,m);
  }
  function fixed(fn,bounds=null){
    batches=new Map();fn();
    const compiled=[];
    for(const b of batches.values())compiled.push({kind:b.kind,block:device.block(b.name,b.data.subarray(0,b.i),false)});
    groups.push({compiled,bounds});batches=moving;
  }
  // A grid can curve in all three coordinates. Reuse the same height function for feet and wheels.
  function grid(cols,rows,vertex){
    const data=new Float32Array(cols*rows*36);
    let cursor=0;
    function face(a,b,c){
      const n=norm(cross(minus(b,a),minus(c,a)));
      for(const v of [a,b,c]){
        data.set(v,cursor);data.set(n,cursor+3);cursor+=6;
      }
    }
    const section=j=>Array.from({length:cols+1},(_,i)=>vertex(i/cols,j/rows));
    let row=section(0);
    for(let j=1;j<=rows;j++){
      const next=section(j);
      for(let i=0;i<cols;i++){
        face(row[i],next[i],row[i+1]);face(next[i],next[i+1],row[i+1]);
      }
      row=next;
    }
    return data;
  }
  function shape(name,cols,rows,vertex){shapes.set(name,grid(cols,rows,vertex));}
  function patch(cols,rows,vertex,color,mat=6,bounds=null){
    const attrs=new Float32Array([...ID,...rgb(color),mat]);
    const block=device.block(grid(cols,rows,vertex),attrs,false);
    groups.push({compiled:[{kind:mat===2?1:0,block}],bounds});
  }
  function pointLight(x,y,z,range,col,power=1){
    if(lights.length<4)lights.push([[...location(x,y,z),range],tone(col,power)]);
  }
  function begin(eye,target,fov=55,roll=0,focus=null) {
    lights.length=0;
    for(const b of moving.values())b.i=0;
    const forward=norm(minus(target,eye)),axis=norm(cross(forward,[0,1,0])),u=cross(axis,forward);
    const right=axis.map((k,i)=>k*cos(roll)+u[i]*sin(roll)),up=cross(right,forward);
    camera={eye,forward,right,up};focal=1/Math.tan(fov*pi/360);
    const sun=norm(options.sun),lr=norm(cross(sun,[0,1,0]));
    light={sun,lr,lu:cross(lr,sun)};
    center=focus||target;frameTime=p.time;
    if(frame++%24===0||!screenWidth)screenWidth=canvas.clientWidth;
    const now=performance.now(),dt=now-last;last=now;
    if(dt>24&&dt<140){slow++;good=0;}
    else if(dt<18){good++;slow=Math.max(0,slow-1);}
    if(slow>16){quality=Math.max(.56,quality*.8);slow=0;}
    if(good>220){quality=Math.min(1,quality+.1);good=0;}
    const wide=matchMedia('(min-width: 1050px)').matches;
    const desired=limit(screenWidth*Math.max(1.25,devicePixelRatio),wide?1280:800,wide?1600:1152);
    const width=Math.round(desired*quality/16)*16;
    if(canvas.width!==width){canvas.width=width;canvas.height=width*9/16;}
  }
  function project(x,y,z){
    const q=minus([x,y,z],camera.eye),depth=dot(q,camera.forward),f=270*focal/Math.max(.05,depth);
    return {x:480+dot(q,camera.right)*f,y:270-dot(q,camera.up)*f,d:depth,s:f};
  }
  function onPlane(pt,axis,value){
    const {forward,eye,right,up}=camera;
    const dir=forward.map((v,i)=>v+(right[i]*(pt.x-480)+up[i]*(270-pt.y))/(270*focal));
    const t=(value-eye[axis])/dir[axis];
    if(t<=0||!Number.isFinite(t))return null;
    return eye.map((v,i)=>v+dir[i]*t);
  }
  const ground=(pt,y=0)=>onPlane(pt,1,y);
  function glow(x,y,z,r,color,power=1,height=r){
    const [a,b,c]=location(x,y,z),{up,right,forward}=camera;
    record('quad',[right[0]*r,right[1]*r,right[2]*r,up[0]*height,up[1]*height,up[2]*height,...forward,a,b,c],tone(color,power),10);
  }
  function send(program,pass,cam) {
    const {eye,forward,right,up}=cam;
    program.bind();
    program.v3('eye',eye);program.v3('rightV',right);program.v3('upV',up);program.v3('forwardV',forward);
    program.float('focal',focal);program.v3('center',center);
    program.v3('lightR',light.lr);program.v3('lightU',light.lu);program.v3('sun',light.sun);
    program.float('radius',options.radius);program.float('clockTime',frameTime);program.int('pass',pass);
    program.float('swell',options.swell||0);
    if(pass===1)return;
    program.int('numLights',lights.length);
    for(let i=0;i<lights.length;i++){
      program.v4('lamps['+i+']',lights[i][0]);program.v3('bulbs['+i+']',lights[i][1]);
    }
    program.v3('sky',rgb(options.sky));program.v3('horizon',rgb(options.horizon));
    program.v3('lightTint',rgb(options.light));program.v3('shadowTint',rgb(options.shade));
    program.v4('weather',[options.glow,options.clouds,options.stars,options.reflect?1:0]);
    program.float('range',options.range);program.float('waterline',options.water);
    program.float('shadowPx',1/size);
    program.float('cutaway',options.cutaway||0);
    program.float('painted',options.painted?1:0);
    program.float('underwater',options.underwater?1:0);
    program.int('shadowMap',1);program.int('mirror',pass===2?0:2);program.int('noiseMap',0);
    program.v2('invSize',1/canvas.width,1/canvas.height);
  }
  function visibleAt(box){
    if(!box)return true;
    const q=minus(box,camera.eye),d=dot(q,camera.forward),r=box[3];
    return d+r>0 && d-r<options.range*1.08 && Math.abs(dot(q,camera.right))<Math.max(0,d)*1.8/focal+r*2.25;
  }
  function drawType(kind){
    for(const b of visible){
      if(b.kind!==kind)continue;
      const {vao,count,instances}=b.block;
      g.bindVertexArray(vao);g.drawArraysInstanced(g.TRIANGLES,0,count,instances);draws++;
    }
    g.bindVertexArray(null);
  }
  function render(){
    if(device.stale)return;
    visible.length=0;draws=0;
    for(const group of groups)if(visibleAt(group.bounds))visible.push(...group.compiled);
    for(const b of moving.values())if(b.i){
      const data=b.data.subarray(0,b.i);
      if(!b.block)b.block=device.block(b.name,data,true);
      else device.upload(b.block,data);
      visible.push(b);
    }
    const [main,depth,sky]=programs;
    g.bindFramebuffer(g.FRAMEBUFFER,shadow);g.viewport(0,0,size,size);
    g.clear(g.DEPTH_BUFFER_BIT);
    send(depth,1,camera);
    g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.15,1.5);drawType(0);g.disable(g.POLYGON_OFFSET_FILL);
    function background(pass,cam){
      send(sky,pass,cam);
      g.drawArrays(g.TRIANGLES,0,3);
    }
    if(options.reflect){
      const mirror=a=>[a[0],-a[1],a[2]];
      const {eye,right,forward,up}=camera,other=mirror(eye);
      other[1]+=2*options.water;
      const cam={eye:other,right:mirror(right),forward:mirror(forward),up:mirror(up)};
      g.bindFramebuffer(g.FRAMEBUFFER,reflection);g.viewport(0,0,rw,rh);
      g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
      send(main,2,cam);drawType(0);
      background(2,cam);
    }
    const post=options.grade&&quality>.58?device.picture(canvas.width,canvas.height):null;
    g.bindFramebuffer(g.FRAMEBUFFER,post?(post.fb||post.resolved):null);g.viewport(0,0,canvas.width,canvas.height);
    g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    send(main,0,camera);drawType(0);drawType(1);
    background(0,camera);
    main.bind();g.depthMask(false);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);drawType(2);
    g.disable(g.BLEND);g.depthMask(true);
    if(post)post.finish(options.grade);
  }
  const obj={options,begin,render,project,ground,onPlane,mesh,at,location,fixed,glow,bar,patch,shape,pointLight,
    post:(x,y,z,r,h,c,m=0,shape='post')=>mesh(shape,x,y,z,r,h,r,c,0,0,0,m),
    get draws(){return draws;},get camera(){return camera;}};
  for(const name of ['box','bevel','slab','ball','bush','stone','pebble','ring','halo','loop','spruce','cone','wheel','pole','column','drum'])
    obj[name]=(...args)=>mesh(name,...args);
  return obj;
}
window.Arcade3D={scene,pi,tau,sin,cos,dot,minus,cross,norm,limit,mix,ramp,turn,tone,tint};
})();
