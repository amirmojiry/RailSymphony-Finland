import {classify,noteFor,summarize} from './core.mjs';
// Original synthesized music. No external samples or recordings.
export function createAudio(read, onTick) {
  let ctx=null, master=null, timer=null, enabled=false, step=0, volume=.35, generation=0;
  const voices=new Set();
  function note(row,style,when){
    if(voices.size>=12 || !ctx || !master)return;
    const n=noteFor(row,style), oscillator=ctx.createOscillator(), gain=ctx.createGain();
    oscillator.type=n.wave;oscillator.frequency.value=n.frequency;
    const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
    gain.gain.setValueAtTime(.0001,when);
    gain.gain.exponentialRampToValueAtTime(.09,when+.035);
    gain.gain.exponentialRampToValueAtTime(.0001,when+n.duration);
    oscillator.connect(gain);if(pan){pan.pan.value=n.pan;gain.connect(pan);pan.connect(master);}else gain.connect(master);
    voices.add(oscillator);
    oscillator.onended=()=>{voices.delete(oscillator);oscillator.disconnect();gain.disconnect();pan?.disconnect();};
    oscillator.start(when);oscillator.stop(when+n.duration+.02);
  }
  function tick(){
    if(!enabled || !ctx)return;
    const {rows,now,style,allow}=read();
    const moving=allow?rows.filter(r=>classify(r,now)==='moving').sort((a,b)=>a.train-b.train):[];
    const bpm=summarize(rows,now).tempo;
    if(moving.length){const r=moving[step++%moving.length];note(r,style,ctx.currentTime+.02);}
    onTick(moving.length?bpm:null,moving.length>0,step);
    timer=setTimeout(tick,60000/bpm);
  }
  async function start(){
    if(enabled)return true;
    const token=++generation;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio is not supported on this browser.');
    try{
      ctx ||= new Audio();
      if(!master){master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);}
      await ctx.resume();
      if(token!==generation)return false;
      enabled=true;master.gain.setTargetAtTime(volume*.5,ctx.currentTime,.03);tick();return true;
    }catch(e){if(token===generation)stop();throw e;}
  }
  function stop(){
    ++generation;enabled=false;clearTimeout(timer);timer=null;
    if(ctx&&master)master.gain.setTargetAtTime(0,ctx.currentTime,.03);
    for(const v of voices){try{v.stop();}catch{}}
    onTick(null,false,step);
  }
  function setVolume(v){volume=Math.max(0,Math.min(1,v));if(enabled&&ctx&&master)master.gain.setTargetAtTime(volume*.5,ctx.currentTime,.03);}
  return {start,stop,setVolume,get enabled(){return enabled;}};
}
