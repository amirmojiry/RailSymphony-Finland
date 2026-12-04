import {clamp} from './core.mjs';

const rad=Math.PI/180;
export const EARTH_IMAGE=new URL('../assets/world-land.png',import.meta.url).href;
export const EARTH_CENTER=Object.freeze({lon:25,lat:63});
export const EARTH_FRAME=Object.freeze({x:20,y:80,width:600,height:600});
export function turnEarth(center,dx,dy){
  return {lon:((center.lon+dx+180)%360+360)%360-180,lat:clamp(center.lat+dy,-85,85)};
}
export function orthographic(lon,lat,center){
  const angle=(lon-center.lon)*rad,p=lat*rad,c=center.lat*rad;
  const x=Math.cos(p)*Math.sin(angle),y=Math.sin(p)*Math.cos(c)-Math.cos(p)*Math.sin(c)*Math.cos(angle);
  const front=Math.sin(p)*Math.sin(c)+Math.cos(p)*Math.cos(c)*Math.cos(angle);
  return {x,y,front:front>=0};
}
export function globePoint(lon,lat,center){
  const point=orthographic(lon,lat,center),radius=EARTH_FRAME.width/2;
  return {x:EARTH_FRAME.x+radius*(1+point.x),y:EARTH_FRAME.y+radius*(1-point.y),front:point.front};
}

export async function createGlobe(canvas){
  const source=new Image();
  source.src=EARTH_IMAGE;
  await source.decode();
  const texture=document.createElement('canvas');
  texture.width=source.naturalWidth;texture.height=source.naturalHeight;
  const lookup=texture.getContext('2d',{willReadFrequently:true});
  lookup.drawImage(source,0,0);
  const {width:w,height:h}=texture,{data}=lookup.getImageData(0,0,w,h);
  const ctx=canvas.getContext('2d'),size=canvas.width,half=size/2,frame=ctx.createImageData(size,size);
  let lastLon,lastLat;
  return center=>{
    if(center.lon===lastLon&&center.lat===lastLat)return;
    lastLon=center.lon;lastLat=center.lat;
    const sin=Math.sin(center.lat*rad),cos=Math.cos(center.lat*rad);
    for(let row=0;row<size;row++){
      const y=1-(row+.5)/half;
      for(let col=0;col<size;col++){
        const x=(col+.5)/half-1,r2=x*x+y*y;
        if(r2>=1)continue;
        const z=Math.sqrt(1-r2);
        const lon=center.lon+Math.atan2(x,z*cos-y*sin)/rad;
        const lat=Math.asin(clamp(y*cos+z*sin,-1,1))/rad;
        const u=Math.floor(((lon+540)%360)*w/360),v=clamp(Math.floor((90-lat)*h/180),0,h-1);
        const from=(v*w+u)*4,to=(row*size+col)*4;
        const light=.59+.41*z,glow=(1-z)**3;
        frame.data[to]=data[from]*light+glow*36;
        frame.data[to+1]=data[from+1]*light+glow*74;
        frame.data[to+2]=data[from+2]*light+glow*92;
        frame.data[to+3]=255;
      }
    }
    ctx.putImageData(frame,0,0);
  };
}
