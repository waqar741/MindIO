export const recipes = [
 {id:'ocr', icon:'▤', title:'Read a screenshot', detail:'OCR → summarization', prompt:'Read and summarize a synthetic screenshot.', steps:[['Extract visible text','Worker 01','RapidOCR'],['Summarize the extraction','Worker 02','Local text model']]},
 {id:'code',icon:'⌘',title:'Review a code change',detail:'Code review → verification',prompt:'Review a synthetic change and list its edge cases.',steps:[['Review the proposed change','Worker 02','Local text model'],['Check the acceptance criteria','Main','Verification']]},
 {id:'offline',icon:'◷',title:'Test an offline worker',detail:'See how a pinned run queues',prompt:'Use only the pinned worker for a synthetic private task.',steps:[['Wait for the pinned device','Worker 03','Not available']]}
];
export const demoFleet = [
 {id:'main',role:'Coordinator',name:'Main',state:'Ready',model:'Local routing'},
 {id:'w1',role:'OCR worker',name:'Worker 01',state:'Ready',model:'RapidOCR'},
 {id:'w2',role:'Text worker',name:'Worker 02',state:'Ready',model:'Local text model'},
 {id:'w3',role:'Pinned worker',name:'Worker 03',state:'Offline',model:'Not available'}
];
export function startDemo(prompt,id,recipe,at){
 const text=prompt.trim();
 if(!text||text.length>2000||!id||!Number.isFinite(at))return null;
 const template=recipes.find(r=>r.id===recipe)??{id:'prompt',steps:[['Validate the task contract','Main','Local routing'],['Preview eligible assignment','Worker 02','Local text model']]};
 return {id,prompt:text,recipe:template.id,steps:template.steps,at};
}
export function demoState(run,now){
 const elapsed=Math.max(0,now-run.at);
 if(run.recipe==='offline')return {status:'Queued',detail:'Pinned device offline. This run cannot switch workers.',steps:['Waiting']};
 const terminal=elapsed>=2000;
 return {status:terminal?'Demo complete':'Running',detail:terminal?'Simulation finished. No model ran and no files were sent.':'Simulating dispatch and progress. No model is running.',steps:run.steps.map((_,i)=>terminal||elapsed>=(i+1)*1000?'Complete':elapsed>=i*1000?'Running':'Queued')};
}
