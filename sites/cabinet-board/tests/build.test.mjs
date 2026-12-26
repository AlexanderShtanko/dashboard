import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundle, collect} from '../bundle.mjs';
import {BOARD_LIVE} from '../dist/core/colors.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));

test('build: the app bundles into one script with every module it imports', async () => {
  const {script, files} = await bundle(dist);
  assert.equal(files.at(-1), 'app.js', 'the entry runs last');
  // Every import in the sources is one the bundler understood: no module is left behind.
  for (const file of files) {
    const source = fs.readFileSync(path.join(dist, file), 'utf8');
    for (const match of source.matchAll(/^import\b[^'"]*['"]([^'"]+)['"]/gm)) {
      assert.ok(files.includes(path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1]))), `${file} → ${match[1]}`);
    }
  }
  assert.ok(!/^(?:import|export)\s/m.test(script), 'no module syntax is left in the bundle');
  // What a module hands out in the bundle is what it exports as a real module.
  const modules = await collect(dist, 'widgets/index.js');
  for (const {file, exports} of modules) {
    const real = Object.keys(await import(path.join(dist, file))).sort();
    assert.deepEqual([...exports].sort(), real, file);
  }
});

test('build: the page and the service worker still have what the build scripts replace', () => {
  const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  assert.ok(page.includes('<script type="module" src="./app.js"></script>'));
  assert.ok(page.includes('<html '));
  const worker = fs.readFileSync(path.join(dist, 'service-worker.js'), 'utf8');
  assert.match(worker, /\/\*build:start\*\/\{version: 'dev', files: \[\]\}\/\*build:end\*\//);
});

test('build: the heavy pictures of the live backgrounds are not downloaded in advance, and films bypass the saved copies', () => {
  const build = fs.readFileSync(path.join(dist, '../build-site.mjs'), 'utf8');
  const heavy = new RegExp(/const HEAVY = \/(.+)\/;/.exec(build)[1].replaceAll('\\/', '/'));
  assert.ok(build.includes('!HEAVY.test(file)'));
  for (const [key] of BOARD_LIVE) if (fs.existsSync(path.join(dist, key))) assert.ok(heavy.test(key + '/wide-day.webp') && !heavy.test(`core/${key}.js`), key);
  const worker = fs.readFileSync(path.join(dist, 'service-worker.js'), 'utf8');
  assert.ok(worker.indexOf("headers.has('range')") > 0 && worker.indexOf("headers.has('range')") < worker.indexOf('event.respondWith'));
});
