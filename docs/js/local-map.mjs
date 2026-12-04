import {localMapFrame,localMapURL} from './atlas.mjs';

// Reuse a padded, quantized image while the camera remains inside the requested area.
export function createLocalMap(aerial,tracks,makeImage,onStatus){
  const layers={aerial,tracks},loads={};
  let key='',timer=0;
  function update(view,showAerial,showTracks){
    const frame=localMapFrame(view);
    const wanted={aerial:!!frame&&showAerial,tracks:!!frame&&showTracks};
    const next=frame?.bbox+'|'+wanted.aerial+'|'+wanted.tracks;
    if(next===key)return;
    key=next;
    clearTimeout(timer);
    for(const [name,layer] of Object.entries(layers)){
      layer.style.display=wanted[name]?'':'none';
      if(!wanted[name]){
        clearTimeout(loads[name]?.timer);
        loads[name]?.pending?.remove();
        loads[name]=null;
      }
    }
    if(!wanted.aerial&&!wanted.tracks){onStatus('',false);return;}
    if(wanted.aerial)onStatus('Loading aerial detail…',true);
    else onStatus('',false);
    timer=setTimeout(()=>{
      if(key!==next||document.hidden)return;
      for(const [name,layer] of Object.entries(layers)){
        if(!wanted[name])continue;
        const previous=loads[name];
        if(previous?.bbox===frame.bbox){
          if(name==='aerial')onStatus(previous.message,true);
          continue;
        }
        clearTimeout(previous?.timer);
        previous?.pending?.remove();
        const {x,y,width,height}=frame;
        const image=makeImage({x,y,width,height,preserveAspectRatio:'none',
          class:name==='aerial'?'aerial-image':'rail-image'});
        const entry={bbox:frame.bbox,message:'Loading aerial detail…',pending:image};
        loads[name]=entry;
        function settle(success){
          if(loads[name]!==entry||entry.pending!==image)return;
          clearTimeout(entry.timer);
          entry.pending=null;
          entry.message=success?'Aerial detail · National Land Survey of Finland / Kapsi':'Aerial detail unavailable here.';
          if(name==='aerial')onStatus(entry.message,true);
          if(success)layer.replaceChildren(image);
          else image.remove();
        }
        image.addEventListener('load',()=>settle(true),{once:true});
        image.addEventListener('error',()=>settle(false),{once:true});
        entry.timer=setTimeout(()=>settle(false),12_000);
        // Keep the last successfully georeferenced image until the replacement loads.
        layer.append(image);
        image.setAttribute('href',localMapURL(frame,name));
      }
    },380);
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)key='';});
  return {update};
}
