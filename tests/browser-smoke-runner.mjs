// Real wall-clock CDP smoke; no browser driver download or virtual-time race with workers.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';

const profile=await mkdtemp(join(tmpdir(),'rail-chrome-'));
const url='http://127.0.0.1:8765/tests/browser-smoke.html';
// The smoke harness uses scripted clicks. Production still requires a user gesture.
const chrome=spawn('google-chrome',['--headless','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--no-first-run','--window-size=900,700','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,url],{stdio:['ignore','ignore','pipe']});
let stderr='',socket,spawnError=null;
chrome.stderr.on('data',data=>{stderr=(stderr+data.toString()).slice(-4000);});
chrome.on('error',error=>{spawnError=error;});
const deadline=Date.now()+45_000;
async function until(fn){
  while(Date.now()<deadline){
    if(spawnError)throw spawnError;
    if(chrome.exitCode!==null)throw Error('Chrome exited '+chrome.exitCode);
    try{const v=await fn();if(v)return v;}catch(e){if(e?.fatal)throw e;}
    await delay(120);
  }
  throw Error('Browser smoke deadline reached.');
}
const fatal=message=>Object.assign(Error(message),{fatal:true});
try{
  const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
  const page=await until(async()=>{
    const r=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)});
    return (await r.json()).find(t=>t.type==='page'&&t.url===url);
  });
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await Promise.race([once(socket,'open'),delay(5000,undefined,{ref:false}).then(()=>{throw Error('CDP connection timeout');})]);
  let id=0;
  const pending=new Map();
  socket.addEventListener('message',e=>{
    const v=JSON.parse(e.data),p=pending.get(v.id);
    if(p){pending.delete(v.id);v.error?p.reject(Error(v.error.message)):p.resolve(v.result);}
  });
  async function evaluate(expression){
    const key=++id;
    let timer;
    try{return await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>{pending.delete(key);reject(Error('CDP evaluate timeout'));},2500);
      pending.set(key,{resolve,reject});
      socket.send(JSON.stringify({id:key,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
    });}finally{clearTimeout(timer);}
  }
  let stage='';
  await until(async()=>{
    const v=await evaluate("document.getElementById('result')?.textContent");
    const text=v.result?.value??'';
    if(text&&text!==stage){stage=text;console.log(stage);}
    if(text.startsWith('SMOKE_FAIL'))throw fatal(text);
    return text==='SMOKE_PASS';
  });
}catch(e){
  console.error(e.message);
  console.error(stderr);
  process.exitCode=1;
}finally{
  socket?.close();chrome.kill();
  if(chrome.exitCode===null&&!spawnError)await Promise.race([once(chrome,'exit').catch(()=>{}),delay(2000)]);
  await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
}
