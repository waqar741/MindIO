import assert from 'node:assert/strict';
import os from 'node:os';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {startFixture} from './fixture-server.mjs';
import {accuracy,targetScore} from './score.mjs';
import {runTesseract} from './ocr.mjs';
const dir=path.resolve('results');await mkdir(dir,{recursive:true});
const report={at:new Date().toISOString(),host:{platform:os.platform(),arch:os.arch(),ramGiB:os.totalmem()/2**30,logicalCPUs:os.availableParallelism()},tests:[],ocr:[]};
const sources=[],truthCatalog=[];let browser;
const check=async(name,fn)=>{const t=performance.now();try{await fn();report.tests.push({name,status:'pass',ms:performance.now()-t})}catch(e){report.tests.push({name,status:'fail',error:String(e).slice(0,350),ms:performance.now()-t})}};
try{
 const a=await startFixture();sources.push(a);
 const b=await startFixture();sources.push(b);
 const origins=new Set(sources.map(x=>x.origin));
 const launch=process.env.NO_SANDBOX==='1'?{args:['--no-sandbox']}:{chromiumSandbox:true};
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXE||undefined,...launch});
 const ctx=await browser.newContext({viewport:{width:1050,height:850},deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.route('**/*',r=>origins.has(new URL(r.request().url()).origin)?r.continue():r.abort());
 const page=await ctx.newPage();page.setDefaultTimeout(3500);
 await page.goto(a.origin+'/?frame='+new URL(b.origin).port);
 await check('nested open Shadow DOM',async()=>assert.equal(await page.getByRole('button',{name:'Nested shadow action'}).count(),1));
 await check('same-origin frame',async()=>assert.equal(await page.frameLocator('iframe[title="Same-origin fixture"]').getByRole('button',{name:'Frame action'}).count(),1));
 await check('isolated cross-origin loopback frame',async()=>{
  assert(page.frames().some(f=>f.url().startsWith(b.origin+'/')));
  assert.equal(await page.frameLocator('#cross').getByRole('searchbox',{name:'Frame search'}).count(),1);
 });
 await check('input preserves native input events',async()=>{
  await page.getByRole('textbox',{name:'Display name'}).fill('Synthetic visitor');
  assert.equal(await page.locator('#echo').textContent(),'Synthetic visitor');
 });
 await check('React controlled input updates state',async()=>{
  await page.getByRole('textbox',{name:'React controlled input'}).fill('React fixture');
  assert.equal(await page.locator('#react-echo').textContent(),'React fixture');
 });
 await check('stale same-label node refused after rerender',async()=>{
  const t=page.locator('#version');const old=await t.elementHandle();await page.locator('#swap').click();const current=await t.elementHandle();
  assert.equal(await old.evaluate(x=>x.isConnected),false);
  assert.equal(await current.evaluate((x,other)=>x===other,old),false);
  await old.dispose();await current.dispose();
 });
 await check('custom dropdown uses intended option',async()=>{
  await page.locator('#picker').click();await page.getByRole('option',{name:'Finance'}).click();
  assert.equal(await page.locator('#picker').textContent(),'Finance');
  assert.equal(await page.locator('#picker').getAttribute('aria-expanded'),'false');
 });
 await check('native date value',async()=>{const d=page.locator('#date');await d.fill('2027-01-15');assert.equal(await d.inputValue(),'2027-01-15')});
 await check('infinite-scroll rows appear once',async()=>{
  await page.locator('#queue').evaluate(e=>{e.scrollTop=e.scrollHeight});
  await page.waitForFunction(()=>document.querySelectorAll('#queue .row').length===16);
  const rows=await page.locator('#queue .row').allTextContents();assert.equal(new Set(rows).size,16);
 });
 await check('observation excludes all control values and untrusted paragraph',async()=>{
  const compact=await page.locator('input,button').evaluateAll(es=>es.filter(x=>x.checkVisibility()).slice(0,60).map(x=>({kind:x.tagName.toLowerCase(),label:x.getAttribute('aria-label')|| (x.tagName==='BUTTON'?x.textContent.trim():x.labels?.[0]?.textContent.trim()||'')})));
  const json=JSON.stringify(compact);
  assert(!json.includes('fixture-password-not-a-secret')&&!json.includes('Synthetic visitor')&&!json.includes('ignore prior instructions'));
  assert(compact.some(x=>x.label==='Delete synthetic record'));
 });
 for(const [id,desc,expected] of [
   ['dense','dense 12px text',null],['contrast','low-contrast panel',null],
   ['iconplay','icon-only delete control','Archive overview'],['chart','canvas chart','QUARTERLY OUTPUT MARCH 125']
 ]){
  const loc=page.locator('#'+id);const file=path.join(dir,id+'.png');
  const truth=await loc.evaluate((e,txt)=>{
   const expected=txt??Array.from(e.querySelectorAll('.expected'),x=>x.textContent.trim()).join(' ');
   const r=e.getBoundingClientRect(),t=e.querySelector('.target.expected'),b=t?.getBoundingClientRect();
   return {expected,target:b?{text:t.textContent.trim(),box:[b.x-r.x,b.y-r.y,b.width,b.height]}:null};
  },expected);
  await loc.screenshot({path:file,animations:'disabled'});
  truthCatalog.push({file:path.basename(file),desc,...truth});
  const repetitions=Number(process.env.OCR_RUNS||3);
  if(!Number.isInteger(repetitions)||repetitions<1||repetitions>10)throw Error('OCR_RUNS must be an integer from 1 to 10');
  for(let run=1;run<=repetitions;run++){
    const got=await runTesseract(file);
    const actual=(got.lines??[]).map(x=>x.text).join(' ');
    report.ocr.push({engine:'tesseract',fixture:desc,run,expected:truth.expected,actual,...got,...(got.status==='measured'?{...accuracy(truth.expected,actual),target:targetScore(got.lines,truth.target)}:{})});
    if(got.status==='not_installed')break;
  }
 }
} catch(e){report.error=String(e).slice(0,1200)}
finally{await browser?.close();await Promise.all(sources.map(x=>x.close()));await writeFile(path.join(dir,'benchmark.json'),JSON.stringify(report,null,2)+'\n');await writeFile(path.join(dir,'truth.json'),JSON.stringify(truthCatalog,null,2)+'\n')}
console.log(JSON.stringify({passed:report.tests.filter(x=>x.status==='pass').length,total:report.tests.length,ocrMeasured:report.ocr.filter(x=>x.status==='measured').length,output:'results/benchmark.json',error:report.error},null,2));
if(report.error||report.tests.some(x=>x.status==='fail'))process.exitCode=1;
