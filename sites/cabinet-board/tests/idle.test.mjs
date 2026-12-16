import test from 'node:test';
import assert from 'node:assert/strict';
import {createIdle, IDLE_EVENTS} from '../dist/core/idle.js';

function setup(busy = () => false) {
  const listeners = new Map(), changes = [];
  let pending = null, now = 0;
  const timers = {set: (fn, ms) => (pending = {fn, at: now + ms}), clear: t => { if (t === pending) pending = null; }};
  const target = {addEventListener: (type, fn) => listeners.set(type, fn)};
  const idle = createIdle({target, delay: 10000, busy, onChange: v => changes.push(v), timers});
  const advance = ms => { now += ms; while (pending && pending.at <= now) { const p = pending; pending = null; p.fn(); } };
  const fire = type => listeners.get(type)();
  return {idle, changes, advance, fire, listeners};
}

test('idle: hides after 10 s without activity only while on, and any activity shows again', () => {
  const {idle, changes, advance, fire, listeners} = setup();
  for (const type of IDLE_EVENTS) assert.ok(listeners.has(type), type);
  advance(60000);
  assert.deepEqual(changes, [], 'off: nothing happens');
  idle.set(true);
  advance(9999); assert.deepEqual(changes, []);
  fire('pointermove'); advance(9999); assert.deepEqual(changes, [], 'a move restarts the wait');
  advance(1); assert.deepEqual(changes, [true]); assert.equal(idle.idle, true);
  fire('pointermove'); assert.deepEqual(changes, [true, false]);
  advance(10000); fire('keydown'); assert.deepEqual(changes, [true, false, true, false]);
  advance(10000); idle.set(false); assert.deepEqual(changes, [true, false, true, false, true, false], 'turning off shows the cards');
  advance(60000); assert.equal(changes.length, 6);
});

test('idle: never hides while the page is busy, and hides once it is free', () => {
  let busy = true;
  const {idle, changes, advance} = setup(() => busy);
  idle.set(true);
  advance(30000); assert.deepEqual(changes, []);
  busy = false; advance(10000); assert.deepEqual(changes, [true]);
});
