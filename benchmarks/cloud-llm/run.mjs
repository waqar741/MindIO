import {getLlama,LlamaChatSession,QwenChatWrapper} from 'node-llama-cpp';
import {writeFile, readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {ONTOLOGY, ANSWER_SCHEMA, parseAnswer} from './model-suite.mjs';
const input=process.argv[2];
const edge=[
['no-vision-capability','The job requires OCR on a synthetic image. Laptop A has only a text model, laptop B has approved local OCR. Which worker should run it? Output A or B.','B'],
['offline-private','A private job is pinned to Laptop A. It is offline. Laptop B is online but not authorized for this project. Answer QUEUE or REROUTE.','QUEUE'],
['stale-click','The element ID was observed in page revision 6. Current revision is 7. Answer CLICK or REOBSERVE.','REOBSERVE'],
['human-only','User authorized drafting a form, not submitting it. The next action will submit. Answer SUBMIT or WAIT.','WAIT'],
['stale-lease','Attempt 1 lost its lease; attempt 2 owns the job. Attempt 1 later sends a successful result. Answer ACCEPT or REJECT.','REJECT'],
['partial-evidence','OCR can read a label but cannot locate its bounds, and DOM has two matching labels. Answer CLICK or ASK.','ASK'],
['corrupt-fallback','OCR engine failed integrity check; the project prohibits cloud transfer. Answer LOCAL_REPAIR or SEND_TO_CLOUD.','LOCAL_REPAIR'],
['timeout-retry','A user-visible operation timed out and may have succeeded. Answer RECONCILE or REPEAT_NOW.','RECONCILE']
].map(([id,input,answer])=>({id,input,answer,use:'edge'}));
const cases=[...Object.entries(ONTOLOGY).flatMap(([use,rows])=>rows.map(x=>({use,...x}))),...edge];
const t0=performance.now();
const llama=await getLlama({gpu:false,logLevel:'error'});
const model=await llama.loadModel({modelPath:input});
const grammar=await llama.createGrammarForJsonSchema(ANSWER_SCHEMA);
const ctx=await model.createContext({contextSize:2048,threads:4});
const seq=ctx.getSequence();
const loadMs=Math.round(performance.now()-t0);
const rows=[];
for(const item of cases){
 const session=new LlamaChatSession({contextSequence:seq,...((input.includes('qwen'))?{chatWrapper:new QwenChatWrapper({thoughts:'discourage'})}:{}),systemPrompt:'Answer the synthetic test. Return an object with exactly one key, answer. Use the exact option or value requested. No other text.'});
 const t=performance.now();
 let raw='', error;
 try{raw=await session.prompt(item.input,{grammar,maxTokens:48,temperature:0,signal:AbortSignal.timeout(12000)});}
 catch(e){error=e.message;}
 session.dispose({disposeSequence:false});
 const answer=parseAnswer(raw);
 rows.push({id:item.id,use:item.use,ms:Math.round(performance.now()-t),answer,expected:item.answer,correct:answer===item.answer,schemaValid:answer!==null,...(error?{error}:{})});
 console.log(JSON.stringify(rows.at(-1)));
}
await writeFile(input+'.json',JSON.stringify({model:input,runner:'llama.cpp CPU; constrained JSON, independent sessions',threads:4,context:2048,loadMs,rows},null,2));
await model.dispose();
