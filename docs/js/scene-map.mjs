import {createMap} from './map.mjs';
import {createScene} from './scene-webgl.mjs';
import {orbitCamera,geoPoint,panOrbitCamera} from './scene-math.mjs';
import {classify} from './core.mjs';

// Adapter preserves the existing app/polling/audio interface. Only the active view draws.
export function createSceneMap(onSelect){
  const $=id=>document.getElementById(id),flat=createMap(onSelect),canvas=$('scene-canvas'),stage=$('scene-stage');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let scene=null,view='2d',failed=false,rows=[],now=0,selected=null,active=[],stations=new Map(),history=[],tracks=false,stationVisible=true,camera=orbitCamera(),follow=false,orbit=false,cinema=false,frame=0,lastFrame=0,drag=null,gpsOnly=false;
  const data=()=>({rows,now,selected,active,gpsOnly});
  const selection=()=>rows.find(r=>r.id===selected&&classify(r,now)!=='expired');
  function stopOrbit(){orbit=false;cancelAnimationFrame(frame);frame=0;lastFrame=0;}
  function sync(){
    $('view-2d').setAttribute('aria-pressed',String(view==='2d'));$('view-3d').setAttribute('aria-pressed',String(view==='3d'));
    $('view-3d').disabled=failed;$('map').hidden=view!=='2d';$('flat-controls').hidden=view!=='2d';
    if(view==='3d'){
      const message=gpsOnly?'Perspective WebGL · dots mark sampled GPS positions.':'Perspective WebGL · stylized models at observed GPS positions.';
      if($('scene-message').textContent!==message)$('scene-message').textContent=message;
    }
    $('follow').hidden=view!=='2d';$('track-status').hidden=view!=='2d';
    stage.hidden=view!=='3d';$('scene-controls').hidden=view!=='3d';
    $('scene-follow').disabled=!selection();$('scene-follow').setAttribute('aria-pressed',String(follow));
    $('scene-orbit').disabled=reduced.matches;$('scene-orbit').setAttribute('aria-pressed',String(orbit));
    $('scene-cinema').setAttribute('aria-pressed',String(cinema));
    $('scene-zoom').textContent=Number(camera.zoom.toFixed(1))+'×';
    $('scene-zoom-in').disabled=camera.zoom>=8;$('scene-zoom-out').disabled=camera.zoom<=1;
    $('workspace').classList.toggle('cinema',view==='3d'&&cinema);
  }
  function failure(message){
    failed=true;$('scene-message').textContent=message;
    changeView('2d');
  }
  function updateFollow(){
    const r=selection();if(!r){follow=false;return;}
    if(follow){const [x,,z]=geoPoint(r.lon,r.lat);camera=orbitCamera({...camera,x,z,zoom:Math.max(4,camera.zoom)});}
  }
  function refresh(){
    if(view==='3d'&&scene){updateFollow();scene.update(data(),camera);}
    else{flat.setSounding(active);flat.render(rows,now,selected);}
    sync();
  }
  function changeView(next){
    if(next==='3d'&&!failed){
      if(!scene){
        try{
          scene=createScene(canvas,$('scene-labels'),onSelect,failure,message=>$('scene-rail-status').textContent=message);
          scene.setStations(stations);scene.setStationVisibility(stationVisible);scene.setHistory(history);scene.setTheme($('scene-theme').value);scene.setRail(tracks);
        }catch(e){failed=true;$('scene-message').textContent='3D unavailable: '+e.message+'. Using 2D.';sync();return false;}
      }
      view='3d';
      sync();updateFollow();scene.update(data(),camera);scene.setRail(tracks);scene.activate(true);return view==='3d';
    }
    stopOrbit();cinema=false;scene?.activate(false);view='2d';if(!failed)$('scene-message').textContent='Lightweight 2D atlas · switch to 3D for perspective.';sync();flat.setSounding(active);flat.render(rows,now,selected);return false;
  }
  function adjust(changes,manual=true){
    if(manual){follow=false;stopOrbit();}
    camera=orbitCamera({...camera,...changes});scene?.setCamera(camera);sync();
  }
  function pan(dx,dz){adjust(panOrbitCamera(camera,dx,dz));}
  function loop(t){
    frame=0;if(!orbit||view!=='3d'||document.hidden||reduced.matches)return;
    if(!lastFrame)lastFrame=t;
    if(t-lastFrame>=33){const dt=Math.min(.1,(t-lastFrame)/1000);lastFrame=t;camera=orbitCamera({...camera,azimuth:camera.azimuth+dt*9});scene?.setCamera(camera);}
    frame=requestAnimationFrame(loop);
  }
  function toggleOrbit(){
    if(reduced.matches)return;
    if(orbit)stopOrbit();else{orbit=true;lastFrame=0;frame=requestAnimationFrame(loop);}sync();
  }
  $('view-2d').addEventListener('click',()=>changeView('2d'));$('view-3d').addEventListener('click',()=>changeView('3d'));
  for(const [id,fn] of [
    ['scene-left',()=>adjust({azimuth:camera.azimuth-15})],['scene-right',()=>adjust({azimuth:camera.azimuth+15})],
    ['scene-tilt-up',()=>adjust({elevation:camera.elevation+10})],['scene-tilt-down',()=>adjust({elevation:camera.elevation-10})],
    ['scene-zoom-in',()=>adjust({zoom:camera.zoom*1.5},false)],['scene-zoom-out',()=>{follow=false;adjust({zoom:camera.zoom/1.5},false);}],
    ['scene-reset',()=>adjust(orbitCamera())]
  ])$(id).addEventListener('click',fn);
  $('scene-follow').addEventListener('click',()=>{if(!selection())return;follow=!follow;refresh();});
  $('scene-orbit').addEventListener('click',toggleOrbit);
  $('scene-cinema').addEventListener('click',()=>{cinema=!cinema;sync();scene?.draw();});
  $('scene-theme').addEventListener('change',()=>scene?.setTheme($('scene-theme').value));
  canvas.addEventListener('keydown',e=>{
    const step=70/camera.zoom;
    const actions={ArrowLeft:()=>e.shiftKey?pan(-step,0):adjust({azimuth:camera.azimuth-15}),ArrowRight:()=>e.shiftKey?pan(step,0):adjust({azimuth:camera.azimuth+15}),ArrowUp:()=>e.shiftKey?pan(0,-step):adjust({elevation:camera.elevation+10}),ArrowDown:()=>e.shiftKey?pan(0,step):adjust({elevation:camera.elevation-10}),'+':()=>adjust({zoom:camera.zoom*1.5},false),'=':()=>adjust({zoom:camera.zoom*1.5},false),'-':()=>{follow=false;adjust({zoom:camera.zoom/1.5},false);},Home:()=>adjust(orbitCamera())};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();}
  });
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0||drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:camera,moved:false,pan:e.shiftKey||$('scene-drag').value==='pan'};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){if(drag.pan){const scale=760/(Math.max(1,canvas.clientHeight)*drag.start.zoom);adjust(panOrbitCamera(drag.start,-dx*scale,-dy*scale));}else adjust({azimuth:drag.start.azimuth-dx*.35,elevation:drag.start.elevation+dy*.22});}});
  canvas.addEventListener('pointerup',e=>{if(drag?.id!==e.pointerId)return;if(!drag.moved)scene?.pick(e.clientX,e.clientY);drag=null;});
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
  canvas.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();follow=false;adjust({zoom:camera.zoom*(e.deltaY<0?1.2:1/1.2)},false);},{passive:false});
  reduced.addEventListener('change',()=>{if(reduced.matches)stopOrbit();sync();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;lastFrame=0;}else if(view==='3d'){scene?.draw();if(orbit&&!frame)frame=requestAnimationFrame(loop);}});
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(view==='3d')scene?.draw();}).observe(stage);else window.addEventListener('resize',()=>scene?.draw());
  function render(input,time,id,historical){rows=input;now=time;selected=id;gpsOnly=historical;refresh();}
  function setSounding(ids){if(active.length===ids.length&&active.every((id,i)=>id===ids[i]))return;active=ids;if(view==='3d')scene?.update(data());else flat.setSounding(ids);}
  function setTracks(value){tracks=value;flat.setTracks(value);if(view==='3d')scene?.setRail(value);else if(scene&&!value)scene.setRail(false);}
  function setStations(value){stations=value;flat.setStations(value);scene?.setStations(value);}
  function setStationVisibility(value){stationVisible=value;flat.setStationVisibility(value);scene?.setStationVisibility(value);}
  function track(value){history=value;flat.track(value);scene?.setHistory(value);}
  function reset(){follow=false;stopOrbit();camera=orbitCamera();rows=[];selected=null;flat.reset();refresh();}
  sync();
  return {render,setSounding,setTracks,setStations,setStationVisibility,track,reset,changeView};
}
