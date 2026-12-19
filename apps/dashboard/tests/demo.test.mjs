import test from 'node:test';
import assert from 'node:assert/strict';
import {demoState,startDemo} from '../components/demo.mjs';

test('blank or over-limit prompt is rejected',()=>{assert.equal(startDemo('  ','r',null,0),null);assert.equal(startDemo('x'.repeat(2001),'r',null,0),null)});
test('OCR routing demo has two steps and explicit synthetic completion',()=>{const r=startDemo('example','r','ocr',100);assert.deepEqual(demoState(r,100).steps,['Running','Queued']);assert.deepEqual(demoState(r,1100).steps,['Complete','Running']);assert.match(demoState(r,2100).detail,/No model ran/)});
test('pinned offline scenario stays queued',()=>{const r=startDemo('example','r','offline',0);assert.equal(demoState(r,9000).status,'Queued');assert.match(demoState(r,9000).detail,/cannot switch/)});
