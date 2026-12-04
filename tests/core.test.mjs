import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize,latest,classify,summarize,historyPath,historyRows,atTime,splitTrack,noteFor,localDate,retryDelay,project,demoRows} from '../docs/js/core.mjs';
const t=Date.parse('2026-12-04T06:00:00Z');
const raw=(over={})=>({trainNumber:42,departureDate:'2026-12-04',timestamp:new Date(t).toISOString(),location:{type:'Point',coordinates:[24.94,60.17]},speed:125,...over});
const row=normalize([raw()])[0];
test('normalizes WGS84 and stable departure-date identity',()=>{assert.equal(row.id,'2026-12-04/42');assert.equal(row.lon,24.94);assert.equal(row.lat,60.17);assert.equal(row.ms,t);});
test('preserves reported accuracy without moving or discarding a GPS observation',()=>{
  assert.deepEqual(normalize([raw({accuracy:32000})]),[{...row,accuracy:32000}]);
  assert.deepEqual(normalize([raw({accuracy:null}),raw({accuracy:-1}),raw({accuracy:'3'})]),[row,row,row]);
});
test('rejects invalid payload, coordinates, timestamp, speed and identity',()=>{assert.throws(()=>normalize({}));assert.deepEqual(normalize([null,raw({location:{coordinates:[60,24]}}),raw({speed:-1}),raw({timestamp:'bad'}),raw({trainNumber:'42'}),raw({departureDate:null})]),[]);});
test('deduplicates latest per departure date',()=>{const older={...row,ms:t-10};assert.deepEqual(latest([row,older,{...row,id:'2026-12-03/42',date:'2026-12-03'}]).map(r=>r.ms),[t,t]);});
test('fresh, stationary, stale, expired and future',()=>{assert.equal(classify(row,t),'moving');assert.equal(classify({...row,speed:0},t),'stopped');assert.equal(classify(row,t+121000),'stale');assert.equal(classify(row,t+901000),'expired');assert.equal(classify(row,t-31000),'expired');});
test('metrics exclude stale and stopped from mean',()=>{const result=summarize([row,{...row,speed:0},{...row,ms:t-200000}],t);assert.equal(result.count,3);assert.equal(result.moving,1);assert.equal(result.mean,125);assert.equal(summarize([],t).mean,null);});
test('history path validates date and number',()=>{assert.match(historyPath('2026-12-04',42),/2026-12-04\/42$/);assert.throws(()=>historyPath('2026-02-31',42));assert.throws(()=>historyPath('../bad',42));assert.throws(()=>historyPath('2026-12-04',0));});
test('history dedup, sort and no invented samples',()=>{const next={...row,ms:t+200000};const sorted=historyRows([next,row,row,{...row,train:99}],row.date,row.train);assert.deepEqual(sorted,[row,next]);assert.equal(atTime(sorted,t-1),null);assert.equal(atTime(sorted,t+199999),row);assert.equal(atTime(sorted,t+200000),next);assert.equal(splitTrack(sorted).length,2);});
test('Finnish departure date handles midnight',()=>assert.equal(localDate(new Date('2026-12-03T22:30:00Z')),'2026-12-04'));
test('backoff and retry-after',()=>{assert.equal(retryDelay(1,null,t),40000);assert.equal(retryDelay(20,null,t),300000);assert.equal(retryDelay(1,'120',t),120000);});
test('pitch, pan and envelopes are bounded and deterministic',()=>{const a=noteFor(row);assert.deepEqual(a,noteFor(row));assert.ok(a.frequency>0&&Math.abs(a.pan)<=.9&&a.duration>0);assert.notEqual(noteFor(row,'pulse').frequency,a.frequency);});
test('projection and demo stay within map and explicit IDs',()=>{const [x,y]=project(24.94,60.17);assert.ok(x>0&&x<640&&y>0&&y<760);assert.ok(demoRows(t).every(r=>r.id.startsWith('demo/')&&r.ms===t));});

test('all accepted coordinate bounds fit the map viewport',()=>{for(const lon of [18,33])for(const lat of [59,71]){const [x,y]=project(lon,lat);assert.ok(x>=24&&x<=616&&y>=24&&y<=736);}});
