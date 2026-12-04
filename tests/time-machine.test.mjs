import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dayWindow,shiftDate,validDate,dayCollector,rowsAt,demoDay,spanSpeed,advanceClock} from '../docs/js/time-machine.mjs';
const date='2026-12-01',w=dayWindow(date);
const row=(ms,over={})=>({departureDate:date,trainNumber:42,timestamp:new Date(ms).toISOString(),location:{coordinates:[24,63]},speed:100,...over});
test('Finnish midnight and DST day lengths',()=>{
 assert.equal(new Date(w.start).toISOString(),'2026-11-30T22:00:00.000Z');
 for(const [d,h] of [['2026-03-29',23],['2026-10-25',25],['2026-12-01',24]]){const b=dayWindow(d);assert.equal((b.end-b.start)/3_600_000,h);}
 assert.equal(validDate('2026-02-30'),false);assert.throws(()=>dayWindow('2026-02-30'));
});
test('multi-train snapshots retain exact departure identity and no future rows',()=>{
 const c=dayCollector(date,60);
 c.add(row(w.start+10_000));c.add(row(w.start+5_000));c.add(row(w.start+5_000));
 c.add(row(w.start+4_000,{departureDate:'2026-11-30'}));
 c.add(row(w.start+60_000,{trainNumber:43}));
 const day=c.finish();
 assert.equal(day.stats.samples,3);assert.equal(day.stats.identities,3);
 assert.deepEqual(rowsAt(day,w.start+3_999),[]);
 assert.deepEqual(rowsAt(day,w.start+4_000).map(r=>r.id),['2026-11-30/42']);
 assert.equal(rowsAt(day,w.start+10_000)[1].ms,w.start+5_000);
 assert.equal(rowsAt(day,w.start+60_000).length,3);
 assert.deepEqual(rowsAt(day,w.start+1_000_000),[]);
 assert.deepEqual(rowsAt(day,w.end),[]);
});
test('warmup and rejected records, half-open day',()=>{
 const c=dayCollector(date,60);
 c.add(row(w.start-30_000));c.add(row(w.start+60_000));c.add(row(w.end));
 c.add(row(w.start,{timestamp:'2026-12-01T00:00:00'}));c.add(row(w.start,{speed:-1}));
 const day=c.finish();assert.equal(day.stats.samples,1);assert.equal(day.stats.retained,2);
 assert.equal(day.stats.outside,1);assert.equal(day.stats.invalid,2);
 assert.equal(rowsAt(day,w.start)[0].ms,w.start-30_000);
 assert.throws(()=>dayCollector(date,60).finish(),/No valid/);
});
test('whole-day synthetic data is deterministic and separately identified',()=>{
 const a=demoDay(date),b=demoDay(date);
 assert.deepEqual(a,b);assert.equal(a.synthetic,true);assert.ok(a.stats.identities>30);
 assert.ok(rowsAt(a,w.start+12*3_600_000).length>1);
 assert.equal(spanSpeed(w.start,w.end),1440);
 assert.equal(advanceClock(w.start,60_000,1440,w.end),w.end);
});

test('calendar shift does not depend on DST and short span is still 60 seconds',()=>{
 assert.equal(shiftDate('2026-03-30',-2),'2026-03-28');
 assert.equal(shiftDate('2026-10-26',-2),'2026-10-24');
 assert.equal(spanSpeed(0,15_000),.25);
});
