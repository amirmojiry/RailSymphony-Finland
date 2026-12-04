// Pure helpers: no DOM, audio, or network dependencies.
export const FRESH_MS = 120_000;
export const MAX_AGE_MS = 900_000;
export const POLL_MS = 20_000;
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const API = 'https://rata.digitraffic.fi/api/v1/train-locations';
export const HELSINKI = 'Europe/Helsinki';
export const MAP_BOUNDS = Object.freeze({west:18,south:59,east:33,north:71});
export const MAP_FRAME = Object.freeze({x:24,y:24,width:592,height:712});
export function project(lon, lat) {
  const {west,south,east,north}=MAP_BOUNDS,{x,y,width,height}=MAP_FRAME;
  return [x+(lon-west)*(width/(east-west)),y+(north-lat)*(height/(north-south))];
}
export function unproject(x,y){
  const {west,south,east,north}=MAP_BOUNDS,frame=MAP_FRAME;
  return [west+(x-frame.x)*(east-west)/frame.width,north-(y-frame.y)*(north-south)/frame.height];
}
export function localDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: HELSINKI, year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now);
  return ['year','month','day'].map(k => parts.find(p => p.type === k).value).join('-');
}
export function formatTime(ms) {
  return new Intl.DateTimeFormat('en-GB',{timeZone:HELSINKI, dateStyle:'short',timeStyle:'medium'}).format(ms);
}
export function normalize(raw) {
  if (!Array.isArray(raw)) throw new TypeError('Expected an array of GPS observations');
  return raw.flatMap(row => {
    if (!row || typeof row !== 'object') return [];
    const coords = row.location?.coordinates;
    const train = row.trainNumber;
    const date = row.departureDate;
    const speed = row.speed;
    const ms = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
    if (!Array.isArray(coords) || coords.length < 2 || !coords.slice(0,2).every(Number.isFinite)
      || !Number.isInteger(train) || train < 1 || train > 99999
      || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(ms) || !Number.isFinite(speed) || speed < 0 || speed > 400
      || coords[0] < MAP_BOUNDS.west || coords[0] > MAP_BOUNDS.east
      || coords[1] < MAP_BOUNDS.south || coords[1] > MAP_BOUNDS.north) return [];
    const rowData={id:date + '/' + train, train, date, ms, lon:coords[0],lat:coords[1],speed};
    if(Number.isFinite(row.accuracy)&&row.accuracy>=0)rowData.accuracy=row.accuracy;
    return [rowData];
  });
}
export function latest(rows) {
  const byId = new Map();
  for (const row of rows) if (!byId.has(row.id) || row.ms > byId.get(row.id).ms) byId.set(row.id,row);
  return [...byId.values()].sort((a,b) => a.train-b.train || a.date.localeCompare(b.date));
}
export function classify(row, now) {
  const age = now - row.ms;
  if (age < -30_000 || age > MAX_AGE_MS) return 'expired';
  if (age > FRESH_MS) return 'stale';
  return row.speed >= 5 ? 'moving' : 'stopped';
}
export function summarize(rows, now) {
  const visible = rows.filter(r => classify(r,now) !== 'expired');
  const moving = visible.filter(r => classify(r,now) === 'moving');
  return {count:visible.length,moving:moving.length,mean:moving.length ? Math.round(moving.reduce((s,r)=>s+r.speed,0)/moving.length) : null,tempo:Math.round(clamp(52 + moving.length * .35 + (moving.length ? moving.reduce((s,r)=>s+r.speed,0)/moving.length*.13 : 0),52,112))};
}
export function historyPath(date, train) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(train) || train < 1 || train > 99999) throw new TypeError('Invalid departure date or train number');
  const day = new Date(date+'T00:00:00Z');
  if (!Number.isFinite(+day) || day.toISOString().slice(0,10) !== date) throw new TypeError('Invalid departure date');
  return API + '/' + date + '/' + train;
}
export function historyRows(rows, date, train) {
  const byTime = new Map();
  for (const r of rows) if (r.date===date && r.train===train) byTime.set(r.ms,r);
  return [...byTime.values()].sort((a,b)=>a.ms-b.ms);
}
export function atTime(rows, ms) {
  let lo=0, hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].ms<=ms)lo=mid+1;else hi=mid;}
  return rows[lo-1] ?? null;
}
export function splitTrack(rows, maxGap = FRESH_MS) {
  const segments=[];
  for(const row of rows) {
    const previous=segments.at(-1)?.at(-1);
    if(!previous || row.ms-previous.ms>maxGap) segments.push([row]);
    else segments.at(-1).push(row);
  }
  return segments;
}
export function retryDelay(failures, retryAfter, now = Date.now()) {
  const seconds = Number(retryAfter);
  const date = typeof retryAfter === 'string' ? Date.parse(retryAfter) : NaN;
  const requested = retryAfter && Number.isFinite(seconds) ? seconds*1000 : Number.isFinite(date) ? date-now : 0;
  return Math.max(Math.min(300_000, POLL_MS * 2 ** Math.min(failures,4)),requested,0);
}
export function demoRows(now) {
  const points=[[24.94,60.17,42,100],[23.77,61.50,78,155],[22.84,62.79,19,80],[21.62,63.10,43,0],[25.47,65.01,25,130],[27.68,62.89,68,70],[25.73,66.50,31,45],[28.19,61.06,72,115],[22.27,60.45,12,10]];
  return points.map(([lon,lat,train,speed],i)=>({id:'demo/'+train,date:localDate(new Date(now)),train,ms:now,lon:lon+Math.sin(now/40_000+i)*.04,lat:lat+Math.cos(now/45_000+i)*.03,speed}));
}
const scale=[48,50,53,55,57,60,62,65,67,69,72];
export function noteFor(row, style='ambient') {
  const index=Math.round(clamp((row.lat-59.8)/10.5,0,1)*(scale.length-1));
  const midi=scale[index]-(style==='pulse'?12:0);
  return {frequency:440*2**((midi-69)/12),pan:clamp((row.lon-25.5)/6,-.9,.9),duration:style==='pulse'?.22:clamp(1.2-row.speed/300,.45,1.2),wave:style==='pulse'?'triangle':'sine'};
}
