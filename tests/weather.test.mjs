import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nearestWeather,weatherURL} from '../docs/js/weather.mjs';

const time=Date.parse('2026-02-17T10:06:00Z');
const station={lon:24.95,lat:60.19,ms:time-360_000,parameter:'t2m',value:-7};
test('FMI query is local and requests times at or before the replay position',()=>{
  const url=new URL(weatherURL(24.94,60.17,time));
  assert.equal(url.hostname,'opendata.fmi.fi');
  assert.equal(url.searchParams.get('endtime'),'2026-02-17T10:00:00.000Z');
  const [west,south,east,north]=url.searchParams.get('bbox').split(',').map(Number);
  assert.ok(west<24.94&&east>24.94&&south<60.17&&north>60.17);
});
test('nearest weather groups one station and time without future or distant readings',()=>{
  const main=nearestWeather([station,{...station,parameter:'rh',value:90},{...station,ms:time+5,value:100},
    {...station,ms:time-600_000,value:0},{...station,lon:24.94,lat:60.17,ms:time-3_700_000}],24.94,60.17,time);
  assert.deepEqual(main.values,{t2m:-7,rh:90});
  assert.equal(main.ms,station.ms);
  assert.ok(main.km<3);
  assert.equal(nearestWeather([{...station,lon:27}],24.94,60.17,time),null);
});
