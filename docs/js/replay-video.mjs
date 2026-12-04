import {createScoreBus,scheduleNote} from './audio.mjs';
import {createVideoFrame,videoRailImage} from './replay-video-frame.mjs';
import {planVideoScore,timeInVideo,VIDEO_FPS,VIDEO_PRESETS,VIDEO_TYPES} from './replay-video-score.mjs';

export function videoSupported(){
  return typeof HTMLCanvasElement.prototype.captureStream==='function'&&
    typeof window.MediaRecorder?.isTypeSupported==='function'&&
    Boolean(window.AudioContext||window.webkitAudioContext)&&
    VIDEO_TYPES.some(type=>MediaRecorder.isTypeSupported(type));
}

export async function awaitVideoStep(operation,signal,message,deadline=7000){
  let timer,cancel;
  try{
    return await new Promise((resolve,reject)=>{
      operation.then(resolve,reject);
      timer=setTimeout(()=>reject(Error(message)),deadline);
      cancel=()=>reject(signal.reason);
      if(signal?.aborted)cancel();
      else signal?.addEventListener('abort',cancel,{once:true});
    });
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}

export async function recordReplayVideo(settings,{signal,onProgress=()=>{},previewHost=document.body}={}){
  if(!videoSupported())throw Error('This browser cannot record video with sound. Try a current desktop Chrome or Edge.');
  signal?.throwIfAborted();
  const {orientation,duration,range,snapshot}=settings,preset=VIDEO_PRESETS[orientation];
  if(!preset||!Number.isFinite(duration)||duration<1||duration>60||!Number.isFinite(range?.start)||
      !Number.isFinite(range?.end)||range.start>range.end)throw Error('Choose a supported video format and replay range.');
  const canvas=document.createElement('canvas');
  Object.assign(canvas,preset);
  const livePreview=document.createElement('video');
  livePreview.className='video-capture';
  livePreview.muted=true;
  livePreview.playsInline=true;
  livePreview.setAttribute('aria-hidden','true');
  const Audio=window.AudioContext||window.webkitAudioContext;
  const audio=new Audio();
  let capture=null,destination=null,recorder=null,frameId=0,timer=0,cleanup=()=>{};
  try{
    const [,railImage]=await awaitVideoStep(Promise.all([audio.resume(),settings.includeRail?videoRailImage():null]),
      signal,'Audio or the rail snapshot did not load. Keep this tab visible and try again.');
    signal?.throwIfAborted();
    if(audio.state!=='running')throw Error('Audio could not start. Start the export again from this tab.');
    const notes=planVideoScore(settings);
    const draw=createVideoFrame(canvas,{...settings,railImage});
    const paint=(elapsed,sounding)=>{
      const now=timeInVideo(range,elapsed,duration);
      draw({now,rows:snapshot(now),progress:elapsed/duration,sounding});
    };
    paint(0,new Set());
    capture=canvas.captureStream(VIDEO_FPS);
    const [videoTrack]=capture.getVideoTracks();
    if(!videoTrack)throw Error('The browser did not provide a canvas video track.');
    livePreview.srcObject=capture;
    previewHost.append(livePreview);
    // Explicit playback keeps the muted local preview active even when it is below the fold.
    const previewPlaying=awaitVideoStep(livePreview.play(),signal,'The browser could not start the video preview.');
    videoTrack.requestFrame?.();paint(0,new Set());
    await previewPlaying;
    signal?.throwIfAborted();
    destination=audio.createMediaStreamDestination();
    const stream=new MediaStream([videoTrack,...destination.stream.getAudioTracks()]);
    for(const mimeType of VIDEO_TYPES){
      if(!MediaRecorder.isTypeSupported(mimeType))continue;
      try{
        const candidate=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:8_000_000,audioBitsPerSecond:160_000});
        candidate.start();
        recorder=candidate;
        break;
      }catch{ /* A browser can advertise a codec whose encoder is unavailable. */ }
    }
    if(!recorder)throw Error('The browser could not start a video and audio encoder.');
    const chunks=[];
    return await new Promise((resolve,reject)=>{
      const cancel=()=>reject(signal.reason);
      signal?.addEventListener('abort',cancel,{once:true});
      const fail=message=>reject(Error(message));
      const audioState=()=>{if(audio.state!=='running')fail('The browser interrupted audio during recording.');};
      audio.addEventListener('statechange',audioState);
      cleanup=()=>{
        signal?.removeEventListener('abort',cancel);
        audio.removeEventListener('statechange',audioState);
      };
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onerror=()=>fail('The browser interrupted the video encoder.');
      recorder.onstop=()=>{
        if(!chunks.length){fail('The encoder returned an empty recording.');return;}
        const type=(recorder.mimeType||chunks[0].type).split(';')[0];
        resolve({blob:new Blob(chunks,{type}),extension:type==='video/mp4'?'mp4':'webm',notes:notes.length});
      };
      timer=setTimeout(()=>fail('The video did not finish in time. Keep this tab visible and try again.'),(duration+12)*1000);
      const master=createScoreBus(audio,destination);
      master.gain.value=.78;
      const start=audio.currentTime+.06;
      for(const note of notes)scheduleNote(audio,master,note,start+note.start);
      let renderedFrame=-1,noteIndex=0,active=[];
      function frame(){
        try{
          const elapsed=Math.max(0,Math.min(duration,audio.currentTime-start));
          const current=Math.floor(elapsed*VIDEO_FPS);
          if(current!==renderedFrame||elapsed>=duration){
            renderedFrame=current;
            while(noteIndex<notes.length&&notes[noteIndex].start<=elapsed)active.push(notes[noteIndex++]);
            active=active.filter(note=>elapsed<note.start+note.duration);
            videoTrack.requestFrame?.();
            paint(elapsed,new Set(active.map(note=>note.id)));
            onProgress(elapsed/duration);
          }
          if(elapsed>=duration){
            // Give the canvas capture one refresh to capture the end timestamp.
            frameId=requestAnimationFrame(()=>{if(recorder.state!=='inactive')recorder.stop();});
          }else frameId=requestAnimationFrame(frame);
        }catch(e){reject(e);}
      }
      frameId=requestAnimationFrame(frame);
    });
  }finally{
    cleanup();
    cancelAnimationFrame(frameId);clearTimeout(timer);
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    for(const track of [...(capture?.getTracks()??[]),...(destination?.stream.getTracks()??[])])track.stop();
    livePreview.srcObject=null;livePreview.remove();
    await audio.close().catch(()=>{});
  }
}
