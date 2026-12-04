import {localDate,HELSINKI,MAX_AGE_MS,normalize,atTime,clamp} from './core.mjs';

export const SAMPLE_SECONDS=Object.freeze([30,60,120]);
export const MAX_POINTS=400_000,MAX_TRAINS=3000;
const DAY=86_400_000;
export function validDate(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const ms=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date&&date>='2000-01-01'&&date<='2099-12-31';
}
function midnight(date){
  const center=Date.parse(date+'T00:00:00Z')/60_000;
  let lo=center-1440,hi=center+1440;
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(localDate(new Date(mid*60_000))<date)lo=mid+1;else hi=mid;}
  return lo*60_000;
}
export function shiftDate(date,days){
  if(!validDate(date)||!Number.isInteger(days))throw new Error('Invalid calendar date shift.');
  return new Date(Date.parse(date+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
}
export function dayWindow(date){
  if(!validDate(date))throw new Error('Choose a valid Finnish calendar date (2000–2099).');
  const next=shiftDate(date,1);
  return {start:midnight(date),end:midnight(next)};
}
const clockFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:HELSINKI,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'shortOffset',hourCycle:'h23'});
export const replayTime=ms=>clockFormatter.format(ms);
export function spanSpeed(start,end){return end>start?(end-start)/60_000:1;}
export function advanceClock(cursor,elapsed,rate,end){return Math.min(end,cursor+Math.max(0,elapsed)*rate);}
const compare=(a,b)=>a.ms-b.ms||a.lon-b.lon||a.lat-b.lat||a.speed-b.speed;
export function dayCollector(date,seconds=60,synthetic=false){
  if(!SAMPLE_SECONDS.includes(seconds))throw new Error('Unsupported sampling interval.');
  const {start,end}=dayWindow(date),groups=new Map(),validDates=new Map();
  let total=0,invalid=0,outside=0,accepted=0,retained=0;
  function add(raw){
    total++;
    const row=normalize([raw])[0];
    if(!row||!/(?:Z|[+-]\d\d:\d\d)$/i.test(raw.timestamp)){invalid++;return;}
    if(!validDates.has(row.date))validDates.set(row.date,validDate(row.date));
    if(!validDates.get(row.date)){invalid++;return;}
    if(row.ms<start-MAX_AGE_MS||row.ms>=end){outside++;return;}
    accepted++;
    let buckets=groups.get(row.id);
    if(!buckets){if(groups.size>=MAX_TRAINS)throw new Error('Too many train identities. Import a smaller day.');buckets=new Map();groups.set(row.id,buckets);}
    // Keep an actual earliest observation per bucket, not an interpolated point.
    const bucket=Math.floor(row.ms/(seconds*1000)),prior=buckets.get(bucket);
    if(!prior){if(retained>=MAX_POINTS)throw new Error('Replay sample limit reached. Try 120-second sampling or fewer archives.');retained++;buckets.set(bucket,row);}
    else if(compare(row,prior)<0)buckets.set(bucket,row);
  }
  function finish(){
    const series=[...groups.values()].map(b=>[...b.values()].sort(compare)).sort((a,b)=>a[0].train-b[0].train||a[0].date.localeCompare(b[0].date));
    let samples=0,min=null,max=null;
    const identities=new Set(),departures=new Set();
    const hours=Array.from({length:Math.round((end-start)/3_600_000)},()=>new Set());
    for(const rows of series)for(const r of rows){
      departures.add(r.date);
      if(r.ms<start)continue;
      samples++;identities.add(r.id);min=min===null?r.ms:Math.min(min,r.ms);max=max===null?r.ms:Math.max(max,r.ms);
      hours[Math.floor((r.ms-start)/3_600_000)].add(r.id);
    }
    if(!samples)throw new Error('No valid observations in the chosen Finnish day. Check the date and files.');
    return {date,start,end,seconds,synthetic,series,stats:{total,invalid,outside,accepted,retained,samples,identities:identities.size,min,max,departures:[...departures].sort(),hours:hours.map(h=>h.size)}};
  }
  return {add,finish};
}
export function rowsAt(day,time){
  if(!day||time<day.start||time>=day.end)return [];
  const result=[];
  for(const series of day.series){
    const row=atTime(series,time);
    if(row&&time-row.ms<=MAX_AGE_MS)result.push(row);
  }
  return result;
}
// Deterministic fictional day, clearly not a timetable, route or actual GPS dataset.
export function demoDay(date='2026-01-15'){
  const c=dayCollector(date,60,true),{start,end}=dayWindow(date);
  const corridors=[[[24.94,60.17],[23.77,61.50]],[[22.27,60.45],[23.77,61.50]],[[21.62,63.10],[22.84,62.79]],[[23.77,61.50],[25.47,65.01]],[[25.47,65.01],[25.73,66.50]],[[24.94,60.17],[27.68,62.89]],[[26.70,60.87],[29.76,62.60]]];
  for(let i=0;i<48;i++){
    const [a,b]=corridors[i%corridors.length],begin=start+(i%24)*3_600_000+(i>=24?900_000:0),duration=(2+i%4)*3_600_000;
    for(let ms=begin;ms<Math.min(end,begin+duration);ms+=60_000){
      const p=clamp((ms-begin)/duration,0,1),t=i%2?p:1-p;
      c.add({departureDate:date,trainNumber:90001+i,timestamp:new Date(ms).toISOString(),location:{coordinates:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]},speed:Math.floor(p*18)%9===0?0:80+i%65});
    }
  }
  return c.finish();
}
