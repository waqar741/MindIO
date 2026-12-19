import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=fileURLToPath(new URL('../out/',import.meta.url));
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css'};
const srv=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const file=resolve(out,path==='/'?'index.html':path.slice(1));
  assert.ok(file.startsWith(out),'only exported files');
  res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');
  res.end(await readFile(file));
 }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+srv.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXE,args:process.env.BROWSER_NO_SANDBOX==='1'?['--no-sandbox']:[]});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const outside=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{if(!r.request().url().startsWith(origin+'/')){outside.push(r.request().url());return r.abort();}return r.continue();});
 await page.goto(origin);
 await page.getByRole('heading',{name:'What are we running?'}).waitFor();
 await page.getByRole('button',{name:'Read a screenshot'}).click();
 assert.match(await page.getByRole('textbox',{name:'Task prompt'}).inputValue(),/synthetic screenshot/);
 await page.getByRole('button',{name:'Simulate run'}).click();
 await page.getByText('Demo complete',{exact:true}).waitFor();
 await page.getByText('Simulation finished. No model ran and no files were sent.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Simulate run'}).isEnabled(),false);
 await page.getByRole('button',{name:'Worker fleet'}).click();
 await page.getByRole('dialog',{name:'Worker fleet'}).getByText('Worker 02').waitFor();
 await page.keyboard.press('Escape');
 assert.equal(await page.getByRole('dialog',{name:'Worker fleet'}).isVisible(),false);
 await page.getByRole('button',{name:'New run'}).click();
 await page.getByRole('button',{name:'Test an offline worker'}).click();
 await page.getByRole('textbox',{name:'Task prompt'}).press('Enter');
 await page.getByText('Pinned device offline. This run cannot switch workers.').waitFor();
 await page.getByRole('textbox',{name:'Search run history',exact:true}).fill('nonsense');
 await page.getByRole('complementary',{name:'Run navigation'}).getByText('No matching runs.').waitFor();
 await page.getByRole('textbox',{name:'Search run history',exact:true}).fill('read and summarize');
 await page.getByRole('complementary',{name:'Run navigation'}).getByRole('button',{name:/Read and summarize/}).click();
 await page.getByRole('heading',{name:/Read and summarize/}).waitFor();
 for(const width of [320,390,768,1440,1920,2560]){
  await page.setViewportSize({width,height:900});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal overflow at '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'Runs',exact:true}).click();
 await page.getByRole('dialog',{name:'Run navigation'}).getByRole('button',{name:'New run'}).click();
 await page.getByRole('heading',{name:'What are we running?'}).waitFor();
 assert.deepEqual(errors,[]);
 assert.deepEqual(outside,[]);
 console.log('Passed: demo completion, offline queue, new run, search, keyboard submit, mobile navigation, fleet dialog, six viewport checks, no browser errors, no external requests.');
}finally{await browser?.close();await new Promise(r=>srv.close(r));}
