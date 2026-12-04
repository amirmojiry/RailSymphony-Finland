import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMetadata,normalizeStations,metadataAt,enrichRows,latestActual,trainLabel,stationLabel,trainGroup,METADATA_MAX_AGE} from '../docs/js/metadata.mjs';
const now=Date.parse('2026-12-04T06:00:00Z');
const id='2026-12-04/42';
const stop=(station,type,over={})=>({stationShortCode:station,type,trainStopping:true,commercialStop:true,...over});
const train={trainNumber:42,departureDate:'2026-12-04',trainType:'IC',trainCategory:'Long-distance',timeTableRows:[
 stop('VS','DEPARTURE',{actualTime:'2026-12-04T04:00:00Z',differenceInMinutes:0}),
 stop('SK','ARRIVAL',{actualTime:'2026-12-04T05:00:00Z',differenceInMinutes:5}),
 stop('TPE','ARRIVAL',{liveEstimateTime:'2026-12-04T06:30:00Z',differenceInMinutes:12}),
 stop('HKI','ARRIVAL',{actualTime:'2026-12-04T08:00:00Z',differenceInMinutes:1}),
 stop('X','ARRIVAL',{cancelled:true})
]};
test('route endpoints and delay use documented fields and only actual events at display time',()=>{
 const index=normalizeMetadata([train]);const m=index.get(id);
 assert.equal(m.origin,'VS');assert.equal(m.destination,'HKI');assert.equal(m.group,'intercity');
 assert.deepEqual(latestActual(m,now),{station:'SK',ms:Date.parse('2026-12-04T05:00:00Z'),minutes:5});
 assert.equal(latestActual(m,Date.parse('2026-12-04T03:00:00Z')),null);
 assert.equal(latestActual(normalizeMetadata([{...train,cancelled:true}]).get(id),now),null);
});
test('metadata joins exact departure date and expires; no inferred type',()=>{
 const index=normalizeMetadata([train]),rows=[{id,train:42},{id:'2026-12-03/42',train:42}];
 assert.equal(metadataAt(index,now,now,id).type,'IC');
 assert.equal(metadataAt(index,now,now+METADATA_MAX_AGE+1,id),null);
 assert.equal(enrichRows(rows,index,now,now)[0].group,'intercity');
 assert.equal(enrichRows(rows,index,now,now)[1].group,undefined);
 assert.deepEqual(enrichRows(rows,index,now,now+METADATA_MAX_AGE+1),rows);
 assert.equal(trainLabel(rows[0],null),'Train 42');
 assert.equal(trainGroup(null,'Cargo'),'freight');assert.equal(trainGroup(null,'Commuter'),'commuter');assert.equal(trainGroup('S','Long-distance'),'pendolino');
 assert.equal(trainGroup('42',null),'unknown');
});
test('station validation and unknown delay are explicit',()=>{
 const station={stationShortCode:'VS',stationName:'Vaasa',latitude:63.1,longitude:21.6,passengerTraffic:true,countryCode:'FI'};
 const index=normalizeStations([station,{...station,stationShortCode:'bad',latitude:'63'}]);
 assert.equal(index.size,1);assert.equal(stationLabel(index,'VS'),'Vaasa');assert.equal(stationLabel(index,'SK'),'SK');
 const m=normalizeMetadata([{...train,timeTableRows:[stop('VS','DEPARTURE',{actualTime:'2026-12-04T04:00:00Z',unknownDelay:true,differenceInMinutes:7})]}]).get(id);
 assert.equal(latestActual(m,now).minutes,null);
 assert.throws(()=>normalizeStations({}));assert.throws(()=>normalizeMetadata([{}]));
});
