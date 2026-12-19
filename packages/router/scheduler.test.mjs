import test from 'node:test';
import assert from 'node:assert/strict';
import { decideRoute } from './scheduler.mjs';
const options = { now: 20000, maxHeartbeatAgeMs: 10000 };
const task = (over={})=>({workspaceId:'w',originDeviceId:'main',capability:'text',contextTokens:4096,
  minFreeMiB:1200,privacy:'paired-only',route:{kind:'auto'},modelDigests:['sha:a','sha:b'],...over});
const model=(over={})=>({digest:'sha:a', ready:true,maxContextTokens:8192,capabilities:['text'],warm:true,
  measuredLatencyMs:230,...over});
const node=(id, heartbeat={}, extra={})=>({id,workspaceId:'w',localAuthorized:id==='main',
  paired:true,revoked:false,role:id==='main'?'standalone':'worker',allowRemoteJobs:true,
  heartbeat:{at:19000,localBusy:false,thermalOk:true,freeMiB:2000,activeJobs:0,maxJobs:1,
    models:[model()],...heartbeat},...extra});
const route=(t,d)=>decideRoute(t,d,options);
test('deterministic tie across shuffled eligible workers',()=>{
  const a=node('a'), b=node('b');
  assert.deepEqual(route(task(),[b,a]), {decision:'assign',deviceId:'a',modelDigest:'sha:a',transport:'paired-private'});
  assert.deepEqual(route(task(),[b,a]),route(task(),[a,b]));
});
test('local-only never routes remote, even when its model is warmer',()=>{
  const t=task({privacy:'local-only'});
  assert.equal(route(t,[node('worker')]).decision,'queue');
  assert.equal(route(t,[node('worker'),node('main',{models:[model({warm:false})]})]).transport,'loopback');
});
test('local-only pinned remote conflict abstains, not fallback',()=>{
  assert.equal(route(task({privacy:'local-only',route:{kind:'pinned',deviceId:'other'}}),[node('other')]).decision,'abstain');
});
test('pinned busy device queues; auto routes to the second allowed worker',()=>{
  const d=[node('a',{localBusy:true}),node('b')];
  assert.deepEqual(route(task({route:{kind:'pinned',deviceId:'a'}}),d),
    {decision:'queue',reason:'pinned-device-unavailable',blocked:{'local-user-busy':1}});
  assert.equal(route(task(),d).deviceId,'b');
});
test('expired and future heartbeats do not route; boundary is inclusive',()=>{
  const d=[node('a',{at:9999}),node('b',{at:20001}),node('c',{at:10000})];
  assert.equal(route(task(),d).deviceId,'c');
});
test('workers do not cross workspace or use revoked, unpaired or standalone identities',()=>{
  const d=[node('a',{}, {workspaceId:'someone-else'}),node('b',{}, {revoked:true}),
    node('c',{}, {paired:false}),node('d',{}, {role:'standalone'}),node('e',{}, {allowRemoteJobs:false})];
  assert.deepEqual(route(task(),d),{decision:'queue',reason:'no-eligible-device',blocked:{'not-authorized':4}});
});
test('no remote routing on wrong capability, inadequate context, missing or corrupt model',()=>{
  const d=[node('a',{models:[model({capabilities:['vision']})]}),
    node('b',{models:[model({maxContextTokens:2048})]}),node('c',{models:[]}),
    node('d',{models:[model({ready:false})]})];
  assert.equal(route(task(),d).blocked['no-compatible-model'],4);
});
test('RAM, thermal and admission slot gates apply before scoring',()=>{
  const d=[node('a',{freeMiB:1199}),node('b',{thermalOk:false}),node('c',{activeJobs:1}),node('d')];
  assert.equal(route(task(),d).deviceId,'d');
});
test('approved model priority beats cache; cache beats latency for same digest',()=>{
  const d=[node('a',{models:[model({digest:'sha:b',measuredLatencyMs:1})]}),
    node('b',{models:[model({warm:false,measuredLatencyMs:3})]}),node('c',{models:[model()]})];
  assert.equal(route(task(),d).deviceId,'c');
});
test('uses fallback model only if approved, no external provider on any result',()=>{
  const d=[node('a',{models:[model({digest:'sha:b'})]})];
  assert.equal(route(task(),d).modelDigest,'sha:b');
  assert.equal(route(task({modelDigests:['sha:a']}),d).decision,'queue');
});
test('invalid trust/policy fields fail closed and duplicate identities abstain',()=>{
  assert.equal(route(task({privacy:'cloud'}),[node('a')]).decision,'abstain');
  assert.equal(route(task(),[node('a'),node('a')]).reason,'duplicate-device-identity');
  assert.equal(route(task(),[node('a',{localBusy:undefined})]).decision,'queue');
});
test('clock is explicit and fail-closed; measured latency wins over unknown latency',()=>{
  const d=[node('a',{models:[model({measuredLatencyMs:undefined})]}),node('b')];
  assert.equal(decideRoute(task(),d,null).decision,'abstain');
  assert.equal(route(task(),d).deviceId,'b');
});
