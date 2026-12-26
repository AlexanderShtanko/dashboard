import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nearView} from '../dist/core/geometry.js';

test('a card counts as in sight on the screen and within the margin around it',()=>{
  const view={w:1000,h:600},card=(x,y,rotation=0)=>({x,y,w:200,h:100,rotation}),camera={x:0,y:0,z:1};
  assert.ok(nearView(card(500,300),camera,view));
  assert.ok(nearView(card(-90,300),camera,view));      // one edge still shows
  assert.ok(!nearView(card(-110,300),camera,view));
  assert.ok(nearView(card(-110,300),camera,{...view,margin:50}));
  assert.ok(!nearView(card(500,660),camera,view));
  assert.ok(nearView(card(500,660,90),camera,view));   // turned upright it reaches the screen
  assert.ok(nearView(card(5000,300),{x:-4500,y:0,z:1},view)); // the board was moved
  assert.ok(nearView(card(1900,300),{x:0,y:0,z:.5},view));    // or zoomed out
  assert.ok(!nearView(card(1900,300),camera,view));
});
test('bodies out of sight are skipped by the browser and do not keep it drawing',()=>{
  const css=readFileSync(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.match(css,/\.widget\.far[^{]*>\.widget-content\{content-visibility:auto/);
  assert.match(css,/\.widget\.far[^{]*:is\(\.widget-content[^{]*\{animation:none;\}/);
});
