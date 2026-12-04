import {test} from 'node:test';
import assert from 'node:assert/strict';
import {globePoint,orthographic,turnEarth,EARTH_CENTER} from '../docs/js/earth.mjs';

test('globe coordinates put Finland on the visible hemisphere and hide its antipode',()=>{
  const centre=globePoint(EARTH_CENTER.lon,EARTH_CENTER.lat,EARTH_CENTER);
  assert.ok(centre.front&&Math.hypot(centre.x-320,centre.y-380)<1e-10);
  const opposite=orthographic(-155,-63,EARTH_CENTER);
  assert.equal(opposite.front,false);
  assert.equal(orthographic(25,70,EARTH_CENTER).y>0,true);
});
test('rotation wraps longitude, clamps latitude and changes the visible hemisphere',()=>{
  assert.deepEqual(turnEarth({lon:179,lat:80},5,30),{lon:-176,lat:85});
  const rotated=turnEarth(EARTH_CENTER,170,-120);
  assert.equal(orthographic(24.94,60.17,rotated).front,false);
});
