import {planBeat,MAX_VOICES} from './soundscape.mjs';

// Original synthesized music. No external samples or recordings.
export function createAudio(read, onTick) {
  let ctx=null, master=null, compressor=null, timer=null, enabled=false, step=0, volume=.35, generation=0;
  const voices=new Set();
  function note(n,when){
    if(voices.size>=MAX_VOICES || !ctx || !master)return false;
    const oscillator=ctx.createOscillator(), gain=ctx.createGain();
    oscillator.type=n.wave;oscillator.frequency.value=n.frequency;
    const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
    const attack=Math.min(n.role==='pad'?.3:.035,n.duration/4);
    gain.gain.setValueAtTime(.0001,when);
    gain.gain.exponentialRampToValueAtTime(n.gain,when+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,when+n.duration);
    oscillator.connect(gain);if(pan){pan.pan.value=n.pan;gain.connect(pan);pan.connect(master);}else gain.connect(master);
    voices.add(oscillator);
    oscillator.onended=()=>{voices.delete(oscillator);oscillator.disconnect();gain.disconnect();pan?.disconnect();};
    oscillator.start(when);oscillator.stop(when+n.duration+.02);return true;
  }
  function silence(){
    if(ctx&&master)master.gain.setTargetAtTime(0,ctx.currentTime,.025);
    for(const voice of voices){try{voice.stop();}catch{}}
  }
  function tick(){
    if(!enabled || !ctx)return;
    const plan=planBeat({...read(),step});
    const sounded=[];
    if(plan.events.length){
      master.gain.setTargetAtTime(volume*.55,ctx.currentTime,.04);
      for(const event of plan.events)if(note(event,ctx.currentTime+.02+event.offset))sounded.push(event);
      step++;
    }else silence();
    onTick(sounded.length?plan.bpm:null,sounded.length>0,step,sounded);
    timer=setTimeout(tick,60000/plan.bpm);
  }
  async function start(){
    if(enabled)return true;
    const token=++generation;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio is not supported on this browser.');
    try{
      ctx ||= new Audio();
      if(!master){
        master=ctx.createGain();master.gain.value=0;
        compressor=ctx.createDynamicsCompressor();
        compressor.threshold.value=-16;compressor.knee.value=18;compressor.ratio.value=4;
        master.connect(compressor);compressor.connect(ctx.destination);
      }
      await ctx.resume();
      if(token!==generation)return false;
      enabled=true;step=0;tick();return true;
    }catch(e){if(token===generation)stop();throw e;}
  }
  function stop(){
    ++generation;enabled=false;clearTimeout(timer);timer=null;
    silence();onTick(null,false,step,[]);
  }
  // Drop the previous palette/scope's sustained notes immediately, without requiring another click.
  function reset(){
    step=0;silence();if(enabled){clearTimeout(timer);tick();}
  }
  function setVolume(v){volume=Math.max(0,Math.min(1,v));if(enabled&&ctx&&master&&voices.size)master.gain.setTargetAtTime(volume*.55,ctx.currentTime,.03);}
  return {start,stop,reset,setVolume,get enabled(){return enabled;}};
}
