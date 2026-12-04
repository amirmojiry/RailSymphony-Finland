import {boundary,cities} from './geography.mjs';
import {geoPoint,triangulate,trainShape} from './scene-math.mjs';
import {classify,splitTrack} from './core.mjs';
import {TRACK_HEIGHT} from './atlas.mjs';
const DAY={sky:[.69,.81,.87],sea:[.30,.53,.65],land:[.50,.67,.59],edge:[.30,.45,.39],grid:[.39,.59,.69],station:[.22,.34,.40]};
const NIGHT={sky:[.045,.075,.12],sea:[.065,.13,.20],land:[.13,.25,.27],edge:[.08,.14,.18],grid:[.13,.22,.30],station:[.44,.63,.70]};
export const themeColors=theme=>theme==='day'?DAY:NIGHT;
export const STATUS={moving:[.28,.92,.68],stopped:[1,.73,.32],stale:[.62,.65,.73]};
const shade=(color,k)=>color.map(v=>Math.min(1,v*k));
const vert=(out,p,c)=>out.push(...p,...c);
function triangle(out,a,b,c,color){for(const p of [a,b,c])vert(out,p,color);}
function quad(out,a,b,c,d,color){triangle(out,a,b,c,color);triangle(out,a,c,d,color);}
function line(out,a,b,color){vert(out,a,color);vert(out,b,color);}
function box(out,x,y,z,w,h,d,color){
  const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2];
  const [A,B,C,E]=[a,b,c,e].map(p=>[p[0],y+h,p[2]]);
  quad(out,A,B,C,E,shade(color,1.08));
  quad(out,a,b,B,A,shade(color,.62));quad(out,b,c,C,B,shade(color,.78));
  quad(out,c,e,E,C,shade(color,.91));quad(out,e,a,A,E,shade(color,.70));
  quad(out,a,e,c,b,shade(color,.5));
}
const flat=boundary.map(([lon,lat])=>{const [x,,z]=geoPoint(lon,lat);return [x,z];});
let landTriangles=null;
export function baseGeometry(theme,stationIndex=new Map(),showStations=true,history=[]){
  const c=themeColors(theme),tris=[],lines=[];
  quad(tris,[-340,-8,-400],[340,-8,-400],[340,-8,400],[-340,-8,400],c.sea);
  for(const tri of (landTriangles??=triangulate(flat)))triangle(tris,...tri.map(([x,z])=>[x,0,z]),c.land);
  for(let i=0;i<flat.length-1;i++){
    const [x,z]=flat[i],[u,v]=flat[i+1];
    quad(tris,[x,-8,z],[u,-8,v],[u,0,v],[x,0,z],c.edge);
    line(lines,[x,.25,z],[u,.25,v],shade(c.land,1.25));
  }
  for(let x=-320;x<=320;x+=80)line(lines,[x,-7.8,-380],[x,-7.8,380],c.grid);
  for(let z=-380;z<=380;z+=80)line(lines,[-320,-7.8,z],[320,-7.8,z],c.grid);
  if(showStations){
    for(const s of stationIndex.values()){if(!s.passenger)continue;const [x,,z]=geoPoint(s.lon,s.lat);box(tris,x,.2,z,1.6,1.5,1.6,c.station);}
    if(!stationIndex.size)for(const [,lon,lat] of cities){const [x,,z]=geoPoint(lon,lat);box(tris,x,.2,z,2.4,1.7,2.4,c.station);}
  }
  for(const segment of splitTrack(history))for(let i=1;i<segment.length;i++){
    const a=segment[i-1],b=segment[i];
    line(lines,geoPoint(a.lon,a.lat,TRACK_HEIGHT+.005),geoPoint(b.lon,b.lat,TRACK_HEIGHT+.005),[.25,.96,.78]);
  }
  return {tris,lines};
}
export function trainGeometry(rows,now,selected,active,scale=1,gpsOnly=false){
  const tris=[],lines=[],dots=[],halos=[],points=[];
  for(const row of rows){
    const state=classify(row,now);if(state==='expired')continue;
    const position=geoPoint(row.lon,row.lat,TRACK_HEIGHT),[x,,z]=position,status=STATUS[state];
    const chosen=selected===row.id,sounding=active.has(row.id),label=row.label??'Train '+row.train;
    if(gpsOnly){
      vert(dots,position,status);
      if(chosen||sounding)vert(halos,position,chosen?[1,.86,.46]:[1,1,1]);
      points.push({id:row.id,label,position});
      continue;
    }
    const shape=trainShape(row.group),s=scale;
    const length=shape.length*s,width=shape.width*s,h=shape.height*s;
    const body=state==='stale'?STATUS.stale:shape.color;
    box(tris,x,.35,z,length+4*s,.65*s,width+4*s,status);
    box(tris,x,1*s,z,length*.93, h*.85,width,body);
    box(tris,x,1*s+h*.65,z,length*.87,h*.16,width*1.02,shape.stripe);
    box(tris,x-length*.18,1*s+h*.85,z,length*.40,h*.17,width*.80,shade(body,1.08));
    box(tris,x+length*.30,1*s+h*.35,z,length*.20,h*.38,width*1.015,[.12,.21,.27]);
    box(tris,x-length*.30,1*s+h*.35,z,length*.20,h*.38,width*1.015,[.12,.21,.27]);
    if(chosen||sounding){
      const radius=Math.max(length,width)*.76,glow=selected===row.id?[1,.86,.46]:[1,1,1];
      for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12;line(lines,[x+Math.cos(a)*radius,1.1,z+Math.sin(a)*radius],[x+Math.cos(b)*radius,1.1,z+Math.sin(b)*radius],glow);}
      line(lines,[x,h+3*s,z],[x,h+12*s,z],glow);
    }
    points.push({id:row.id,label,position:[x,h+3*s,z]});
  }
  return {tris,lines,dots,halos,points};
}
