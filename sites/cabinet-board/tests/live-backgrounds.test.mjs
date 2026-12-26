// The photographic live backgrounds that run on core/live-gl.js: their files, framing and the things that move.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {BOARD_LIVE,boardBackground,BACKGROUND_THEME,BACKGROUND_THEME_DARK} from '../dist/core/colors.js';
import {t,setLang} from '../dist/core/i18n.js';
import {frameOf} from '../dist/core/live-gl.js';
import {createNewYear,PICTURES as ROOM,STAR,CANDLES,BULBS,BULB_COLORS,GARLAND,chainGlow,bulbGlow,garlandGlow,starGlow,candleGlow,sparkles} from '../dist/core/newyear.js';
import {createSnow,SNOW_LAYERS,LAMP,WINDOWS,CHIMNEY,wind,lampGlow} from '../dist/core/snow.js';
import {createRain,makeDrops,stepDrops,dropShape,carAway,CARS,LANES,RAIN} from '../dist/core/rain.js';
import {createClouds,COVER,DRIFT,MOMENTS,PACE,momentsAt,PICTURES as SKY_VIEWS} from '../dist/core/clouds.js';
import {createStars,createMeteors,turn,SKY,POLE,PICTURES as LAKE} from '../dist/core/stars.js';
import {createAurora,FILM,PICTURES as FJORD} from '../dist/core/aurora.js';
import {createFireflies,makeFlies,flyAt,flash,FLIES,NEAR,FAR} from '../dist/core/fireflies.js';
import {createAquarium,makeShoal,stepShoal,bubbles,KINDS,WATER} from '../dist/core/aquarium.js';

const LIVE={newyear:createNewYear,snow:createSnow,rain:createRain,clouds:createClouds,stars:createStars,aurora:createAurora,fireflies:createFireflies,aquarium:createAquarium};
const NAMES={
  snow:['Снегопад','Snowfall'],rain:['Дождь на стекле','Rain on glass'],aquarium:['Аквариум','Aquarium'],
  aurora:['Северное сияние','Northern lights','Aurore boréale','Polarlicht','Βόρειο σέλας','זוהר צפוני'],stars:['Звёздное небо','Starry sky','Ciel étoilé','Sternenhimmel','Έναστρος ουρανός','שמיים זרועי כוכבים'],
  fireflies:['Светлячки','Fireflies','Lucioles','Glühwürmchen','Πυγολαμπίδες','גחליליות'],clouds:['Облака','Clouds','Nuages','Wolken','Σύννεφα','עננים'],
  newyear:['Новогодняя комната','New Year room','Salon du Nouvel An','Neujahrszimmer','Πρωτοχρονιάτικο δωμάτιο','חדר השנה החדשה']};
const SCREENS=[[1920,1080],[1920,950],[2560,1080],[1366,768],[1280,1024],[1024,768],[1000,1000],[820,1180],[390,844],[360,800]];
const dist=new URL('../dist/',import.meta.url);
const css=await fs.readFile(new URL('style.css',dist),'utf8');
const seeded=(seed=17)=>()=>(seed=seed*16807%2147483647)/2147483647;

test('live backgrounds: known keys, names in every language, theme colours, styles',()=>{
  assert.deepEqual(BOARD_LIVE.map(([key])=>key),['snow','rain','aquarium','aurora','stars','fireflies','clouds','fireplace','newyear']);
  for(const [key,words] of Object.entries(NAMES)){
    assert.equal(boardBackground(key),key);assert.match(BACKGROUND_THEME[key],/^#[0-9a-f]{6}$/);assert.match(BACKGROUND_THEME_DARK[key],/^#[0-9a-f]{6}$/);
    ['en','fr','de','el','he'].forEach((lang,i)=>{if(!words[i+1])return;setLang(lang);assert.equal(t(words[0]),words[i+1]);});setLang('ru');
    assert.ok(css.includes(`html[data-theme=dark][data-bg=${key}]`)&&css.includes(`:is(#bg-live,.ob-live) .swatch[data-bg=${key}]`),key);
  }
  assert.ok(css.includes('.live-layer{position:fixed;inset:0;z-index:-1;'));
});

test('live backgrounds: every file a scene asks for is shipped, and none is a heavy download',async()=>{
  for(const [key,create] of Object.entries(LIVE)){
    const {scene}=create,shapes=Object.keys(scene.pictures);assert.equal(scene.name,key);
    const screen=shapes.map(shape=>[...scene.files,...(scene.film?[scene.film]:[])].map(file=>file.file.replace('{shape}',shape)));
    const styled=[...css.matchAll(new RegExp(`url\\(\\./${key}/([^)]+)\\)`,'g'))].map(match=>match[1]);
    assert.ok(styled.length>=shapes.length*2+2,`${key}: stills and previews`);
    const size=async list=>{let bytes=0;for(const file of new Set(list))bytes+=(await fs.stat(new URL(`${key}/${file}`,dist))).size;return bytes;};
    for(const list of screen){const bytes=await size(list);assert.ok(bytes>2e4&&bytes<4.2e6,`${key}: one screen downloads ${bytes}`);}
    // Nothing lies there unused.
    const wanted=new Set([...screen.flat(),...styled]),there=await fs.readdir(new URL(key+'/',dist));
    assert.deepEqual(there.filter(file=>!wanted.has(file)),[],key);
  }
});

test('live backgrounds: the picture covers any screen, is never stretched, and the still is cut the same way',()=>{
  for(const [key,create] of Object.entries(LIVE)){
    const {pictures,up}=create.scene;
    for(const [W,H] of SCREENS){
      const {name,rect:[x,z,w,h]}=frameOf(pictures,up,W,H),[left,bottom,pw,ph]=pictures[name],e=1e-9;
      assert.ok(x>=left-e&&z>=bottom-e&&x+w<=left+pw+e&&z+h<=bottom+ph+e,`${key} covers ${W}×${H}`);
      assert.ok(Math.abs(w/h-W/H)<1e-6,'not stretched');assert.equal(name,pictures.tall&&W/H<1.2?'tall':'wide');
    }
    const percent=shape=>Math.round((1-(up[shape]??.5))*100);
    assert.ok(css.includes(`url(./${key}/wide-still-day.webp) 50% ${percent('wide')}%/cover`),key+' wide');
    if(pictures.tall)assert.ok(css.includes(`url(./${key}/tall-still-day.webp) 50% ${percent('tall')}%/cover`),key+' tall');
  }
});

test('new year room: the tree stays in view, chains of bulbs swell in turn, every bulb twinkles on its own',()=>{
  for(const [W,H] of SCREENS){
    const {rect:[x,z,w,h]}=frameOf(ROOM,createNewYear.scene.up,W,H);
    assert.ok(BULBS.filter(bulb=>bulb.x>x&&bulb.x<x+w&&bulb.z>z&&bulb.z<z+h).length>BULBS.length*.7,`tree on ${W}×${H}`);
    if(W/H<2)assert.ok(STAR[1]<z+h,`star on ${W}×${H}`);
  }
  assert.ok(BULBS.length>100&&GARLAND.length>40&&CANDLES.length===2);
  assert.ok(new Set(BULBS.map(bulb=>bulb.color)).size===BULB_COLORS.length&&new Set(BULBS.map(bulb=>bulb.chain)).size===3);
  for(let time=0;time<60;time+=.25){
    const chains=[0,1,2].map(chain=>chainGlow(chain,time));assert.ok(chains.every(g=>g>=.44&&g<=1.16));
    assert.ok(starGlow(time)>=.8&&starGlow(time)<=1);assert.ok(candleGlow(time)>=.7&&candleGlow(time)<=1.15);
    const lit=BULBS.filter(bulb=>bulbGlow(bulb,time)>.6).length;assert.ok(lit>5&&lit<BULBS.length-5,'not in step');
  }
  assert.ok(Math.abs(garlandGlow(0,1)-garlandGlow(7,1))>.05);
  const list=sparkles({time:4,night:1,still:false});assert.equal(list.length%7,0);assert.ok(list.every(Number.isFinite));
  assert.deepEqual(sparkles({time:4,night:1,still:true}),sparkles({time:9,night:1,still:true}),'still with "reduce motion"');
});

test('snow: near flakes fall past quicker, the wind turns, the lantern and the cabin are in view',()=>{
  for(let i=1;i<SNOW_LAYERS.length;i++){const far=SNOW_LAYERS[i-1],near=SNOW_LAYERS[i];assert.ok(near.away<far.away&&near.fall/near.away>far.fall/far.away);}
  let left=false,right=false;for(let time=0;time<200;time++){const v=wind(time);assert.ok(Math.abs(v)<1);left||=v<-.05;right||=v>.05;assert.ok(lampGlow(time)>.8&&lampGlow(time)<1.1);}
  assert.ok(left&&right);
  const {pictures,up}=createSnow.scene;
  for(const [W,H] of SCREENS){const {rect:[x,z,w,h]}=frameOf(pictures,up,W,H);for(const [px,pz] of [LAMP,WINDOWS,CHIMNEY])assert.ok(px>x&&px<x+w&&pz>z&&pz<z+h,`${W}×${H}`);}
});

test('rain: drops land, slide down, merge and leave a trail; no two drops have one shape; cars pass',()=>{
  const rand=seeded(5),drops=makeDrops(1280,800,rand);assert.ok(drops.length>=6&&drops.length<=110);
  let trails=0,wipes=0;const heavy={x:400,y:50,r:26,vy:60,vx:0,moving:true,trail:0,sticky:0};drops.push(heavy);
  for(let i=0;i<60;i++)stepDrops(drops,1/30,1280,800,rand,{trail(){trails++;},wipe(){wipes++;}});
  assert.ok(heavy.y>90,'slides');assert.ok(trails>0&&wipes>0);
  const pair=[{x:100,y:100,r:20,vy:0,vx:0,moving:false,trail:0,sticky:0},{x:110,y:104,r:9,vy:0,vx:0,moving:false,trail:0,sticky:0}];
  stepDrops(pair,1/30,1280,800,()=>.999);assert.ok(pair.some(drop=>drop.r>20)&&!pair.some(drop=>drop.r===9),'merged');
  for(let i=0;i<600;i++)stepDrops(drops,1/30,1280,800,rand);
  assert.ok(drops.length<=112&&drops.every(drop=>drop.r<=RAIN.maxR));
  assert.ok(dropShape(0,0,1)>.9&&dropShape(1,0,1)===0&&dropShape(.5,.5,1)!==dropShape(.5,.5,2));
  for(let i=0;i<CARS;i++)for(let time=0;time<60;time+=5){const now=carAway(i,time),next=carAway(i,time+.1);assert.ok(now>=12&&now<=170);if(Math.abs(next-now)<20)assert.equal(Math.sign(next-now),LANES[i%4][1]);}
});

test('clouds: one moment turns into the next without a jump, and the wind never runs out of picture',()=>{
  assert.deepEqual(momentsAt(0),[0,1,0]);assert.deepEqual(momentsAt(PACE*(MOMENTS-.5)),[MOMENTS-1,0,.5]);assert.deepEqual(momentsAt(PACE*MOMENTS),[0,1,0]);
  // Just before a change the second moment is fully in view, right after it is the first one.
  const [,second,share]=momentsAt(PACE*2-1e-6);assert.equal(second,2);assert.ok(share>.999);assert.equal(momentsAt(PACE*2)[0],2);
  for(const [left,bottom,w,h] of Object.values(SKY_VIEWS)){const top=bottom+h,drift=DRIFT*top;assert.ok(left-drift>=COVER[0]-1e-3&&left+w+drift<=COVER[0]+COVER[2]+1e-3&&top<=COVER[1]+COVER[3]+1e-9&&bottom>=COVER[1]-1e-9);}
});

test('starry sky: it turns slowly inside its picture, meteors fly every few seconds and burn out',()=>{
  for(let time=0;time<2000;time+=20){
    const a=turn(time),c=Math.cos(a),s=Math.sin(a);assert.ok(Math.abs(turn(time+1)-a)<.002);
    for(const [left,,w,] of Object.values(LAKE))for(const x of [left,left+w])for(const y of [0,.6]){const dx=x-POLE[0],dy=y-POLE[1],px=POLE[0]+dx*c-dy*s,py=POLE[1]+dx*s+dy*c;assert.ok(px>SKY[0]&&px<SKY[0]+SKY[2]&&py>SKY[1]&&py<SKY[1]+SKY[3]);}
  }
  const meteors=createMeteors(seeded(3)),view=LAKE.wide;let flights=0,lit=false,frames=0;
  for(let i=0;i<30*60;i++){meteors.step(1/30,view);const {path,state:[flown,power]}=meteors.now;assert.ok(flown>=0&&flown<=1.05&&power>=0&&power<2);
    if(power>0&&!lit){flights++;assert.ok(path[0]>=view[0]&&path[0]<=view[0]+view[2]&&path[3]<0,'falls');}lit=power>0;frames+=lit;}
  assert.ok(flights>=4&&flights<=12,'flights '+flights);assert.ok(frames<30*60*.2,'the sky is mostly quiet');
});

test('northern lights: the film covers the sky of every screen, and its first frame is shipped as a still',async()=>{
  for(const [left,bottom,w,h] of Object.values(FJORD))assert.ok(left>=FILM[0]&&left+w<=FILM[0]+FILM[2]&&bottom<0&&bottom+h<=FILM[1]+FILM[3]);
  const {film,files}=createAurora.scene;assert.ok(files.some(file=>file.name===film.name));
  assert.equal((await fs.readFile(new URL('aurora/'+film.file,dist))).readUInt32BE(0),0x1a45dfa3,'a WebM file');
});

test('fireflies: they wander, stay above the ground, flash in turn and are dark in between',()=>{
  const flies=makeFlies(seeded(9));assert.equal(flies.length,FLIES);
  for(const fly of flies){
    let low=9,high=0,far=0;const start=flyAt(fly,0);
    for(let time=0;time<40;time+=.1){const p=flyAt(fly,time),g=flash(fly,time);assert.ok(p.z>=.12&&p.z<6&&p.away>=1.2&&p.away<FAR+3);low=Math.min(low,g);high=Math.max(high,g);far=Math.max(far,Math.hypot(p.x-start.x,p.z-start.z));}
    assert.ok(low<.2&&high>.6&&far>.15);
  }
  assert.ok(Math.min(...flies.map(fly=>fly.away))<NEAR+1.5&&Math.max(...flies.map(fly=>fly.away))>FAR*.8);
  for(const time of [2,11,23]){const lit=flies.filter(fly=>flash(fly,time)>.5).length;assert.ok(lit>0&&lit<flies.length*.7);}
});

test('aquarium: fish stay in their water, swim forward, turn round without a jump, and the small ones keep together',()=>{
  const rand=seeded(11),half=1.31,shoal=makeShoal(half,rand),lead=shoal.find(fish=>fish.lead),pack=shoal.filter(fish=>fish.follow===lead);
  assert.deepEqual([...new Set(shoal.map(fish=>fish.kind))].sort(),Object.keys(KINDS).sort());assert.ok(pack.length>=9);
  assert.ok(makeShoal(.67,rand).length<shoal.length,'fewer on a phone');
  let turns=0;const faces=shoal.map(fish=>Math.sign(Math.cos(fish.yaw)));
  for(let i=0;i<30*90;i++){
    const before=shoal.map(fish=>({x:fish.x,yaw:fish.yaw}));stepShoal(shoal,1/30,i/30,half,rand);
    shoal.forEach((fish,k)=>{
      assert.ok(fish.z>=.2&&fish.z<=1.5&&fish.away>=1&&fish.away<=3.4&&Math.abs(fish.x)<half*3.4/1.5*1.3);
      assert.ok(Math.abs(fish.yaw-before[k].yaw)<.25,'no jump');
      if(Math.abs(Math.cos(fish.yaw))>.5)assert.ok((fish.x-before[k].x)*Math.cos(fish.yaw)>=0,'never backwards');
      const face=Math.sign(Math.cos(fish.yaw));if(face!==faces[k]){turns++;faces[k]=face;}});
  }
  assert.ok(turns>5);
  assert.ok(pack.filter(fish=>Math.hypot(fish.x-lead.x,fish.z-lead.z)<.9).length>pack.length*.8,'a shoal');
  for(const time of [0,3,9])for(const b of bubbles(time))assert.ok(b.z>=.1&&b.z<2.4&&b.size>0&&b.away>WATER.near);
});
