import {mkdir,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import {ollama} from './ollama.mjs';
import {ONTOLOGY,ANSWER_SCHEMA,parseAnswer} from './model-suite.mjs';
import {accuracy} from './score.mjs';
const models=process.argv.slice(2);
if(!models.length){console.error('Pass the exact installed tags shown by ollama list. No models are downloaded.');process.exit(2)}
const installed=await ollama('/api/tags').catch(e=>{console.error('Cannot reach Ollama on 127.0.0.1:11434: '+e.message);process.exit(2)});
const byTag=new Map((installed.models??[]).map(m=>[m.name,m]));
const rows=[],skip=[],seen=new Set();
const vision=(process.env.MESH_VISION_MODELS??'').split(',').map(s=>s.trim());
const samples=Number(process.env.MESH_MODEL_RUNS??'1');
if(!Number.isInteger(samples)||samples<1||samples>3)throw Error('MESH_MODEL_RUNS must be 1 to 3');
const report={date:new Date().toISOString(),host:{platform:os.platform(),ramGiB:os.totalmem()/2**30,logicalCpus:os.availableParallelism()},mode:'serial; model kept warm within run; no automatic pulls',samples,rows,skip};
const dir='results';await mkdir(dir,{recursive:true});
const modelFixtures=[
 ['dense','SKU 1028 BLUE 14 SKU 2091 AMBER 23 SKU 3336 GREEN 11 Open stock report'],
 ['contrast','REVIEW REQUIRED Queue number 441 Review item'],
 ['iconplay','Archive overview'],['chart','QUARTERLY OUTPUT MARCH 125']
];
for(const name of models){
 const m=byTag.get(name);
 if(!m){skip.push({model:name,reason:'not installed'});continue}
 if(m.digest&&seen.has(m.digest)){skip.push({model:name,reason:'duplicate artifact digest'});continue}
 if(m.digest)seen.add(m.digest);
 const isVision=vision.includes(name);
 const cases=isVision?modelFixtures.map(([id,answer])=>({use:'ocr',id,answer})):Object.entries(ONTOLOGY).flatMap(([use,a])=>a.map(x=>({use,...x})));
 for(let run=1;run<=samples;run++){
  for(const c of cases){
   const t=performance.now();let row={model:name,digest:m.digest,quantization:m.details?.quantization_level??null,run,use:c.use,id:c.id};
   try{
    const msg=isVision?{role:'user',content:'Transcribe all visible words and numbers in reading order. Output text only.',images:[(await readFile(dir+'/'+c.id+'.png')).toString('base64')]}:{role:'user',content:c.input+' Return only JSON matching this schema: '+JSON.stringify(ANSWER_SCHEMA)};
    const data=await ollama('/api/chat',{model:name,stream:false,messages:[msg],keep_alive:'90s',options:{temperature:0,seed:117,num_ctx:4096,num_predict:isVision?300:75},...(!isVision?{format:ANSWER_SCHEMA,...(/qwen3(?:\.5)?:/.test(name)?{think:false}:{})}:{} )});
    const raw=data.message?.content??'',answer=isVision?raw:parseAnswer(raw);
    row={...row,status:'measured',answer,...(isVision?accuracy(c.answer,answer):{schemaValid:answer!==null,correct:answer===c.answer}),ms:performance.now()-t,loadMs:(data.load_duration??0)/1e6,tokensPerSecond:data.eval_duration?data.eval_count/(data.eval_duration/1e9):null};
   }catch(e){row={...row,status:'failed',error:e.message.slice(0,140)}}
   rows.push(row);
  }
 }
 // Explicitly unload this benchmark model before moving to the next on 8 GB laptops.
 await ollama('/api/chat',{model:name,messages:[],stream:false,keep_alive:0},15000).catch(e=>skip.push({model:name,reason:'could not explicitly unload: '+e.message}));
}
await writeFile(dir+'/model-benchmark.json',JSON.stringify(report,null,2)+'\n');
const group=Object.groupBy(rows,x=>x.model+' / '+x.use);
const median=a=>{const x=a.slice().sort((a,b)=>a-b);return x.length?(x[(x.length-1)>>1]+x[x.length>>1])/2:null};
console.table(Object.entries(group).map(([group,all])=>{const a=all.filter(x=>x.status==='measured');return {group,measured:a.length,attempted:all.length,correct:a[0]?.use==='ocr'?undefined:a.filter(x=>x.correct).length,medianMs:median(a.map(x=>x.ms)),medianCER:median(a.flatMap(x=>x.cer==null?[]:[x.cer]))}}));
if(skip.length)console.table(skip);
console.log('Saved results/model-benchmark.json');
if(!rows.length||rows.some(x=>x.status==='failed'))process.exitCode=1;
