import {API,POLL_MS,FRESH_MS,MAX_AGE_MS,normalize,latest,classify,summarize,historyPath,historyRows,atTime,retryDelay,demoRows,localDate,formatTime} from './core.mjs';
import {createMap} from './map.mjs';
import {createAudio} from './audio.mjs';
const $=id=>document.getElementById(id);
let mode='live',rows=[],history=[],cursor=0,selected=null,request=null,pollTimer=null,failures=0,lastSuccess=0,nextPollAt=0,ready=false,playing=false,playTimer=null,playWall=0,epoch=0;
const map=createMap(selectTrain);
function selectTrain(id){selected=id;render(true);if($('scope').value==='selected')audio.reset();}
const status=(text,state='')=>{$('status').textContent=text;$('status').dataset.state=state;};
const now=()=>mode==='replay'?cursor:Date.now();
const bars=Array.from({length:36},()=>document.createElement('span'));$('wave').append(...bars);
const audio=createAudio(()=>({rows,now:now(),style:$('style').value,scope:$('scope').value,selected,allow:mode==='live'?ready&&Date.now()-lastSuccess<=FRESH_MS:mode==='demo'||(mode==='replay'&&playing)}),(bpm,active,step,events)=>{
  $('wave').classList.toggle('active',active);
  for(let i=0;i<bars.length;i++)bars[i].style.height=active?(16+65*Math.abs(Math.sin(i*.7+step)*Math.cos(i*.19+step*.4)))+'%':'12%';
  $('tempo').textContent=bpm===null?'—':String(bpm);
  $('sounding').textContent=active?events.map(e=>'#'+e.train+' '+e.role).join(' · '):'No notes playing';
});
function stopSound(){audio.stop();$('sound').setAttribute('aria-pressed','false');$('sound').textContent='Enable sound';$('sound-note').textContent='Sound is off. Enable sound to hear original notes generated from train speeds and locations.';}
$('sound').addEventListener('click',async()=>{
  if(audio.enabled){stopSound();return;}
  $('sound').disabled=true;
  try{if(await audio.start()){$('sound').setAttribute('aria-pressed','true');$('sound').textContent='Mute sound';$('sound-note').textContent='Sound enabled. Fresh moving trains create notes; missing or paused data is silent.';}}
  catch(e){$('sound-note').textContent='Could not start audio: '+e.message;}finally{$('sound').disabled=false;}
});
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
  const t=now(),visible=rows.filter(r=>classify(r,t)!=='expired'),metrics=summarize(rows,t);
  $('count').textContent=String(metrics.count);$('moving').textContent=String(metrics.moving);$('speed').textContent=metrics.mean??'—';
  map.render(visible,t,selected);
  const r=visible.find(r=>r.id===selected);
  $('detail-title').textContent=r?'Train '+r.train:'Select a train';
  $('detail').textContent=r?(mode==='demo'?'Synthetic observation · ':'')+displayRow(r)+' · '+r.date+' · '+formatTime(r.ms)+' (Finland) · '+r.lat.toFixed(4)+', '+r.lon.toFixed(4):'Choose a marker or a train in the list to inspect its latest observation.';
  const query=$('search').value.trim(),filter=$('filter').value;
  const listed=visible.filter(r=>(!query||String(r.train).includes(query))&&(filter==='all'||classify(r,t)===filter));
  $('list-count').textContent=listed.length+' observation'+(listed.length===1?'':'s');
  const key=listed.map(r=>r.id+':'+r.ms+':'+classify(r,t)+':'+(r.id===selected)).join('|');
  if(force||key!==lastListKey){
    const focused=document.activeElement?.dataset?.id;
    const nodes=listed.map(r=>{const b=document.createElement('button'),name=document.createElement('span'),info=document.createElement('span');name.textContent='Train '+r.train;info.textContent=Math.round(r.speed)+' km/h · '+classify(r,t);b.dataset.id=r.id;b.type='button';b.setAttribute('aria-pressed',String(r.id===selected));b.append(name,info);b.addEventListener('click',()=>selectTrain(r.id));return b;});
    $('trains').replaceChildren(...nodes);if(focused)nodes.find(n=>n.dataset.id===focused)?.focus({preventScroll:true});lastListKey=key;
  }
}
$('search').addEventListener('input',()=>render(true));$('filter').addEventListener('change',()=>render(true));
function cancelFetch(){request?.abort();request=null;}
async function get(url, signal){
  const response=await fetch(url,{headers:{Accept:'application/json','Digitraffic-User':'RailSymphony-Finland/0.1'},credentials:'omit',signal});
  if(!response.ok){const e=new Error('HTTP '+response.status);e.retryAfter=response.headers.get('Retry-After');throw e;}
  const raw=await response.json();const data=normalize(raw);
  if(raw.length&&!data.length)throw new Error('Unexpected GPS data format');
  return data;
}
function schedule(){clearTimeout(pollTimer);if(mode==='live'&&!document.hidden&&!request)pollTimer=setTimeout(poll,Math.max(0,nextPollAt-Date.now()));}
async function poll(){
  if(mode!=='live'||document.hidden||request)return;
  if(Date.now()<nextPollAt){schedule();return;}
  nextPollAt=Date.now()+POLL_MS;
  const token=epoch,controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),10_000);let delay=POLL_MS;
  try{
    const data=await get(API+'/latest',controller.signal);
    if(token!==epoch||mode!=='live'||request!==controller||document.hidden)return;
    rows=latest(data);lastSuccess=Date.now();ready=true;failures=0;
    status('Live GPS · refreshed '+formatTime(lastSuccess).split(', ').at(-1)+' Finnish time','live');render();
  }catch(e){
    if(token!==epoch||mode!=='live'||request!==controller||document.hidden)return;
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
  const span=history.at(-1).ms-history[0].ms;
  $('seek').value=span?String(Math.round((cursor-history[0].ms)/span*1000)):'0';
  $('replay-time').textContent=formatTime(cursor)+' (FI)';
  status('Replay · '+formatTime(cursor)+' · historical GPS', 'demo');
  render();
}
function switchMode(next){
  ++epoch;cancelFetch();clearTimeout(pollTimer);stopPlayback();stopSound();
  mode=next;rows=[];history=[];selected=null;ready=false;lastSuccess=0;failures=0;lastListKey='';
  for(const m of ['live','replay','demo'])$(m).setAttribute('aria-pressed',String(m===mode));
  $('replay-panel').hidden=mode!=='replay';$('playback').hidden=true;$('map-title').textContent=mode==='live'?'Live rail activity':mode==='demo'?'Synthetic demo':'Historical journey';
  map.track([]);$('map').classList.toggle('replaying',mode==='replay');render(true);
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
    cursor=history[0].ms;map.track(history);$('playback').hidden=false;replayFrame();
  }catch(err){if(token===epoch)status('Could not load journey · '+err.message,'error');}
  finally{clearTimeout(timeout);if(request===controller)request=null;}
});
$('play').addEventListener('click',()=>{
  if(!history.length)return;if(playing){stopPlayback();return;}
  if(cursor>=history.at(-1).ms)cursor=history[0].ms;
  playing=true;playWall=performance.now();$('play').textContent='Pause';$('play').setAttribute('aria-pressed','true');
  playTimer=setInterval(()=>{const wall=performance.now();cursor=Math.min(history.at(-1).ms,cursor+(wall-playWall)*Number($('rate').value));playWall=wall;replayFrame();if(cursor>=history.at(-1).ms)stopPlayback();},200);
});
$('seek').addEventListener('input',()=>{if(!history.length)return;cursor=history[0].ms+(history.at(-1).ms-history[0].ms)*Number($('seek').value)/1000;playWall=performance.now();replayFrame();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(pollTimer);if(mode==='live'){cancelFetch();ready=false;status('Live feed paused while tab is hidden','');}stopPlayback();stopSound();}
  else if(mode==='live'){schedule();}
});
window.addEventListener('pagehide',()=>{clearTimeout(pollTimer);cancelFetch();stopPlayback();stopSound();});
setInterval(()=>{if(document.hidden)return;if(mode==='demo')rows=demoRows(Date.now());if(mode!=='replay')render();},5000);
switchMode('live');
