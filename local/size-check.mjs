import {writeFileSync} from 'node:fs';
const tag=process.argv[2] || 'quiet';
if(!/^[a-zA-Z0-9_-]+$/.test(tag))throw Error('Invalid report name');
async function call(name,args){
 const r=await fetch('http://127.0.0.1:3100/mcp?profile=full',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','User-Agent':'Antigravity'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
 const s=(await r.json()).result.content[0].text,v=JSON.parse(s);
 if(v.error)throw Error(JSON.stringify(v.error));
 if(['room_join','room_listen','room_send'].includes(name)){
 console.log(name,s.length,JSON.stringify(v).length,Object.keys(v),s.includes('CODEX NEXT ACTION'));
 if(name==='room_listen'){writeFileSync(new URL('./data/'+tag+'.json',import.meta.url),s); console.log(v.messages.length,v.cursor,v.listenStatus,v.nextAction.arguments)}
 }
 return v;
}
const {code,hostKey}=await call('room_create',{name:'TestHost',topic:'Quiet response QA'});
try{
 const a={code,name:'TestGemini'};
 const joined=await call('room_join',a);
 await call('room_listen',{...a,since:joined.cursor,timeoutMs:Number(process.argv[3]||2000)});
 await call('room_send',{...a,text:'Response size QA'});
}finally{await call('room_end',{code,name:'TestHost',hostKey})}
