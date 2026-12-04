import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planVideoScore,timeInVideo,VIDEO_PRESETS,VIDEO_FPS} from '../docs/js/replay-video-score.mjs';
import {MAX_VOICES} from '../docs/js/soundscape.mjs';

const range={start:100_000,end:220_000};
const row=(now,over={})=>({id:'test/42',train:42,lon:24,lat:63,ms:now,speed:120,...over});
const settings={range,duration:4,snapshot:now=>[row(now)],style:'chamber'};

test('video presets are full HD in each orientation and include both replay endpoints',()=>{
  assert.deepEqual(VIDEO_PRESETS,{landscape:{width:1920,height:1080},portrait:{width:1080,height:1920}});
  assert.equal(VIDEO_FPS,30);
  assert.deepEqual([-1,0,1,2,4,5].map(t=>timeInVideo(range,t,4)),[100000,100000,130000,160000,220000,220000]);
});

test('video scoring is repeatable, finite and silent through sampled gaps',()=>{
  const withGap={...settings,snapshot:now=>now>=130_000&&now<190_000?[]:[row(now)]};
  const notes=planVideoScore(withGap);
  assert.deepEqual(planVideoScore(withGap),notes);
  assert.ok(notes.some(n=>n.start<1)&&notes.some(n=>n.start>=3));
  assert.ok(notes.every(n=>n.start>=3||n.start+n.duration<=1+1e-8));
  assert.ok(notes.every(n=>n.start+n.duration<=4+1e-8));
  for(let t=0;t<4;t+=1/VIDEO_FPS)assert.ok(notes.filter(n=>n.start<=t&&t<n.start+n.duration).length<=MAX_VOICES);
});

test('video music respects the selected train, stale observations and missing data',()=>{
  const snapshot=now=>[row(now),row(now,{id:'test/2',train:2,speed:0}),row(now,{id:'test/3',train:3,ms:now-125_000})];
  assert.ok(planVideoScore({...settings,snapshot,scope:'selected',selected:'test/42'}).length);
  for(const selected of [null,'test/2','test/3','unknown']){
    assert.deepEqual(planVideoScore({...settings,snapshot,scope:'selected',selected}),[]);
  }
});
