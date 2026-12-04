import {clamp,formatTime} from './core.mjs';

const FMI='https://opendata.fmi.fi/wfs';
const GML='http://www.opengis.net/gml/3.2',DATA='http://xml.fmi.fi/schema/wfs/2.0';
const PARAMS=['t2m','ws_10min','rh'];
const radians=Math.PI/180;
const MAX_DISTANCE=65;
export function weatherURL(lon,lat,ms){
  const end=Math.floor(ms/600_000)*600_000;
  const lonSpan=MAX_DISTANCE/(111*Math.cos(lat*radians));
  const latSpan=MAX_DISTANCE/111;
  const bbox=[lon-lonSpan,lat-latSpan,lon+lonSpan,lat+latSpan].map(n=>n.toFixed(3)).join(',');
  return FMI+'?'+new URLSearchParams({service:'WFS',version:'2.0.0',request:'GetFeature',
    storedquery_id:'fmi::observations::weather::simple',bbox,starttime:new Date(end-40*60_000).toISOString(),
    endtime:new Date(end).toISOString(),parameters:PARAMS.join(','),timestep:10});
}
function distanceKm(lon,lat,lon2,lat2){
  const a=Math.sin((lat2-lat)*radians/2)**2+
    Math.cos(lat*radians)*Math.cos(lat2*radians)*Math.sin((lon2-lon)*radians/2)**2;
  return 12_742*Math.asin(Math.sqrt(clamp(a,0,1)));
}
export function nearestWeather(rows,lon,lat,asOf){
  const readings=new Map();
  for(const row of rows){
    if(!PARAMS.includes(row.parameter)||!Number.isFinite(row.value)||!Number.isFinite(row.ms)
      ||row.ms>asOf||asOf-row.ms>50*60_000||!Number.isFinite(row.lon)||!Number.isFinite(row.lat)
      ||Math.abs(row.lon)>180||Math.abs(row.lat)>90)continue;
    const key=[row.lat,row.lon,row.ms].join('/');
    let reading=readings.get(key);
    if(!reading){
      reading={ms:row.ms,km:distanceKm(lon,lat,row.lon,row.lat),values:{}};
      readings.set(key,reading);
    }
    reading.values[row.parameter]=row.value;
  }
  const ranked=[...readings.values()].filter(r=>r.km<=MAX_DISTANCE)
    .sort((a,b)=>a.km-b.km||b.ms-a.ms);
  return ranked[0]??null;
}
export function parseWeather(xml){
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.documentElement.localName!=='FeatureCollection')throw Error('Weather observations were unavailable.');
  const elements=doc.getElementsByTagNameNS(DATA,'BsWfsElement');
  const field=(node,ns,name)=>node.getElementsByTagNameNS(ns,name)[0]?.textContent.trim();
  return Array.from(elements,node=>{
    const [lat,lon]=(field(node,GML,'pos')??'').split(/\s+/).map(Number);
    const value=field(node,DATA,'ParameterValue');
    return {lat,lon,ms:Date.parse(field(node,DATA,'Time')),parameter:field(node,DATA,'ParameterName'),
      value:value?Number(value):NaN};
  });
}
export function bindWeather(getTarget){
  const button=document.getElementById('load-weather'),status=document.getElementById('weather-status');
  let pending=null;
  function reset(){
    pending?.abort();pending=null;button.disabled=false;
    status.textContent='Load observations for the selected train or map area.';
  }
  button.addEventListener('click',async()=>{
    if(pending)return;
    const target=getTarget();
    if(!target){status.textContent='Open Live or load a real historical replay to see weather.';return;}
    const {lon,lat,ms,label}=target,request=new AbortController();
    pending=request;button.disabled=true;
    status.textContent='Loading station observations near '+label+'…';
    const timer=setTimeout(()=>request.abort(),10_000);
    try{
      const response=await fetch(weatherURL(lon,lat,ms),{credentials:'omit',signal:request.signal});
      if(!response.ok)throw Error('Weather service unavailable.');
      const current=nearestWeather(parseWeather(await response.text()),lon,lat,ms);
      if(pending!==request)return;
      if(!current){status.textContent='No recent station observations within 65 km of '+label+' at '+formatTime(ms)+' (FI).';return;}
      const {values}=current,numbers=[];
      if(values.t2m!==undefined)numbers.push(values.t2m.toFixed(1)+' °C');
      if(values.ws_10min!==undefined)numbers.push('Wind '+values.ws_10min.toFixed(1)+' m/s');
      if(values.rh!==undefined)numbers.push('Humidity '+Math.round(values.rh)+'%');
      status.textContent=numbers.join(' · ')+' · Station '+Math.round(current.km)+' km from '+label+' · '+formatTime(current.ms)+' (FI)';
    }catch{if(pending===request)status.textContent='Weather observations could not be loaded. Try again.';}
    finally{
      clearTimeout(timer);
      if(pending===request){pending=null;button.disabled=false;}
    }
  });
  return {reset};
}
