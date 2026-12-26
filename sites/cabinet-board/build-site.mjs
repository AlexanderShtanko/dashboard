// Builds the published web version (GitHub Pages) into site/ from dist/:
//   - the app's modules joined into one script (see bundle.mjs), so a visit loads a handful of files;
//   - the service worker gets the list of the site's files and a version made from their contents,
//     so it can keep the whole site on the device and notice a new publication. The pictures and the film of
//     the fireplace background are left out of the list: only a board that uses them downloads them.
import {cp, rm, readFile, writeFile, readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join, relative, sep} from 'node:path';
import {bundle} from './bundle.mjs';

const source = fileURLToPath(new URL('./dist/', import.meta.url));
const site = fileURLToPath(new URL('./site/', import.meta.url));
const ENTRY = '<script type="module" src="./app.js"></script>';
const BUILD = /\/\*build:start\*\/[\s\S]*?\/\*build:end\*\//;

async function list(dir) {
  const out = [];
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await list(path)); else out.push(path);
  }
  return out;
}

await rm(site, {recursive: true, force: true});
// Scripts: only the bundle, the first-paint theme script and the service worker are published.
const EXTENSION_ONLY = /^save\.(?:html|css)$/; // the window of the extension's button
const keepScript = new Set(['theme.js', 'service-worker.js']);
await cp(source, site, {recursive: true, filter: path => !EXTENSION_ONLY.test(relative(source, path)) && (!path.endsWith('.js') || keepScript.has(relative(source, path)))});
for (const dir of ['core', 'widgets']) if (!(await readdir(join(site, dir)).catch(() => [''])).length) await rm(join(site, dir), {recursive: true});
const {script} = await bundle(source);
await writeFile(join(site, 'app.bundle.js'), script);

const files = (await list(site)).map(path => relative(site, path).split(sep).join('/')).filter(file => file !== 'service-worker.js' && !file.endsWith('.txt')).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update('\0').update(await readFile(join(site, file))).update('\0');
const version = hash.digest('hex').slice(0, 12);

const page = await readFile(join(site, 'index.html'), 'utf8');
if (!page.includes(ENTRY) || !page.includes('<html ')) throw new Error('index.html no longer looks the way the build expects.');
// data-build lets the open page tell that the files on the device now belong to a newer publication.
await writeFile(join(site, 'index.html'), page.replace(ENTRY, '<script type="module" src="./app.bundle.js"></script>').replace('<html ', `<html data-build="${version}" `));

// The pictures and films of the live backgrounds are heavy: each is downloaded when its background is chosen.
const HEAVY = /^(?:fireplace|newyear|snow|aurora|stars|fireflies|clouds)\//;
const worker = await readFile(join(site, 'service-worker.js'), 'utf8');
if (!BUILD.test(worker)) throw new Error('service-worker.js has lost its build:start / build:end markers.');
await writeFile(join(site, 'service-worker.js'), worker.replace(BUILD, () => JSON.stringify({version, files: files.filter(file => !HEAVY.test(file)).map(file => './' + file)})));
console.log(`Site is ready in site/: ${files.length} files, version ${version}.`);
