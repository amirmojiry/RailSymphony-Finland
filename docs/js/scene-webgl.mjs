import {viewProjection,projectPoint,orbitCamera,geoPoint,pickTrain} from './scene-math.mjs';
import {baseGeometry,trainGeometry,themeColors} from './scene-geometry.mjs';
import {TRACKS_URL,TRACK_FRAME,TRACK_HEIGHT,DETAIL_ZOOM,localMapFrame,localMapURL} from './atlas.mjs';
import {cities} from './geography.mjs';

const VERT='attribute vec3 aPosition;attribute vec3 aColor;uniform mat4 uMatrix;uniform mediump float uPointSize;varying vec3 vColor;void main(){gl_Position=uMatrix*vec4(aPosition,1.0);gl_PointSize=uPointSize;vColor=aColor;}';
const FRAG='precision mediump float;uniform float uPointSize;varying vec3 vColor;void main(){if(uPointSize>1.0&&distance(gl_PointCoord,vec2(.5))>.5)discard;gl_FragColor=vec4(vColor,1.0);}';
const TVERT='attribute vec3 aPosition;attribute vec2 aUV;uniform mat4 uMatrix;varying vec2 vUV;void main(){gl_Position=uMatrix*vec4(aPosition,1.0);vUV=aUV;}';
const TFRAG='precision mediump float;uniform sampler2D uMap;uniform vec3 uColor;uniform float uNatural;varying vec2 vUV;void main(){vec4 c=texture2D(uMap,vUV);gl_FragColor=vec4(mix(uColor,c.rgb,uNatural),c.a*mix(.75,1.0,uNatural));}';
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const err=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(err);}return s;}
function program(gl,vert,frag){
  const v=shader(gl,gl.VERTEX_SHADER,vert),f=shader(gl,gl.FRAGMENT_SHADER,frag),p=gl.createProgram();
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const err=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(err);}return p;
}
function textureVertices(frame,y){
  const x=frame.x-320,z=frame.y-380,u=x+frame.width,v=z+frame.height;
  return new Float32Array([x,y,z,0,0,u,y,z,1,0,u,y,v,1,1,x,y,z,0,0,u,y,v,1,1,x,y,v,0,1]);
}
export function createScene(canvas,labels,onSelect,onFailure,onRailStatus,onAerialStatus){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power'});
  if(!gl)throw Error('WebGL unavailable');
  const colored=program(gl,VERT,FRAG),textured=program(gl,TVERT,TFRAG);
  const locations={position:gl.getAttribLocation(colored,'aPosition'),color:gl.getAttribLocation(colored,'aColor'),matrix:gl.getUniformLocation(colored,'uMatrix'),pointSize:gl.getUniformLocation(colored,'uPointSize')};
  const texLocations={position:gl.getAttribLocation(textured,'aPosition'),uv:gl.getAttribLocation(textured,'aUV'),matrix:gl.getUniformLocation(textured,'uMatrix'),color:gl.getUniformLocation(textured,'uColor'),map:gl.getUniformLocation(textured,'uMap'),natural:gl.getUniformLocation(textured,'uNatural')};
  const slots=Object.fromEntries(['baseTriangles','baseLines','trainTriangles','trainLines','gpsDots','gpsHalos'].map(key=>[key,{buffer:gl.createBuffer(),data:null}]));
  const texBuffer=gl.createBuffer(),texture=gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER,texBuffer);gl.bufferData(gl.ARRAY_BUFFER,textureVertices(TRACK_FRAME,TRACK_HEIGHT),gl.STATIC_DRAW);
  const local={
    aerial:{buffer:gl.createBuffer(),texture:gl.createTexture(),height:TRACK_HEIGHT-.025},
    tracks:{buffer:gl.createBuffer(),texture:gl.createTexture(),height:TRACK_HEIGHT}
  };
  let aerialWanted=false,localKey='',localTimer=0,baseDetail=false;
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  let live=false,lost=false,rows=[],now=0,selected=null,active=new Set(),stations=new Map(),stationVisible=true,history=[],theme='night',camera=orbitCamera(),points=[],railWanted=false,railState='idle',railImage=null,railTimer=0,base=null,models=null,modelScale=null,modelPins=false,gpsOnly=false;
  const cityLabels=cities.map(([name,lon,lat])=>{const el=document.createElement('span');el.className='scene-city';el.textContent=name;labels.append(el);return {el,position:geoPoint(lon,lat,2)};});
  const selectedLabel=document.createElement('span');selectedLabel.className='scene-train-label';selectedLabel.hidden=true;labels.append(selectedLabel);
  function invalidate(){base=null;}
  function uploadImage(asset,img){
    gl.bindTexture(gl.TEXTURE_2D,asset);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Map texture upload failed');
  }
  function cancelLocal(){
    clearTimeout(localTimer);localKey='';
    for(const layer of Object.values(local))cancelLayer(layer);
  }
  function cancelLayer(layer){
    clearTimeout(layer.timer);
    if(layer.pending){layer.pending.onload=layer.pending.onerror=null;layer.pending.removeAttribute('src');}
    layer.pending=null;layer.requested=null;
  }
  function updateLocal(){
    const frame=localMapFrame({x:camera.x+320,y:camera.z+380,zoom:camera.zoom},2.8);
    if(!frame||(!aerialWanted&&!railWanted)){
      if(localKey){cancelLocal();onAerialStatus('');if(railWanted)setRail(true);}
      return;
    }
    const key=frame.bbox+'|'+aerialWanted+'|'+railWanted;
    if(key===localKey)return;
    localKey=key;clearTimeout(localTimer);
    if(!aerialWanted){cancelLayer(local.aerial);onAerialStatus('');}
    if(!railWanted)cancelLayer(local.tracks);
    localTimer=setTimeout(()=>{
      if(!live||lost||document.hidden||localKey!==key){if(localKey===key)localKey='';return;}
      if(aerialWanted)loadLocal('aerial',frame,onAerialStatus);
      if(railWanted)loadLocal('tracks',frame,onRailStatus);
    },380);
  }
  function loadLocal(name,frame,status){
    const layer=local[name],aerial=name==='aerial';
    const label=aerial?'Aerial detail':'Local official rail detail';
    if(layer.loaded===frame.bbox){status(aerial?'Aerial detail · National Land Survey of Finland / Kapsi':label+' loaded.');return;}
    if(layer.requested===frame.bbox)return;
    cancelLayer(layer);
    const image=new Image();image.crossOrigin='anonymous';
    layer.pending=image;layer.requested=frame.bbox;status('Loading '+label.toLowerCase()+'…');
    const fail=()=>{
      if(layer.pending!==image)return;
      cancelLayer(layer);layer.requested=frame.bbox;status(label+' unavailable here.');
    };
    layer.timer=setTimeout(fail,12_000);
    image.onerror=fail;
    image.onload=()=>{
      if(layer.pending!==image||lost)return;
      try{
        uploadImage(layer.texture,image);
        gl.bindBuffer(gl.ARRAY_BUFFER,layer.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,textureVertices(frame,layer.height),gl.STATIC_DRAW);
      }catch{fail();return;}
      cancelLayer(layer);layer.loaded=frame.bbox;
      status(aerial?'Aerial detail · National Land Survey of Finland / Kapsi':label+' loaded.');
      draw();
    };
    image.src=localMapURL(frame,name);
  }
  function setRail(wanted){
    railWanted=wanted;
    if(!wanted){onRailStatus('Rail network hidden. Enable Rail network to show official tracks.');draw();return;}
    if(!live||lost)return;
    if(camera.zoom>=DETAIL_ZOOM){draw();return;}
    if(railState==='ready'||railState==='loading'){onRailStatus(railState==='ready'?'Official rail texture loaded.':'Loading official rail texture…');if(railState==='ready')draw();return;}
    railState='loading';onRailStatus('Loading official rail texture…');
    const img=new Image();railImage=img;img.crossOrigin='anonymous';
    const fail=()=>{if(railImage!==img||lost)return;clearTimeout(railTimer);railImage=null;railState='error';if(railWanted&&camera.zoom<DETAIL_ZOOM){onRailStatus('3D rail texture unavailable (server or CORS); use 2D or toggle to retry.');draw();}};
    railTimer=setTimeout(fail,12_000);
    img.onload=()=>{
      if(lost||railImage!==img)return;
      clearTimeout(railTimer);
      try{
        uploadImage(texture,img);
        railState='ready';
      }catch{fail();return;}
      if(railWanted&&camera.zoom<DETAIL_ZOOM){onRailStatus('Official rail texture loaded.');draw();}
    };
    img.onerror=fail;
    img.src=TRACKS_URL;
  }
  function drawColor(data,kind,matrix,key,pointSize=1){
    if(!data.length)return;
    gl.useProgram(colored);gl.uniformMatrix4fv(locations.matrix,false,matrix);
    gl.uniform1f(locations.pointSize,pointSize);
    const slot=slots[key];gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
    if(slot.data!==data){gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);slot.data=data;}
    gl.enableVertexAttribArray(locations.position);gl.enableVertexAttribArray(locations.color);
    gl.vertexAttribPointer(locations.position,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(locations.color,3,gl.FLOAT,false,24,12);
    gl.drawArrays(kind,0,data.length/6);
    gl.disableVertexAttribArray(locations.position);gl.disableVertexAttribArray(locations.color);
  }
  function drawTexture(matrix,asset,buffer,natural=false){
    gl.useProgram(textured);gl.uniformMatrix4fv(texLocations.matrix,false,matrix);
    gl.uniform3fv(texLocations.color,theme==='day'?[.10,.26,.29]:[.67,.85,.82]);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,asset);gl.uniform1i(texLocations.map,0);
    gl.uniform1f(texLocations.natural,natural?1:0);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(texLocations.position);gl.enableVertexAttribArray(texLocations.uv);
    gl.vertexAttribPointer(texLocations.position,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(texLocations.uv,2,gl.FLOAT,false,20,12);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,6);gl.depthMask(true);gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(texLocations.position);gl.disableVertexAttribArray(texLocations.uv);
  }
  function positionLabel(el,p){el.hidden=!p?.visible;if(p?.visible){el.style.left=p.x*100+'%';el.style.top=p.y*100+'%';}}
  function draw(){
    if(!live||lost||document.hidden)return false;
    try{return drawFrame();}catch(e){lost=true;live=false;cancelLocal();clearTimeout(railTimer);railImage=null;onFailure('3D rendering failed. Using 2D.');return false;}
  }
  function drawFrame(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return false;
    const ratio=Math.min(window.devicePixelRatio||1,1.5,1400/w,1400/h);
    const pw=Math.max(1,Math.round(w*ratio)),ph=Math.max(1,Math.round(h*ratio));
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
    gl.viewport(0,0,pw,ph);
    const colors=themeColors(theme);gl.clearColor(...colors.sky,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const matrix=new Float32Array(viewProjection(camera,w/h));
    const detailed=camera.zoom>=DETAIL_ZOOM;
    if(!base||baseDetail!==detailed){
      base=baseGeometry(theme,stations,stationVisible&&!detailed,history);baseDetail=detailed;
    }
    drawColor(base.tris,gl.TRIANGLES,matrix,'baseTriangles');drawColor(base.lines,gl.LINES,matrix,'baseLines');
    updateLocal();
    if(detailed){
      if(aerialWanted&&local.aerial.loaded)drawTexture(matrix,local.aerial.texture,local.aerial.buffer,true);
      if(railWanted&&local.tracks.loaded)drawTexture(matrix,local.tracks.texture,local.tracks.buffer);
    }else if(railWanted&&railState==='ready')drawTexture(matrix,texture,texBuffer);
    const pins=gpsOnly||camera.zoom>=16,scale=pins?1:1/camera.zoom;
    if(!models||modelScale!==scale||modelPins!==pins){
      models=trainGeometry(rows,now,selected,active,scale,pins);modelScale=scale;modelPins=pins;
    }
    drawColor(models.tris,gl.TRIANGLES,matrix,'trainTriangles');drawColor(models.lines,gl.LINES,matrix,'trainLines');
    if(pins){
      // Keep ground-anchored observations visible over the station and route layers.
      gl.disable(gl.DEPTH_TEST);
      drawColor(models.halos,gl.POINTS,matrix,'gpsHalos',11*ratio);
      drawColor(models.dots,gl.POINTS,matrix,'gpsDots',6*ratio);
      gl.enable(gl.DEPTH_TEST);
    }
    points=models.points.flatMap(p=>{const q=projectPoint(matrix,p.position);return q?[{...p,...q}]:[];});
    for(const city of cityLabels){const p=stationVisible&&!detailed?projectPoint(matrix,city.position):null;positionLabel(city.el,p);}
    const chosen=points.find(p=>p.id===selected);selectedLabel.textContent=chosen?.label??'';positionLabel(selectedLabel,chosen);
    canvas.dataset.frames=String(Number(canvas.dataset.frames||0)+1);canvas.dataset.trains=String(models.points.length);
    return true;
  }
  function activate(value){live=value;if(live){setRail(railWanted);draw();}else cancelLocal();}
  function update(data,view){
    if(rows!==data.rows||now!==data.now||selected!==data.selected||gpsOnly!==data.gpsOnly||active.size!==data.active.length||data.active.some(id=>!active.has(id)))models=null;
    rows=data.rows;now=data.now;selected=data.selected;active=new Set(data.active);gpsOnly=data.gpsOnly;
    if(view)camera=orbitCamera(view);draw();
  }
  function setCamera(value){camera=orbitCamera(value);draw();}
  function setTheme(value){theme=value==='day'?'day':'night';invalidate();draw();}
  function setStations(value){stations=value;invalidate();draw();}
  function setStationVisibility(value){stationVisible=value;invalidate();draw();}
  function setHistory(value){history=value;invalidate();draw();}
  function setAerial(value){aerialWanted=value;draw();}
  function pick(clientX,clientY){const b=canvas.getBoundingClientRect();const id=pickTrain(points,(clientX-b.left)/b.width,(clientY-b.top)/b.height,b.width,b.height);if(id)onSelect(id);}
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;live=false;cancelLocal();clearTimeout(railTimer);railImage=null;onFailure('WebGL context lost. Returned to 2D; reload to retry 3D.');});
  return {activate,update,setCamera,setTheme,setStations,setStationVisibility,setHistory,setRail,setAerial,pick,draw};
}
