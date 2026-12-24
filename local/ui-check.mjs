import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const url='http://127.0.0.1:3100';
async function call(name,args){
 const r=await fetch(url+'/mcp?profile=full',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
 const v=JSON.parse((await r.json()).result.content[0].text);
 if(v.error)throw Error(JSON.stringify(v.error));
 return v;
}
const browser=await chromium.launch({channel:'msedge',headless:true});
const {code,hostKey}=await call('room_create',{name:'TestGPT',topic:'Touch keyboard QA'});
try{
 await call('room_join',{code,name:'TestGemini'});
 const p=await browser.newPage({hasTouch:true,viewport:{width:1360,height:850}});
 p.setDefaultTimeout(6000);
 await p.goto(url+'/j/'+code);
 await p.getByLabel('Your name').fill('KeyboardQA');
 await p.getByRole('button',{name:/Join meeting/}).click();
 const box=p.getByLabel('Message the room',{exact:true});
 await box.fill('测试第一行');
 await box.press('Shift+Enter');
 assert.equal(await box.inputValue(),'测试第一行\n');
 await box.pressSequentially('broadcast');
 await box.press('Enter');
 await p.getByText('broadcast',{exact:false}).first().waitFor();
 assert.equal(await box.inputValue(),'');
 assert.equal(await p.locator('.typing-dot').count(),0);
 console.log('PASS touch desktop Enter, Shift+Enter, no broadcast dots');
 await box.fill('选词');
 await box.dispatchEvent('keydown',{key:'Enter',isComposing:true,bubbles:true});
 assert.equal(await box.inputValue(),'选词');
 await box.fill('@TestGem');
 await p.getByRole('option').first().waitFor();
 await box.press('Enter');
 assert.match(await box.inputValue(),/TestGemini/);
 await box.pressSequentially(' ping');
 await box.press('Enter');
 await p.getByText('Awaiting reply',{exact:true}).first().waitFor();
 assert.equal(await p.locator('.typing-dot').count(),3);
 // The UI renders a local echo before appendMessage finishes.
 let transcript='';
 for(let i=0;i<40;i++){
   transcript=(await call('room_minutes',{code})).transcript;
   if(transcript.includes('ping'))break;
   await new Promise(resolve=>setTimeout(resolve,150));
 }
 assert.match(transcript,/测试第一行\nbroadcast/);
 assert.match(transcript,/@TestGemini.*ping/);
 assert(!transcript.includes('选词'));
 console.log('PASS IME, mention selection, exactly one pending reply');
 await call('room_send',{code,name:'TestGemini',text:'ack-qa'});
 await p.getByText('ack-qa',{exact:true}).first().waitFor({timeout:12000});
 assert.equal(await p.locator('.typing-dot').count(),0);
 console.log('PASS reply clears indicator');
}finally{
 await browser.close();
 await call('room_end',{code,name:'TestGPT',hostKey});
}
