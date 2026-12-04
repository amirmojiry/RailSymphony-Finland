// Official Digitraffic train timetable and station metadata; never infer type from number.
export const METADATA_URL='https://rata.digitraffic.fi/api/v1/live-trains';
export const STATIONS_URL='https://rata.digitraffic.fi/api/v1/metadata/stations';
export const METADATA_INTERVAL=180_000, METADATA_MAX_AGE=600_000;
const code=value=>typeof value==='string'&&value.length<=24&&value.trim()?value.trim():null;
const clean=value=>typeof value==='string'&&value.trim()?value.trim().slice(0,120):null;
export function trainGroup(type,category){
  if(type==='IC'||type==='IC2')return 'intercity';
  if(type==='S')return 'pendolino';
  if(category==='Commuter')return 'commuter';
  if(category==='Cargo')return 'freight';
  if(category==='Long-distance')return 'long-distance';
  return 'unknown';
}
export const GROUP_LABELS=Object.freeze({intercity:'InterCity',pendolino:'Pendolino',commuter:'Commuter',freight:'Freight','long-distance':'Other long-distance',unknown:'Other / unknown'});
export function normalizeStations(raw){
  if(!Array.isArray(raw))throw new TypeError('Expected station array');
  const index=new Map();
  for(const s of raw){
    const id=code(s?.stationShortCode),name=clean(s?.stationName),lat=s?.latitude,lon=s?.longitude;
    if(!id||!name||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<59||lat>71||lon<18||lon>33||s.countryCode!=='FI')continue;
    index.set(id,{id,name,lat,lon,passenger:s.passengerTraffic===true});
  }
  if(raw.length&&!index.size)throw new TypeError('No valid Finnish stations');
  return index;
}
export function normalizeMetadata(raw){
  if(!Array.isArray(raw))throw new TypeError('Expected train array');
  const index=new Map();
  for(const train of raw){
    if(!train||!Number.isInteger(train.trainNumber)||train.trainNumber<1||train.trainNumber>99999||typeof train.departureDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(train.departureDate))continue;
    const type=code(train.trainType),category=clean(train.trainCategory);
    const timetable=(Array.isArray(train.timeTableRows)?train.timeTableRows:[]).filter(r=>r&&code(r.stationShortCode)&&!r.cancelled&&['ARRIVAL','DEPARTURE'].includes(r.type));
    const commercial=timetable.filter(r=>r.commercialStop===true&&r.trainStopping===true);
    const endpoints=commercial.length>=2?commercial:timetable;
    const actual=timetable.filter(r=>typeof r.actualTime==='string'&&Number.isFinite(Date.parse(r.actualTime))).map(r=>({
      station:r.stationShortCode,ms:Date.parse(r.actualTime),
      minutes:r.unknownDelay===true||!Number.isInteger(r.differenceInMinutes)?null:r.differenceInMinutes
    })).sort((a,b)=>a.ms-b.ms);
    const id=train.departureDate+'/'+train.trainNumber;
    index.set(id,{id,type,category,group:trainGroup(type,category),line:code(train.commuterLineID),cancelled:train.cancelled===true,origin:endpoints[0]?.stationShortCode??null,destination:endpoints.at(-1)?.stationShortCode??null,actual});
  }
  if(raw.length&&!index.size)throw new TypeError('No valid train metadata');
  return index;
}
export function latestActual(meta,now){
  if(!meta||meta.cancelled)return null;
  for(let i=meta.actual.length-1;i>=0;i--)if(meta.actual[i].ms<=now)return meta.actual[i];
  return null;
}
export function metadataAt(index,updated,now,id){
  return updated>0&&now>=updated-30_000&&now-updated<=METADATA_MAX_AGE?index.get(id)??null:null;
}
export function enrichRows(rows,index,updated,now){
  if(!updated||now-updated>METADATA_MAX_AGE)return rows;
  return rows.map(r=>{const m=metadataAt(index,updated,now,r.id);return m&&!m.cancelled?{...r,group:m.group}:r;});
}
export function trainLabel(row,meta){
  return meta?.type?(meta.line?meta.line+' · '+meta.type+' '+row.train:meta.type+' '+row.train):'Train '+row.train;
}
export function stationLabel(index,id){return id?(index.get(id)?.name??id):'—';}
