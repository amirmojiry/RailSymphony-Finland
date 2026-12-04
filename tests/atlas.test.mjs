import {test} from 'node:test';
import assert from 'node:assert/strict';
import {camera,cameraBox,zoomCamera,panCamera,TRACKS_URL,TRACK_FRAME,TRACK_HEIGHT,WORLD,WORLD_MAP_FRAME,
  WORLD_ZOOM,GLOBE_ZOOM,MAX_ZOOM,DETAIL_ZOOM,localMapFrame,localMapURL} from '../docs/js/atlas.mjs';
import {project,unproject} from '../docs/js/core.mjs';
import {geoPoint} from '../docs/js/scene-math.mjs';
test('national map fits, camera cannot pan outside the world',()=>{
  assert.deepEqual(cameraBox(camera()),[0,0,640,760]);
  assert.deepEqual(cameraBox(camera(-999,9999,2)),[0,380,320,380]);
  assert.equal(camera(0,0,10_000).zoom,MAX_ZOOM);
  assert.deepEqual(panCamera(camera(),999,-999),camera());
});
test('zoom retains anchor away from map edges; reset fits all',()=>{
  const base=camera(320,380,2),z=zoomCamera(base,2,350,400);
  const [x,y,w,h]=cameraBox(base),[x2,y2,w2,h2]=cameraBox(z);
  assert.equal((350-x)/w,(350-x2)/w2);assert.equal((400-y)/h,(400-y2)/h2);
  assert.equal(zoomCamera(z,.001).zoom,GLOBE_ZOOM);
});
test('world overview fits the real longitude range at its equirectangular extent',()=>{
  const [x,y,w,h]=cameraBox(camera(320,380,WORLD_ZOOM));
  assert.ok(x<=WORLD_MAP_FRAME.x&&y<=WORLD_MAP_FRAME.y);
  assert.ok(x+w>=WORLD_MAP_FRAME.x+WORLD_MAP_FRAME.width);
  assert.ok(y+h>=WORLD_MAP_FRAME.y+WORLD_MAP_FRAME.height);
  for(const [lon,lat] of [[24.94,60.17],[-73.99,40.71],[180,-90]]){
    const [u,v]=unproject(...project(lon,lat));
    assert.ok(Math.hypot(u-lon,v-lat)<1e-10);
  }
});
test('local WMS images share the exact same viewport axes in both providers',()=>{
  const centre=project(24.94,60.17);
  assert.equal(localMapFrame(camera(...centre,DETAIL_ZOOM-1)),null);
  const frame=localMapFrame(camera(...centre,1000));
  const [west,south,east,north]=frame.bbox.split(',').map(Number);
  assert.ok(west<24.94&&east>24.94&&south<60.17&&north>60.17&&east-west<.06);
  assert.ok(Math.hypot(...project(west,north).map((value,index)=>value-[frame.x,frame.y][index]))<.00001);
  assert.equal(frame.width/frame.height,640/760);
  const aerial=new URL(localMapURL(frame,'aerial')),tracks=new URL(localMapURL(frame,'tracks'));
  assert.equal(aerial.searchParams.get('SRS'),'EPSG:4326');
  assert.equal(tracks.searchParams.get('CRS'),'CRS:84');
  assert.equal(aerial.searchParams.get('BBOX'),tracks.searchParams.get('BBOX'));
});
test('official WMS extent, axis order and image frame align with GPS projection',()=>{
  const url=new URL(TRACKS_URL);
  assert.equal(url.hostname,'avoinapi.vaylapilvi.fi');
  assert.equal(url.searchParams.get('VERSION'),'1.3.0');
  assert.equal(url.searchParams.get('BBOX'),'18,59,33,71');
  assert.equal(url.searchParams.get('CRS'),'CRS:84');
  assert.equal(url.searchParams.get('LAYERS'),'ratatiedot:locationtracks');
  assert.equal(Number(url.searchParams.get('WIDTH'))/Number(url.searchParams.get('HEIGHT')),TRACK_FRAME.width/TRACK_FRAME.height);
  for(const [lon,lat] of [[18,71],[33,59],[29.778335,62.601379],[25.032702,60.267012]]){
    const u=(lon-18)/15,v=(71-lat)/12;
    const x=TRACK_FRAME.x+u*TRACK_FRAME.width,y=TRACK_FRAME.y+v*TRACK_FRAME.height;
    assert.ok(Math.hypot(project(lon,lat)[0]-x,project(lon,lat)[1]-y)<1e-10);
    const [sceneX,sceneY,sceneZ]=geoPoint(lon,lat,TRACK_HEIGHT);
    assert.ok(Math.hypot(sceneX+WORLD.width/2-x,sceneZ+WORLD.height/2-y)<1e-10);
    assert.equal(sceneY,TRACK_HEIGHT);
  }
});
