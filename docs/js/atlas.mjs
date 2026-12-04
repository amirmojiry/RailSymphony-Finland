import {clamp,MAP_BOUNDS,MAP_FRAME,project,unproject} from './core.mjs';

// The equirectangular map and CRS:84 image share one extent in longitude, latitude order.
export const WORLD = Object.freeze({width:640,height:760});
export const TRACK_FRAME=MAP_FRAME;
export const TRACK_HEIGHT=.45;
const {west,south,east,north}=MAP_BOUNDS;
export const TRACKS_URL = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?'+new URLSearchParams({
  SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:'ratatiedot:locationtracks',
  STYLES:'',CRS:'CRS:84',BBOX:[west,south,east,north].join(','),WIDTH:TRACK_FRAME.width*2.75,HEIGHT:TRACK_FRAME.height*2.75,
  FORMAT:'image/png',TRANSPARENT:'TRUE'
});
export const GLOBE_ZOOM=.032,WORLD_ZOOM=.045,MIN_ZOOM=GLOBE_ZOOM,MAX_ZOOM=1024,FOCUS_ZOOM=192;
export const DETAIL_ZOOM=32;
const [worldLeft,worldTop]=project(-180,90),[worldRight,worldBottom]=project(180,-90);
export const WORLD_MAP_FRAME=Object.freeze({x:worldLeft,y:worldTop,width:worldRight-worldLeft,height:worldBottom-worldTop});
const fit=(value,start,end,span)=>span>=end-start?(start+end)/2:clamp(value,start+span/2,end-span/2);
export function camera(x=320,y=380,zoom=1){
  const z=clamp(Number.isFinite(zoom)?zoom:1,MIN_ZOOM,MAX_ZOOM);
  const w=WORLD.width/z,h=WORLD.height/z;
  const globe=z<1;
  return {x:fit(Number.isFinite(x)?x:320,globe?worldLeft:0,globe?worldRight:WORLD.width,w),
    y:fit(Number.isFinite(y)?y:380,globe?worldTop:0,globe?worldBottom:WORLD.height,h),zoom:z};
}
export function cameraBox(c){const w=WORLD.width/c.zoom,h=WORLD.height/c.zoom;return [c.x-w/2,c.y-h/2,w,h];}
export function zoomCamera(c, factor, anchorX=c.x, anchorY=c.y){
  const z=clamp(c.zoom*factor,MIN_ZOOM,MAX_ZOOM),ratio=c.zoom/z;
  return camera(anchorX+(c.x-anchorX)*ratio,anchorY+(c.y-anchorY)*ratio,z);
}
export function panCamera(c,dx,dy){return camera(c.x+dx,c.y+dy,c.zoom);}

export function localMapFrame(view,padding=1.6){
  if(view.zoom<DETAIL_ZOOM)return null;
  const z=2**Math.floor(Math.log2(view.zoom)),w=WORLD.width/z,h=WORLD.height/z;
  const x=Math.round(view.x/(w/4))*(w/4),y=Math.round(view.y/(h/4))*(h/4);
  const frame={x:x-w*padding/2,y:y-h*padding/2,width:w*padding,height:h*padding};
  const [west,north]=unproject(frame.x,frame.y),[east,south]=unproject(frame.x+frame.width,frame.y+frame.height);
  return {...frame,bbox:[west,south,east,north].map(value=>value.toFixed(7)).join(',')};
}
export function localMapURL(frame,source){
  const options=new URLSearchParams({SERVICE:'WMS',REQUEST:'GetMap',STYLES:'',WIDTH:960,HEIGHT:1140,BBOX:frame.bbox});
  if(source==='tracks'){
    for(const [key,value] of Object.entries({VERSION:'1.3.0',LAYERS:'ratatiedot:locationtracks',CRS:'CRS:84',FORMAT:'image/png',TRANSPARENT:'TRUE'}))options.set(key,value);
    return 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?'+options;
  }
  for(const [key,value] of Object.entries({VERSION:'1.1.1',LAYERS:'ortokuva',SRS:'EPSG:4326',FORMAT:'image/jpeg'}))options.set(key,value);
  return 'https://tiles.kartat.kapsi.fi/ortokuva?'+options;
}
