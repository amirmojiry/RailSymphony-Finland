import {planBeat,MAX_VOICES} from './soundscape.mjs';

// A short audio-clock queue smooths ordinary background timer throttling.
// It is not a keepalive: never play fake/silent audio to evade browser policies.
const LOOKAHEAD = 1.6;
const TICK_MS = 250;
export function createScoreBus(ctx,destination){
  const master=ctx.createGain(),compressor=ctx.createDynamicsCompressor();
  master.gain.value=0;
  compressor.threshold.value=-16;compressor.knee.value=18;compressor.ratio.value=4;
  master.connect(compressor);compressor.connect(destination);
  return master;
}
export function scheduleNote(ctx,destination,n,when,onEnded=()=>{}){
  const oscillator=ctx.createOscillator(),gain=ctx.createGain();
  oscillator.type=n.wave;oscillator.frequency.value=n.frequency;
  const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
  const attack=Math.min(n.role==='pad'?.3:.035,n.duration/4);
  gain.gain.setValueAtTime(.0001,when);
  gain.gain.exponentialRampToValueAtTime(n.gain,when+attack);
  gain.gain.exponentialRampToValueAtTime(.0001,when+n.duration);
  oscillator.connect(gain);if(pan){pan.pan.value=n.pan;gain.connect(pan);pan.connect(destination);}else gain.connect(destination);
  oscillator.onended=()=>{onEnded(oscillator);oscillator.disconnect();gain.disconnect();pan?.disconnect();};
  oscillator.start(when);oscillator.stop(when+n.duration+.02);
  return oscillator;
}
export function createAudio(read, onTick, onState=()=>{}) {
  let ctx=null, master=null, timer=null, enabled=false, step=0, volume=.35, generation=0,nextBeat=0;
  const voices=new Set();
  function note(n,when){
    if(voices.size>=MAX_VOICES || !ctx || !master)return false;
    voices.add(scheduleNote(ctx,master,n,when,oscillator=>voices.delete(oscillator)));
    return true;
  }
  function silence(){
    if(ctx&&master)master.gain.setTargetAtTime(0,ctx.currentTime,.025);
    for(const voice of voices){try{voice.stop();}catch{}}
  }
  function cancelTimer(){clearTimeout(timer);timer=null;}
  function tick(){
    timer=null;
    if(!enabled || !ctx || ctx.state!=='running')return;
    const current=ctx.currentTime;
    const immediate=planBeat({...read(0),step});
    if(!immediate.events.length){
      silence();nextBeat=current+.04;onTick(null,false,step,[]);
      timer=setTimeout(tick,TICK_MS);return;
    }
    // Never rush through missed beats after a throttled or suspended tab.
    if(nextBeat<current+.02)nextBeat=current+.04;
    const horizon=current+LOOKAHEAD;
    let last=null;
    while(nextBeat<=horizon){
      const plan=planBeat({...read(Math.max(0,(nextBeat-current)*1000)),step});
      if(!plan.events.length)break;
      const sounded=[];
      master.gain.setTargetAtTime(volume*.55,current,.04);
      for(const event of plan.events)if(note(event,nextBeat+event.offset))sounded.push(event);
      step++;nextBeat+=60/plan.bpm;
      last={bpm:plan.bpm,sounded};
    }
    if(last)onTick(last.sounded.length?last.bpm:null,last.sounded.length>0,step,last.sounded);
    timer=setTimeout(tick,TICK_MS);
  }
  function restart(){cancelTimer();nextBeat=(ctx?.currentTime??0)+.04;tick();}
  function stateChanged(){
    if(!enabled)return;
    if(ctx.state==='running'){if(timer===null)restart();}
    else{cancelTimer();silence();onTick(null,false,step,[]);}
    onState(ctx.state);
  }
  async function start(){
    if(enabled){await resume();return enabled;}
    const token=++generation;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio is not supported on this browser.');
    try{
      // Supported platforms may treat this as media playback rather than incidental audio.
      try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}
      if(!ctx){ctx=new Audio();ctx.addEventListener('statechange',stateChanged);}
      if(!master)master=createScoreBus(ctx,ctx.destination);
      await ctx.resume();
      if(token!==generation)return false;
      enabled=true;step=0;restart();return true;
    }catch(e){if(token===generation)stop();throw e;}
  }
  async function resume(){
    if(!enabled||!ctx)return false;
    const token=generation;
    if(ctx.state!=='running')await ctx.resume();
    if(token!==generation||!enabled)return false;
    if(ctx.state==='running'&&timer===null)restart();
    return ctx.state==='running';
  }
  function stop(){
    ++generation;enabled=false;cancelTimer();
    silence();onTick(null,false,step,[]);
  }
  function reset(){
    step=0;silence();if(enabled)restart();
  }
  function setVolume(v){volume=Math.max(0,Math.min(1,v));if(enabled&&ctx&&master&&voices.size)master.gain.setTargetAtTime(volume*.55,ctx.currentTime,.03);}
  return {start,stop,reset,resume,setVolume,get enabled(){return enabled;},get state(){return ctx?.state??'off';}};
}
