import test from 'node:test';
import assert from 'node:assert/strict';
import {fitCamera,parseZoom,snapMove,snapResize} from '../dist/core/geometry.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} ≈ ${b}`);
test('fit shows all cards with only the given padding and may zoom past 100%',()=>{
  const b={left:0,right:400,top:0,bottom:200};
  const c=fitCamera(b,{w:1000,h:600,pad:20});
  close(c.z,Math.min(960/400,560/200,2)); // 2.4 → capped at 2
  const d=fitCamera({left:0,right:2000,top:0,bottom:1000},{w:1000,h:600,pad:20});
  close(d.z,.48);close(d.x,20);close(d.y+500*.48,300); // edge sits exactly at the padding
});
test('fit keeps cards clear of the dock and breadcrumbs',()=>{
  const c=fitCamera({left:-500,right:500,top:-300,bottom:300},{w:1100,h:800,top:40,bottom:80,pad:24});
  close(c.z,Math.min(1052/1000,632/600));
  close(c.y+(-300)*c.z,40+24+(632-600*c.z)/2);
});
test('typed zoom accepts percents and factors and clamps to the range',()=>{
  assert.equal(parseZoom('150'),1.5);assert.equal(parseZoom(' 75 % '),.75);assert.equal(parseZoom('1,5x'),1.5);
  assert.equal(parseZoom('5'),.2);assert.equal(parseZoom('900%'),2);assert.equal(parseZoom('abc'),null);assert.equal(parseZoom(''),null);
});

test('snap: edges and centres stick to other cards within the threshold, both axes', () => {
  const other = {x:200, y:200, w:200, h:100, rotation:0}; // left 100, centre 200, right 300; top 150, mid 200, bottom 250
  // Left edge 5px right of the other's left edge, top 4px below its bottom: both snap.
  const moved = snapMove({x:205, y:304, w:200, h:100, rotation:0}, [other], 8);
  assert.equal(moved.layout.x, 200);assert.equal(moved.layout.y, 300);
  assert.ok(moved.guides.some(g => g.axis === 'x' && g.at === 100));
  assert.ok(moved.guides.some(g => g.axis === 'y' && g.at === 250));
  // Centre to centre with a narrower card.
  assert.equal(snapMove({x:197, y:500, w:100, h:80, rotation:0}, [other], 8).layout.x, 200);
  // Right edge to the other's left edge.
  assert.equal(snapMove({x:46, y:600, w:100, h:80, rotation:0}, [other], 8).layout.x, 50);
  // Too far: nothing changes, no guides.
  const free = snapMove({x:230, y:520, w:120, h:80, rotation:0}, [other], 8);
  assert.deepEqual([free.layout.x, free.layout.y, free.guides.length], [230, 520, 0]);
  // The closest line wins.
  assert.equal(snapMove({x:303, y:700, w:200, h:100, rotation:0}, [other, {x:305, y:900, w:200, h:100, rotation:0}], 8).layout.x, 305);
});

test('snap guides carry anchor marks: corners for edges, the centre for centres', () => {
  const other = {x:200, y:200, w:200, h:100, rotation:0};
  const {guides} = snapMove({x:204, y:500, w:200, h:100, rotation:0}, [other], 8);
  const left = guides.find(g => g.axis === 'x' && g.at === 100);
  assert.deepEqual(left.marks.sort((a, b) => a - b), [150, 250, 450, 550]);
  const mid = guides.find(g => g.axis === 'x' && g.at === 200);
  assert.deepEqual(mid.marks.sort((a, b) => a - b), [200, 500]);
});

test('snap resize: only the dragged edges stick, the opposite ones stay put', () => {
  const other = {x:200, y:200, w:200, h:100, rotation:0}; // right 300, bottom 250
  // Card left 0, top 400; dragging the south-east corner, right edge at 296 → 300.
  const card = {x:148, y:450, w:296, h:100, rotation:0};
  const r = snapResize(card, [other], 8, 1, 1, {w:100, h:50});
  assert.equal(r.layout.w, 300);assert.equal(r.layout.x, 150);assert.equal(r.layout.h, 100);
  assert.ok(r.guides.some(g => g.axis === 'x' && g.at === 300));
  assert.ok(!r.guides.some(g => g.axis === 'x' && g.at === 0), 'the fixed left edge draws no guide');
  // North-west corner: the left edge moves, the right stays.
  const nw = snapResize({x:202, y:450, w:196, h:100, rotation:0}, [other], 8, -1, 1, {w:100, h:50});
  assert.equal(nw.layout.w, 200);assert.equal(nw.layout.x - nw.layout.w / 2, 100);
  // Not below the minimum size.
  assert.equal(snapResize({x:52, y:450, w:104, h:100, rotation:0}, [{x:0, y:0, w:192, h:100, rotation:0}], 8, 1, 1, {w:100, h:50}).layout.w, 104);
  // Rotated or proportional: guides only, no pull.
  assert.equal(snapResize(card, [other], 8, 1, 1, {w:100, h:50}, true).layout.w, 296);
  assert.equal(snapResize({...card, rotation:30}, [other], 8, 1, 1, {w:100, h:50}).layout.w, 296);
});
