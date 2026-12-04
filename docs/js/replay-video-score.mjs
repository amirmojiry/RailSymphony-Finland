import {clamp,classify} from './core.mjs';
import {MAX_VOICES,planBeat} from './soundscape.mjs';

export const VIDEO_PRESETS=Object.freeze({
  landscape:Object.freeze({width:1920,height:1080}),
  portrait:Object.freeze({width:1080,height:1920})
});
export const VIDEO_FPS=30;
export const VIDEO_TYPES=[
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1.420028,mp4a.40.2',
  'video/mp4'
];
export function timeInVideo(range,elapsed,duration){
  return Math.round(range.start+(range.end-range.start)*clamp(elapsed/duration,0,1));
}
export function planVideoScore({range,duration,snapshot,style,scope,selected}){
  const notes=[],gaps=[];
  let step=0,nextBeat=0,previousAudible=false;
  for(let frame=0;frame<Math.ceil(duration*VIDEO_FPS);frame++){
    const at=frame/VIDEO_FPS,now=timeInVideo(range,at,duration),rows=snapshot(now);
    if(!rows.some(row=>(scope!=='selected'||row.id===selected)&&classify(row,now)==='moving')){
      if(previousAudible)gaps.push(at);
      previousAudible=false;
      nextBeat=at;
      continue;
    }
    previousAudible=true;
    if(at+1e-8<nextBeat)continue;
    const {events,bpm}=planBeat({rows,now,scope,selected,style,step});
    for(const event of events){
      const start=at+event.offset;
      if(start<duration)notes.push({...event,start});
    }
    nextBeat=at+60/bpm;
    step++;
  }
  gaps.push(duration);
  let gapIndex=0,ends=[];
  return notes.flatMap(note=>{
    while(gaps[gapIndex]<=note.start)gapIndex++;
    // Drop an offset note if it would start after a gap cut the originating beat short.
    if(gaps[gapIndex-1]>note.start-note.offset+1e-8)return [];
    ends=ends.filter(end=>end>note.start);
    const end=Math.min(note.start+note.duration,gaps[gapIndex]);
    if(end-note.start<.025||ends.length>=MAX_VOICES)return [];
    ends.push(end);
    return [{...note,duration:end-note.start}];
  });
}
