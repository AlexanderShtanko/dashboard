// Joins the app's ES modules into one script, with no dependencies.
//
// Why: the page is made of about sixty small modules. Loading them one by one is the largest part of
// opening a new tab (the browser finds each next file only after reading the previous one), so the
// builds ship one file instead. dist/ stays the source of truth and still runs as plain modules
// (`npm run dev`, the extension's background worker, the tests).
//
// Every module becomes an async function that returns its exports; modules run in dependency order.
// Only the syntax this project uses is supported, and anything else stops the build with a message:
//   import {a, b as c} from './x.js';      export const|let|class|function|async function name
//   export {a, b as c};
import {readFile} from 'node:fs/promises';
import {posix} from 'node:path';

const IMPORT = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/gm;
const EXPORT_DECLARATION = /^export\s+(?=(?:const|let|class|function|async\s+function)\s+(\w+))/gm;
const EXPORT_LIST = /^export\s*\{([^}]*)\};?/gm;
const names = list => list.split(',').map(name => name.trim()).filter(Boolean).map(name => {
  const [from, to = from] = name.split(/\s+as\s+/);
  return {from, to};
});

/** The modules reachable from the entry, in the order they have to run, as {file, source, exports}. */
export async function collect(root, entry = 'app.js') {
  const modules = new Map();
  const visiting = new Set();
  async function visit(file, from) {
    if (modules.has(file)) return;
    if (visiting.has(file)) throw new Error(`bundle: ${from} and ${file} import each other; a bundle cannot run a cycle.`);
    visiting.add(file);
    let source = await readFile(posix.join(root, file), 'utf8');
    const imports = [...source.matchAll(IMPORT)].map(match => ({text: match[0], names: names(match[1]),
      file: posix.normalize(posix.join(posix.dirname(file), match[2]))}));
    for (const item of imports) {
      await visit(item.file, file);
      const known = modules.get(item.file).exports;
      for (const {from: name} of item.names) if (!known.includes(name)) throw new Error(`bundle: ${file} imports "${name}", which ${item.file} does not export.`);
      source = source.replace(item.text, () => `const {${item.names.map(n => n.from === n.to ? n.from : `${n.from}:${n.to}`).join(',')}}=__modules[${JSON.stringify(item.file)}];`);
    }
    const exported = [];
    source = source.replace(EXPORT_DECLARATION, (text, name) => { exported.push(`${name}`); return ''; });
    source = source.replace(EXPORT_LIST, (text, list) => { for (const n of names(list)) exported.push(n.from === n.to ? n.from : `${n.to}:${n.from}`); return ''; });
    const left = /^(?:import|export)\b(?!\s*\()[^\n]*/m.exec(source);
    if (left) throw new Error(`bundle: ${file} uses syntax the bundler does not know: ${left[0].slice(0, 80)}`);
    if (/(?<![.\w$])import\s*\(\s*['"`]|\bimport\.meta\b/.test(source)) throw new Error(`bundle: ${file} uses import() or import.meta, which the bundler does not support.`);
    visiting.delete(file);
    modules.set(file, {file, source, exports: [...new Set(exported)].map(item => item.split(':')[0]), returns: [...new Set(exported)]});
  }
  await visit(entry, entry);
  return [...modules.values()];
}

/** One script that runs the entry module and everything it imports. Async wrappers keep top-level await working. */
export async function bundle(root, entry = 'app.js') {
  const modules = await collect(root, entry);
  const script = '(async()=>{const __modules=Object.create(null);\n' +
    modules.map(({file, source, returns}) => `__modules[${JSON.stringify(file)}]=await (async()=>{\n${source}\nreturn {${returns.join(',')}};\n})();`).join('\n') +
    '\n})().catch(error=>console.error(error));\n';
  new Function(script); // A syntax error stops the build here, not in the browser.
  return {script, files: modules.map(module => module.file)};
}
