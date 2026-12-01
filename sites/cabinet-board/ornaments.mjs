// Board ornaments: small SVG tiles drawn here and written into dist/style.css as data URIs,
// between the "ornaments:start" and "ornaments:end" markers. Run: npm run ornaments:build
// Each pattern is baked twice (light and dark theme) plus a bolder copy for the menu swatch.
import {readFile,writeFile} from 'node:fs/promises';
import {BOARD_ORNAMENTS,BACKGROUND_THEME,BACKGROUND_THEME_DARK} from './dist/core/colors.js';

const r=n=>Math.round(n*100)/100;
const pts=list=>list.map(([x,y])=>r(x)+','+r(y)).join(' ');
const star=(cx,cy,points,outer,inner,turn=0)=>Array.from({length:points*2},(_,i)=>{const a=(i*Math.PI/points)+turn-Math.PI/2,R=i%2?inner:outer;return [cx+R*Math.cos(a),cy+R*Math.sin(a)];});
const at=(list,fn)=>list.map(([x,y])=>fn(x,y)).join('');

// Each art: tile size [w,h], how large it is drawn on the page, and the SVG body.
// `fill` is the base colour, for shapes that must hide the ones under them.
const ART={
  // Moroccan zellige: eight-pointed stars joined by a lattice, with small rosettes between.
  moroccan:{size:[64,64],scale:1.15,body:({fill})=>{
    const s=(x,y)=>`<polygon points="${pts(star(x,y,8,15,11.2,Math.PI/8))}"/><polygon points="${pts(star(x,y,8,7,5.2,Math.PI/8))}"/>`;
    const lines='<path d="M32 14.5V0M32 49.5V64M14.5 32H0M49.5 32H64M0 14.5V32M64 14.5V32M0 49.5V32M64 49.5V32M14.5 0H32M49.5 0H32M14.5 64H32M49.5 64H32"/>';
    const gems=at([[32,0],[32,64],[0,32],[64,32]],(x,y)=>`<polygon points="${pts([[x,y-4.5],[x+4.5,y],[x,y+4.5],[x-4.5,y]])}" fill="${fill}"/>`);
    return lines+at([[32,32],[0,0],[64,0],[0,64],[64,64]],s)+gems;
  }},
  // Magen David: interlaced hexagrams on a hexagonal lattice, with dots between them.
  hexagram:{size:[56,97],scale:1,body:({dot})=>{
    const tri=(x,y,R,up)=>`<polygon points="${pts([0,1,2].map(k=>{const a=(up?-Math.PI/2:Math.PI/2)+k*2*Math.PI/3;return [x+R*Math.cos(a),y+R*Math.sin(a)];}))}"/>`;
    const hex=(x,y)=>tri(x,y,11,true)+tri(x,y,11,false)+`<circle cx="${x}" cy="${y}" r="1.4" ${dot}/>`;
    const dots=at([[28,16.2],[0,32.3],[56,32.3],[28,80.8],[0,64.7],[56,64.7]],(x,y)=>`<circle cx="${x}" cy="${y}" r="1.1" ${dot}/>`);
    return at([[0,0],[56,0],[28,48.5],[0,97],[56,97]],hex)+dots;
  }},
  // Seigaiha: overlapping scales of concentric arcs, like calm sea waves.
  waves:{size:[48,24],scale:1.2,body:({fill})=>{
    const scale=(x,y)=>`<circle cx="${x}" cy="${y}" r="23.4" fill="${fill}"/>`+[18.5,13.5,8.5,3.5].map(R=>`<circle cx="${x}" cy="${y}" r="${R}"/>`).join('');
    return at([[24,-12],[0,0],[48,0],[24,12],[0,24],[48,24],[24,36]],scale);
  }},
  // Art deco fans: rows of shells with rays and stepped arcs.
  fans:{size:[60,30],scale:1.15,body:({fill})=>{
    const fan=(x,y)=>{
      const R=29.2;let rays='';for(let k=1;k<8;k++){const a=Math.PI+k*Math.PI/8;rays+=`M${r(x+9*Math.cos(a))} ${r(y+9*Math.sin(a))}L${r(x+21*Math.cos(a))} ${r(y+21*Math.sin(a))}`;}
      return `<path d="M${r(x-R)} ${y}A${R} ${R} 0 0 1 ${r(x+R)} ${y}Z" fill="${fill}"/><path d="M${x-24} ${y}A24 24 0 0 1 ${x+24} ${y}M${x-9} ${y}A9 9 0 0 1 ${x+9} ${y}${rays}"/>`;
    };
    return at([[30,0],[0,15],[60,15],[30,30],[0,45],[60,45]],fan);
  }},
  // Flowers: five-petal blossoms on a diagonal grid, with tiny leaves between.
  flowers:{size:[60,60],scale:1.1,body:()=>{
    const flower=(x,y)=>Array.from({length:5},(_,k)=>`<ellipse cx="${x}" cy="${r(y-6.5)}" rx="3.6" ry="6.2" transform="rotate(${k*72} ${x} ${y})"/>`).join('')+`<circle cx="${x}" cy="${y}" r="2"/>`;
    const sprig=(x,y)=>`<path d="M${x-5} ${y+5}Q${x} ${y} ${x+5} ${y-5}"/><path d="M${x} ${y}q-4 -5 -1 -8q3 3 1 8zM${x} ${y}q5 4 8 1q-3 -3 -8 -1z"/>`;
    return at([[15,15],[45,45]],flower)+at([[45,15],[15,45]],sprig);
  }},
  // Tiles (azulejo): quatrefoils with a small four-point star at each tile corner.
  quatrefoil:{size:[48,48],scale:1.1,body:()=>{
    const q=(x,y,h)=>`<path d="M${x-h} ${y-h}A${h} ${h} 0 0 1 ${x+h} ${y-h}A${h} ${h} 0 0 1 ${x+h} ${y+h}A${h} ${h} 0 0 1 ${x-h} ${y+h}A${h} ${h} 0 0 1 ${x-h} ${y-h}Z"/>`;
    const corner=(x,y)=>`<polygon points="${pts(star(x,y,4,7,2.2))}"/>`;
    return q(24,24,8)+q(24,24,3.2)+at([[0,0],[48,0],[0,48],[48,48]],corner)+'<path d="M24 5V0M24 43V48M5 24H0M43 24H48" stroke-dasharray="1.5 2"/>';
  }},
  // Cross-stitch: folk rhombus made of little crosses.
  stitch:{size:[60,60],scale:1,body:()=>{
    const cell=6,cross=(i,j)=>{const x=i*cell,y=j*cell;return `M${x-2} ${y-2}L${x+2} ${y+2}M${x+2} ${y-2}L${x-2} ${y+2}`;};
    let d='';
    for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){
      const dx=Math.abs(i-5),dy=Math.abs(j-5),cx=Math.min(i,10-i),cy=Math.min(j,10-j);
      if(dx+dy===4||dx+dy===0||(dx+dy===2&&(dx===0||dy===0))||cx+cy===1||(cx===0&&cy===0))d+=cross(i,j);
    }
    return `<path d="${d}"/>`;
  }},
  // Trellis: a fine diagonal lattice with a dot at every crossing.
  trellis:{size:[36,36],scale:1,body:({dot})=>
    '<path d="M0 0L36 36M36 0L0 36M18 -18L54 18M-18 18L18 54M18 54L54 18M-18 18L18 -18"/>'+
    at([[0,0],[36,0],[0,36],[36,36],[18,18]],(x,y)=>`<circle cx="${x}" cy="${y}" r="1.8" ${dot}/>`)+
    at([[18,0],[0,18],[36,18],[18,36]],(x,y)=>`<circle cx="${x}" cy="${y}" r=".9" ${dot}/>`)
  }
};
// Ink per ornament: a hue that belongs with the base colour. Alpha: page (light, dark) and swatch.
const INK={
  moroccan:['#8a5a1c','#e8c58a'],hexagram:['#1f4f9e','#9fbdf0'],waves:['#1d6680','#8fcbe0'],fans:['#9a5a2a','#e8b48a'],
  flowers:['#a33d66','#eba3c0'],quatrefoil:['#1e6b5a','#8fd1bf'],stitch:['#a8352c','#eb9a90'],trellis:['#3c4656','#b7c0cf']
};
const ALPHA={light:.17,dark:.13,swatch:.5};
// Dense patterns (many lines per tile) get a lighter ink so every ornament reads equally calm.
const DENSITY={waves:.7,fans:.75,trellis:.85};

const svg=(key,{ink,fill,alpha,stroke})=>{
  const art=ART[key],[w,h]=art.size,dot=`fill="${ink}" fill-opacity="${alpha}" stroke="none"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><g fill="none" stroke="${ink}" stroke-opacity="${alpha}" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round">${art.body({fill,dot})}</g></svg>`;
};
const uri=text=>`url("data:image/svg+xml,${text.replace(/"/g,"'").replace(/[<>#%{}]/g,c=>encodeURIComponent(c))}")`;

let css='/* ornaments:start — generated by ornaments.mjs, do not edit by hand */\n';
for(const [key,label] of BOARD_ORNAMENTS){
  const art=ART[key],[w,h]=art.size,size=`${r(w*art.scale)}px ${r(h*art.scale)}px`;
  const light=svg(key,{ink:INK[key][0],fill:BACKGROUND_THEME[key],alpha:r(ALPHA.light*(DENSITY[key]||1)),stroke:1.1});
  const dark=svg(key,{ink:INK[key][1],fill:BACKGROUND_THEME_DARK[key],alpha:r(ALPHA.dark*(DENSITY[key]||1)),stroke:1.1});
  const swatchLight=svg(key,{ink:INK[key][0],fill:BACKGROUND_THEME[key],alpha:ALPHA.swatch,stroke:1.6});
  const swatchDark=svg(key,{ink:INK[key][1],fill:BACKGROUND_THEME_DARK[key],alpha:ALPHA.swatch,stroke:1.6});
  const swatchSize=`${r(w*.55)}px ${r(h*.55)}px`;
  css+=`/* ${label} */\n`+
    `html[data-bg=${key}]{--bg:${BACKGROUND_THEME[key]};}\n`+
    `html[data-theme][data-bg=${key}]:not([data-bg=wallpaper]) body{background-color:var(--bg);background-image:linear-gradient(180deg,var(--bg-sheen),#fff0 60%),${uri(light)};background-size:auto,${size};background-position:0 0,center top;background-attachment:fixed;}\n`+
    `html[data-theme=dark][data-bg=${key}]{--bg:${BACKGROUND_THEME_DARK[key]};}\n`+
    `html[data-theme=dark][data-bg=${key}]:not([data-bg=wallpaper]) body{background-image:linear-gradient(180deg,var(--bg-sheen),#fff0 60%),${uri(dark)};}\n`+
    `#bg-ornaments .swatch[data-bg=${key}]{--swatch:${uri(swatchLight)} center/${swatchSize} ${BACKGROUND_THEME[key]};}\n`+
    `html[data-theme=dark] #bg-ornaments .swatch[data-bg=${key}]{--swatch:${uri(swatchDark)} center/${swatchSize} ${BACKGROUND_THEME_DARK[key]};}\n`;
}
css+='/* ornaments:end */';

const file=new URL('./dist/style.css',import.meta.url);
const style=await readFile(file,'utf8');
const block=/\/\* ornaments:start[\s\S]*?\/\* ornaments:end \*\//;
await writeFile(file,block.test(style)?style.replace(block,()=>css):style.trimEnd()+'\n\n'+css+'\n');
console.log(`Wrote ${BOARD_ORNAMENTS.length} ornaments (${Buffer.byteLength(css)} bytes) into dist/style.css.`);
