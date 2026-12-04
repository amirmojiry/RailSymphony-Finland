import {project,unproject,classify,splitTrack} from './core.mjs';
import {camera,cameraBox,zoomCamera,panCamera,TRACKS_URL,TRACK_FRAME,WORLD_MAP_FRAME,
  GLOBE_ZOOM,WORLD_ZOOM,MIN_ZOOM,MAX_ZOOM,FOCUS_ZOOM,DETAIL_ZOOM} from './atlas.mjs';
import {EARTH_IMAGE,EARTH_CENTER,EARTH_FRAME,turnEarth,globePoint,createGlobe} from './earth.mjs';
import {createLocalMap} from './local-map.mjs';
const NS='http://www.w3.org/2000/svg';
const svg=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
import {boundary,cities} from './geography.mjs';
const pathFor=pts=>pts.map(([lon,lat],i)=>(i?'L':'M')+project(lon,lat).map(x=>x.toFixed(2)).join(' ')).join(' ');
const trackCredit='Official mapped railway tracks · Väylävirasto';
export function createMap(onSelect) {
  const $=id=>document.getElementById(id);
  const root=$('map'),markers=$('markers'), route=$('route'), grid=$('grid'), land=$('land'), stations=$('stations'), official=$('official-stations'), rail=$('rail-layer');
  const nodes=new Map();
  let view=camera(),follow=false,selection=null,active=new Set(),trackImage=null,trackState='off',trackVisible=false,stationVisible=true,drag=null;
  let showAerial=false,mapVisible=true,earthCenter=EARTH_CENTER,earthDraw=null,earthStarted=false,observations=[],globeFrame=0,localRailStatus='';
  const global=svg('image',{...WORLD_MAP_FRAME,preserveAspectRatio:'none',class:'world-image'});
  const worldLabel=svg('text',{class:'world-label'});
  worldLabel.textContent='Finland';
  const globe=svg('g',{class:'globe-layer'}),sheet=svg('foreignObject',EARTH_FRAME);
  const sphere=document.createElement('canvas');sphere.width=sphere.height=420;sphere.className='earth-canvas';
  const finland=svg('circle',{r:5,class:'globe-finland'}),globeLabel=svg('text',{class:'world-label'});
  globeLabel.textContent='Finland';
  sheet.append(sphere);globe.append(sheet,finland,globeLabel);
  const aerial=svg('g',{'aria-hidden':true}),closeTracks=svg('g',{'aria-hidden':true});
  grid.before(global);land.after(aerial);rail.after(closeTracks,worldLabel);markers.before(globe);
  const local=createLocalMap(aerial,closeTracks,attrs=>svg('image',attrs),{
    aerial:message=>{
      const status=$('aerial-status');
      status.hidden=!message;
      if(status.textContent!==message)status.textContent=message;
    },
    tracks:message=>{localRailStatus=message;updateRailStatus();}
  });
  const isGlobe=()=>view.zoom<=GLOBE_ZOOM;
  function globePaint(){
    globeFrame=0;if(!isGlobe()||!earthDraw)return;
    earthDraw(earthCenter);
  }
  for(let lon=20;lon<=32;lon+=2){const [x]=project(lon,60);grid.append(svg('line',{x1:x,x2:x,y1:12,y2:748}));}
  for(let lat=60;lat<=70;lat+=2){const [,y]=project(20,lat);grid.append(svg('line',{x1:12,x2:628,y1:y,y2:y}));}
  land.append(svg('path',{d:pathFor(boundary)+' Z'}));
  for(const [name,lon,lat] of cities){const [x,y]=project(lon,lat);const label=svg('text',{x:x+5,y:y-5});label.textContent=name;stations.append(svg('circle',{cx:x,cy:y,r:2}),label);}
  function applyCamera(){
    const globeView=isGlobe(),wide=view.zoom<1,detail=view.zoom>=DETAIL_ZOOM;
    root.setAttribute('viewBox',globeView?'0 0 640 760':cameraBox(view).join(' '));
    root.classList.toggle('world-context',wide&&!globeView);
    root.classList.toggle('globe-context',globeView);
    for(const layer of [land,route])layer.style.visibility=globeView?'hidden':'';
    for(const layer of [grid,stations,official])layer.style.visibility=globeView||detail?'hidden':'';
    global.style.display=wide&&!globeView?'':'none';globe.style.display=globeView?'':'none';
    if(wide&&!globeView&&!global.hasAttribute('href'))global.setAttribute('href',EARTH_IMAGE);
    worldLabel.style.display=wide&&!globeView?'':'none';
    const [labelX,labelY]=project(26,64);
    worldLabel.setAttribute('transform','translate('+labelX+' '+labelY+') scale('+(1/view.zoom)+')');
    if(globeView){
      if(!earthStarted){
        earthStarted=true;
        createGlobe(sphere).then(draw=>{earthDraw=draw;globePaint();}).catch(()=>{
          if(isGlobe())$('map-scale').textContent='Globe map unavailable. Zoom in to return to the atlas.';
        });
      }else if(!globeFrame)globeFrame=requestAnimationFrame(globePaint);
      const location=globePoint(26,64,earthCenter);
      for(const node of [globeLabel,finland])node.style.visibility=location.front?'':'hidden';
      finland.setAttribute('cx',location.x);finland.setAttribute('cy',location.y);
      globeLabel.setAttribute('x',location.x+10);globeLabel.setAttribute('y',location.y-8);
    }
    rail.style.display=trackVisible&&!globeView&&view.zoom<DETAIL_ZOOM?'':'none';
    local.update(view,mapVisible&&showAerial,mapVisible&&trackVisible);
    updateRailStatus();
    root.classList.toggle('zoomed',view.zoom>1.01);
    root.classList.toggle('local-context',detail);
    root.classList.toggle('station-labels',view.zoom>=4&&view.zoom<DETAIL_ZOOM);
    root.style.setProperty('--map-inverse-zoom',String(1/view.zoom));
    for(const row of observations){
      const node=nodes.get(row.id);
      const point=globeView?globePoint(row.lon,row.lat,earthCenter):null;
      const [x,y]=point?[point.x,point.y]:project(row.lon,row.lat);
      node.style.visibility=point&&!point.front?'hidden':'';
      node.setAttribute('aria-hidden',String(!!point&&!point.front));
      node.setAttribute('tabindex',point&&!point.front?'-1':'0');
      node.style.transform='translate('+x+'px,'+y+'px)';
      node.firstChild.setAttribute('transform','scale('+(globeView?.65:wide?.7/view.zoom:1/view.zoom)+')');
    }
    $('zoom-level').textContent=globeView?'Globe':view.zoom<1?'World':Number(view.zoom.toFixed(1))+'×';
    $('map-scale').textContent=globeView?'Earth globe · drag or use the arrow keys to rotate.':wide?'World map · Finland is highlighted.':view.zoom>=DETAIL_ZOOM?'Local map · use Follow selected to center on a train.':'Finland atlas · zoom out to the world or globe.';
    $('zoom-in').disabled=view.zoom>=MAX_ZOOM;$('zoom-out').disabled=view.zoom<=MIN_ZOOM;
    for(const id of ['pan-left','pan-right','pan-up','pan-down'])$(id).disabled=false;
    $('follow').setAttribute('aria-pressed',String(follow));$('follow').disabled=!selection;
  }
  function manual(next){
    follow=false;
    if(next.zoom<1&&next.zoom>GLOBE_ZOOM&&(view.x!==next.x||view.y!==next.y)){
      const [lon,lat]=unproject(next.x,next.y);
      earthCenter=turnEarth({lon,lat},0,0);
    }
    view=next;applyCamera();
  }
  function zoom(factor,anchorX,anchorY){
    if(isGlobe()&&factor>1){view=camera(...project(earthCenter.lon,earthCenter.lat),WORLD_ZOOM);applyCamera();return;}
    const previous=view;
    view=view.zoom<1&&factor>1&&anchorX===undefined
      ?camera(...project(earthCenter.lon,earthCenter.lat),view.zoom*factor)
      :zoomCamera(view,factor,anchorX,anchorY);
    if(previous.zoom>=1&&view.zoom<1){
      const [lon,lat]=unproject(previous.x,previous.y);
      earthCenter=turnEarth({lon,lat},0,0);
      follow=false;
    }
    if(follow&&!isGlobe()&&selection){
      view=camera(...project(selection.lon,selection.lat),view.zoom);
    }
    applyCamera();
  }
  function pan(dx,dy){
    if(isGlobe()){earthCenter=turnEarth(earthCenter,dx*100,-dy*80);applyCamera();return;}
    manual(panCamera(view,dx*640/view.zoom,dy*760/view.zoom));
  }
  function followSelection(){
    if(!selection){follow=false;return;}
    const [x,y]=project(selection.lon,selection.lat);view=camera(x,y,view.zoom);
  }
  function showWorld(){follow=false;earthCenter=EARTH_CENTER;view=camera(320,380,WORLD_ZOOM);applyCamera();}
  function showGlobe(){earthCenter=EARTH_CENTER;manual(camera(320,380,GLOBE_ZOOM));}
  $('zoom-in').addEventListener('click',()=>zoom(1.5));
  $('zoom-out').addEventListener('click',()=>zoom(1/1.5));
  $('map-reset').addEventListener('click',()=>manual(camera()));
  for(const [id,dx,dy] of [['pan-left',-.22,0],['pan-right',.22,0],['pan-up',0,-.22],['pan-down',0,.22]])$(id).addEventListener('click',()=>pan(dx,dy));
  $('follow').addEventListener('click',()=>{
    if(!selection)return;
    follow=!follow;
    if(follow)view=camera(...project(selection.lon,selection.lat),Math.max(FOCUS_ZOOM,view.zoom));
    applyCamera();
  });
  root.addEventListener('keydown',e=>{
    if(e.target!==root)return;
    const actions={'+':()=>zoom(1.5),'=':()=>zoom(1.5),'-':()=>zoom(1/1.5),ArrowLeft:()=>pan(-.22,0),ArrowRight:()=>pan(.22,0),ArrowUp:()=>pan(0,-.22),ArrowDown:()=>pan(0,.22),Home:()=>manual(camera())};
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();}
  });
  function screenPoint(e){
    const matrix=root.getScreenCTM();if(!matrix)return null;
    const p=root.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(matrix.inverse());
  }
  root.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest?.('.marker'))return;
    const matrix=root.getScreenCTM();if(!matrix)return;
    const inv=matrix.inverse();drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:view,inv,earth:earthCenter};root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(isGlobe()){
      const w=root.getBoundingClientRect().width;
      earthCenter=turnEarth(drag.earth,-dx/Math.max(1,w)*150,dy/Math.max(1,w)*125);applyCamera();return;
    }
    manual(panCamera(drag.start,-(drag.inv.a*dx+drag.inv.c*dy),-(drag.inv.b*dx+drag.inv.d*dy)));
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
  root.addEventListener('wheel',e=>{
    if(!e.ctrlKey)return;const p=screenPoint(e);if(!p)return;e.preventDefault();
    follow=false;zoom(e.deltaY<0?1.25:.8,p.x,p.y);
  },{passive:false});
  function updateRailStatus(){
    const status=$('track-status');
    let message;
    if(!trackVisible)message='Rail network hidden. Enable Rail network to show official tracks.';
    else if(isGlobe())message='Zoom in to see official rail tracks.';
    else if(view.zoom>=DETAIL_ZOOM)message=localRailStatus||'Loading local official rail detail…';
    else if(trackState==='loaded')message=trackCredit;
    else if(trackState==='error')message='Rail network unavailable. GPS still works. Toggle Rail network to retry.';
    else message='Loading official rail network…';
    if(status.textContent!==message)status.textContent=message;
  }
  function setTracks(visible){
    trackVisible=visible;applyCamera();
    if(!visible||(trackImage&&trackState!=='error'))return;
    rail.replaceChildren();trackState='loading';updateRailStatus();
    const img=svg('image',{...TRACK_FRAME,preserveAspectRatio:'none',class:'rail-image'});
    trackImage=img;
    img.addEventListener('load',()=>{if(trackImage!==img)return;trackState='loaded';updateRailStatus();});
    img.addEventListener('error',()=>{if(trackImage!==img)return;trackState='error';img.remove();updateRailStatus();});
    rail.append(img);img.setAttribute('href',TRACKS_URL);
  }
  function setStations(index){
    const fragment=document.createDocumentFragment();
    for(const s of index.values()){
      if(!s.passenger)continue;
      const [x,y]=project(s.lon,s.lat),g=svg('g',{class:'official-station',transform:'translate('+x+' '+y+')'});
      const label=svg('text',{x:3,y:-3});label.textContent=s.name;g.append(svg('circle',{r:1.9}),label);fragment.append(g);
    }
    official.replaceChildren(fragment);
  }
  function setStationVisibility(visible){stationVisible=visible;official.style.display=stationVisible?'':'none';}
  function setSounding(ids){active=new Set(ids);for(const [id,node] of nodes)node.classList.toggle('sounding',active.has(id));}
  function render(rows,now,selected){
    const visible=rows.filter(r=>classify(r,now)!=='expired');
    observations=visible;
    const ids=new Set(visible.map(r=>r.id));
    selection=visible.find(r=>r.id===selected)??null;
    if(!selection)follow=false;else if(follow)followSelection();
    for(const [id,node] of nodes)if(!ids.has(id)){node.remove();nodes.delete(id);}
    for(const r of visible){
      let node=nodes.get(r.id);
      if(!node){
        node=svg('g',{role:'button',tabindex:'0'});
        const symbol=svg('g');symbol.append(svg('circle',{r:14,class:'hit'}),svg('circle',{r:10,class:'halo'}),svg('circle',{r:8,class:'note-ring'}),svg('circle',{r:4.7,class:'dot'}));
        node.append(symbol,svg('title'));
        node.addEventListener('click',()=>onSelect(r.id));
        node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(r.id);}});
        markers.append(node);nodes.set(r.id,node);
      }
      const state=classify(r,now);
      node.setAttribute('class','marker '+state+(r.id===selected?' selected':'')+(active.has(r.id)?' sounding':''));
      const text=(r.label??'Train '+r.train)+', '+Math.round(r.speed)+' km/h, '+state;
      node.setAttribute('aria-label',text);node.setAttribute('aria-pressed',String(r.id===selected));node.lastChild.textContent=text;
    }
    applyCamera();
  }
  function track(rows){route.replaceChildren();for(const segment of splitTrack(rows))if(segment.length>1)route.append(svg('path',{d:pathFor(segment.map(r=>[r.lon,r.lat]))}));}
  function setAerial(value){showAerial=value;applyCamera();}
  function setVisible(value){mapVisible=value;applyCamera();}
  function center(){return isGlobe()?[earthCenter.lon,earthCenter.lat]:unproject(view.x,view.y);}
  function reset(){selection=null;manual(camera());}
  applyCamera();
  return {render,track,reset,setTracks,setStations,setStationVisibility,setSounding,setAerial,setVisible,center,showWorld,showGlobe};
}
