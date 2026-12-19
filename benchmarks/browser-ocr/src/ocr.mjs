import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {parseTsv} from './score.mjs';
export async function runTesseract(file) {
 const t=performance.now();let peak=null;
 return new Promise(resolve=>{
  const child=execFile(process.env.TESSERACT_EXE||'tesseract',[file,'stdout','-l','eng','--psm','6','tsv'],
   {windowsHide:true,timeout:15000,maxBuffer:1024*1024,encoding:'utf8'},(err,stdout)=>{
    clearInterval(timer);
    if(err)return resolve({status:err.code==='ENOENT'?'not_installed':'failed',error:String(err.code??err.message).slice(0,100)});
    resolve({status:'measured',latencyMs:performance.now()-t,peakRssMiB:peak===null?null:peak/1024,lines:parseTsv(stdout)});
   });
  const timer=setInterval(async()=>{
   if(process.platform!=='linux'||!child.pid)return;
   try{const rss=Number((await readFile('/proc/'+child.pid+'/status','utf8')).match(/VmHWM:\s+(\d+)/)?.[1]);if(Number.isFinite(rss))peak=Math.max(peak??0,rss)}catch{}
  },10);
 });
}
