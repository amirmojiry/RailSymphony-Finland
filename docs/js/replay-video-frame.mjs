import {classify,project,splitTrack} from './core.mjs';
import {WORLD,TRACK_FRAME} from './atlas.mjs';
import {boundary} from './geography.mjs';

const colors={moving:'#79edc3',stopped:'#ffca7e',stale:'#a8afc2'};
const positions=boundary.map(point=>project(...point));
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',hourCycle:'h23',
  hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'shortOffset'});
const dayLabel=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',dateStyle:'long'});

function text(ctx,value,x,y,size,color='#edf5f5',weight=500){
  ctx.font=weight+' '+size+'px system-ui, sans-serif';
  ctx.fillStyle=color;
  ctx.fillText(value,x,y);
}
function path(ctx,points){
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for(const point of points.slice(1))ctx.lineTo(...point);
}
function dot(ctx,x,y,r){
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
}
function layout(width,height){
  if(height>width)return {x:104,titleY:172,clockY:342,dateY:394,mapX:100,mapY:454,mapW:840,mapH:942,
    countY:1450,legendY:1514,barY:1560,barW:828,creditY:1630};
  return {x:112,titleY:245,clockY:443,dateY:499,mapX:810,mapY:60,mapW:1000,mapH:960,
    countY:609,legendY:672,barY:759,barW:635,creditY:837};
}

export async function videoRailImage(){
  const image=new Image();
  image.src=new URL('../assets/rail-network-2026-12-04.png',import.meta.url);
  await image.decode();
  return image;
}

export function createVideoFrame(canvas,{railImage,history=[],synthetic=false,singleTrain=null}){
  const {width,height}=canvas,ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('The browser could not prepare the video canvas.');
  const ui=layout(width,height);
  const base=document.createElement('canvas');
  base.width=width;base.height=height;
  const bg=base.getContext('2d',{alpha:false});
  if(!bg)throw Error('The browser could not prepare the video map.');
  const scale=Math.min(ui.mapW/WORLD.width,ui.mapH/WORLD.height);
  const left=ui.mapX+(ui.mapW-WORLD.width*scale)/2,top=ui.mapY+(ui.mapH-WORLD.height*scale)/2;
  const gradient=bg.createLinearGradient(0,0,width,height);
  gradient.addColorStop(0,'#132b38');gradient.addColorStop(1,'#0a1422');
  bg.fillStyle=gradient;bg.fillRect(0,0,width,height);
  bg.save();
  bg.translate(left,top);bg.scale(scale,scale);
  path(bg,positions);bg.closePath();bg.fillStyle='#254449';bg.fill();
  bg.strokeStyle='#658e8e';bg.lineWidth=1.6;bg.stroke();
  if(railImage){
    const rail=document.createElement('canvas');
    rail.width=railImage.naturalWidth;rail.height=railImage.naturalHeight;
    const layer=rail.getContext('2d');
    if(!layer)throw Error('The browser could not prepare the rail overlay.');
    layer.drawImage(railImage,0,0);
    layer.globalCompositeOperation='source-in';layer.fillStyle='#bfd6d2';layer.fillRect(0,0,rail.width,rail.height);
    bg.globalAlpha=.48;
    const {x,y,width:w,height:h}=TRACK_FRAME;
    bg.drawImage(rail,x,y,w,h);
  }
  bg.restore();
  const x=ui.x;
  text(bg,'RAILSYMPHONY FINLAND',x,ui.titleY-76,28,'#79edc3',700);
  const title=synthetic?'Synthetic replay':singleTrain?'Train '+singleTrain:'Historical replay';
  text(bg,title,x,ui.titleY,76,'#edf5f5',700);
  text(bg,'Finland local time',x,ui.clockY-79,28,'#b1c8cc');
  Object.entries(colors).forEach(([state,color],i)=>{
    const legendX=x+i*172;
    dot(bg,legendX+7,ui.legendY-10,6);bg.fillStyle=color;bg.fill();
    text(bg,state,legendX+22,ui.legendY,25,'#c6d9db');
  });
  text(bg,synthetic?'Fictional GPS samples · original sonification':'GPS Fintraffic / digitraffic.fi · CC BY 4.0',x,ui.creditY,24,'#bdd0d3');
  text(bg,railImage?'Tracks Väylävirasto · CC BY 4.0 · outline Natural Earth':'Map outline Natural Earth',x,ui.creditY+36,23,'#bdd0d3');
  if(railImage)text(bg,'Track snapshot 4 Dec 2026 · styled for video',x,ui.creditY+70,23,'#bdd0d3');
  const routes=splitTrack(history).filter(segment=>segment.length>1).map(segment=>segment.map(row=>({ms:row.ms,point:project(row.lon,row.lat)})));
  if(routes.length)text(bg,'Dashed line connects GPS samples',x,ui.creditY+(railImage?104:70),23,'#bdd0d3');
  return ({now,rows,progress,sounding})=>{
    ctx.drawImage(base,0,0);
    ctx.save();ctx.translate(left,top);ctx.scale(scale,scale);
    ctx.strokeStyle='#79edc3';ctx.lineWidth=1.5;ctx.setLineDash([5,4]);
    for(const segment of routes){
      if(segment[0].ms>now)break;
      ctx.beginPath();ctx.moveTo(...segment[0].point);
      for(let i=1;i<segment.length&&segment[i].ms<=now;i++)ctx.lineTo(...segment[i].point);
      ctx.stroke();
    }
    let visible=0,moving=0;
    for(const row of rows){
      const state=classify(row,now);if(state==='expired')continue;
      visible++;if(state==='moving')moving++;
      const [px,py]=project(row.lon,row.lat);
      if(sounding.has(row.id)){
        dot(ctx,px,py,8);ctx.strokeStyle='#e2ffed';ctx.lineWidth=1.4;ctx.setLineDash([]);ctx.stroke();
      }
      dot(ctx,px,py,singleTrain?5:3.6);ctx.fillStyle=colors[state];ctx.fill();
    }
    ctx.restore();
    text(ctx,clock.format(now),x,ui.clockY,62,'#edf5f5',650);
    text(ctx,dayLabel.format(now),x,ui.dateY,31,'#b1c8cc');
    text(ctx,visible?visible+' recent · '+moving+' moving':'No recent GPS samples',x,ui.countY,35,'#edf5f5',650);
    ctx.fillStyle='#38545d';ctx.fillRect(x,ui.barY,ui.barW,4);
    ctx.fillStyle='#79edc3';ctx.fillRect(x,ui.barY,ui.barW*progress,4);
  };
}
