import assert from 'node:assert/strict';
import {startVisiblePolling} from '../lib/visible-polling.ts';
const page = new EventTarget();
page.visibilityState = 'visible';
const surface = new EventTarget();
const realSet = globalThis.setInterval, realClear = globalThis.clearInterval;
let tick, cleared = false;
globalThis.setInterval = callback => {tick = callback; return 1;};
globalThis.clearInterval = id => {assert.equal(id,1); cleared = true;};
const settle = () => new Promise(resolve => setImmediate(resolve));
try {
 let calls=0, finish, errors=0;
 const stop = startVisiblePolling(()=>{calls++;return new Promise(resolve=>{finish=resolve;});},5000,()=>errors++,page,surface);
 page.visibilityState='hidden';tick();page.dispatchEvent(new Event('visibilitychange'));
 await settle();assert.equal(calls,0);
 page.visibilityState='visible';page.dispatchEvent(new Event('visibilitychange'));surface.dispatchEvent(new Event('focus'));surface.dispatchEvent(new Event('pageshow'));tick();
 await settle();assert.equal(calls,1,'returning refreshes immediately without overlapping event/timer requests');
 finish();await settle();tick();await settle();assert.equal(calls,2);
 finish();await settle();stop();assert.equal(cleared,true);
 tick();page.dispatchEvent(new Event('visibilitychange'));surface.dispatchEvent(new Event('focus'));surface.dispatchEvent(new Event('pageshow'));
 await settle();assert.equal(calls,2,'unmounted polling never refreshes');assert.equal(errors,0);
 const stopFailure=startVisiblePolling(()=>Promise.reject(Error('offline')),5000,()=>errors++,page,surface);
 surface.dispatchEvent(new Event('pageshow'));await settle();assert.equal(errors,1);
 tick();await settle();assert.equal(errors,2,'failed polling recovers on the next attempt');stopFailure();
 console.log('Visible polling: hidden pause, immediate resume, no overlap, cleanup and error recovery passed.');
} finally {globalThis.setInterval=realSet;globalThis.clearInterval=realClear;}
