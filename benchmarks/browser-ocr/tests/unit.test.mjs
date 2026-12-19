import test from 'node:test';import assert from 'node:assert/strict';
import {accuracy,parseTsv,targetScore} from '../src/score.mjs';
import {startFixture} from '../src/fixture-server.mjs';
test('OCR scoring is case/whitespace invariant',()=>assert.deepEqual(accuracy('  A  B ','a b'),{cer:0,wer:0}));
test('missing text scores complete error, extra text is not silently ignored',()=>{assert.equal(accuracy('word','').wer,1);assert.equal(accuracy('a','a b c').wer,2)});
test('TSV combines the words and real rectangle',()=>assert.deepEqual(parseTsv('header\n5\t1\t1\t1\t1\t1\t10\t20\t20\t12\t92\tOpen\n5\t1\t1\t1\t1\t2\t35\t19\t35\t13\t91\tstock\n'),[{text:'Open stock',box:[10,19,60,13]}]));
test('ambiguous target is not scored as a click',()=>assert.equal(targetScore([{text:'Open',box:[0,0,3,4]},{text:'OPEN',box:[4,6,3,4]}],{text:'open',box:[0,0,3,4]}).status,'ambiguous'));
test('icon without ground-truth text does not get a coordinates claim',()=>assert.equal(targetScore([],null).status,'not_applicable'));
test('fixture server binds loopback and only serves known GET paths',async()=>{const s=await startFixture();try{assert.equal(new URL(s.origin).hostname,'127.0.0.1');assert.equal((await fetch(s.origin+'/frame.html')).status,200);assert.equal((await fetch(s.origin+'/other')).status,404);assert.equal((await fetch(s.origin+'/',{method:'POST'})).status,404)}finally{await s.close()}});
import {parseAnswer,ONTOLOGY} from '../src/model-suite.mjs';
test('model grader rejects extra fields and malformed JSON',()=>{assert.equal(parseAnswer('{"answer":"9"}'),'9');assert.equal(parseAnswer('{"answer":"9","click":true}'),null);assert.equal(parseAnswer('answer: 9'),null)});
test('no duplicate benchmark IDs across use cases',()=>{const ids=Object.values(ONTOLOGY).flat().map(x=>x.id);assert.equal(ids.length,new Set(ids).size)});
import {createServer} from 'node:http';
import {ollama} from '../src/ollama.mjs';
test('Ollama transport stays loopback, handles API errors and enforces its deadline',async()=>{
 const s=createServer((req,res)=>{
  if(req.url==='/api/tags')res.end(JSON.stringify({models:[]}));
  else if(req.url==='/api/ps')res.writeHead(503).end('unavailable');
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const port=s.address().port;
 try {
  assert.deepEqual(await ollama('/api/tags',null,1500,port),{models:[]});
  await assert.rejects(ollama('/api/ps',null,1500,port),/HTTP 503/);
  await assert.rejects(ollama('/api/chat',{},60,port),/timed out/);
  assert.throws(()=>ollama('https://example.com/api/tags'),/Unsupported/);
 } finally {s.closeAllConnections();await new Promise(r=>s.close(r));}
});
