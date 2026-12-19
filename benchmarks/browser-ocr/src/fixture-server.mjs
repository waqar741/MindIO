import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url);
const fixtures=new Map([['/',new URL('../fixtures/index.html',import.meta.url)],['/frame.html',new URL('../fixtures/frame.html',import.meta.url)]]);
for(const [file,pkg,script] of [['/react.js','react','react.development.js'],['/react-dom.js','react-dom','react-dom.development.js']]){
 try{fixtures.set(file,path.join(path.dirname(require.resolve(pkg+'/package.json')),'umd',script))}catch{}
}
export async function startFixture() {
 const server=http.createServer(async(req,res)=>{
  const path=(req.url??'/').split('?')[0];
  const file=fixtures.get(path);
  if(req.method!=='GET'||!file){res.writeHead(404).end();return}
  try{res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(await readFile(file))}
  catch{res.destroy()}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((r,j)=>server.close(e=>e?j(e):r()))};
}
