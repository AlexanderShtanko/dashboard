import test from 'node:test';
import assert from 'node:assert/strict';
import {fitCamera,parseZoom,snapMove} from '../dist/core/geometry.js';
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
