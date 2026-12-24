import express from 'express';
import {createClient} from 'redis';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import handler from './mcp.mjs';
import {mountFiles} from './files.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const key=randomBytes(32).toString('hex'),origin='http://127.0.0.1:3100';
Object.assign(process.env,{AGENT_ROOM_SITE_URL:origin,UPSTASH_REDIS_REST_URL:origin+'/store',UPSTASH_REDIS_REST_TOKEN:'local-only'});
const p=spawn(process.cwd()+'/runtime/Redis-8.12.2-Windows-x64-msys2/redis-server.exe',['--bind','127.0.0.1','--port','16379','--appendonly','yes','--requirepass',key],{cwd:'data',windowsHide:true,stdio:'inherit'});
p.on('exit',()=>process.exit(1)); process.on('exit',()=>p.kill());
const db=createClient({password:key,socket:{host:'127.0.0.1',port:16379}});
db.on('error',e=>console.error(e.message)); await db.connect();
const scripts=new Set();
for(const name of ['rooms','messages','tasks','docs']){
 const mod=await import('../packages/upstash-client/dist/'+name+'.js');
 for(const [k,v] of Object.entries(mod))if(k.endsWith('_SCRIPT'))scripts.add(v);
}
const app=express();
app.use((req,res,next)=>{
 if(req.headers.host!=='127.0.0.1:3100'||(req.headers.origin&&req.headers.origin!==origin))return res.sendStatus(403);
 res.set('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'");
 next();
});
app.use(express.json({limit:'8mb'}));
mountFiles(app,db,origin);
app.all('/mcp',handler);
app.get('/health',async(req,res)=>res.json({redis:await db.ping()}));
const allowed=new Set('DEL EXPIRE EXPIREAT GET HSET HVALS INCR LLEN LRANGE LTRIM RPUSH SADD SCARD SET SMEMBERS SREM'.split(' '));
async function command(cmd){
 if(!Array.isArray(cmd)||!(allowed.has(cmd[0])||cmd[0]==='EVAL'&&scripts.has(cmd[1])))throw Error('unsupported command '+cmd[0]);
 return {result:await db.sendCommand(cmd.map(String))};
}
app.post(['/store','/store/','/store/pipeline'],async(req,res)=>{
 if(req.headers.authorization!=='Bearer local-only')return res.sendStatus(403);
 res.json(req.path.endsWith('pipeline')?await Promise.all(req.body.map(command)):await command(req.body));
});
app.use(express.static('../apps/web/dist',{redirect:false}));
app.get(/.*/,(req,res)=>res.sendFile(fileURLToPath(new URL('../apps/web/dist/index.html',import.meta.url))));
app.listen(3100,'127.0.0.1',()=>console.log(origin));
