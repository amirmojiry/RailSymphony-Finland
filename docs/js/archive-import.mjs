import {dayCollector} from './time-machine.mjs';

export const MAX_FILE_BYTES=256*1024*1024,MAX_EXPANDED_BYTES=1024*1024*1024;
const MAX_ENTRIES=64,MAX_RECORD=65_536,MAX_RECORDS=10_000_000;
const EOCD=0x06054b50,CENTRAL=0x02014b50,LOCAL=0x04034b50;
const decoder=()=>new TextDecoder('utf-8',{fatal:true});
const view=async blob=>new DataView(await blob.arrayBuffer());
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crcUpdate(crc,bytes){for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);return crc>>>0;}
function decompress(stream,format){
  if(typeof DecompressionStream!=='function')throw new Error('This browser cannot decompress archives. Unzip the GPS JSON locally and import it instead.');
  try{return stream.pipeThrough(new DecompressionStream(format));}
  catch{throw new Error('Unsupported browser compression format. Unzip locally and import JSON.');}
}
async function zipEntries(file){
  const tailOffset=Math.max(0,file.size-65_557),tail=await view(file.slice(tailOffset));
  let e=-1;
  for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===EOCD&&i+22+tail.getUint16(i+20,true)===tail.byteLength){e=i;break;}
  if(e<0)throw new Error('Invalid or truncated ZIP directory.');
  const disk=tail.getUint16(e+4,true),cdDisk=tail.getUint16(e+6,true),diskCount=tail.getUint16(e+8,true),count=tail.getUint16(e+10,true),size=tail.getUint32(e+12,true),offset=tail.getUint32(e+16,true);
  if(disk||cdDisk||diskCount!==count||count>MAX_ENTRIES||size>4*1024*1024||offset+size>tailOffset+e)throw new Error('Unsupported multi-part, ZIP64 or oversized ZIP directory.');
  const cd=await view(file.slice(offset,offset+size)),entries=[];
  let p=0;
  for(let i=0;i<count;i++){
    if(p+46>cd.byteLength||cd.getUint32(p,true)!==CENTRAL)throw new Error('Invalid ZIP entry.');
    const flags=cd.getUint16(p+8,true),method=cd.getUint16(p+10,true),crc=cd.getUint32(p+16,true),compressed=cd.getUint32(p+20,true),expanded=cd.getUint32(p+24,true),n=cd.getUint16(p+28,true),extra=cd.getUint16(p+30,true),comment=cd.getUint16(p+32,true),entryDisk=cd.getUint16(p+34,true),local=cd.getUint32(p+42,true);
    const next=p+46+n+extra+comment;
    if(next>cd.byteLength)throw new Error('Truncated ZIP entry.');
    const name=decoder().decode(new Uint8Array(cd.buffer,cd.byteOffset+p+46,n));p=next;
    if(!name.toLowerCase().endsWith('.json')||name.startsWith('__MACOSX/'))continue;
    if(flags&65||entryDisk||![0,8].includes(method)||expanded>MAX_EXPANDED_BYTES||local+30>offset)throw new Error('Encrypted, oversized or unsupported ZIP member.');
    const header=await view(file.slice(local,local+30));
    if(header.getUint32(0,true)!==LOCAL||header.getUint16(8,true)!==method||(header.getUint16(6,true)&65))throw new Error('Invalid local ZIP header.');
    const start=local+30+header.getUint16(26,true)+header.getUint16(28,true);
    if(start+compressed>offset||(method===0&&compressed!==expanded))throw new Error('Invalid ZIP member length.');
    entries.push({name,expanded,crc,stream:()=>{const s=file.slice(start,start+compressed).stream();return method===8?decompress(s,'deflate-raw'):s;}});
  }
  if(p!==cd.byteLength||!entries.length)throw new Error('ZIP must contain GPS JSON arrays.');
  return entries;
}
async function entriesFor(file){
  if(file.size<2)throw new Error('Empty archive.');
  const head=await view(file.slice(0,Math.min(4,file.size)));
  if(head.byteLength>=4&&(head.getUint32(0,true)===LOCAL||head.getUint32(0,true)===EOCD))return zipEntries(file);
  if(head.getUint8(0)===0x1f&&head.getUint8(1)===0x8b)return [{name:file.name,stream:()=>decompress(file.stream(),'gzip')}];
  if(!file.name?.toLowerCase().endsWith('.json'))throw new Error('Choose a Digitraffic ZIP, JSON or gzipped JSON file.');
  return [{name:file.name,expanded:file.size,stream:()=>file.stream()}];
}
// Streaming JSON array of objects. Does not expand a full daily JSON document into memory.
export async function readObjects(entry,onObject,budget){
  const reader=entry.stream().getReader(),dec=decoder();
  let phase='open',depth=0,quoted=false,escaped=false,record='',expanded=0,crc=0xffffffff;
  function feed(text){
    let begin=phase==='object'?0:-1;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(phase==='object'){
        if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;}
        else if(ch==='"')quoted=true;
        else if(ch==='{')depth++;
        else if(ch==='}'&&--depth===0){
          const value=record+text.slice(begin,i+1);
          if(value.length>MAX_RECORD)throw new Error('GPS record too large.');
          budget.records++;if(budget.records>MAX_RECORDS)throw new Error('Too many raw GPS records.');
          onObject(JSON.parse(value));record='';begin=-1;phase='after';
        }
        continue;
      }
      if(ch===' '||ch==='\t'||ch==='\r'||ch==='\n')continue;
      if(phase==='open'&&ch==='['){phase='first';continue;}
      if((phase==='first'||phase==='value')&&ch==='{'){phase='object';depth=1;quoted=false;escaped=false;begin=i;continue;}
      if((phase==='first'||phase==='after')&&ch===']'){phase='done';continue;}
      if(phase==='after'&&ch===','){phase='value';continue;}
      throw new Error('Expected a JSON array containing GPS objects.');
    }
    if(phase==='object'){record+=text.slice(begin);if(record.length>MAX_RECORD)throw new Error('GPS record too large.');}
  }
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      expanded+=value.byteLength;budget.bytes+=value.byteLength;
      if(budget.bytes>MAX_EXPANDED_BYTES||(entry.expanded!==undefined&&expanded>entry.expanded))throw new Error('Expanded archive exceeds its allowed size.');
      if(entry.crc!==undefined)crc=crcUpdate(crc,value);
      feed(dec.decode(value,{stream:true}));
    }
    feed(dec.decode());
    if(phase!=='done')throw new Error('Truncated JSON array.');
    if(entry.expanded!==undefined&&expanded!==entry.expanded)throw new Error('ZIP/JSON size mismatch.');
    if(entry.crc!==undefined&&((crc^0xffffffff)>>>0)!==entry.crc)throw new Error('ZIP checksum mismatch.');
  }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export async function importDay(files,date,seconds,onProgress=()=>{}){
  if(!files.length||files.length>4||files.reduce((s,f)=>s+f.size,0)>MAX_FILE_BYTES)throw new Error('Choose 1–4 files, at most 256 MiB combined.');
  const collector=dayCollector(date,seconds),budget={bytes:0,records:0};
  for(let i=0;i<files.length;i++){
    const entries=await entriesFor(files[i]);
    for(const entry of entries){
      if(entry.expanded!==undefined&&budget.bytes+entry.expanded>MAX_EXPANDED_BYTES)throw new Error('Expanded archives exceed the 1 GiB limit.');
      await readObjects(entry,row=>{collector.add(row);if(budget.records%25_000===0)onProgress({file:i+1,files:files.length,records:budget.records,bytes:budget.bytes});},budget);
    }
  }
  return collector.finish();
}
