// Package the app as one local HTML file; no network or dependencies.
import {readFile,writeFile} from 'node:fs/promises';
import {bundle} from './bundle.mjs';
const {script,files}=await bundle('dist');
const css=await readFile('dist/style.css','utf8');
const index=await readFile('dist/index.html','utf8');
const html=index.replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>').replace('<script type="module" src="./app.js"></script>','').replace('</body>',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></body>');
await writeFile('cabinet-preview.html',html);
console.log('Created cabinet-preview.html ('+Buffer.byteLength(html)+' bytes), '+files.length+' bundled modules.');
