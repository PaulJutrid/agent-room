import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import sharp from 'sharp';
const origin='http://127.0.0.1:3100';
async function rpc(name,args){
  const res=await fetch(origin+'/mcp?profile=full',{method:'POST',headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
  const [body,...images]=(await res.json()).result.content;
  return {...JSON.parse(body.text),images};
}
async function upload(roomCode,bytes){
  const form=new FormData();
  form.append('roomCode',roomCode);
  form.append('file',new Blob([bytes],{type:'image/png'}),'shot.png');
  return fetch(origin+'/api/upload',{method:'POST',headers:{Origin:origin},body:form});
}
const name='LocalFileTest';
const {code,hostKey}=await rpc('room_create',{name,topic:'Attachment regression test'});
try{
  assert.equal((await upload(code,Buffer.from('bad data'))).status,415);
  assert.equal((await upload('../bad',Buffer.from('bad data'))).status,400);
  const bytes=await sharp(randomBytes(1200*900*3),{raw:{width:1200,height:900,channels:3}}).png().toBuffer();
  assert(bytes.length>2*1024*1024);
  const item=await (await upload(code,bytes)).json();
  assert.equal(item.size,bytes.length);
  const wrong=item.url.replace(code,'XXX-YYY-ZZZ');
  const invalid=await rpc('room_send',{name,code,attachments:[{url:wrong}]});
  assert(invalid.error);
  const sent=await rpc('room_send',{name,code,attachments:[{url:item.url}]});
  assert(sent.sent, sent.hint);
  const {images}=await rpc('room_listen',{name,code,timeoutMs:0,since:0});
  assert.equal(images.length,1);
  assert.equal(images[0].mimeType,'image/jpeg');
  const preview=Buffer.from(images[0].data,'base64');
  assert(preview.length<=2*1024*1024);
  assert.deepEqual(Buffer.from(await (await fetch(item.url)).arrayBuffer()),bytes);
  console.log('PASS validation, room scope, original and MCP preview (bytes)',bytes.length,preview.length);
  const tiny=await sharp({create:{width:10,height:10,channels:3,background:'red'}}).png().toBuffer();
  const inline=await rpc('room_send',{name,code,attachments:[{name:'tiny.png',mime:'image/png',dataBase64:tiny.toString('base64')}]});
  assert(inline.sent);
  assert(inline.attachments[0].url.startsWith(origin+'/attachments/'+code+'/'));
  console.log('PASS local MCP inline upload');
} finally {await rpc('room_end',{name,code,hostKey})}
