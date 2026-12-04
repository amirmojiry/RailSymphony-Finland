import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planBeat,timbreFor} from '../docs/js/soundscape.mjs';
const now=Date.parse('2026-12-04T06:00:00Z');
const row={id:'2026-12-04/42',train:42,ms:now,lat:63,lon:24,speed:120};
const lead=group=>planBeat({rows:[{...row,group}],now,step:1}).events[0];
test('verified categories affect original synthesis, unknown uses base palette',()=>{
 assert.equal(timbreFor('unknown'),null);
 assert.equal(lead('intercity').instrument,'soft keys');
 assert.ok(Math.abs(lead('pendolino').frequency/lead('intercity').frequency-2)<1e-10);
 assert.ok(Math.abs(lead('freight').frequency/lead('intercity').frequency-.5)<1e-10);
 assert.ok(lead('commuter').duration<lead('intercity').duration);
 assert.equal(lead('unknown').instrument,'base synth');
});
