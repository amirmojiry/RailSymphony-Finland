import {awaitVideoStep,recordReplayVideo,videoSupported} from './replay-video.mjs';
import {VIDEO_PRESETS} from './replay-video-score.mjs';

async function checkVideo(url,orientation,signal){
  const media=document.createElement('video'),{width,height}=VIDEO_PRESETS[orientation];
  media.preload='metadata';
  const message='The browser could not open the finished video.';
  const loaded=new Promise((resolve,reject)=>{
    media.onloadedmetadata=resolve;
    media.onerror=()=>reject(Error(message));
    media.src=url;
  });
  try{
    await awaitVideoStep(loaded,signal,message);
    signal.throwIfAborted();
    if(media.videoWidth!==width||media.videoHeight!==height)throw Error('The encoder did not produce the chosen video dimensions.');
  }finally{media.removeAttribute('src');media.load();}
}

export function bindVideoPanel(source,prepare){
  const $=id=>document.getElementById(id);
  const supported=videoSupported(),panel=$('video-export'),form=$('video-form');
  const start=$('video-start'),cancelButton=$('video-cancel'),status=$('video-status');
  const progress=$('video-progress'),download=$('video-download'),preview=$('video-preview');
  let job=null,url=null;
  const idleMessage=supported?'The browser saves the finished video on this device.':'Video recording with sound is unavailable in this browser.';
  function sync(){
    start.disabled=!!job||!supported;
    cancelButton.hidden=!job;
    progress.hidden=!job;
    for(const input of form.querySelectorAll('select,input'))input.disabled=!!job||!supported;
    $('play').disabled=!!job;
  }
  function clearVideo(){
    if(url)URL.revokeObjectURL(url);
    url=null;
    preview.hidden=download.hidden=true;
    preview.removeAttribute('src');preview.load();download.removeAttribute('href');
  }
  function cancel(message='Export cancelled.'){
    job?.abort(new DOMException(message,'AbortError'));
  }
  function setAvailable(available){
    panel.hidden=!available;
    if(!available){
      cancel('Replay changed. Export cancelled.');
      if(url)clearVideo();
      status.textContent=idleMessage;
    }
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(job||!supported||panel.hidden)return;
    const orientation=$('video-orientation').value,duration=Number($('video-duration').value);
    let settings;
    try{settings=source($('video-range').value);}
    catch(e){status.textContent=e.message;return;}
    if(!settings)return;
    const controller=new AbortController();
    job=controller;preview.pause();prepare();
    progress.value=0;sync();
    status.textContent='Recording on this device. Keep this tab visible until the video is ready.';
    let pendingUrl=null;
    try{
      const {blob,extension,notes}=await recordReplayVideo({...settings,orientation,duration,includeRail:$('video-rails').checked},{
        signal:controller.signal,previewHost:$('video-stage'),onProgress:fraction=>{progress.value=Math.floor(fraction*100);}
      });
      controller.signal.throwIfAborted();
      status.textContent='Checking the finished video…';
      pendingUrl=URL.createObjectURL(blob);
      await checkVideo(pendingUrl,orientation,controller.signal);
      clearVideo();
      url=pendingUrl;pendingUrl=null;
      download.href=preview.src=url;
      download.download='railsymphony-'+settings.filename+'-'+orientation+'.'+extension;
      download.textContent='Download '+extension.toUpperCase();
      download.hidden=preview.hidden=false;
      status.textContent=notes?'Video ready with original music.':'Video ready. This range has no fresh moving observations for the selected music scope.';
      download.focus();
    }catch(e){
      if(!panel.hidden)status.textContent=e.name==='AbortError'?e.message:'Could not create video. '+e.message;
    }finally{
      if(pendingUrl)URL.revokeObjectURL(pendingUrl);
      job=null;sync();
    }
  });
  cancelButton.addEventListener('click',()=>cancel());
  panel.addEventListener('toggle',()=>{if(!panel.open)cancel('Export panel closed. Export cancelled.');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('Tab hidden. Export cancelled.');});
  window.addEventListener('pagehide',()=>{cancel();if(url)clearVideo();});
  status.textContent=idleMessage;
  sync();
  return {setAvailable,get active(){return !!job;}};
}
