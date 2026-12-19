import http from 'node:http';
const limit=4*1024*1024;
export function ollama(route,data,timeout=90000,port=11434){
 if(!['/api/tags','/api/chat','/api/ps'].includes(route))throw Error('Unsupported local API path');
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:route,method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{}},res=>{
   const chunks=[]; let bytes=0;
   res.on('data',x=>{bytes+=x.length;if(bytes>limit)res.destroy(Error('Ollama response too large'));else chunks.push(x)});
   res.on('error',reject);
   res.on('end',()=>{try{if(res.statusCode!==200)throw Error('Ollama HTTP '+res.statusCode);resolve(JSON.parse(Buffer.concat(chunks)))}catch(e){reject(e)}});
  });
  const timer=setTimeout(()=>req.destroy(Error('Local request timed out')),timeout);req.once('close',()=>clearTimeout(timer));req.on('error',reject);
  req.end(data?JSON.stringify(data):undefined);
 });
}
