import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orbitCamera,panOrbitCamera,viewProjection,projectPoint,geoPoint,triangulate,polygonArea,pickTrain,trainShape,MAX_ORBIT_ZOOM} from '../docs/js/scene-math.mjs';
import {boundary} from '../docs/js/geography.mjs';
import {baseGeometry,trainGeometry} from '../docs/js/scene-geometry.mjs';
import {TRACK_HEIGHT} from '../docs/js/atlas.mjs';
test('perspective camera centers target, preserves finite values and clamps controls',()=>{
 const c=orbitCamera({x:900,z:-900,zoom:3000,elevation:-10,azimuth:-30});
 assert.deepEqual(c,{x:320,z:-380,zoom:MAX_ORBIT_ZOOM,elevation:28,azimuth:330});
 const m=viewProjection(c,.8);assert.ok(m.every(Number.isFinite));
 const p=projectPoint(m,[c.x,0,c.z]);assert.ok(p.visible&&Math.abs(p.x-.5)<1e-8&&Math.abs(p.y-.5)<1e-8);
});
test('national view fits geographic bounds and zoom genuinely changes perspective',()=>{
 const c=orbitCamera(),m=viewProjection(c,.8);
 for(const x of [-320,320])for(const z of [-380,380])assert.ok(projectPoint(m,[x,0,z]).visible);
 const a=projectPoint(m,[50,0,0]),b=projectPoint(viewProjection({...c,zoom:4},.8),[50,0,0]);
 assert.ok(Math.abs(b.x-.5)>Math.abs(a.x-.5));
});
test('concave Natural Earth boundary triangulates without filling outside its area',()=>{
 const p=boundary.map(([lon,lat])=>{const [x,,z]=geoPoint(lon,lat);return [x,z];});
 const t=triangulate(p);assert.ok(t.length>20);
 const sum=t.reduce((s,tri)=>s+Math.abs(polygonArea(tri)),0);
 assert.ok(Math.abs(sum-Math.abs(polygonArea(p)))<.02);
 assert.ok(t.every(tri=>polygonArea(tri)>0));
});
test('picking chooses nearby visible marker and prefers nearer depth on tie',()=>{
 const rows=[{id:'far',x:.5,y:.5,depth:.8,visible:true},{id:'near',x:.5,y:.5,depth:.2,visible:true},{id:'hidden',x:.7,y:.7,depth:0,visible:false}];
 assert.equal(pickTrain(rows,.5,.5,500,500),'near');assert.equal(pickTrain(rows,.7,.7,500,500),null);
});
test('symbolic train geometry handles category, selected/scheduled highlights and expiry',()=>{
 const now=1000000,row={id:'a',train:1,lon:24,lat:63,ms:now,speed:80,group:'freight'};
 assert.ok(trainShape('freight').length>trainShape('commuter').length);
 const g=trainGeometry([row,{...row,id:'old',ms:now-900001}],now,'a',new Set(['a']),1);
 assert.equal(g.points.length,1);assert.ok(g.tris.length>0&&g.lines.length>0&&g.tris.every(Number.isFinite));
 const [x,,z]=geoPoint(row.lon,row.lat);assert.equal(g.points[0].position[0],x);assert.equal(g.points[0].position[2],z);
 assert.equal(trainGeometry([row],now,null,new Set()).lines.length,0);
 const day=baseGeometry('day'),night=baseGeometry('night');assert.ok(day.tris.length>0&&day.tris.every(Number.isFinite));assert.notDeepEqual(day.tris,night.tris);
});

test('pan respects camera azimuth and world bounds',()=>{
 const c=orbitCamera({azimuth:90,zoom:4});
 const p=panOrbitCamera(c,40,0);assert.ok(Math.abs(p.x)<1e-8&&Math.abs(p.z+40)<1e-8);
 assert.equal(panOrbitCamera(c,0,5000).x,320);
});

test('replay dots and highlights stay on the rail plane at the raw GPS position',()=>{
 const now=1000000,row={id:'a',train:1,lon:29.778335,lat:62.601379,ms:now,speed:80,group:'freight'};
 const rows=[row,{...row,id:'old',ms:now-900001}];
 const replay=trainGeometry(rows,now,'a',new Set(),1,true);
 const position=geoPoint(row.lon,row.lat,TRACK_HEIGHT);
 assert.deepEqual(replay.points,[{id:'a',label:'Train 1',position}]);
 assert.deepEqual(replay.dots.slice(0,3),position);
 assert.deepEqual(replay.halos.slice(0,3),position);
 assert.deepEqual(replay.tris,[]);
 assert.deepEqual(replay,trainGeometry(rows,now,'a',new Set(),.45,true));
});
