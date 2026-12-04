import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAudio} from '../docs/js/audio.mjs';

function harness(t){
  const callbacks=new Map(),oscillators=[];
  let id=0,context;
  t.mock.method(globalThis,'setTimeout',fn=>{callbacks.set(++id,fn);return id;});
  t.mock.method(globalThis,'clearTimeout',key=>{callbacks.delete(key);});
  const param=()=>({value:0,setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({connect(){},disconnect(){}});
  class AudioContext {
    constructor(){context=this;this.state='suspended';this.currentTime=10;this.destination=node();}
    addEventListener(type,fn){assert.equal(type,'statechange');this.listener=fn;}
    async resume(){this.changeState('running');}
    changeState(state){this.state=state;this.listener?.();}
    createGain(){return {...node(),gain:param()};}
    createDynamicsCompressor(){return {...node(),threshold:param(),knee:param(),ratio:param()};}
    createStereoPanner(){return {...node(),pan:param()};}
    createOscillator(){
      const osc={...node(),frequency:param(),starts:[],stops:[],start(time){this.starts.push(time);},stop(time){this.stops.push(time);if(time===undefined)this.onended?.();}};
      oscillators.push(osc);return osc;
    }
  }
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window');
  Object.defineProperty(globalThis,'window',{value:{AudioContext},configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'window',previous);else delete globalThis.window;});
  const time=Date.parse('2026-12-04T06:00:00Z');
  const row={id:'2026-12-04/42',train:42,date:'2026-12-04',ms:time,lat:63,lon:24,speed:120};
  let allow=true;const states=[];
  const audio=createAudio(ahead=>({rows:[row],now:time+ahead,allow,style:'pulse'}),()=>{},state=>states.push(state));
  t.after(()=>audio.stop());
  return {audio,callbacks,oscillators,states,get context(){return context;},setAllow(value){allow=value;},tick(){const [key,fn]=callbacks.entries().next().value;callbacks.delete(key);fn();}};
}
test('audio queues real notes ahead, mute cancels scheduled voices and timer',async t=>{
  const h=harness(t);
  assert.equal(h.oscillators.length,0);
  await h.audio.start();
  assert.equal(h.audio.enabled,true);
  assert.ok(h.oscillators.length>=3);
  assert.ok(h.oscillators.some(o=>o.starts[0]>h.context.currentTime+.5));
  assert.equal(h.callbacks.size,1);
  h.audio.stop();
  assert.equal(h.audio.enabled,false);
  assert.equal(h.callbacks.size,0);
  assert.ok(h.oscillators.every(o=>o.stops.includes(undefined)));
});
test('browser interruption cancels pending notes without losing user intent; resume restarts once',async t=>{
  const h=harness(t);
  await h.audio.start();
  const before=h.oscillators.length;
  h.context.changeState('interrupted');
  assert.equal(h.audio.enabled,true);
  assert.equal(h.callbacks.size,0);
  assert.equal(h.states.at(-1),'interrupted');
  assert.ok(h.oscillators.every(o=>o.stops.includes(undefined)));
  await h.audio.resume();
  assert.equal(h.audio.state,'running');
  assert.equal(h.callbacks.size,1);
  assert.ok(h.oscillators.length>before);
  h.audio.stop();
  h.context.changeState('running');
  assert.equal(h.callbacks.size,0);
});
test('feed failure silences queued notes, recovery uses actual observations again',async t=>{
  const h=harness(t);
  await h.audio.start();
  const before=h.oscillators.length;
  h.setAllow(false);
  h.tick();
  assert.ok(h.oscillators.every(o=>o.stops.includes(undefined)));
  assert.equal(h.oscillators.length,before);
  h.setAllow(true);
  h.context.currentTime+=2;
  h.tick();
  assert.ok(h.oscillators.length>before);
});
