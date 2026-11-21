import assert from 'node:assert/strict';
import {waitForExportPoll} from '../lib/exports/polling.ts';

const alreadyGone=new AbortController();alreadyGone.abort();
await assert.rejects(waitForExportPoll(alreadyGone.signal),{name:'AbortError'});
const leaving=new AbortController();
const waiting=waitForExportPoll(leaving.signal,10000);
leaving.abort();
await assert.rejects(waiting,{name:'AbortError'});
const mounted=new AbortController();
await waitForExportPoll(mounted.signal,1);
mounted.abort();
console.log('PASS export polling cancels before and during a wait, and completes while mounted');
