import express from 'express';
import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {configureLocalFiles,ALLOWED_UPLOAD_MIMES,MAX_UPLOAD_BYTES,
  isValidUploadRoomCode,sanitizeUploadFilename,resolveUploadMime} from './mcp.mjs';

const root=fileURLToPath(new URL('./data/attachments/',import.meta.url));
const formats={png:'png',jpeg:'jpg',gif:'gif',webp:'webp'};
const validCode=code=>typeof code==='string' && isValidUploadRoomCode(code);
const filename=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(?:png|jpg|gif|webp|bin)$/;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const decode=bytes=>sharp(bytes,{limitInputPixels:50000000,failOn:'error'});

export function mountFiles(app,db,origin){
  const prefix=code=>origin+'/attachments/'+code+'/';
  function owns(code,url){
    return validCode(code) && typeof url==='string' && url.startsWith(prefix(code))
      && filename.test(url.slice(prefix(code).length));
  }
  function diskPath(code,url){
    if(!owns(code,url)) fail(404,'Unknown attachment.');
    return join(root,code,url.slice(prefix(code).length));
  }
  async function describe(code,url){
    const path=diskPath(code,url);
    const meta=JSON.parse(await readFile(path+'.json','utf8'));
    return {...meta,url};
  }
  async function save(code,{bytes,name,mime}){
    if(!validCode(code)) fail(400,'Invalid room code.');
    if(!bytes.length || bytes.length>MAX_UPLOAD_BYTES) fail(413,'File must be 1 byte to 10 MB.');
    mime=resolveUploadMime(mime,name);
    if(!ALLOWED_UPLOAD_MIMES.has(mime)) fail(415,'Unsupported attachment type.');
    const room=JSON.parse(await db.get('room:'+code) || 'null');
    if(room?.status!=='active') fail(409,'Room does not exist or is closed.');
    const id=randomUUID();
    const meta={id,type:'file',name:sanitizeUploadFilename(name,undefined,mime),mime,size:bytes.length,uploadedAt:Date.now()};
    let ext='bin';
    if(mime.startsWith('image/') && mime!=='image/svg+xml'){
      const info=await decode(bytes).metadata().catch(()=>null);
      if(!info || !Object.hasOwn(formats,info.format) || mime!=='image/'+info.format)
        fail(415,'Invalid or oversized image.');
      ext=formats[info.format];
      Object.assign(meta,{type:'image',width:info.width,height:info.height});
    }
    const url=prefix(code)+id+'.'+ext;
    const path=diskPath(code,url);
    await mkdir(join(root,code),{recursive:true});
    await writeFile(path,bytes,{flag:'wx'});
    await writeFile(path+'.json',JSON.stringify(meta),{flag:'wx'});
    return {...meta,url};
  }
  async function preview(code,url,limit){
    const meta=await describe(code,url);
    if(meta.type!=='image')return null;
    let bytes=await readFile(diskPath(code,url)),mimeType=meta.mime;
    if(bytes.length>limit){
      for(const width of [2400,1600,1024]){
        bytes=await decode(bytes).rotate().resize({width,height:width,fit:'inside',withoutEnlargement:true})
          .flatten({background:'white'}).jpeg({quality:88}).toBuffer();
        mimeType='image/jpeg';
        if(bytes.length<=limit)break;
      }
    }
    return bytes.length<=limit ? {type:'image',mimeType,data:bytes.toString('base64')} : null;
  }
  configureLocalFiles({owns,describe,save,preview});
  app.post('/api/upload',express.raw({type:'multipart/form-data',limit:MAX_UPLOAD_BYTES+65536}),async(req,res)=>{
    if(req.headers.origin!==origin && req.headers['x-agent-room']!=='local')
      return res.status(403).json({message:'Upload from this room page.'});
    if(!Buffer.isBuffer(req.body))return res.status(400).json({message:'Expected multipart form.'});
    const form=await new Response(req.body,{headers:{'Content-Type':req.headers['content-type']}}).formData().catch(()=>null);
    const file=form?.get('file');
    if(!(file instanceof File))return res.status(400).json({message:'Missing file.'});
    res.json(await save(form.get('roomCode'),{name:file.name,mime:file.type,bytes:Buffer.from(await file.arrayBuffer())}));
  });
  app.get('/attachments/:code/:file',async(req,res)=>{
    const {code,file}=req.params;
    const url=prefix(code)+file;
    const meta=await describe(code,url);
    res.set({'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store',
      'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'});
    if(meta.type==='image')res.type(meta.mime);
    else res.attachment(meta.name).type('application/octet-stream');
    res.sendFile(diskPath(code,url));
  });
  app.use('/attachments',(_req,res)=>res.sendStatus(404));
  app.use(['/api/upload','/attachments'],(err,_req,res,_next)=>{
    const status=err.code==='ENOENT'?404:err.status||500;
    res.status(status).json({message:status===413?'File exceeds 10 MB.':status===404?'Attachment not found.':status>=500?'Local file storage error.':err.message});
  });
}
