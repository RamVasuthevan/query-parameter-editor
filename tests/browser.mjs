import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {existsSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function findChrome(){
  const candidates=[process.env.CHROME_PATH,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'];
  const bin=candidates.find(p=>p&&existsSync(p));
  if(!bin)throw Error('Chrome not found. Install Google Chrome or set CHROME_PATH.');
  return bin}
// Serves dir/index.html and drives Chrome over the DevTools protocol.
export async function launch(dir){
  const bin=findChrome();
  const server=http.createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end(readFileSync(path.join(dir,'index.html')))});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const prof=mkdtempSync(tmpdir()+'/qpe-test-');
  const proc=spawn(bin,['--headless=new','--no-first-run','--no-default-browser-check',...(process.env.CI?['--no-sandbox']:[]),'--remote-debugging-port=0','--user-data-dir='+prof,'about:blank'],{stdio:['ignore','ignore','pipe']});
  const wsUrl=await new Promise((res,rej)=>{let b='';proc.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\/\/\S+/);if(m)res(m[0])});setTimeout(()=>rej(Error('browser start timeout '+b)),15000).unref()});
  const ws=new WebSocket(wsUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const errors=[];let dialogs=0;
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){const p=pend.get(d.id);pend.delete(d.id);d.error?p[1](Error(JSON.stringify(d.error))):p[0](d.result)}
    if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);
    if(d.method==='Page.javascriptDialogOpening'){dialogs++;send('Page.handleJavaScriptDialog',{accept:true})}};
  let sid;const send=(method,params={})=>new Promise((res,rej)=>{pend.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params,sessionId:method.startsWith('Target.')||method.startsWith('Browser.')?undefined:sid}))});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Page.enable');await send('Runtime.enable');
  await send('Browser.grantPermissions',{origin,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});
  const ev=async expr=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  const sel=s=>JSON.stringify(s);
  const p={actions:0,errors,get dialogs(){return dialogs},ev,send,
    async open(w=1000,h=900){await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<600});await send('Page.navigate',{url:origin+'/?'+Math.floor(performance.now()*1000)});await sleep(250)},
    // Real click at the element's centre. n picks among VISIBLE matches (negative counts from the end). Throws if hidden or covered.
    async click(s,n=0){p.actions++;const r=await ev(`(()=>{let v=[...document.querySelectorAll(${sel(s)})].filter(e=>e.checkVisibility());let e=v.at(${n});if(!e)return {err:'no visible '+${sel(s)}};e.scrollIntoView({block:'center'});let b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,t=document.elementFromPoint(x,y);if(!(e.contains(t)||t?.contains(e)))return {err:'covered '+${sel(s)}};return{x,y}})()`);
      if(r.err)throw Error(r.err);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:r.x,y:r.y,button:'left',clickCount:1});await sleep(15)},
    // Click a field, select all, type replacement text.
    async fill(s,text,n=0){await p.click(s,n);await ev('document.activeElement.select?.()');p.actions++;if(text==='')await p.key('Backspace',false);else await send('Input.insertText',{text});await sleep(15)},
    // Type into whatever has focus.
    async type(text){p.actions++;await send('Input.insertText',{text});await sleep(15)},
    async key(k,count=true){if(count)p.actions++;const map={Tab:9,Enter:13,Escape:27,Backspace:8,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,' ':32};const o={key:k,code:k===' '?'Space':k,windowsVirtualKeyCode:map[k],text:k==='Enter'?'\r':k===' '?' ':undefined};await send('Input.dispatchKeyEvent',{type:'keyDown',...o});await send('Input.dispatchKeyEvent',{type:'keyUp',...o,text:undefined});await sleep(15)},
    // <select> change; counts as two actions (open, choose)
    async choose(s,value){p.actions+=2;await ev(`(()=>{let e=document.querySelector(${sel(s)});if(!e?.checkVisibility())throw Error('hidden select');e.value=${sel(value)};if(e.value!==${sel(value)})throw Error('no option');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`)},
    // Paste into the URL field without counting actions (test setup).
    async load(u){await ev(`(()=>{for(const v of ['',${sel(u)}]){urlInput.value=v;urlInput.dispatchEvent(new Event('input',{bubbles:true}))}})()`);},
    async retype(u){await ev(`(()=>{urlInput.value=${sel(u)};urlInput.dispatchEvent(new Event('input',{bubbles:true}))})()`);},
    out:()=>ev(`outputUrl.checkVisibility()?outputUrl.textContent:null`),
    url:()=>ev('urlInput.value'),
    text:()=>ev('document.body.innerText'),
    async shot(f,full=true){const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:full});writeFileSync(f,Buffer.from(r.data,'base64'))},
    async close(){ws.close();const exited=new Promise(r=>proc.exitCode!==null?r():proc.once('exit',r));proc.kill();server.close();await Promise.race([exited,sleep(5000)]);try{rmSync(prof,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch(e){console.warn('Could not remove the temporary Chrome profile:',e.message)}}};
  return p}
