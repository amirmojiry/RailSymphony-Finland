import {clamp} from './core.mjs';

// Map and WMS share this equirectangular extent. EPSG:4326, WMS 1.3 axis order is latitude, longitude.
export const WORLD = Object.freeze({width:640,height:760});
export const TRACKS_URL = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?'+new URLSearchParams({
  SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:'ratatiedot:locationtracks_simplified',
  STYLES:'',CRS:'EPSG:4326',BBOX:'59,18,71,33',WIDTH:'1184',HEIGHT:'1424',
  FORMAT:'image/png',TRANSPARENT:'TRUE'
});
export const TRACK_FRAME=Object.freeze({x:24,y:24,width:592,height:712});
export const MIN_ZOOM=1,MAX_ZOOM=8;
export function camera(x=320,y=380,zoom=1){
  const z=clamp(Number.isFinite(zoom)?zoom:1,MIN_ZOOM,MAX_ZOOM);
  const w=WORLD.width/z,h=WORLD.height/z;
  return {x:clamp(Number.isFinite(x)?x:320,w/2,WORLD.width-w/2),y:clamp(Number.isFinite(y)?y:380,h/2,WORLD.height-h/2),zoom:z};
}
export function cameraBox(c){const w=WORLD.width/c.zoom,h=WORLD.height/c.zoom;return [c.x-w/2,c.y-h/2,w,h];}
export function zoomCamera(c, factor, anchorX=c.x, anchorY=c.y){
  const z=clamp(c.zoom*factor,MIN_ZOOM,MAX_ZOOM),ratio=c.zoom/z;
  return camera(anchorX+(c.x-anchorX)*ratio,anchorY+(c.y-anchorY)*ratio,z);
}
export function panCamera(c,dx,dy){return camera(c.x+dx,c.y+dy,c.zoom);}
