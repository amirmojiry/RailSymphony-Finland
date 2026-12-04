import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync,deflateRawSync} from 'node:zlib';
import {importDay,readObjects,crcUpdate} from '../docs/js/archive-import.mjs';
import {dayWindow,rowsAt} from '../docs/js/time-machine.mjs';
const date='2026-12-01',start=dayWindow(date).start;
const fixture=[{departureDate:date,trainNumber:42,timestamp:new Date(start+1000).toISOString(),location:{coordinates:[24,63]},speed:100,ignored:'text } " \\\\ snow 雪'},{departureDate:date,trainNumber:43,timestamp:new Date(start+1000).toISOString(),location:{coordinates:[22,64]},speed:80}];
const raw=Buffer.from(JSON.stringify(fixture));
const file=(data,name)=>new File([data],name);
function zip(data,method=8,corrupt=false){
 const name=Buffer.from('gps.json'),payload=method===8?deflateRawSync(data):data,crc=(crcUpdate(0xffffffff,data)^0xffffffff)>>>0;
 const a=Buffer.alloc(30+name.length);a.writeUInt32LE(0x04034b50);a.writeUInt16LE(20,4);a.writeUInt16LE(method,8);a.writeUInt32LE(crc,14);a.writeUInt32LE(payload.length,18);a.writeUInt32LE(data.length,22);a.writeUInt16LE(name.length,26);name.copy(a,30);
 const c=Buffer.alloc(46+name.length);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(method,10);c.writeUInt32LE(corrupt?(crc^1)>>>0:crc,16);c.writeUInt32LE(payload.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(name.length,28);name.copy(c,46);
 const e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(1,8);e.writeUInt16LE(1,10);e.writeUInt32LE(c.length,12);e.writeUInt32LE(a.length+payload.length,16);
 return Buffer.concat([a,payload,c,e]);
}
test('real stored/deflated ZIP, gzip and JSON yield identical snapshots',async()=>{
 for(const [blob,name] of [[raw,'gps.json'],[gzipSync(raw),'gps.json.gz'],[zip(raw,0),'gps.zip'],[zip(raw),'gps.zip']]){
  const day=await importDay([file(blob,name)],date,60);
  assert.equal(day.stats.samples,2);assert.equal(day.synthetic,false);
  assert.equal(rowsAt(day,start+1000).length,2);
 }
});
test('duplicate files are deduplicated and invalid checksum rejected',async()=>{
 const day=await importDay([file(raw,'gps.json'),file(zip(raw),'gps.zip')],date,60);
 assert.equal(day.stats.total,4);assert.equal(day.stats.samples,2);
 await assert.rejects(importDay([file(zip(raw,8,true),'gps.zip')],date,60),/checksum/);
 await assert.rejects(importDay([file(zip(raw).subarray(0,25),'gps.zip')],date,60),/ZIP/);
});
test('stream parser survives one-byte chunks including multibyte and escapes',async()=>{
 const out=[];let i=0;
 const stream=()=>new ReadableStream({pull(c){if(i===raw.length)c.close();else c.enqueue(raw.subarray(i,i+++1));}});
 await readObjects({stream,expanded:raw.length},r=>out.push(r),{bytes:0,records:0});
 assert.deepEqual(out,fixture);
});
test('malformed, incomplete, oversized individual objects and file counts are rejected',async()=>{
 for(const value of ['[{}','[{},]','[] trailing','[1]','[{"x":"'+ 'a'.repeat(70_000)+'"}]']){
  await assert.rejects(importDay([file(value,'bad.json')],date,60));
 }
 await assert.rejects(importDay(Array.from({length:5},()=>file(raw,'gps.json')),date,60),/1–4/);
 await assert.rejects(importDay([file(raw,'gps.json')],'2026-12-02',60),/No valid/);
});
