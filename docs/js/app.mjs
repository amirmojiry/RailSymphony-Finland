import {API,POLL_MS,FRESH_MS,MAX_AGE_MS,normalize,latest,classify,summarize,historyPath,historyRows,atTime,retryDelay,demoRows,localDate,formatTime} from './core.mjs';
import {createSceneMap} from './scene-map.mjs';
import {createAudio} from './audio.mjs';
import {shouldPollLive,shouldPauseReplay} from './playback-policy.mjs';
import {METADATA_URL,STATIONS_URL,METADATA_INTERVAL,METADATA_MAX_AGE,normalizeMetadata,normalizeStations,metadataAt,enrichRows,latestActual,trainLabel,stationLabel,GROUP_LABELS} from './metadata.mjs';
const $=id=>document.getElementById(id);
let mode='live',rows=[],history=[],cursor=0,selected=null,request=null,pollTimer=null,failures=0,lastSuccess=0,nextPollAt=0,ready=false,playing=false,playTimer=null,playWall=0,epoch=0;
let metadata=new Map(),stationIndex=new Map(),metadataUpdated=0,metadataNext=0,stationsNext=0,metadataRequest=null,stationRequest=null,metadataError=false,soundingIds=[];
const map=createSceneMap(selectTrain);
function infoFor(id){return mode==='live'?metadataAt(metadata,metadataUpdated,Date.now(),id):null;}
function richRows(input,wall){return mode==='live'?enrichRows(input,metadata,metadataUpdated,wall):input;}
$('show-tracks').addEventListener('change',()=>map.setTracks($('show-tracks').checked));
$('show-stations').addEventListener('change',()=>map.setStationVisibility($('show-stations').checked));
function selectTrain(id){selected=id;render(true);if($('scope').value==='selected')audio.reset();}
const status=(text,state='')=>{$('status').textContent=text;$('status').dataset.state=state;};
const now=()=>mode==='replay'?cursor:Date.now();
const bars=Array.from({length:36},()=>document.createElement('span'));$('wave').append(...bars);
function scoreInput(aheadMs=0){
  const wall=Date.now()+aheadMs;
  const common={style:$('style').value,scope:$('scope').value,selected};
  if(mode==='demo')return {...common,rows:demoRows(wall),now:wall,allow:true};
  if(mode==='replay'){
    const end=history.at(-1)?.ms??cursor;
    const time=playing?Math.min(end,cursor+(Math.max(0,performance.now()-playWall)+aheadMs)*Number($('rate').value)):cursor;
    const observation=atTime(history,time);
    return {...common,rows:observation?[observation]:[],now:time,selected:observation?.id??selected,allow:playing&&time<end};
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
  map.setSounding(soundingIds);map.render(typed,t,selected);
  const r=visible.find(r=>r.id===selected);
  $('detail-title').textContent=r?r.label:'Select a train';
  $('detail').textContent=r?(mode==='demo'?'Synthetic observation · ':'')+displayRow(r)+' · '+r.date+' · '+formatTime(r.ms)+' (Finland) · '+r.lat.toFixed(4)+', '+r.lon.toFixed(4):'Choose a marker or a train in the list to inspect its latest observation.';
  const m=r?infoFor(r.id):null,delay=latestActual(m,t);
  $('train-info').hidden=!r||!m;
  $('train-category').textContent=m?(m.category??GROUP_LABELS[m.group])+(m.cancelled?' · cancelled schedule':''):'—';
  $('train-route').textContent=m?stationLabel(stationIndex,m.origin)+' → '+stationLabel(stationIndex,m.destination):'—';
  $('train-delay').textContent=delay?.minutes==null?'Not reported':(delay.minutes>0?'+'+delay.minutes:delay.minutes===0?'0':String(delay.minutes))+' min';
  $('train-delay-at').textContent=delay?stationLabel(stationIndex,delay.station)+' · '+formatTime(delay.ms)+' (FI)':'—';
  $('station-status').textContent=stationIndex.size?stationIndex.size+' official Finnish rail locations loaded; passenger stops shown.':mode==='demo'?'No official station lookup in Demo.':'Station metadata not loaded yet; city labels are approximate.';
  $('metadata-status').textContent=mode!=='live'?'Timetable details are available in Live mode only.':metadataError?'Timetable feed unavailable; GPS and base audio remain independent.':metadataUpdated&&Date.now()-metadataUpdated<=METADATA_MAX_AGE?'Timetable refreshed '+formatTime(metadataUpdated)+' (FI). Delay is the last actual station event, not a current arrival forecast.':'Waiting for official timetable metadata.';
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
  const response=await fetch(url,{headers:{Accept:'application/json','Digitraffic-User':'RailSymphony-Finland/0.4'},credentials:'omit',signal});
  if(!response.ok){const e=new Error('HTTP '+response.status);e.retryAfter=response.headers.get('Retry-After');throw e;}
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
  const r=atTime(history,cursor);
  rows=r&&cursor-r.ms<=MAX_AGE_MS?[r]:[];
  if(r)selected=r.id;
  if(document.hidden)return;
  const span=history.at(-1).ms-history[0].ms;
  $('seek').value=span?String(Math.round((cursor-history[0].ms)/span*1000)):'0';
  $('replay-time').textContent=formatTime(cursor)+' (FI)';
  status('Replay · '+formatTime(cursor)+' · historical GPS', 'demo');
  render();
}
function switchMode(next){
  ++epoch;cancelFetch();cancelMetadata();clearTimeout(pollTimer);stopPlayback();stopSound();
  mode=next;rows=[];history=[];selected=null;ready=false;lastSuccess=0;failures=0;lastListKey='';
  for(const m of ['live','replay','demo'])$(m).setAttribute('aria-pressed',String(m===mode));
  $('replay-panel').hidden=mode!=='replay';$('playback').hidden=true;$('map-title').textContent=mode==='live'?'Live rail activity':mode==='demo'?'Synthetic demo':'Historical journey';
  map.track([]);map.reset();$('category-filter').value='all';$('map').classList.toggle('replaying',mode==='replay');render(true);
  if(mode==='live'){status('Connecting to Digitraffic…');poll();}
  else if(mode==='demo'){rows=demoRows(Date.now());status('Demo · synthetic data, not real trains','demo');render(true);}
  else status('Replay · select a departure date and train number','demo');
}
for(const m of ['live','replay','demo'])$(m).addEventListener('click',()=>{if(mode!==m)switchMode(m);});
$('date').value=localDate();$('date').max=localDate();
$('history-form').addEventListener('submit',async e=>{
  e.preventDefault();if(mode!=='replay'||request)return;
  const date=$('date').value,train=Number($('number').value);let url;
  try{url=historyPath(date,train);if(date>localDate())throw new Error('Choose today or an earlier date.');}catch(err){status(err.message,'error');return;}
  stopPlayback();stopSound();history=[];rows=[];selected=null;map.track([]);$('playback').hidden=true;render(true);
  const token=epoch,controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),15_000);status('Loading historical GPS…');
  try{
    const data=await get(url,controller.signal);
    if(token!==epoch)return;
    history=historyRows(data,date,train);
    if(!history.length){status('No GPS observations for this departure date and train','error');return;}
    cursor=history[0].ms;map.track(history);$('playback').hidden=false;replayFrame();void refreshStations();
  }catch(err){if(token===epoch)status('Could not load journey · '+err.message,'error');}
  finally{clearTimeout(timeout);if(request===controller)request=null;}
});
$('play').addEventListener('click',()=>{
  if(!history.length)return;if(playing){stopPlayback();return;}
  if(cursor>=history.at(-1).ms)cursor=history[0].ms;
  playing=true;playWall=performance.now();$('play').textContent='Pause';$('play').setAttribute('aria-pressed','true');
  playTimer=setInterval(()=>{const wall=performance.now();cursor=Math.min(history.at(-1).ms,cursor+(wall-playWall)*Number($('rate').value));playWall=wall;replayFrame();if(cursor>=history.at(-1).ms)stopPlayback();},200);
});
$('seek').addEventListener('input',()=>{if(!history.length)return;cursor=history[0].ms+(history.at(-1).ms-history[0].ms)*Number($('seek').value)/1000;playWall=performance.now();replayFrame();audio.reset();});
$('rate').addEventListener('change',()=>audio.reset());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(mode==='live'&&!canPoll())pauseLive();
    if(shouldPauseReplay(true,audio.enabled))stopPlayback();
    return;
  }
  if(mode==='live'){schedule();void refreshStations();}
  if(mode==='replay'&&history.length)replayFrame();else render(true);
  if(audio.enabled)void resumeSound();
});
window.addEventListener('pagehide',()=>{clearTimeout(pollTimer);cancelFetch();cancelMetadata();stopPlayback();stopSound();ready=false;});
window.addEventListener('pageshow',e=>{if(e.persisted&&mode==='live')schedule();});
setInterval(()=>{if(document.hidden)return;if(mode==='demo')rows=demoRows(Date.now());if(mode!=='replay')render();},5000);
const params=new URLSearchParams(location.search);
const initialMode=params.get('mode')==='demo'?'demo':'live';
if(initialMode==='demo'||params.get('tracks')==='off')$('show-tracks').checked=false;
map.setTracks($('show-tracks').checked);map.setStationVisibility($('show-stations').checked);
switchMode(initialMode);
if(params.get('view')==='3d')map.changeView('3d');
