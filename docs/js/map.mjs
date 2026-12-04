import {project,classify,splitTrack} from './core.mjs';
import {camera,cameraBox,zoomCamera,panCamera,TRACKS_URL,TRACK_FRAME} from './atlas.mjs';
const NS='http://www.w3.org/2000/svg';
const svg=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
// Finland, Natural Earth 1:110m admin-0 countries, public domain.
// Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
const boundary=[[28.59193,69.064777],[28.445944,68.364613],[29.977426,67.698297],[29.054589,66.944286],[30.21765,65.80598],[29.54443,64.948672],[30.444685,64.204453],[30.035872,63.552814],[31.516092,62.867687],[31.139991,62.357693],[30.211107,61.780028],[28.07,60.50352],[28.070002,60.503519],[28.069998,60.503517],[26.255173,60.423961],[24.496624,60.057316],[22.869695,59.846373],[22.290764,60.391921],[21.322244,60.72017],[21.544866,61.705329],[21.059211,62.607393],[21.536029,63.189735],[22.442744,63.81781],[24.730512,64.902344],[25.398068,65.111427],[25.294043,65.534346],[23.903379,66.006927],[23.56588,66.396051],[23.539473,67.936009],[21.978535,68.616846],[20.645593,69.106247],[21.244936,69.370443],[22.356238,68.841741],[23.66205,68.891247],[24.735679,68.649557],[25.689213,69.092114],[26.179622,69.825299],[27.732292,70.164193],[29.015573,69.766491],[28.59193,69.064777]];
// Approximate city-label locations, not station or track coordinates.
const cities=[['Helsinki',24.94,60.17],['Turku',22.27,60.45],['Tampere',23.77,61.50],['Vaasa',21.62,63.10],['Seinäjoki',22.84,62.79],['Pori',21.80,61.49],['Jyväskylä',25.75,62.24],['Kuopio',27.68,62.89],['Joensuu',29.76,62.60],['Oulu',25.47,65.01],['Rovaniemi',25.73,66.50],['Kajaani',27.73,64.23],['Kouvola',26.70,60.87],['Kemi',24.56,65.74],['Kemijärvi',27.43,66.71]];
const pathFor=pts=>pts.map(([lon,lat],i)=>(i?'L':'M')+project(lon,lat).map(x=>x.toFixed(2)).join(' ')).join(' ');
export function createMap(onSelect) {
  const $=id=>document.getElementById(id);
  const root=$('map'),markers=$('markers'), route=$('route'), grid=$('grid'), land=$('land'), stations=$('stations'), official=$('official-stations'), rail=$('rail-layer');
  const nodes=new Map();
  let view=camera(),follow=false,selection=null,active=new Set(),trackImage=null,trackState='off',trackVisible=false,stationVisible=true,drag=null;
  for(let lon=20;lon<=32;lon+=2){const [x]=project(lon,60);grid.append(svg('line',{x1:x,x2:x,y1:12,y2:748}));}
  for(let lat=60;lat<=70;lat+=2){const [,y]=project(20,lat);grid.append(svg('line',{x1:12,x2:628,y1:y,y2:y}));}
  land.append(svg('path',{d:pathFor(boundary)+' Z'}));
  for(const [name,lon,lat] of cities){const [x,y]=project(lon,lat);const label=svg('text',{x:x+5,y:y-5});label.textContent=name;stations.append(svg('circle',{cx:x,cy:y,r:2}),label);}
  function applyCamera(){
    root.setAttribute('viewBox',cameraBox(view).join(' '));
    root.classList.toggle('zoomed',view.zoom>1.01);
    root.classList.toggle('station-labels',view.zoom>=4);
    root.style.setProperty('--map-inverse-zoom',String(1/view.zoom));
    for(const node of nodes.values())node.firstChild.setAttribute('transform','scale('+(1/view.zoom)+')');
    $('zoom-level').textContent=Number(view.zoom.toFixed(1))+'×';
    $('zoom-in').disabled=view.zoom>=8;$('zoom-out').disabled=view.zoom<=1;
    for(const id of ['pan-left','pan-right','pan-up','pan-down'])$(id).disabled=view.zoom<=1;
    $('follow').setAttribute('aria-pressed',String(follow));$('follow').disabled=!selection;
  }
  function manual(next){follow=false;view=next;applyCamera();}
  function zoom(factor){manual(zoomCamera(view,factor));}
  function pan(dx,dy){manual(panCamera(view,dx*640/view.zoom,dy*760/view.zoom));}
  function followSelection(){
    if(!selection){follow=false;return;}
    const [x,y]=project(selection.lon,selection.lat);view=camera(x,y,Math.max(3,view.zoom));
  }
  $('zoom-in').addEventListener('click',()=>zoom(1.5));
  $('zoom-out').addEventListener('click',()=>zoom(1/1.5));
  $('map-reset').addEventListener('click',()=>manual(camera()));
  for(const [id,dx,dy] of [['pan-left',-.22,0],['pan-right',.22,0],['pan-up',0,-.22],['pan-down',0,.22]])$(id).addEventListener('click',()=>pan(dx,dy));
  $('follow').addEventListener('click',()=>{if(!selection)return;follow=!follow;if(follow)followSelection();applyCamera();});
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
    if(view.zoom<=1||e.button!==0||e.target.closest?.('.marker'))return;
    const matrix=root.getScreenCTM();if(!matrix)return;
    const inv=matrix.inverse();drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:view,inv};root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    manual(panCamera(drag.start,-(drag.inv.a*dx+drag.inv.c*dy),-(drag.inv.b*dx+drag.inv.d*dy)));
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
  root.addEventListener('wheel',e=>{
    if(!e.ctrlKey)return;const p=screenPoint(e);if(!p)return;e.preventDefault();manual(zoomCamera(view,e.deltaY<0?1.25:.8,p.x,p.y));
  },{passive:false});
  function setTracks(visible){
    trackVisible=visible;rail.style.display=visible?'':'none';
    if(!visible){$('track-status').textContent='Official rail network layer hidden.';return;}
    if(trackImage&&trackState!=='error'){$('track-status').textContent=trackState==='loaded'?'Official generalized railway network · Väylävirasto':'Loading official rail network…';return;}
    rail.replaceChildren();trackState='loading';$('track-status').textContent='Loading official rail network…';
    const img=svg('image',{...TRACK_FRAME,preserveAspectRatio:'none',class:'rail-image'});
    trackImage=img;
    img.addEventListener('load',()=>{if(trackImage!==img)return;trackState='loaded';if(trackVisible)$('track-status').textContent='Official generalized railway network · Väylävirasto';});
    img.addEventListener('error',()=>{if(trackImage!==img)return;trackState='error';img.remove();if(trackVisible)$('track-status').textContent='Rail network unavailable. GPS still works; toggle layer off/on to retry.';});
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
      const state=classify(r,now), [x,y]=project(r.lon,r.lat);
      node.setAttribute('class','marker '+state+(r.id===selected?' selected':'')+(active.has(r.id)?' sounding':''));
      node.style.transform='translate('+x+'px,'+y+'px)';
      const text=(r.label??'Train '+r.train)+', '+Math.round(r.speed)+' km/h, '+state;
      node.setAttribute('aria-label',text);node.setAttribute('aria-pressed',String(r.id===selected));node.lastChild.textContent=text;
    }
    applyCamera();
  }
  function track(rows){route.replaceChildren();for(const segment of splitTrack(rows))if(segment.length>1)route.append(svg('path',{d:pathFor(segment.map(r=>[r.lon,r.lat]))}));}
  function reset(){selection=null;manual(camera());}
  applyCamera();
  return {render,track,reset,setTracks,setStations,setStationVisibility,setSounding};
}
