import test from 'node:test';
import assert from 'node:assert/strict';
import {registry} from '../dist/widgets/index.js';
import {WidgetRegistry} from '../dist/core/registry.js';
import {BoardStore,validateWorkspace} from '../dist/core/store.js';
import {resizeRotated} from '../dist/core/geometry.js';
import {seed} from '../dist/seed.js';
function memory(){let value=null;return {getItem:()=>value,setItem:(_,next)=>{value=next;}};}
function setup(){const storage=memory();return {storage,store:new BoardStore(registry,seed,storage)};}
test('folder nesting rejects cycles and accepts moves to root',()=>{const {store}=setup();const folder=store.add('folder','folder-work');assert.equal(store.canMove('folder-work',folder),false);assert.throws(()=>store.move('folder-work',folder));assert.equal(store.get('folder-work').parentId,null);store.move('note-main',folder);assert.deepEqual(store.ancestors('note-main').map(n=>n.id),['folder-work',folder,'note-main']);store.move('note-main',null);assert.equal(store.get('note-main').parentId,null);});
test('deleting folder preserves children, undo restores folder and nesting',()=>{const {store}=setup();store.remove('folder-work');assert.equal(store.get('work-note').parentId,null);assert.equal(store.get('work-note').data.body,seed.nodes.find(n=>n.id==='work-note').data.body);store.undo();assert.equal(store.get('work-note').parentId,'folder-work');});
test('duplicating nested folders remaps all descendant IDs',()=>{const {store}=setup();const nested=store.add('folder','folder-work'),note=store.add('note',nested);store.update(note,{data:{body:'Independent copy'}});const copy=store.duplicate('folder-work');const copiedFolder=store.children(copy).find(n=>n.type==='folder');const copiedNote=store.children(copiedFolder.id)[0];assert.notEqual(copiedNote.id,note);store.update(copiedNote.id,{data:{body:'Changed'}});assert.equal(store.get(note).data.body,'Independent copy');});
test('layout and data survive save, reload, export and import',()=>{const {store,storage}=setup();store.update('note-main',{layout:{x:345,rotation:35,w:410},data:{body:'Saved'}});const loaded=new BoardStore(registry,seed,storage);assert.equal(loaded.get('note-main').data.body,'Saved');assert.equal(loaded.get('note-main').layout.rotation,35);loaded.import(JSON.parse(store.export()));assert.deepEqual(loaded.state,store.state);});
test('an older tab cannot overwrite a board already saved by another tab',()=>{
  const {store,storage}=setup();
  const olderTab=new BoardStore(registry,seed,storage);
  store.update('note-main',{data:{body:'Saved in a new tab'}});
  olderTab.update('note-main',{title:'Local draft'});
  assert.match(olderTab.error,/в другой вкладке/);
  assert.equal(JSON.parse(olderTab.export()).nodes.find(node=>node.id==='note-main').title,'Local draft');
  const reopened=new BoardStore(registry,seed,storage);
  assert.equal(reopened.get('note-main').data.body,'Saved in a new tab');
  reopened.update('note-main',{title:'Fresh edit'});
  assert.equal(reopened.error,'');
});
test('import is atomic; corrupt hierarchy and javascript links are rejected',()=>{const {store}=setup(),before=store.export(),invalid=structuredClone(seed);invalid.nodes[0].parentId='missing';assert.throws(()=>store.import(invalid));assert.equal(store.export(),before);const unsafe=structuredClone(seed);unsafe.nodes.find(n=>n.type==='links').data.items=[{title:'Unsafe',url:'javascript:alert(1)'}];assert.throws(()=>store.import(unsafe));assert.equal(store.export(),before);});
test('unknown widget data stays intact while a module is absent',()=>{const input=structuredClone(seed);input.nodes[0].type='future-widget';input.nodes[0].data={secretOfLife:42};const validated=validateWorkspace(input,registry);assert.deepEqual(validated.nodes[0].data,{secretOfLife:42});});
test('registry applies explicit data migrations',()=>{const registry=new WidgetRegistry();registry.register({type:'migrating',version:2,createData:()=>({text:''}),validate:d=>typeof d.text==='string',renderCard:()=>null,migrations:{1:d=>({text:d.old})}});const node=structuredClone(seed.nodes[0]);node.type='migrating';node.version=1;node.data={old:'preserved'};const result=registry.normalize(node);assert.deepEqual(result.data,{text:'preserved'});assert.equal(result.version,2);});
test('storage failures are reported; existing corrupt data is not overwritten',()=>{const {store}=setup();store.storage={setItem(){throw new Error('quota');}};store.update('note-main',{title:'Still in memory'});assert.match(store.error,/quota/);const raw='{corrupt';let written=false;const broken=new BoardStore(registry,seed,{getItem:()=>raw,setItem:()=>{written=true;}});broken.update('note-main',{title:'Change'});assert.equal(written,false);assert.equal(broken.readOnly,true);});
test('rotated resize keeps opposite corner fixed at all four handles',()=>{for(const angle of [0,6,45,90,-135,179])for(const sx of [-1,1])for(const sy of [-1,1]){const l={x:300,y:200,w:300,h:220,rotation:angle},a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);const fixed={x:l.x-c*sx*l.w/2+s*sy*l.h/2,y:l.y-s*sx*l.w/2-c*sy*l.h/2};const point={x:fixed.x+c*sx*410-s*sy*320,y:fixed.y+s*sx*410+c*sy*320};const next=resizeRotated(l,point,sx,sy);assert(Math.abs(next.w-410)<1e-8);assert(Math.abs(next.h-320)<1e-8);assert(Math.abs(next.x-c*sx*next.w/2+s*sy*next.h/2-fixed.x)<1e-8);assert(Math.abs(next.y-s*sx*next.w/2-c*sy*next.h/2-fixed.y)<1e-8);}});
test('shift moves a card one step among its siblings only',()=>{const {store}=setup();const order=()=>store.children(null).map(n=>n.id);const before=order();store.shift('note-main',-1);assert.deepEqual(order(),['note-main','tasks-main',...before.slice(2)]);store.shift('note-main',-1);assert.deepEqual(order(),['note-main','tasks-main',...before.slice(2)]);store.shift('note-main',1);assert.deepEqual(order(),before);assert.deepEqual(store.children('folder-work').map(n=>n.id),['work-note','work-tasks']);store.undo();assert.deepEqual(order(),['note-main','tasks-main',...before.slice(2)]);});
test('moving a card out of a folder can place it and is one undo step',()=>{const {store}=setup();store.move('work-note',null,{x:500,y:900});const moved=store.get('work-note');assert.equal(moved.parentId,null);assert.deepEqual([moved.layout.x,moved.layout.y],[500,900]);assert.equal(store.children(null).at(-1).id,'work-note');store.undo();assert.equal(store.get('work-note').parentId,'folder-work');store.move('work-note',null);assert.equal(store.get('work-note').parentId,null);});
test('card colour and board background are saved, undone and validated',()=>{
  const {store,storage}=setup();
  store.setColor('note-main','yellow');store.setBackground('green');
  const saved=JSON.parse(storage.getItem('cabinet-board:workspace:v1'));
  assert.equal(saved.nodes.find(n=>n.id==='note-main').color,'yellow');assert.equal(saved.background,'green');
  assert.equal(store.get(store.duplicate('note-main')).color,'yellow');
  store.setColor('note-main','');assert.equal('color' in store.get('note-main'),false);
  store.setBackground('');assert.equal('background' in store.state,false);
  store.undo();assert.equal(store.state.background,'green');
  assert.equal('background' in validateWorkspace({...seed,background:'<bad>'},registry),false);
  assert.throws(()=>validateWorkspace({schemaVersion:1,nodes:[{...seed.nodes[0],color:5}]},registry),/цвет/);
});
test('a board with no saved background is grey, and the wallpaper stays a choice',async()=>{
  const {boardBackground,BOARD_BACKGROUNDS,BACKGROUND_THEME}=await import('../dist/core/colors.js');
  assert.equal(boardBackground(undefined),'grey');assert.equal(boardBackground('nope'),'grey');
  assert.equal(boardBackground('wallpaper'),'wallpaper');assert.equal(boardBackground('peach'),'peach');
  for(const [key] of BOARD_BACKGROUNDS)assert.ok(BACKGROUND_THEME[key],key);
  const {BOARD_ORNAMENTS,BACKGROUND_THEME_DARK,isColorKey}=await import('../dist/core/colors.js');
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  for(const [key] of BOARD_ORNAMENTS){
    assert.ok(isColorKey(key),key);assert.equal(boardBackground(key),key);
    assert.ok(BACKGROUND_THEME[key]&&BACKGROUND_THEME_DARK[key],key);
    assert.ok(css.includes(`html[data-theme][data-bg=${key}]`)&&css.includes(`html[data-theme=dark][data-bg=${key}]`)&&css.includes(`#bg-ornaments .swatch[data-bg=${key}]`),'ornament css for '+key);
  }
  const {BOARD_DOODLES}=await import('../dist/core/colors.js');
  assert.ok(BOARD_DOODLES.length>=12);
  for(const [key] of BOARD_DOODLES){
    assert.ok(isColorKey(key),key);assert.equal(boardBackground(key),key);
    assert.ok(BACKGROUND_THEME[key]&&BACKGROUND_THEME_DARK[key],key);
    assert.ok(css.includes(`#bg-doodles .swatch[data-bg=${key}]{--doodle:url(`)&&css.includes(`html[data-theme=dark][data-bg=${key}],`),'doodle css for '+key);
  }
});
test('theme follows the system until the owner picks light or dark',async()=>{
  const {readFileSync}=await import('node:fs');const vm=await import('node:vm');
  const saved=new Map();let systemDark=true;const root={dataset:{}};
  const window={dispatchEvent(){},addEventListener(){}};
  const context={window,document:{documentElement:root},Event:class{},
    localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)},
    matchMedia:()=>({get matches(){return systemDark;},addEventListener(){}})};
  vm.runInNewContext(readFileSync(new URL('../dist/theme.js',import.meta.url),'utf8'),context);
  const theme=window.cabinetTheme;
  assert.equal(theme.mode,'auto');assert.equal(root.dataset.theme,'dark');
  theme.set('light');assert.equal(theme.mode,'light');assert.equal(root.dataset.theme,'light');
  systemDark=false;theme.set('dark');assert.equal(root.dataset.theme,'dark');
  theme.set('auto');assert.equal(theme.mode,'auto');assert.equal(root.dataset.theme,'light');assert.equal(saved.size,0);
});

test('the theme is saved with the board; unknown values mean "as in the system"', () => {
  const saved = new Map();
  const store = new BoardStore(registry, seed, {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value)});
  store.setTheme('dark');
  assert.equal(JSON.parse([...saved.values()][0]).theme, 'dark');
  store.setTheme('auto');
  assert.equal('theme' in store.state, false);
  assert.equal('theme' in validateWorkspace({...seed, theme: 'neon'}, registry), false);
});
test('the language is saved with the board and follows sync; unknown values mean "as in the browser"', async () => {
  const saved = new Map();
  const store = new BoardStore(registry, seed, {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value)});
  store.setLang('en');
  assert.equal(JSON.parse([...saved.values()][0]).lang, 'en');
  store.setLang('auto');
  assert.equal('lang' in store.state, false);
  assert.equal('lang' in validateWorkspace({...seed, lang: 'es'}, registry), false);
  assert.equal(validateWorkspace({...seed, lang: 'he'}, registry).lang, 'he');
  const {mergeBoards} = await import('../dist/core/sync.js');
  const base = {...seed, lang: 'ru'};
  assert.equal(mergeBoards(base, {...seed, lang: 'en'}, base).lang, 'en');
  assert.equal(mergeBoards(null, seed, {...seed, lang: 'en'}).lang, 'en');
});
test('snow background: a known key with its own sky, and flakes that fall and wrap around',async()=>{
  const {BOARD_LIVE,boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.deepEqual(BOARD_LIVE.map(([key])=>key),['snow','rain','aquarium','aurora','stars','fireflies','clouds','fireplace','newyear']);
  assert.equal(boardBackground('snow'),'snow');assert.ok(BACKGROUND_THEME.snow&&BACKGROUND_THEME_DARK.snow);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=snow]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=snow]')&&css.includes('.snow-layer{'));
  const {makeFlakes,stepFlakes,SNOW_LAYERS}=await import('../dist/core/snow.js');
  let seed=1;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const big=makeFlakes(1920,1080,rand),small=makeFlakes(390,844,rand);
  assert.equal(big.length,SNOW_LAYERS.length);
  const total=layers=>layers.reduce((sum,layer)=>sum+layer.length,0);
  assert.ok(total(big)<=700&&total(big)>300,'desktop count '+total(big));
  assert.ok(total(small)<total(big)&&small.every(layer=>layer.length>=2),'phone gets fewer flakes, every layer present');
  // Near layers are bigger and faster than far ones: that is what gives the depth.
  const mean=(layer,key)=>layer.reduce((sum,flake)=>sum+flake[key],0)/layer.length;
  for(let i=1;i<big.length;i++){assert.ok(mean(big[i],'r')>mean(big[i-1],'r'));assert.ok(mean(big[i],'v')>mean(big[i-1],'v'));}
  const flake=big[2][0],y=flake.y;stepFlakes(big,SNOW_LAYERS,.1,0,1920,1080);
  assert.ok(flake.y>y||flake.y<y-1000,'falls, or wraps back to the top');
  for(let i=0;i<400;i++)stepFlakes(big,SNOW_LAYERS,.05,i*.05,1920,1080);
  for(const layer of big)for(const f of layer){assert.ok(f.x>=0&&f.x<=1968&&f.y>=0&&f.y<=1128,'stays in the field');}
});
test('rain background: drops land, slide down, merge and leave a trail',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('rain'),'rain');assert.ok(BACKGROUND_THEME.rain&&BACKGROUND_THEME_DARK.rain);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=rain]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=rain]')&&css.includes('.rain-layer{'));
  const {makeDrops,stepDrops,sceneLights,RAIN}=await import('../dist/core/rain.js');
  let seed=3;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const drops=makeDrops(1920,1080,rand);
  assert.ok(drops.length>20&&drops.length<=110,'desktop count '+drops.length);
  assert.ok(makeDrops(390,844,rand).length<drops.length,'a phone gets fewer drops');
  // Two touching drops become one bigger drop that keeps the water.
  const pair=[{x:100,y:100,r:6,vy:0,vx:0,moving:false,trail:0,sticky:0},{x:104,y:100,r:5,vy:0,vx:0,moving:false,trail:0,sticky:0}];
  stepDrops(pair,.001,1920,1080,()=>.99);
  assert.equal(pair.length,1);assert.ok(pair[0].r>6&&pair[0].r<Math.hypot(6,5));
  // A heavy drop slides down, wiping the mist and leaving droplets behind; off the glass it is gone.
  const heavy=[{x:500,y:100,r:20,vy:0,vx:0,moving:true,trail:0,sticky:0}];let trails=0,wipes=0;
  for(let i=0;i<200;i++)stepDrops(heavy,.016,1920,1080,()=>.99,{trail:()=>trails++,wipe:()=>wipes++});
  assert.ok(trails>3&&wipes>3,'trail '+trails+' wipe '+wipes);
  assert.ok(heavy.every(drop=>drop.r<=RAIN.maxR));
  for(let i=0;i<2000&&heavy.some(drop=>drop.moving);i++)stepDrops(heavy,.016,1920,1080,()=>.99);
  assert.ok(heavy.every(drop=>!drop.moving),'the runner leaves the glass');
  // Many steps keep the glass within its limit.
  for(let i=0;i<600;i++)stepDrops(drops,.05,1920,1080,rand);
  assert.ok(drops.length<=110&&drops.every(drop=>drop.r>0&&drop.r<=RAIN.maxR));
  assert.ok(sceneLights(true).length>20&&sceneLights(false).length>20);
  assert.deepEqual(sceneLights(true)[0],sceneLights(true)[0],'the view is the same every time');
});
test('a new board keeps the language it started in; an old board without one stays Russian', () => {
  const saved = new Map();
  const store = new BoardStore(registry, seed, {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value)});
  store.firstLang = 'en';
  store.update('note-main', {title: 'First change'});
  assert.equal(store.state.lang, 'en');
  store.undo();
  assert.equal(store.state.lang, 'en');
  const old = new BoardStore(registry, seed, {getItem: () => JSON.stringify(seed), setItem: () => {}});
  old.firstLang = 'en';
  old.update('note-main', {title: 'Change'});
  assert.equal('lang' in old.state, false);
});

test('aquarium background: fish swim in their bands, turn round, school together, and the sand wraps',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('aquarium'),'aquarium');assert.ok(BACKGROUND_THEME.aquarium&&BACKGROUND_THEME_DARK.aquarium);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=aquarium]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=aquarium]')&&css.includes('.aquarium-layer{'));
  const {t,setLang}=await import('../dist/core/i18n.js');setLang('en');assert.equal(t('Аквариум'),'Aquarium');setLang('ru');
  const {makeFish,stepFish,makeBubbles,stepBubbles,sandLine,FISH_LAYERS,FISH_KINDS,MARGIN}=await import('../dist/core/aquarium.js');
  let seed=5;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const W=1920,H=1080,big=makeFish(W,H,rand),small=makeFish(390,844,rand);
  assert.equal(big.length,FISH_LAYERS.length);
  const total=layers=>layers.reduce((sum,layer)=>sum+layer.length,0);
  assert.ok(total(big)>=30&&total(big)<=80,'desktop count '+total(big));
  assert.ok(total(small)<total(big)&&small.every(layer=>layer.length>=1),'phone gets fewer fish, every layer present');
  // Several kinds, a school of tetras, and near fish bigger and faster than far ones: that is the depth.
  const kinds=new Set(big.flat().map(fish=>fish.kind));assert.ok(kinds.size>=4&&[...kinds].every(kind=>FISH_KINDS.includes(kind)));
  assert.ok(big[0].filter(fish=>fish.kind==='tetra').length>=5);
  const mean=(layer,key)=>layer.reduce((sum,fish)=>sum+fish[key],0)/layer.length;
  for(let i=1;i<big.length;i++){assert.ok(mean(big[i],'len')>mean(big[i-1],'len'));assert.ok(mean(big[i],'v')>mean(big[i-1],'v'));}
  const lone=big[1].find(fish=>fish.leader<0),x=lone.x;stepFish(big,FISH_LAYERS,.1,0,W,H,()=>.5);
  assert.ok(lone.x!==x,'swims');
  let turned=0;for(let i=0;i<2400;i++){const before=big[2].map(fish=>fish.dir);stepFish(big,FISH_LAYERS,.05,i*.05,W,H,rand);turned+=big[2].filter((fish,j)=>fish.dir!==before[j]).length;}
  assert.ok(turned>0,'fish turn round now and then');
  big.forEach((layer,index)=>{const [top,bottom]=FISH_LAYERS[index].band;
    for(const fish of layer){assert.ok(fish.x>=0&&fish.x<=W+2*MARGIN,'stays in the field');assert.ok(fish.y>=H*top-.01&&fish.y<=H*bottom+.01,'stays in its band');assert.ok(Math.abs(fish.f)<=1);}});
  // The school keeps together: every tetra stays near its leader.
  for(const fish of big[0].filter(f=>f.leader>=0)){const lead=big[0][fish.leader],gap=Math.abs(((fish.x-lead.x)%(W+2*MARGIN)+W*1.5+3*MARGIN)%(W+2*MARGIN)-(W/2+MARGIN));
    assert.ok(gap<lead.len*8,'school gap '+gap);}
  const bubbles=makeBubbles(W,H,rand),b=bubbles.bubbles[0],y=b.y;stepBubbles(bubbles,.1,0,W,H,rand);
  assert.ok(b.y<y,'bubbles rise');
  for(let i=0;i<500;i++)stepBubbles(bubbles,.05,i*.05,W,H,rand);
  assert.ok(bubbles.bubbles.every(bubble=>bubble.y>=-14&&bubble.y<=H));
  // The sand repeats exactly every field width, so the strip has no seam.
  const P=W+2*MARGIN;for(const x of [0,123,777])assert.ok(Math.abs(sandLine(x,P,900,16,2)-sandLine(x+P,P,900,16,2))<1e-6);
});

test('northern lights background: ribbons fold slowly, glow within bounds and sit above the hills',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('aurora'),'aurora');assert.ok(BACKGROUND_THEME.aurora&&BACKGROUND_THEME_DARK.aurora);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=aurora]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=aurora]')&&css.includes('.aurora-layer'));
  const {t,setLang}=await import('../dist/core/i18n.js');
  for(const [lang,word] of [['en','Northern lights'],['fr','Aurore boréale'],['de','Polarlicht'],['el','Βόρειο σέλας'],['he','זוהר צפוני']]){setLang(lang);assert.equal(t('Северное сияние'),word);}
  setLang('ru');
  const {makeRibbons,ribbonEdge,ribbonLight,ribbonLength,ridgeLine,AURORA_PALETTES}=await import('../dist/core/aurora.js');
  let seed=9;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const ribbons=makeRibbons(rand);assert.ok(ribbons.length>=3);
  for(const ribbon of ribbons){assert.ok(AURORA_PALETTES[ribbon.palette]);
    for(let t=0;t<600;t+=37)for(let u=0;u<=1;u+=.05){
      const edge=ribbonEdge(ribbon,u,t),top=edge-ribbonLength(ribbon,u,t),light=ribbonLight(ribbon,u,t);
      assert.ok(edge>.08&&edge<.72,'edge '+edge);assert.ok(top>-.05,'curtain stays on screen');assert.ok(light>=0&&light<=1);}}
  // Alive but calm: in a second the edge visibly moves somewhere, yet never more than 4% of the screen.
  for(const ribbon of ribbons){let most=0;for(let u=0;u<=1;u+=.05){const d=Math.abs(ribbonEdge(ribbon,u,10)-ribbonEdge(ribbon,u,11));most=Math.max(most,d);assert.ok(d<.04);}
    assert.ok(most>.004,'moves '+most);}
  // The hills are low: the aurora is always above them.
  for(const x of [0,300,900,1500])assert.ok(ridgeLine(x,900)>900*.8&&ridgeLine(x,900)<900);
});
test('starry sky background: stars twinkle softly, shooting stars fly and burn out every few seconds',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('stars'),'stars');assert.ok(BACKGROUND_THEME.stars&&BACKGROUND_THEME_DARK.stars);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=stars]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=stars]')&&css.includes('.stars-layer'));
  const {t,setLang}=await import('../dist/core/i18n.js');
  for(const [lang,word] of [['en','Starry sky'],['fr','Ciel étoilé'],['de','Sternenhimmel'],['el','Έναστρος ουρανός'],['he','שמיים זרועי כוכבים']]){setLang(lang);assert.equal(t('Звёздное небо'),word);}
  setLang('ru');
  const {makeStars,twinkle,makeMeteor,stepMeteor,meteorLight,nextMeteor,STAR_LAYERS,MARGIN}=await import('../dist/core/stars.js');
  let seed=3;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const big=makeStars(1920,1080,rand),small=makeStars(390,844,rand);
  assert.equal(big.length,STAR_LAYERS.length);
  const total=layers=>layers.reduce((sum,layer)=>sum+layer.length,0);
  assert.ok(total(big)<=700&&total(big)>=300,'desktop '+total(big));assert.ok(total(small)<total(big)&&small.every(layer=>layer.length>=3));
  for(const star of big.flat()){assert.ok(star.x>=0&&star.x<=1920+2*MARGIN&&star.y>=0&&star.y<=1080+2*MARGIN);
    let low=1,high=0;for(let time=0;time<30;time+=.1){const a=twinkle(star,time);low=Math.min(low,a);high=Math.max(high,a);}
    assert.ok(low>0&&high<=1,'never fully out');assert.ok(high-low>.12,'twinkles visibly '+(high-low));}
  const meteor=makeMeteor(1920,1080,rand),x=meteor.x,y=meteor.y;
  assert.ok(stepMeteor(meteor,.1));assert.ok(meteor.y>y&&meteor.x!==x,'flies down and sideways');
  let alive=true,steps=0;while(alive&&steps<200){alive=stepMeteor(meteor,1/60);steps++;assert.ok(meteorLight(meteor)>=0&&meteorLight(meteor)<=1);}
  assert.ok(!alive&&steps<120,'burns out in under two seconds');
  for(let i=0;i<50;i++){const d=nextMeteor(true,rand),l=nextMeteor(false,rand);assert.ok(d>=4&&d<=10);assert.ok(l>=8&&l<=18);}
});

test('fireflies background: fireflies wander visibly, flash in turn and stay over the meadow',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('fireflies'),'fireflies');assert.ok(BACKGROUND_THEME.fireflies&&BACKGROUND_THEME_DARK.fireflies);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=fireflies]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=fireflies]')&&css.includes('.fireflies-layer'));
  const {t,setLang}=await import('../dist/core/i18n.js');
  for(const [lang,word] of [['en','Fireflies'],['fr','Lucioles'],['de','Glühwürmchen'],['el','Πυγολαμπίδες'],['he','גחליליות']]){setLang(lang);assert.equal(t('Светлячки'),word);}
  setLang('ru');
  const {makeFireflies,fireflyAt,fireflyGlow,treeLine,FIREFLY_LAYERS,EMBER}=await import('../dist/core/fireflies.js');
  let seed=5;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const big=makeFireflies(1920,1080,rand),small=makeFireflies(390,844,rand);
  assert.equal(big.length,FIREFLY_LAYERS.length);
  const total=layers=>layers.reduce((sum,layer)=>sum+layer.length,0);
  assert.ok(total(big)>=80&&total(big)<=220,'desktop '+total(big));assert.ok(total(small)<total(big)&&small.every(layer=>layer.length>=3));
  for(const fly of big.flat()){
    let low=1,high=0,moved=0,prev=fireflyAt(fly,0);
    for(let time=0;time<20;time+=.1){const at=fireflyAt(fly,time),glow=fireflyGlow(fly,time);low=Math.min(low,glow);high=Math.max(high,glow);
      assert.ok(at.y>1080*.2&&at.y<1080+10,'over the meadow '+at.y);moved=Math.max(moved,Math.hypot(at.x-prev.x,at.y-prev.y));prev=at;}
    assert.ok(low>=EMBER-1e-9&&high<=1&&high>.9,'flashes and glows faintly in between');
    // Clearly moving, yet never jumping: between 0.5 and 25 px in a tenth of a second at its fastest.
    assert.ok(moved>.5&&moved<25,'moves '+moved);}
  // Not all at once: at any moment only some of them are flashing.
  for(const time of [3,7.5,12]){const lit=big.flat().filter(fly=>fireflyGlow(fly,time)>.5).length;assert.ok(lit>0&&lit<total(big)*.6,'lit '+lit);}
  for(const x of [0,400,1200,1900])assert.ok(treeLine(x,1080)>1080*.5&&treeLine(x,1080)<1080*.7);
});
test('clouds background: clouds drift in three layers, near ones faster, and come round again',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('clouds'),'clouds');assert.ok(BACKGROUND_THEME.clouds&&BACKGROUND_THEME_DARK.clouds);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=clouds]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=clouds]')&&css.includes('.clouds-layer'));
  const {t,setLang}=await import('../dist/core/i18n.js');
  for(const [lang,word] of [['en','Clouds'],['fr','Nuages'],['de','Wolken'],['el','Σύννεφα'],['he','עננים']]){setLang(lang);assert.equal(t('Облака'),word);}
  setLang('ru');
  const {makeClouds,cloudX,cloudPuffs,CLOUD_LAYERS,MARGIN}=await import('../dist/core/clouds.js');
  let seed=7;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const layers=makeClouds(1920,1080,rand);assert.equal(layers.length,CLOUD_LAYERS.length);
  for(const [index,layer] of layers.entries())for(const cloud of layer){
    const {w,y}=CLOUD_LAYERS[index];assert.ok(cloud.w>=w[0]&&cloud.w<=w[1]&&cloud.w<MARGIN);assert.ok(cloud.y>=y[0]&&cloud.y<=y[1]);
    // Visible drift: at least 5 px a second; it leaves on the right and comes back from the left.
    assert.ok(cloud.speed>=5);
    const a=cloudX(cloud,10,1920),b=cloudX(cloud,11,1920);assert.ok(b>a||b<a-1000,'drifts right');
    for(let time=0;time<300;time+=7){const x=cloudX(cloud,time,1920);assert.ok(x>=-MARGIN&&x<1920+MARGIN);}}
  // Depth: the near layer moves faster and its clouds are bigger than the far one's.
  assert.ok(CLOUD_LAYERS[2].speed>CLOUD_LAYERS[0].speed*3&&CLOUD_LAYERS[2].w[0]>CLOUD_LAYERS[0].w[1]);
  // The sky is never empty: on a desktop screen there are clouds of every layer in view at any time.
  for(const time of [0,60,240])for(const layer of layers)assert.ok(layer.some(cloud=>{const x=cloudX(cloud,time,1920);return x+cloud.w>0&&x<1920;}),'in view at '+time);
  for(const flat of [0,.6])for(const puff of cloudPuffs(rand,flat)){assert.ok(puff.x-puff.r*1.25>-.02&&puff.x+puff.r*1.25<1.02,'fits across');assert.ok(puff.y>0&&puff.y<.5);}
});

test('fireplace background: a flowing flame, hot at the logs and torn into tongues above; sparks fly up; the light breathes',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('fireplace'),'fireplace');assert.ok(BACKGROUND_THEME.fireplace&&BACKGROUND_THEME_DARK.fireplace);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=fireplace]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=fireplace]')&&css.includes('.fireplace-layer'));
  const {t,setLang}=await import('../dist/core/i18n.js');
  for(const [lang,word] of [['en','Fireplace'],['fr','Cheminée'],['de','Kamin'],['el','Τζάκι'],['he','אח']]){setLang(lang);assert.equal(t('Камин'),word);}
  setLang('ru');
  const {hearth,surround,flameHeat,flameColor,makeSpark,stepSpark,flicker}=await import('../dist/core/fireplace.js');
  let seed=17;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const mean=(u,v)=>{let sum=0,n=0;for(let time=0;time<40;time+=.13){const h=flameHeat(u,v,time);assert.ok(h>=0&&h<=1);sum+=h;n++;}return sum/n;};
  // Hot at the heart, cooler higher up, nothing at the tip, outside the fire or below the logs.
  assert.ok(mean(0,.15)>.7,'heart '+mean(0,.15));assert.ok(mean(0,.5)<mean(0,.15)&&mean(0,.5)>.1);assert.ok(mean(0,.97)<.1);
  assert.equal(mean(.9,.5),0);assert.equal(flameHeat(0,-.1,3),0);assert.equal(flameHeat(0,1.1,3),0);
  // Alive: half-way up the heat comes and goes as tongues pass.
  let low=1,high=0;for(let time=0;time<40;time+=.05){const h=flameHeat(.1,.55,time);low=Math.min(low,h);high=Math.max(high,h);}
  assert.ok(high-low>.4,'tongues '+(high-low));
  // Flowing, not flickering: from one frame to the next the heat at a point changes only a little.
  let jump=0;for(let time=0;time<20;time+=1/30)for(const [u,v] of [[0,.1],[.2,.3],[-.1,.6],[0,.8]])jump=Math.max(jump,Math.abs(flameHeat(u,v,time+1/30)-flameHeat(u,v,time)));
  assert.ok(jump<.3,'smooth '+jump);
  // Colour: nothing when cold, red then yellow then near white; opacity only grows.
  assert.equal(flameColor(0)[3],0);const red=flameColor(.3),hot=flameColor(1);assert.ok(red[0]>red[1]*2&&hot[1]>230&&hot[3]===1);
  for(let h=0,prev=0;h<=1;h+=.02){const a=flameColor(h)[3];assert.ok(a>=prev-1e-9);prev=a;}
  for(const [W,H] of [[1920,1080],[390,844]]){
    const fire=hearth(W,H);assert.ok(fire.w<=W&&fire.base<H&&fire.base-fire.reach*1.2>0,'the fire fits the screen');
    // The fireplace around it: the fire fits inside the firebox, the mantel is above the arch, all of it on screen.
    const S=surround(W,H);assert.ok(S.x>=0&&S.x+S.w<=W&&S.x-S.pillar>=0&&S.x+S.w+S.pillar<=W,'surround on screen');
    assert.ok(S.w>fire.w&&S.top<fire.base-fire.reach*1.12&&S.mantel<S.top&&S.mantel>0&&S.floor>fire.base&&S.floor+S.slab<H);
    const spark=makeSpark(fire,rand),sy=spark.y;let alive=true,steps=0;while(alive&&steps<200){alive=stepSpark(spark,1/30);steps++;}
    assert.ok(!alive&&spark.y<sy&&steps<=95);
  }
  // The mantel clock shows the real local time: 3:00, half past nine, the hour hand between the hours.
  const {clockHands}=await import('../dist/core/fireplace.js'),near=(a,b)=>Math.abs(a-b)<1e-9,Q=Math.PI/2;
  let h=clockHands(new Date(2026,11,16,15,0,0));assert.ok(near(h.hour,Q)&&near(h.minute,0)&&near(h.second,0));
  h=clockHands(new Date(2026,11,16,9,30,15));assert.ok(near(h.hour,Math.PI*2*9.5/12+Math.PI*2/12*(.25/60))&&near(h.minute,Math.PI+Math.PI*2*(.25/60))&&near(h.second,Q));
  h=clockHands(new Date(2026,11,16,0,0,0));assert.ok(near(h.hour,0));
  low=1;high=0;for(let time=0;time<20;time+=.03){const f=flicker(time);low=Math.min(low,f);high=Math.max(high,f);}
  assert.ok(low>=.79&&high<=1.001&&high-low>.08,'breathes within bounds');
});
test('a card title bar can be hidden and shown again; the card and its minimum follow',()=>{
  const {store}=setup();
  const h0=store.get('note-main').layout.h,min=registry.minSizeOf(store.get('note-main')).h;
  store.setHeader('note-main',false);assert.equal(store.get('note-main').header,false);assert.equal(store.get('note-main').layout.h,h0-52);
  assert.equal(registry.minSizeOf(store.get('note-main')).h,min-52);
  store.setHeader('note-main',true);assert.equal('header' in store.get('note-main'),false);assert.equal(store.get('note-main').layout.h,h0);
  store.undo();assert.equal(store.get('note-main').header,false);
  // A headerless card may stay shorter than the widget's minimum after a reload.
  store.update('note-main',{layout:{h:min-40}});
  const again=validateWorkspace(structuredClone(store.state),registry);
  assert.equal(again.nodes.find(n=>n.id==='note-main').layout.h,min-40);
  // The ticker starts without the bar: showing it stores the choice and adds room.
  assert.equal(registry.minSizeOf({type:'ticker',header:true}).h,registry.get('ticker').minSize.h+52);
  const bad=structuredClone(seed);bad.nodes[0].header='yes';
  assert.throws(()=>validateWorkspace(bad,registry));
});

test('new year room background: lights twinkle on the tree, the star glows, snow falls in the window',async()=>{
  const {boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK}=await import('../dist/core/colors.js');
  assert.equal(boardBackground('newyear'),'newyear');assert.ok(BACKGROUND_THEME.newyear&&BACKGROUND_THEME_DARK.newyear);
  const css=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
  assert.ok(css.includes('html[data-theme=dark][data-bg=newyear]')&&css.includes(':is(#bg-live,.ob-live) .swatch[data-bg=newyear]')&&css.includes('.newyear-layer'));
  const {t,setLang}=await import('../dist/core/i18n.js');
  for(const [lang,word] of [['en','New Year room'],['fr','Salon du Nouvel An'],['de','Neujahrszimmer'],['el','Πρωτοχρονιάτικο δωμάτιο'],['he','חדר השנה החדשה']]){setLang(lang);assert.equal(t('Новогодняя комната'),word);}
  setLang('ru');
  const {room,treeEdge,treeBulbs,bulbGlow,chaseGlow,starGlow,makeFlakes,stepFlake,BULB_COLORS,TIERS}=await import('../dist/core/newyear.js');
  let seed=21;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  // The tree stands in the middle and fits; the window is beside it on a desktop screen and never off screen.
  for(const [W,H] of [[1920,1080],[1280,720],[390,844]]){const r=room(W,H);
    assert.equal(r.cx,W/2);assert.ok(r.top>0&&r.foot<H&&r.cx-r.half>=0&&r.cx+r.half<=W);
    assert.ok(r.window.x>=0&&r.window.x+r.window.w<=W&&r.window.y+r.window.h<r.floor);
    if(W>1000)assert.ok(r.window.x+r.window.w<r.cx-r.half,'window beside the tree');}
  // A fir: narrow at the tip, widest at the lowest boughs, each tier wider than the one above.
  assert.ok(treeEdge(.01)<.25&&treeEdge(.999)>.95&&treeEdge(.999)<=1.0001);assert.equal(treeEdge(-.1),0);assert.equal(treeEdge(1.1),0);
  for(let tier=1;tier<TIERS;tier++)assert.ok(treeEdge((tier+.99)/TIERS)>treeEdge((tier-.01)/TIERS));
  const bulbs=treeBulbs(rand);assert.ok(bulbs.length>=35&&bulbs.length<=80,'bulbs '+bulbs.length);
  for(const bulb of bulbs){assert.ok(Math.abs(bulb.u)<1&&bulb.v>0&&bulb.v<1&&bulb.color<BULB_COLORS.length);
    let low=1,high=0;for(let time=0;time<12;time+=.05){const g=bulbGlow(bulb,time);low=Math.min(low,g);high=Math.max(high,g);}
    assert.ok(low>=.25-1e-9&&high<=1&&high-low>.6,'twinkles, never out');}
  // Not in step: at any moment some bulbs are bright and some dim.
  for(const time of [1,4.2,9]){const lit=bulbs.filter(bulb=>bulbGlow(bulb,time)>.6).length;assert.ok(lit>3&&lit<bulbs.length-3);}
  // The ceiling garland is a travelling wave; the star only breathes.
  assert.ok(Math.abs(chaseGlow(0,1)-chaseGlow(3,1))>.05);for(let i=0;i<30;i++){const g=chaseGlow(i,2.5);assert.ok(g>=.3-1e-9&&g<=1);}
  let low=1,high=0;for(let time=0;time<20;time+=.05){const g=starGlow(time);low=Math.min(low,g);high=Math.max(high,g);}
  assert.ok(low>=.69&&high<=1.001&&high-low>.15);
  const flakes=makeFlakes(40,rand),before=flakes.map(flake=>flake.y);
  for(let step=0;step<600;step++)for(const flake of flakes){stepFlake(flake,1/30);assert.ok(flake.x>=0&&flake.x<=1&&flake.y>=0&&flake.y<=1);}
  assert.ok(flakes.some((flake,i)=>flake.y!==before[i]));
});
