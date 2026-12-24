import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomInt,createHash} from 'node:crypto';
const url='http://127.0.0.1:3100';
async function call(name,args){
 const r=await fetch(url+'/mcp?profile=full',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
 const v=JSON.parse((await r.json()).result.content[0].text);
 if(v.error)throw Error(JSON.stringify(v.error));
 return v;
}
const browser=await chromium.launch({channel:'msedge',headless:true});
const {code,hostKey}=await call('room_create',{name:'ImageQA',topic:'Local screenshot test'});
const state={code,hostKey};
const save=()=>writeFile(new URL('./data/image-check.json',import.meta.url),JSON.stringify(state));
await save();
try {
 const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
 const p=await ctx.newPage();
 p.setDefaultTimeout(8000);
 await p.goto(url+'/j/'+code);
 await p.getByLabel('Your name').fill('WebQA');
 await p.getByRole('button',{name:/Join meeting/}).click();
 const box=p.getByLabel('Message the room',{exact:true});
 await box.waitFor();
 const challenge=String(randomInt(100000,1000000));
 const label=await p.evaluateHandle(value=>{
   const el=document.createElement('div');
   el.textContent=value;
   el.style.cssText='position:fixed;left:4px;top:4px;z-index:99999;font: bold 80px monospace;color:white;background:#2056a2;padding:25px';
   document.body.append(el);return el;
 },challenge);
 const proof=await label.asElement().screenshot();
 await label.evaluate(el=>el.remove());
 state.hash=createHash('sha256').update(challenge).digest('hex');
 await save();
 const inputs=process.argv[2]?[await readFile(process.argv[2]),proof]:[proof];
 state.images=[];
 for(const bytes of inputs){
   await box.click();
   await p.evaluate(async data=>{
     const png=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/png'});
     await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
   },bytes.toString('base64'));
   const upload=p.waitForResponse(r=>r.url()===url+'/api/upload');
   await p.keyboard.press('Control+v');
   const response=await upload;
   const item=await response.json();
   assert.equal(response.status(),200,JSON.stringify(item));
   await p.locator('button[title^="Remove "]').first().waitFor();
   await box.press('Enter');
   const img=p.locator('img[src="'+item.url+'"]');
   await img.first().waitFor();
   await img.first().evaluate(el=>el.decode());
   const original=await readFile(new URL('./data'+new URL(item.url).pathname,import.meta.url));
   const web=await fetch(item.url);
   assert.deepEqual(Buffer.from(await web.arrayBuffer()),original);
   state.images.push({url:item.url,sha:createHash('sha256').update(original).digest('hex')});
   console.log('Ctrl+V, upload, render, disk readback OK',code,item.width,item.height,item.size);
   await save();
 }
 for(let i=0;i<30;i++){
   const result=await call('room_minutes',{code});
   if(state.images.every(img=>result.transcript.includes(img.url)))break;
   if(i===29)throw Error('attachment missing in history');
   await new Promise(resolve=>setTimeout(resolve,100));
 }
} finally {await browser.close()}
