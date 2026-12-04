import {test} from 'node:test';
import assert from 'node:assert/strict';
import {camera,cameraBox,zoomCamera,panCamera,TRACKS_URL,TRACK_FRAME} from '../docs/js/atlas.mjs';
import {project} from '../docs/js/core.mjs';
test('national map fits, camera cannot pan outside the world',()=>{
  assert.deepEqual(cameraBox(camera()),[0,0,640,760]);
  assert.deepEqual(cameraBox(camera(-999,9999,2)),[0,380,320,380]);
  assert.equal(camera(0,0,99).zoom,8);
  assert.deepEqual(panCamera(camera(),999,-999),camera());
});
test('zoom retains anchor away from map edges; reset fits all',()=>{
  const base=camera(320,380,2),z=zoomCamera(base,2,350,400);
  const [x,y,w,h]=cameraBox(base),[x2,y2,w2,h2]=cameraBox(z);
  assert.equal((350-x)/w,(350-x2)/w2);assert.equal((400-y)/h,(400-y2)/h2);
  assert.deepEqual(cameraBox(zoomCamera(z,.001)),[0,0,640,760]);
});
test('official WMS extent, axis order and image frame align with GPS projection',()=>{
  const url=new URL(TRACKS_URL);
  assert.equal(url.hostname,'avoinapi.vaylapilvi.fi');
  assert.equal(url.searchParams.get('BBOX'),'59,18,71,33');
  assert.equal(url.searchParams.get('CRS'),'EPSG:4326');
  assert.equal(url.searchParams.get('LAYERS'),'ratatiedot:locationtracks_simplified');
  assert.deepEqual(project(18,71),[TRACK_FRAME.x,TRACK_FRAME.y]);
  assert.deepEqual(project(33,59),[TRACK_FRAME.x+TRACK_FRAME.width,TRACK_FRAME.y+TRACK_FRAME.height]);
});
