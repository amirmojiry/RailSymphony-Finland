import {project,classify,splitTrack} from './core.mjs';
const NS='http://www.w3.org/2000/svg';
const svg=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
// Finland, Natural Earth 1:110m admin-0 countries, public domain.
// Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
const boundary=[[28.59193,69.064777],[28.445944,68.364613],[29.977426,67.698297],[29.054589,66.944286],[30.21765,65.80598],[29.54443,64.948672],[30.444685,64.204453],[30.035872,63.552814],[31.516092,62.867687],[31.139991,62.357693],[30.211107,61.780028],[28.07,60.50352],[28.070002,60.503519],[28.069998,60.503517],[26.255173,60.423961],[24.496624,60.057316],[22.869695,59.846373],[22.290764,60.391921],[21.322244,60.72017],[21.544866,61.705329],[21.059211,62.607393],[21.536029,63.189735],[22.442744,63.81781],[24.730512,64.902344],[25.398068,65.111427],[25.294043,65.534346],[23.903379,66.006927],[23.56588,66.396051],[23.539473,67.936009],[21.978535,68.616846],[20.645593,69.106247],[21.244936,69.370443],[22.356238,68.841741],[23.66205,68.891247],[24.735679,68.649557],[25.689213,69.092114],[26.179622,69.825299],[27.732292,70.164193],[29.015573,69.766491],[28.59193,69.064777]];
// Approximate city-label locations, not station or track coordinates.
const cities=[['Helsinki',24.94,60.17],['Turku',22.27,60.45],['Tampere',23.77,61.50],['Vaasa',21.62,63.10],['Seinäjoki',22.84,62.79],['Pori',21.80,61.49],['Jyväskylä',25.75,62.24],['Kuopio',27.68,62.89],['Joensuu',29.76,62.60],['Oulu',25.47,65.01],['Rovaniemi',25.73,66.50],['Kajaani',27.73,64.23],['Kouvola',26.70,60.87],['Kemi',24.56,65.74],['Kemijärvi',27.43,66.71]];
const pathFor=pts=>pts.map(([lon,lat],i)=>(i?'L':'M')+project(lon,lat).map(x=>x.toFixed(2)).join(' ')).join(' ');
export function createMap(onSelect) {
  const markers=document.getElementById('markers'), route=document.getElementById('route'), grid=document.getElementById('grid'), land=document.getElementById('land'), stations=document.getElementById('stations');
  const nodes=new Map();
  for(let lon=20;lon<=32;lon+=2){const [x]=project(lon,60);grid.append(svg('line',{x1:x,x2:x,y1:12,y2:748}));}
  for(let lat=60;lat<=70;lat+=2){const [,y]=project(20,lat);grid.append(svg('line',{x1:12,x2:628,y1:y,y2:y}));}
  land.append(svg('path',{d:pathFor(boundary)+' Z'}));
  for(const [name,lon,lat] of cities){const [x,y]=project(lon,lat);const label=svg('text',{x:x+5,y:y-5});label.textContent=name;stations.append(svg('circle',{cx:x,cy:y,r:2}),label);}
  function render(rows,now,selected){
    const visible=rows.filter(r=>classify(r,now)!=='expired');
    const ids=new Set(visible.map(r=>r.id));
    for(const [id,node] of nodes)if(!ids.has(id)){node.remove();nodes.delete(id);}
    for(const r of visible){
      let node=nodes.get(r.id);
      if(!node){
        node=svg('g',{role:'button',tabindex:'0'});
        node.append(svg('circle',{r:14,class:'hit'}),svg('circle',{r:10,class:'halo'}),svg('circle',{r:4.7,class:'dot'}),svg('title'));
        node.addEventListener('click',()=>onSelect(r.id));
        node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(r.id);}});
        markers.append(node);nodes.set(r.id,node);
      }
      const state=classify(r,now), [x,y]=project(r.lon,r.lat);
      node.setAttribute('class','marker '+state+(r.id===selected?' selected':''));
      node.style.transform='translate('+x+'px,'+y+'px)';
      const text='Train '+r.train+', '+Math.round(r.speed)+' km/h, '+state;
      node.setAttribute('aria-label',text);node.setAttribute('aria-pressed',String(r.id===selected));node.lastChild.textContent=text;
    }
  }
  function track(rows){route.replaceChildren();for(const segment of splitTrack(rows))if(segment.length>1)route.append(svg('path',{d:pathFor(segment.map(r=>[r.lon,r.lat]))}));}
  return {render,track};
}
