import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoopbackPilot } from './transport.mjs';

test('loopback dispatcher streams multiple sequential jobs over one connection', async t => {
  const pilot = await createLoopbackPilot();
  t.after(() => pilot.close());
  assert.equal(pilot.address.host, '127.0.0.1');
  const observed = [];
  const first = await pilot.dispatch({ runId: 'run_a', attempt: 1, fixture: 'hello' }, chunk => observed.push(chunk));
  assert.deepEqual(observed, ['Synthetic ', 'worker ', 'ready.']);
  assert.deepEqual(first.chunks, observed);
  assert.ok(first.firstMs >= 0 && first.totalMs >= first.firstMs);
  assert.equal(first.runId, 'run_a');
  assert.equal(first.attempt, 1);
  const second = await pilot.dispatch({ runId: 'run_b', attempt: 2, fixture: 'route' });
  assert.equal(second.chunks.join(''), 'Direct dispatch example.');
  assert.equal(second.attempt, 2);
  assert.equal(pilot.connectionCount, 1);
});

test('rejects unsupported payloads and concurrent work without poll loops', async t => {
  const pilot = await createLoopbackPilot();
  t.after(() => pilot.close());
  await assert.rejects(pilot.dispatch({ runId: 'invalid id', attempt: 1, fixture: 'hello' }), /invalid/);
  await assert.rejects(pilot.dispatch({ runId: 'x', attempt: 1, fixture: 'constructor' }), /invalid/);
  const current = pilot.dispatch({ runId: 'run_a', attempt: 1, fixture: 'hello' });
  await assert.rejects(pilot.dispatch({ runId: 'run_b', attempt: 1, fixture: 'route' }), /active job/);
  await current;
});

test('disconnect rejects the active attempt; no implicit retry', async t => {
  const pilot = await createLoopbackPilot();
  t.after(() => pilot.close());
  const current = pilot.dispatch({ runId: 'run_c', attempt: 1, fixture: 'hello' });
  pilot.disconnectWorker();
  await assert.rejects(current, /disconnected/);
  await assert.rejects(pilot.dispatch({ runId: 'run_c', attempt: 2, fixture: 'hello' }), /unavailable/);
});
