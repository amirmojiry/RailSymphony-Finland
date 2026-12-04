import {clamp,project} from './core.mjs';
export const FOV=Math.PI/3.75;
export const WORLD_RADIUS=Math.hypot(320,380);
const radians=d=>d*Math.PI/180;
const wrap=a=>((a%360)+360)%360;
export const MAX_ORBIT_ZOOM=384;
export function orbitCamera(value={}){
  const n=(v,d)=>Number.isFinite(v)?v:d;
  return {x:clamp(n(value.x,0),-320,320),z:clamp(n(value.z,0),-380,380),zoom:clamp(n(value.zoom,1),1,MAX_ORBIT_ZOOM),
    azimuth:wrap(n(value.azimuth,-28)),elevation:clamp(n(value.elevation,55),28,85)};
}
export function panOrbitCamera(value,dx,dz){
  const c=orbitCamera(value),a=radians(c.azimuth);
  return orbitCamera({...c,x:c.x+dx*Math.cos(a)+dz*Math.sin(a),z:c.z-dx*Math.sin(a)+dz*Math.cos(a)});
}
export function geoPoint(lon,lat,height=0){const [x,z]=project(lon,lat);return [x-320,height,z-380];}
export function cameraPose(camera,aspect){
  const c=orbitCamera(camera),a=clamp(Number.isFinite(aspect)?aspect:1,.25,4);
  const half=Math.atan(Math.tan(FOV/2)*Math.min(1,a));
  const distance=WORLD_RADIUS/Math.sin(half)*1.10/c.zoom;
  const az=radians(c.azimuth),el=radians(c.elevation);
  const target=[c.x,0,c.z],eye=[c.x+distance*Math.cos(el)*Math.sin(az),distance*Math.sin(el),c.z+distance*Math.cos(el)*Math.cos(az)];
  return {eye,target,distance,aspect:a};
}
const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>a.map(v=>v/Math.hypot(...a));
export function lookAt(eye,target){
  const z=unit(subtract(eye,target)),x=unit(cross([0,1,0],z)),y=cross(z,x);
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
}
export function perspective(aspect,near=1,far=8000){
  const f=1/Math.tan(FOV/2),nf=1/(near-far);
  return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];
}
export function multiply(a,b){
  const out=Array(16).fill(0);
  for(let col=0;col<4;col++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)out[col*4+row]+=a[k*4+row]*b[col*4+k];
  return out;
}
export function viewProjection(camera,aspect){
  const p=cameraPose(camera,aspect);return multiply(perspective(p.aspect),lookAt(p.eye,p.target));
}
export function projectPoint(matrix,[x,y,z]){
  const v=[x,y,z,1],p=Array.from({length:4},(_,r)=>v.reduce((sum,n,i)=>sum+matrix[i*4+r]*n,0));
  if(p[3]<=0)return null;
  const [a,b,c]=p.slice(0,3).map(n=>n/p[3]);
  return {x:(a+1)/2,y:(1-b)/2,depth:c,visible:Math.abs(a)<=1&&Math.abs(b)<=1&&Math.abs(c)<=1};
}
// Ear clipping for the simple, concave Natural Earth mainland polygon. Remove consecutive duplicates.
const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function polygonArea(points){
  return points.reduce((s,p,i)=>{const q=points[(i+1)%points.length];return s+p[0]*q[1]-q[0]*p[1];},0)/2;
}
export function triangulate(input){
  const pts=[];
  for(const p of input)if(!pts.length||Math.hypot(p[0]-pts.at(-1)[0],p[1]-pts.at(-1)[1])>.001)pts.push(p);
  if(pts.length>1&&Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<=.001)pts.pop();
  if(pts.length<3)return [];
  if(polygonArea(pts)<0)pts.reverse();
  const ids=pts.map((_,i)=>i),out=[];
  while(ids.length>3){
    let clipped=false;
    for(let i=0;i<ids.length;i++){
      const a=pts[ids[(i+ids.length-1)%ids.length]],b=pts[ids[i]],c=pts[ids[(i+1)%ids.length]];
      if(turn(a,b,c)<=1e-8)continue;
      const contains=ids.some(j=>{const p=pts[j];return p!==a&&p!==b&&p!==c&&turn(a,b,p)>=-1e-8&&turn(b,c,p)>=-1e-8&&turn(c,a,p)>=-1e-8;});
      if(!contains){out.push([a,b,c]);ids.splice(i,1);clipped=true;break;}
    }
    if(!clipped)throw new Error('Cannot triangulate map boundary');
  }
  out.push(ids.map(i=>pts[i]));return out;
}
export function pickTrain(points,x,y,width,height,radius=18){
  let best=null,dist=Infinity;
  for(const p of points){
    if(!p.visible)continue;
    const d=Math.hypot((p.x-x)*width,(p.y-y)*height);
    if(d<=radius&&(d<dist-1e-6||(Math.abs(d-dist)<=1e-6&&p.depth<(best?.depth??Infinity)))){best=p;dist=d;}
  }
  return best?.id??null;
}
// The models are symbolic, not actual consist length, bearing or equipment.
export function trainShape(group){
  switch(group){
    case 'intercity':return {length:19,width:5,height:5,color:[.83,.91,.89],stripe:[.05,.60,.36]};
    case 'pendolino':return {length:19,width:4.7,height:4.2,color:[.83,.88,.94],stripe:[.25,.55,.77]};
    case 'freight':return {length:25,width:5.7,height:5,color:[.57,.39,.24],stripe:[.84,.62,.34]};
    case 'commuter':return {length:15,width:4.5,height:4.8,color:[.69,.75,.88],stripe:[.48,.29,.72]};
    case 'long-distance':return {length:18,width:5,height:5,color:[.79,.84,.83],stripe:[.43,.56,.63]};
    default:return {length:14,width:5,height:4.8,color:[.66,.77,.77],stripe:[.37,.52,.57]};
  }
}
