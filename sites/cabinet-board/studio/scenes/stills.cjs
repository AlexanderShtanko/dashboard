// Stills and menu previews of the live backgrounds, taken from the page itself.
//   node stills.cjs <key>…        needs Playwright and Python with Pillow
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const DIST=path.resolve(__dirname,'../../dist'),OUT=path.join(__dirname,'out');
const TYPES={'.js':'text/javascript','.webp':'image/webp','.webm':'video/webm'};
const create=key=>'create'+(key==='newyear'?'NewYear':key[0].toUpperCase()+key.slice(1));
const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://localhost'),key=url.searchParams.get('key');
  if(url.pathname==='/still')return response.setHeader('content-type','text/html'),response.end(`<html data-theme="${url.searchParams.get('theme')}" data-bg="${key}"><body style="margin:0"><style>canvas{position:fixed;inset:0;width:100%;height:100%}</style><script type="module">import {${create(key)} as create} from '/core/${key}.js';window.scene=create.scene;create().set(true);</script>`);
  fs.readFile(path.join(DIST,url.pathname),(error,body)=>{response.statusCode=error?404:200;response.setHeader('content-type',TYPES[path.extname(url.pathname)]||'application/octet-stream');response.end(body);});
}).listen(0);
(async()=>{
  fs.mkdirSync(OUT,{recursive:true});
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const key of process.argv.slice(2)){
    const jobs=[];
    for(const shape of ['wide','tall'])for(const theme of ['light','dark'])jobs.push((async()=>{
      const page=await browser.newPage({viewport:{width:900,height:500}});
      await page.goto(`http://localhost:${server.address().port}/still?key=${key}&theme=${theme}`);await page.waitForFunction(()=>window.scene);
      const picture=await page.evaluate(shape=>window.scene.pictures[shape],shape);
      if(picture){
        // The window has the proportions of the picture, so nothing is cut.
        const width=shape==='wide'?1440:640,height=Math.round(width*picture[3]/picture[2]);
        await page.setViewportSize({width,height});await page.waitForTimeout(4500);await page.screenshot({path:`${OUT}/still-${key}-${shape}-${theme}.png`});
      }
      await page.close();
    })());
    await Promise.all(jobs);
    process.stdout.write(execFileSync(process.env.PYTHON||'python3',[path.join(__dirname,'stills.py'),key,OUT,path.join(DIST,key)]));
  }
  await browser.close();server.close();
})();
