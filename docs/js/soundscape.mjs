import {classify,clamp,summarize} from './core.mjs';

// Pure, deterministic score generation. No samples, clocks, randomness or browser state.
const SCALES = {
  ambient: [48,50,53,55,57,60,62,65,67,69,72],
  pulse: [45,48,50,52,55,57,60,62,64,67,69],
  chamber: [50,53,55,57,60,62,65,67,69,72,74]
};
const SETTINGS = {
  ambient: {wave:'sine', bass:'sine', pad:'triangle', tempo:.82, lead:1.55, harmony:3.1},
  pulse: {wave:'triangle', bass:'sine', pad:'sine', tempo:1.12, lead:.38, harmony:.85},
  chamber: {wave:'triangle', bass:'triangle', pad:'sine', tempo:.68, lead:2.1, harmony:4.2}
};
export const STYLES = Object.freeze(Object.keys(SETTINGS));
export const MAX_NOTES_PER_BEAT = 4;
export const MAX_VOICES = 24;
export function audibleRows(rows, now, scope='fleet', selected=null) {
  return rows.filter(r=>classify(r,now)==='moving' && (scope!=='selected'||r.id===selected))
    .sort((a,b)=>a.train-b.train||a.id.localeCompare(b.id));
}
function pitch(row,scale) {
  return Math.round(clamp((row.lat-59.8)/10.5,0,1)*(scale.length-1));
}
export function timbreFor(group){
  switch(group){
    case 'intercity':return {wave:'sine',shift:0,instrument:'soft keys'};
    case 'pendolino':return {wave:'triangle',shift:12,instrument:'high strings'};
    case 'freight':return {wave:'triangle',shift:-12,instrument:'low cello'};
    case 'commuter':return {wave:'triangle',shift:0,instrument:'short pluck'};
    case 'long-distance':return {wave:'sine',shift:0,instrument:'bell tone'};
    default:return null;
  }
}
function event(row,midi,role,settings,duration,gain,offset=0) {
  const timbre=timbreFor(row.group),melodic=role==='lead'||role==='echo';
  const register=melodic&&timbre?clamp(midi+timbre.shift,24,89):midi;
  return {id:row.id,train:row.train,role,instrument:melodic?timbre?.instrument??'base synth':role,frequency:440*2**((register-69)/12),
    pan:clamp((row.lon-25.5)/6,-.9,.9)*(role==='bass'?.35:1),
    duration:clamp(duration*(melodic&&row.group==='commuter'?.55:1),.12,4.2),gain:clamp(gain,.001,.12),offset,
    wave:melodic?timbre?.wave??settings.wave:role==='bass'?settings.bass:settings.pad};
}
export function planBeat({rows,now,style='ambient',scope='fleet',selected=null,step=0,allow=true}) {
  if(!STYLES.includes(style))style='ambient';
  const settings=SETTINGS[style],scale=SCALES[style];
  const trains=allow?audibleRows(rows,now,scope,selected):[];
  const bpm=Math.round(clamp(summarize(trains,now).tempo*settings.tempo,44,124));
  if(!trains.length)return {bpm,events:[],trainIds:[]};
  const beat=Number.isSafeInteger(step)&&step>=0?step:0;
  const lead=trains[beat%trains.length];
  const rootIndex=pitch(lead,scale);
  const duration=settings.lead*clamp(1.15-lead.speed/350,.45,1.1);
  const events=[event(lead,scale[rootIndex],'lead',settings,duration,.075)];
  // Low-register support on each four-beat phrase, derived from a second observation where available.
  if(beat%4===0){
    const support=trains[(beat+Math.floor(trains.length/2))%trains.length];
    const root=scale[pitch(support,scale)];
    events.push(event(support,Math.max(24,root-24),'bass',settings,settings.harmony,.052));
    const interval=style==='chamber'?3:2;
    events.push(event(support,scale[Math.min(scale.length-1,pitch(support,scale)+interval)],'pad',settings,settings.harmony,.026));
  }
  // Denser traffic introduces a soft counter-note; single-train focus remains sparse.
  if(trains.length>=4 && (style==='pulse'||beat%2===1)){
    const partner=trains[(beat+1)%trains.length];
    events.push(event(partner,scale[pitch(partner,scale)]+12,'echo',settings,settings.lead*.55,.034,Math.min(.2,30/bpm)));
  }
  return {bpm,events,trainIds:[...new Set(events.map(e=>e.id))]};
}
