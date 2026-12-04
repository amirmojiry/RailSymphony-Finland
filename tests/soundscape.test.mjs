import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planBeat,audibleRows,STYLES,MAX_NOTES_PER_BEAT,MAX_VOICES} from '../docs/js/soundscape.mjs';

const now=Date.parse('2026-12-04T06:00:00Z');
const train=(n,over={})=>({id:'2026-12-04/'+n,train:n,date:'2026-12-04',ms:now,lon:20+n%10,lat:60+n%10,speed:80+n%60,...over});
const rows=[train(7),train(1),train(9),train(3),train(5)];
const plan=(over={})=>planBeat({rows,now,step:0,...over});
test('all supported styles generate deterministic original layered scores',()=>{
  for(const style of STYLES){
    const a=plan({style});
    assert.deepEqual(a,plan({style,rows:[...rows].reverse()}));
    assert.ok(a.events.some(e=>e.role==='lead'));
    assert.ok(a.events.some(e=>e.role==='bass'));
    assert.ok(a.events.some(e=>e.role==='pad'));
  }
  assert.notDeepEqual(plan({style:'ambient'}),plan({style:'pulse'}));
  assert.notDeepEqual(plan({style:'ambient'}),plan({style:'chamber'}));
});
test('scope is exact identity, never falls back to another train',()=>{
  assert.deepEqual(audibleRows(rows,now,'selected',rows[0].id),[rows[0]]);
  assert.ok(plan({scope:'selected',selected:rows[0].id}).events.every(e=>e.id===rows[0].id));
  assert.deepEqual(plan({scope:'selected',selected:'missing'}).events,[]);
  assert.deepEqual(plan({scope:'selected',selected:null}).events,[]);
});
test('missing, old, expired, stationary or disabled data stays silent',()=>{
  assert.deepEqual(plan({rows:[]}).events,[]);
  assert.deepEqual(plan({allow:false}).events,[]);
  assert.deepEqual(plan({rows:[train(1,{speed:0}),train(2,{ms:now-120001}),train(3,{ms:now-900001}),train(4,{ms:now+31000})]}).events,[]);
});
test('traffic density enables counterpoint only with sufficient moving observations',()=>{
  assert.ok(plan({step:1}).events.some(e=>e.role==='echo'));
  assert.ok(!plan({step:1,rows:rows.slice(0,3)}).events.some(e=>e.role==='echo'));
  assert.ok(plan({rows,style:'pulse',step:0}).events.some(e=>e.role==='echo'));
});
test('many trains and all beat positions respect frequency, gain, timing and voice bounds',()=>{
  assert.equal(MAX_VOICES,24);
  const large=Array.from({length:300},(_,i)=>train(i+1));
  for(const style of STYLES)for(let step=0;step<64;step++){
    const p=plan({style,step,rows:large});
    assert.ok(p.bpm>=44&&p.bpm<=124);
    assert.ok(p.events.length<=MAX_NOTES_PER_BEAT);
    for(const e of p.events){assert.ok(e.frequency>=30&&e.frequency<=1200);assert.ok(e.duration>=.12&&e.duration<=4.2);assert.ok(e.gain>=.001&&e.gain<=.12);assert.ok(Math.abs(e.pan)<=.9&&e.offset>=0&&e.offset<=.2);}
  }
});
test('unknown style and invalid beat fall back safely',()=>assert.deepEqual(plan({style:'unknown',step:-1}),plan()));
