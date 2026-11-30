import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {localDB} from './local-db.mjs';
const dbFile='/tmp/stride-nourish-preview.sqlite';
let db;
if(existsSync(dbFile)){
 const {spawnSync}=await import('node:child_process');
 // localDB initializes an empty test database; the persistent adapter is kept in this process.
 db=localDB(dbFile,true);
}else db=localDB(dbFile,true);
const root=new URL('..',import.meta.url);
const apiSource=await readFile(new URL('app/api.js',root),'utf8');
const {api}=await import('data:text/javascript;base64,'+Buffer.from(apiSource).toString('base64'));
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost:5173');
 if(url.pathname.startsWith('/api/')){
  const chunks=[];for await(const c of req)chunks.push(c);
  const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id','development-user');headers.set('oai-authenticated-user-email','preview@example.test');
  const request=new Request(url,{method:req.method,headers,body:!['GET','HEAD'].includes(req.method)?Buffer.concat(chunks):undefined});const r=await api(request,{DB:db});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
 }
 if(url.pathname==='/assets/food-atlas.png'){res.writeHead(200,{'Content-Type':'image/png'});res.end(await readFile(new URL('app/food-atlas.png',root)));return}
 res.writeHead(200,{'Content-Type':'text/html'});res.end(await readFile(new URL('app/index.html',root)));
 }catch(e){res.writeHead(500);res.end(e.message)}}).listen(5173,'127.0.0.1',()=>console.log('Local: http://localhost:5173 (development identity only)'));
