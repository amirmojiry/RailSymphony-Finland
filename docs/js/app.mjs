import {API,POLL_MS,FRESH_MS,MAX_AGE_MS,normalize,latest,classify,summarize,historyPath,historyRows,atTime,retryDelay,demoRows,localDate,formatTime} from './core.mjs';
import {createSceneMap} from './scene-map.mjs';
import {shiftDate,validDate,rowsAt,demoDay,replayTime,spanSpeed,advanceClock} from './time-machine.mjs';
import {createAudio} from './audio.mjs';
import {shouldPollLive,shouldPauseReplay} from './playback-policy.mjs';
import {bindVideoPanel} from './replay-video-panel.mjs';
import {bindWeather} from './weather.mjs';
import {METADATA_URL,STATIONS_URL,METADATA_INTERVAL,METADATA_MAX_AGE,normalizeMetadata,normalizeStations,metadataAt,enrichRows,latestActual,trainLabel,stationLabel,GROUP_LABELS} from './metadata.mjs';
const $=id=>document.getElementById(id);
let mode='live',rows=[],history=[],cursor=0,selected=null,request=null,pollTimer=null,failures=0,lastSuccess=0,nextPollAt=0,ready=false,playing=false,playTimer=null,playWall=0,epoch=0;
let metadata=new Map(),stationIndex=new Map(),metadataUpdated=0,metadataNext=0,stationsNext=0,metadataRequest=null,stationRequest=null,metadataError=false,soundingIds=[];
let day=null,archiveWorker=null,nationalTypes=new Map(),nationalTypesRequest=null,playbackRate=60;
const map=createSceneMap(selectTrain);
const historical=()=>mode==='replay'||mode==='national';
const weather=bindWeather(()=>{
  if(mode==='demo'||day?.synthetic||(historical()&&!range()))return null;
  const ms=historical()?simulatedTime():Date.now();
  const chosen=(historical()?snapshot(ms):rows).find(row=>row.id===selected&&classify(row,ms)!=='expired');
  if(chosen)return {lon:chosen.lon,lat:chosen.lat,ms,label:'train '+chosen.train};
  const [lon,lat]=map.center();
  if(lon>=18&&lon<=33&&lat>=59&&lat<=71)return {lon,lat,ms,label:'the map center'};
  return {lon:24.94,lat:60.17,ms,label:'Helsinki'};
});
function range(){return mode==='national'&&day?{start:day.start,end:day.end-1}:mode==='replay'&&history.length?{start:history[0].ms,end:history.at(-1).ms}:null;}
function journeySnapshot(journey,time){const r=atTime(journey,time);return r&&time-r.ms<=MAX_AGE_MS?[r]:[];}
function snapshot(time){return mode==='national'?rowsAt(day,time):journeySnapshot(history,time);}
function nationalRows(input,types){
  if(!types.size)return input;
  return input.map(r=>{const m=types.get(r.id);return m&&!m.cancelled?{...r,group:m.group}:r;});
}
const video=bindVideoPanel(part=>{
  const span=range();
  if(!span)return null;
  if(playing)commitClock();
  if(part==='remaining'){
    if(cursor>=span.end)throw Error('Move the playhead before the end to export the remaining replay.');
    span.start=cursor;
  }
  const archive=day,journey=history,types=nationalTypes;
  const train=archive?null:journey[0];
  const scope=$('scope').value,focus=train?.id??selected;
  if(scope==='selected'&&!focus)throw Error('Select a train or choose All moving trains for the music.');
  return {range:span,style:$('style').value,scope,selected:focus,singleTrain:train?.train,synthetic:archive?.synthetic??false,
    filename:archive?(archive.synthetic?'demo-':'')+archive.date:train.date+'-train-'+train.train,
    history:train?journey.filter(row=>row.ms>=span.start):[],
    snapshot:archive?time=>nationalRows(rowsAt(archive,time),types):time=>journeySnapshot(journey,time)};
},()=>{stopPlayback();stopSound();replayFrame();});
function rateFor(r){const value=$('rate').value;return value==='span60'?spanSpeed(r.start,r.end):[10,60,240,720].includes(Number(value))?Number(value):60;}
function simulatedTime(ahead=0,wall=performance.now()){const r=range();return playing&&r?advanceClock(cursor,Math.max(0,wall-playWall)+ahead,playbackRate,r.end):cursor;}
function commitClock(){const wall=performance.now();cursor=simulatedTime(0,wall);playWall=wall;}
function infoFor(id){return mode==='live'?metadataAt(metadata,metadataUpdated,Date.now(),id):mode==='national'?nationalTypes.get(id)??null:null;}
function richRows(input,wall){if(mode==='national')return nationalRows(input,nationalTypes);return mode==='live'?enrichRows(input,metadata,metadataUpdated,wall):input;}
$('show-tracks').addEventListener('change',()=>map.setTracks($('show-tracks').checked));
$('show-stations').addEventListener('change',()=>map.setStationVisibility($('show-stations').checked));
$('show-aerial').addEventListener('change',()=>map.setAerial($('show-aerial').checked));
function selectTrain(id){if(id!==selected)weather.reset();selected=id;render(true);if($('scope').value==='selected')audio.reset();}
const status=(text,state='')=>{$('status').textContent=text;$('status').dataset.state=state;};
const now=()=>historical()?cursor:Date.now();
const bars=Array.from({length:36},()=>document.createElement('span'));$('wave').append(...bars);
function scoreInput(aheadMs=0){
  const wall=Date.now()+aheadMs;
  const common={style:$('style').value,scope:$('scope').value,selected};
  if(mode==='demo')return {...common,rows:demoRows(wall),now:wall,allow:true};
  if(historical()){
    const r=range(),time=simulatedTime(aheadMs),observations=snapshot(time);
    return {...common,rows:richRows(observations,wall),now:time,selected:mode==='replay'?observations[0]?.id??selected:selected,allow:!!r&&playing&&time<r.end};
  }
  return {...common,rows:richRows(rows,wall),now:wall,allow:ready&&wall-lastSuccess<=FRESH_MS};
}
const audio=createAudio(scoreInput,(bpm,active,step,events)=>{
  soundingIds=active?[...new Set(events.map(e=>e.id))]:[];
  if(document.hidden)return;
  map.setSounding(soundingIds);
  $('wave').classList.toggle('active',active);
  for(let i=0;i<bars.length;i++)bars[i].style.height=active?(16+65*Math.abs(Math.sin(i*.7+step)*Math.cos(i*.19+step*.4)))+'%':'12%';
  $('tempo').textContent=bpm===null?'—':String(bpm);
  $('sounding').textContent=active?'Scheduled: '+events.map(e=>'#'+e.train+' '+e.role+(e.instrument?' / '+e.instrument:'')).join(' · '):'No notes scheduled';
},updateSoundState);
function updateSoundState(state){
  const enabled=audio.enabled;
  $('sound').setAttribute('aria-pressed',String(enabled));
  $('sound').textContent=enabled?'Mute sound':'Enable sound';
  $('resume-sound').hidden=!enabled||state==='running';
  $('sound-note').textContent=!enabled?'Sound is off. Enable sound to hear original notes generated from train speeds and locations.':state==='running'?'Sound enabled, including in the background where supported. Missing, stale or paused data is silent.':'Playback interrupted by the browser or device. Resume sound when available, or mute to stop.';
}
function stopSound(){audio.stop();updateSoundState('off');if(document.hidden&&mode==='live')pauseLive();}
async function enableSound(){
  if(video.active)return;
  $('sound').disabled=true;
  try{if(await audio.start()){updateSoundState(audio.state);if(mode==='live')schedule();}}
  catch(e){$('sound-note').textContent='Could not start audio: '+e.message;}finally{$('sound').disabled=false;}
}
$('sound').addEventListener('click',()=>{if(audio.enabled)stopSound();else void enableSound();});
async function resumeSound(){
  try{await audio.resume();updateSoundState(audio.state);}
  catch(e){$('sound-note').textContent='Could not resume audio. Click Resume sound to try again.';}
}
$('resume-sound').addEventListener('click',()=>void resumeSound());
$('volume').addEventListener('input',()=>audio.setVolume(Number($('volume').value)/100));
const palette={ambient:'Nordic ambient · soft melody, sustained harmony and low bass.',pulse:'Rail pulse · shorter notes, rhythmic bass and traffic-driven counterpoint.',chamber:'Midnight chamber · slower, warmer sustained tones and minor pentatonic colours.'};
$('style').addEventListener('change',()=>{$('palette').textContent=palette[$('style').value];audio.reset();});
$('scope').addEventListener('change',()=>audio.reset());
function displayRow(r){
  const age=Math.max(0,Math.round((now()-r.ms)/1000));
  return Math.round(r.speed)+' km/h · '+classify(r,now())+' · '+age+'s old';
}
let lastListKey='';
function render(force=false){
  if(document.hidden)return;
  const t=now(),visible=richRows(rows,Date.now()).filter(r=>classify(r,t)!=='expired').map(r=>({...r,label:trainLabel(r,infoFor(r.id))})),metrics=summarize(rows,t);
  $('count').textContent=String(metrics.count);$('moving').textContent=String(metrics.moving);$('speed').textContent=metrics.mean??'—';
  const category=$('category-filter').value;
  const typed=visible.filter(r=>category==='all'||(r.group??'unknown')===category);
  map.setSounding(soundingIds);map.render(typed,t,selected,historical());
  const r=visible.find(r=>r.id===selected);
  $('detail-title').textContent=r?r.label:'Select a train';
  $('detail').textContent=r?(mode==='demo'||(mode==='national'&&day?.synthetic)?'Synthetic observation · ':'')+displayRow(r)+' · '+r.date+' · '+formatTime(r.ms)+' (Finland) · '+r.lat.toFixed(6)+', '+r.lon.toFixed(6)+(r.accuracy===undefined?'':' · Reported GPS accuracy '+r.accuracy+' m'):'Choose a marker or a train in the list to inspect its latest observation.';
  const m=r?infoFor(r.id):null,delay=latestActual(m,t);
  $('train-info').hidden=!r||!m;
  $('train-category').textContent=m?(m.category??GROUP_LABELS[m.group])+(m.cancelled?' · cancelled schedule':''):'—';
  $('train-route').textContent=m?stationLabel(stationIndex,m.origin)+' → '+stationLabel(stationIndex,m.destination):'—';
  $('train-delay').textContent=delay?.minutes==null?'Not reported':(delay.minutes>0?'+'+delay.minutes:delay.minutes===0?'0':String(delay.minutes))+' min';
  $('train-delay-at').textContent=delay?stationLabel(stationIndex,delay.station)+' · '+formatTime(delay.ms)+' (FI)':'—';
  $('station-status').textContent=stationIndex.size?stationIndex.size+' official Finnish rail locations loaded; passenger stops shown.':mode==='demo'?'No official station lookup in Demo.':'Station metadata not loaded yet; city labels are approximate.';
  $('metadata-status').textContent=mode==='national'?'Historical types and retrospective timetable details are optional; unknown types use base audio.':mode!=='live'?'Timetable details are available in Live mode only.':metadataError?'Timetable feed unavailable; GPS and base audio remain independent.':metadataUpdated&&Date.now()-metadataUpdated<=METADATA_MAX_AGE?'Timetable refreshed '+formatTime(metadataUpdated)+' (FI). Delay is the last actual station event, not a current arrival forecast.':'Waiting for official timetable metadata.';
  const query=$('search').value.trim().toLowerCase(),filter=$('filter').value;
  const listed=typed.filter(r=>(!query||r.label.toLowerCase().includes(query))&&(filter==='all'||classify(r,t)===filter));
  $('list-count').textContent=listed.length+' observation'+(listed.length===1?'':'s');
  const key=listed.map(r=>r.id+':'+r.ms+':'+r.label+':'+(r.group??'unknown')+':'+classify(r,t)+':'+(r.id===selected)).join('|');
  if(force||key!==lastListKey){
    const focused=document.activeElement?.dataset?.id;
    const nodes=listed.map(r=>{const b=document.createElement('button'),name=document.createElement('span'),info=document.createElement('span');name.textContent=r.label;info.textContent=Math.round(r.speed)+' km/h · '+classify(r,t);b.dataset.id=r.id;b.type='button';b.setAttribute('aria-pressed',String(r.id===selected));b.append(name,info);b.addEventListener('click',()=>selectTrain(r.id));return b;});
    $('trains').replaceChildren(...nodes);if(focused)nodes.find(n=>n.dataset.id===focused)?.focus({preventScroll:true});lastListKey=key;
  }
}
$('search').addEventListener('input',()=>render(true));$('filter').addEventListener('change',()=>render(true));$('category-filter').addEventListener('change',()=>render(true));
function cancelFetch(){request?.abort();request=null;}
async function getJson(url, signal){
  const response=await fetch(url,{headers:{Accept:'application/json','Digitraffic-User':'RailSymphony-Finland/0.7'},credentials:'omit',signal});
  if(!response.ok){const e=new Error('HTTP '+response.status);e.status=response.status;e.retryAfter=response.headers.get('Retry-After');throw e;}
  return response.json();
}
async function get(url,signal){
  const raw=await getJson(url,signal);const data=normalize(raw);
  if(raw.length&&!data.length)throw new Error('Unexpected GPS data format');
  return data;
}
function canPoll(){return shouldPollLive(mode,document.hidden,audio.enabled);}
function cancelMetadata(){metadataRequest?.abort();metadataRequest=null;stationRequest?.abort();stationRequest=null;}
async function refreshMetadata(){
  if(!canPoll()||metadataRequest||Date.now()<metadataNext)return;
  const controller=new AbortController();metadataRequest=controller;metadataNext=Date.now()+METADATA_INTERVAL;
  const timeout=setTimeout(()=>controller.abort(),15_000);
  try{const data=normalizeMetadata(await getJson(METADATA_URL,controller.signal));if(metadataRequest!==controller||!canPoll())return;metadata=data;metadataUpdated=Date.now();metadataError=false;render(true);}
  catch(e){if(metadataRequest===controller&&canPoll()){metadataError=true;metadataNext=Date.now()+Math.max(METADATA_INTERVAL,retryDelay(2,e.retryAfter));render(true);}}
  finally{clearTimeout(timeout);if(metadataRequest===controller)metadataRequest=null;}
}
async function refreshStations(){
  if(mode==='demo'||document.hidden||stationRequest||Date.now()<stationsNext||stationIndex.size)return;
  const controller=new AbortController();stationRequest=controller;stationsNext=Date.now()+1_800_000;
  const timeout=setTimeout(()=>controller.abort(),12_000);
  try{const data=normalizeStations(await getJson(STATIONS_URL,controller.signal));if(stationRequest!==controller)return;stationIndex=data;map.setStations(data);render(true);}
  catch(e){if(stationRequest===controller)stationsNext=Date.now()+Math.max(1_800_000,retryDelay(2,e.retryAfter));}
  finally{clearTimeout(timeout);if(stationRequest===controller)stationRequest=null;}
}
function pauseLive(){clearTimeout(pollTimer);cancelFetch();cancelMetadata();ready=false;status('Live feed paused while tab is hidden and sound is off','');}
function schedule(){clearTimeout(pollTimer);if(canPoll()&&!request)pollTimer=setTimeout(poll,Math.max(0,nextPollAt-Date.now()));}
async function poll(){
  if(!canPoll()||request)return;
  if(Date.now()<nextPollAt){schedule();return;}
  nextPollAt=Date.now()+POLL_MS;
  const token=epoch,controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),10_000);let delay=POLL_MS;
  try{
    const data=await get(API+'/latest',controller.signal);
    if(token!==epoch||!canPoll()||request!==controller)return;
    rows=latest(data);lastSuccess=Date.now();ready=true;failures=0;
    status('Live GPS · refreshed '+formatTime(lastSuccess).split(', ').at(-1)+' Finnish time','live');render();void refreshMetadata();void refreshStations();
  }catch(e){
    if(token!==epoch||!canPoll()||request!==controller)return;
    ready=false;audio.reset();failures++;delay=retryDelay(failures,e.retryAfter);
    status('Feed unavailable · '+(rows.length?'last observations retained':'no live observations')+' · retrying','error');render();
  }finally{clearTimeout(timeout);if(request===controller){request=null;if(token===epoch&&mode==='live'){nextPollAt=Date.now()+delay;schedule();}}}
}
function stopPlayback(){
  if(playing&&audio.enabled)stopSound();
  playing=false;clearInterval(playTimer);playTimer=null;$('play').textContent='Play';$('play').setAttribute('aria-pressed','false');
}
function replayFrame(){
  const r=range();if(!r)return;
  rows=snapshot(cursor);
  if(mode==='replay'&&rows[0])selected=rows[0].id;
  if(document.hidden)return;
  const span=r.end-r.start;
  $('seek').value=span?String(Math.round((cursor-r.start)/span*Number($('seek').max))):'0';
  $('replay-time').textContent=replayTime(cursor)+' (FI)';
  status((mode==='national'?(day.synthetic?'Time Machine · synthetic day':'Time Machine · imported GPS (unverified)'):'Replay · historical GPS')+' · '+replayTime(cursor)+(rows.length?'':' · no recent observations'),'demo');
  render();
}
function cancelArchive(){
  archiveWorker?.terminate();archiveWorker=null;
  $('national-import').disabled=false;$('national-demo').disabled=false;$('national-cancel').hidden=true;
}
function cancelNationalTypes(){nationalTypesRequest?.abort();nationalTypesRequest=null;nationalTypes=new Map();}
function resetNational(){
  weather.reset();
  video.setAvailable(false);
  stopPlayback();stopSound();cancelArchive();cancelNationalTypes();day=null;rows=[];cursor=0;selected=null;lastListKey='';$('category-filter').value='all';$('search').value='';$('filter').value='all';
  $('playback').hidden=true;$('national-summary').hidden=true;$('national-type-status').textContent='';map.track([]);map.reset();render(true);
}
function showDay(value){
  day=value;cursor=day.start;$('playback').hidden=false;$('national-summary').hidden=false;$('rate').value='span60';
  video.setAvailable(true);
  const s=day.stats,fmt=n=>n.toLocaleString('en-GB');
  $('national-progress').textContent=day.synthetic?'Synthetic day loaded. Not real GPS.':'Archive imported locally. Source/content not independently authenticated.';
  $('national-stats').textContent=(day.synthetic?'Synthetic · ':'Imported · ')+day.date+' · '+((day.end-day.start)/3_600_000)+' hours · '+fmt(s.identities)+' distinct identities · '+fmt(s.samples)+' retained in-day observations · '+day.seconds+' s sampling. Parsed '+fmt(s.total)+' records; '+fmt(s.invalid)+' invalid, '+fmt(s.outside)+' outside window.';
  $('national-coverage').textContent='Observed sample range: '+replayTime(s.min)+' – '+replayTime(s.max)+'. Bars count distinct identities per elapsed hour; missing or downsampled GPS is not proof of no trains.';
  const max=Math.max(1,...s.hours);
  $('national-chart').replaceChildren(...s.hours.map((count,i)=>{const b=document.createElement('span');b.style.height=(count?Math.max(3,100*count/max):0)+'%';b.title=replayTime(day.start+i*3_600_000)+': '+count+' identities';return b;}));
  $('national-chart').setAttribute('aria-label','Sample-bearing identities in each elapsed hour: '+s.hours.join(', '));
  $('national-types').hidden=day.synthetic;$('national-types').disabled=false;
  replayFrame();
}
function loadDemoDay(){
  resetNational();try{showDay(demoDay($('national-date').value));}catch(e){$('national-progress').textContent=e.message;status('Could not generate synthetic day','error');}
}
$('national-demo').addEventListener('click',()=>{if(mode==='national')loadDemoDay();});
$('national-cancel').addEventListener('click',()=>{cancelArchive();$('national-progress').textContent='Import cancelled.';status('Time Machine · no day loaded','demo');});
$('national-form').addEventListener('submit',e=>{
  e.preventDefault();if(mode!=='national'||archiveWorker)return;
  const files=[...$('national-files').files],date=$('national-date').value,seconds=Number($('national-sampling').value);
  if(!validDate(date)||date>localDate()){$('national-progress').textContent='Choose a valid past or current Finnish day.';return;}
  resetNational();
  try{
    const worker=new Worker(new URL('./archive-worker.mjs',import.meta.url),{type:'module'});archiveWorker=worker;
    $('national-import').disabled=true;$('national-demo').disabled=true;$('national-cancel').hidden=false;
    $('national-progress').textContent='Reading GPS archives locally…';status('Time Machine · importing archives','demo');
    const fail=message=>{if(archiveWorker!==worker)return;cancelArchive();$('national-progress').textContent=message;status('Time Machine · import failed','error');};
    worker.onmessage=({data})=>{
      if(archiveWorker!==worker||mode!=='national')return;
      if(data.kind==='progress')$('national-progress').textContent='File '+data.file+'/'+data.files+' · '+data.records.toLocaleString('en-GB')+' records parsed';
      else if(data.kind==='error')fail(data.message);
      else if(data.kind==='done'){cancelArchive();showDay(data.day);}
    };
    worker.onerror=()=>fail('Archive worker could not run. Try a current browser.');
    worker.onmessageerror=()=>fail('Could not receive the parsed archive. Try a smaller input or 120-second sampling.');
    worker.postMessage({files,date,seconds});
  }catch(e){cancelArchive();$('national-progress').textContent='Could not start import: '+e.message;status('Time Machine · import failed','error');}
});
$('national-types').addEventListener('click',async()=>{
  if(mode!=='national'||!day||day.synthetic||nationalTypesRequest)return;
  // Explicit optional network action; only request departure dates represented by the imported day.
  const source=day,dates=source.stats.departures;
  if(dates.length>3){$('national-type-status').textContent='Too many departure dates for a bounded metadata lookup.';return;}
  const controller=new AbortController();nationalTypesRequest=controller;$('national-types').disabled=true;
  const timeout=setTimeout(()=>controller.abort(),25_000);let succeeded=0;const matched=new Map();
  const allowed=new Set(source.series.map(s=>s[0].id));
  $('national-type-status').textContent='Loading historical timetable metadata…';
  try{
    for(const date of dates){
      try{
        const data=normalizeMetadata(await getJson('https://rata.digitraffic.fi/api/v1/trains/'+date,controller.signal));
        if(nationalTypesRequest!==controller||day!==source)return;
        for(const [id,m] of data)if(allowed.has(id))matched.set(id,m);
        succeeded++;
      }catch(e){if(controller.signal.aborted||e.status===429||e.retryAfter)break;}
    }
    if(nationalTypesRequest===controller&&day===source){nationalTypes=matched;$('national-type-status').textContent='Matched '+nationalTypes.size+' identities; '+succeeded+'/'+dates.length+' departure dates retrieved. Unmatched types stay unknown.';render(true);audio.reset();}
  }finally{clearTimeout(timeout);if(nationalTypesRequest===controller){nationalTypesRequest=null;}}
});
function switchMode(next){
  weather.reset();
  video.setAvailable(false);
  ++epoch;cancelFetch();cancelMetadata();cancelArchive();cancelNationalTypes();clearTimeout(pollTimer);stopPlayback();stopSound();
  mode=next;rows=[];history=[];day=null;cursor=0;selected=null;ready=false;lastSuccess=0;failures=0;lastListKey='';
  for(const m of ['live','replay','national','demo'])$(m).setAttribute('aria-pressed',String(m===mode));
  $('replay-panel').hidden=!historical();$('history-form').hidden=mode!=='replay';$('national-panel').hidden=mode!=='national';$('playback').hidden=true;$('national-summary').hidden=true;$('national-progress').textContent='No archive loaded. Files stay on your device.';$('national-type-status').textContent='';$('rate').value=mode==='national'?'span60':'60';$('map-title').textContent=mode==='live'?'Live rail activity':mode==='demo'?'Synthetic demo':mode==='national'?'Time Machine · national replay':'Historical journey';
  map.track([]);map.reset();$('category-filter').value='all';$('map').classList.toggle('replaying',historical());render(true);
  if(mode==='live'){status('Connecting to Digitraffic…');poll();}
  else if(mode==='demo'){rows=demoRows(Date.now());status('Demo · synthetic data, not real trains','demo');render(true);}
  else if(mode==='national')status('Time Machine · import a day or try a synthetic day','demo');
  else status('Replay · select a departure date and train number','demo');
}
for(const m of ['live','replay','national','demo'])$(m).addEventListener('click',()=>{if(mode!==m)switchMode(m);});
$('date').value=localDate();$('date').max=localDate();
$('national-date').max=localDate();$('national-date').value=shiftDate(localDate(),-3);
$('history-form').addEventListener('submit',async e=>{
  e.preventDefault();if(mode!=='replay'||request)return;
  const date=$('date').value,train=Number($('number').value);let url;
  try{url=historyPath(date,train);if(date>localDate())throw new Error('Choose today or an earlier date.');}catch(err){status(err.message,'error');return;}
  weather.reset();video.setAvailable(false);stopPlayback();stopSound();history=[];rows=[];selected=null;map.track([]);$('playback').hidden=true;render(true);
  const token=epoch,controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),15_000);status('Loading historical GPS…');
  try{
    const data=await get(url,controller.signal);
    if(token!==epoch)return;
    history=historyRows(data,date,train);
    if(!history.length){status('No GPS observations for this departure date and train','error');return;}
    cursor=history[0].ms;map.track(history);$('playback').hidden=false;video.setAvailable(true);replayFrame();void refreshStations();
  }catch(err){if(token===epoch)status('Could not load journey · '+err.message,'error');}
  finally{clearTimeout(timeout);if(request===controller)request=null;}
});
$('play').addEventListener('click',()=>{
  if(video.active)return;
  const r=range();if(!r)return;if(playing){commitClock();stopPlayback();replayFrame();return;}
  if(cursor>=r.end)cursor=r.start;
  playing=true;playbackRate=rateFor(r);playWall=performance.now();$('play').textContent='Pause';$('play').setAttribute('aria-pressed','true');audio.reset();replayFrame();
  playTimer=setInterval(()=>{commitClock();replayFrame();if(cursor>=r.end)stopPlayback();},200);
});
$('seek').addEventListener('input',()=>{const r=range();if(!r)return;cursor=r.start+(r.end-r.start)*Number($('seek').value)/Number($('seek').max);playWall=performance.now();replayFrame();audio.reset();});
$('rate').addEventListener('change',()=>{const r=range();if(r){commitClock();playbackRate=rateFor(r);replayFrame();}audio.reset();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(mode==='live'&&!canPoll())pauseLive();
    if(shouldPauseReplay(true,audio.enabled)){if(historical()&&range())commitClock();stopPlayback();}
    return;
  }
  if(mode==='live'){schedule();void refreshStations();}
  if(historical()&&range()){commitClock();replayFrame();if(cursor>=range().end)stopPlayback();}else render(true);
  if(audio.enabled)void resumeSound();
});
window.addEventListener('pagehide',()=>{clearTimeout(pollTimer);cancelFetch();cancelMetadata();if(archiveWorker){cancelArchive();$('national-progress').textContent='Import cancelled when leaving the page.';}if(nationalTypesRequest){nationalTypesRequest.abort();nationalTypesRequest=null;$('national-types').disabled=false;$('national-type-status').textContent='Metadata lookup interrupted; retry if needed.';}stopPlayback();stopSound();ready=false;});
window.addEventListener('pageshow',e=>{if(e.persisted&&mode==='live')schedule();});
setInterval(()=>{if(document.hidden)return;if(mode==='demo')rows=demoRows(Date.now());if(!historical())render();},5000);
const params=new URLSearchParams(location.search);
const initialMode=params.get('mode')==='demo'?'demo':params.get('mode')==='timemachine'?'national':'live';
if(initialMode==='demo'||initialMode==='national'||params.get('tracks')==='off')$('show-tracks').checked=false;
if(initialMode==='demo'||(initialMode==='national'&&params.get('demo')==='1'))$('show-aerial').checked=false;
map.setTracks($('show-tracks').checked);map.setStationVisibility($('show-stations').checked);
map.setAerial($('show-aerial').checked);
switchMode(initialMode);
if(initialMode==='national'&&params.get('demo')==='1')loadDemoDay();
if(params.get('view')==='3d')map.changeView('3d');
