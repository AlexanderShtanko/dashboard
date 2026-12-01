// Board ornaments: small SVG tiles drawn here and written into dist/style.css as data URIs,
// between the "ornaments:start" and "ornaments:end" markers. Run: npm run ornaments:build
// Each pattern is baked twice (light and dark theme) plus a bolder copy for the menu swatch.
import {readFile,writeFile} from 'node:fs/promises';
import {BOARD_ORNAMENTS,BOARD_DOODLES,BACKGROUND_THEME,BACKGROUND_THEME_DARK} from './dist/core/colors.js';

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

// ───────── Doodles: scattered line drawings over a soft colour gradient, as in chat wallpapers ─────────
// Every icon is drawn in a 24×24 box with a round 1.5 stroke. One black tile per theme is used as a CSS mask,
// so the same picture serves the light and the dark theme; only the ink and the gradient change.
const ring=(cx,cy,R,n,len)=>Array.from({length:n},(_,k)=>{const a=k*2*Math.PI/n;return `M${r(cx+R*Math.cos(a))} ${r(cy+R*Math.sin(a))}L${r(cx+(R+len)*Math.cos(a))} ${r(cy+(R+len)*Math.sin(a))}`;}).join('');
const ICONS={
  planet:'<circle cx="12" cy="12" r="5.5"/><ellipse cx="12" cy="12" rx="10.5" ry="3.2" transform="rotate(-22 12 12)"/>',
  star:`<polygon points="${pts(star(12,12.5,5,9.5,4.2))}"/>`,
  rocket:'<path d="M12 2c3 2.5 4.5 6 4.5 10v4h-9v-4C7.5 8 9 4.5 12 2zM7.5 12.5 4.5 16v3l3-1.5M16.5 12.5l3 3.5v3l-3-1.5M10 19c0 1.5 1 2.5 2 3.2 1-.7 2-1.7 2-3.2"/><circle cx="12" cy="9" r="1.7"/>',
  moon:'<path d="M15 3a9 9 0 1 0 6 13 7 7 0 0 1-6-13z"/>',
  sparkle:'<path d="M12 3c.6 5 2.4 6.8 7.5 7.5-5.1.7-6.9 2.5-7.5 7.5-.6-5-2.4-6.8-7.5-7.5C9.6 9.8 11.4 8 12 3z"/>',
  comet:'<circle cx="16" cy="8" r="3.2"/><path d="M13.5 10.5 4 20M12.2 8 6 14M16 11.5 10 17.5"/>',
  cup:'<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 2.5c-1 1.2 1 2.3 0 4.5M12 2.5c-1 1.2 1 2.3 0 4.5M4 21.5h14"/>',
  croissant:'<path d="M2.5 15C4 9 7.5 6 12 6s8 3 9.5 9c-1.8 1.2-3.8 1.2-5 0L15 10l-3 6-3-6-1.5 5c-1.2 1.2-3.2 1.2-5 0z"/>',
  donut:`<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M8 6.8l1 1M15.5 6l-.8 1.4M17.5 12.5l-1.5.3M6.5 13.5l1.3-.7M13 17l.6-1.3"/>`,
  cookie:'<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="9" r=".9"/><circle cx="14.5" cy="8" r=".9"/><circle cx="15.5" cy="14" r=".9"/><circle cx="9" cy="15" r=".9"/><circle cx="12" cy="12" r=".9"/>',
  bean:'<ellipse cx="12" cy="12" rx="5.5" ry="8.5" transform="rotate(30 12 12)"/><path d="M8.5 5.5c3.5 3 .5 9 4.5 13.5"/>',
  heart:'<path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z"/>',
  cat:'<path d="M5 8.5 6 3l4 3.5h4L18 3l1 5.5c1.5 2 2 4 1.5 6-1 4-4.5 6-8.5 6s-7.5-2-8.5-6c-.5-2 0-4 1.5-6z"/><circle cx="9" cy="12.5" r=".9"/><circle cx="15" cy="12.5" r=".9"/><path d="M11 15.3h2l-1 1.1zM1.5 14.5l4 .5M1.5 17.3l4-.7M22.5 14.5l-4 .5M22.5 17.3l-4-.7"/>',
  paw:'<path d="M7.5 17c0-3 2.2-5 4.5-5s4.5 2 4.5 5c0 2.2-1.8 3.3-4.5 3.3S7.5 19.2 7.5 17z"/><circle cx="5.5" cy="10.5" r="1.9"/><circle cx="9.5" cy="6.5" r="1.9"/><circle cx="14.5" cy="6.5" r="1.9"/><circle cx="18.5" cy="10.5" r="1.9"/>',
  fish:'<path d="M2.5 12c3-4.5 8.5-6 12.5-3l4.5-3.5v13L15 15c-4 3-9.5 1.5-12.5-3z"/><circle cx="7.5" cy="11" r=".9"/>',
  yarn:'<circle cx="12" cy="12" r="8.5"/><path d="M5 7.5c4.5 1 9 5 11 12.5M8.5 4c3 3 8.5 6 12 6.5M4 14.5c4-1 8 1 10 6.5M20 17.5c2 1.5 3 3 2 4.5"/>',
  leaf:'<path d="M5 19C5 10 10 4 20 4c0 10-6 15-15 15zM5 19l9-9"/>',
  flower:Array.from({length:5},(_,k)=>{const a=k*2*Math.PI/5-Math.PI/2;return `<circle cx="${r(12+4.6*Math.cos(a))}" cy="${r(12+4.6*Math.sin(a))}" r="3.2"/>`;}).join('')+'<circle cx="12" cy="12" r="1.6"/>',
  mushroom:'<path d="M3 12a9 7.5 0 0 1 18 0zM9 12v6a3 3 0 0 0 6 0v-6"/><circle cx="9" cy="8.5" r="1"/><circle cx="14.5" cy="7" r="1"/>',
  pine:'<path d="M12 2 7 9h3l-5 7h14l-5-7h3zM12 16v5.5"/>',
  sun:'<circle cx="12" cy="12" r="4.5"/><path d="'+ring(12,12,7,8,2.6)+'"/>',
  cloud:'<path d="M7 18.5h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.3 1.5A3.4 3.4 0 0 0 7 18.5z"/>',
  drop:'<path d="M12 3c3.5 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6 6-11z"/>',
  plane:'<path d="M3 11 21 3l-6 18-4-8zM11 13 21 3"/>',
  pin:'<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  suitcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4.5h6V7M3 12.5h18"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5.5-5.5 2 2-5.5z"/>',
  camera:'<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13.5" r="3.5"/>',
  mountain:'<path d="m2 20 7-12 4 6 3-4 6 10zM7.3 11l1.7 1.5 1.5-1.2"/>',
  notes:'<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  note:'<path d="M12 17V3c2 2 5 2 6 5.5"/><circle cx="9.5" cy="17" r="2.7"/>',
  headphones:'<path d="M4 16v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6.5" rx="1.5"/><rect x="17" y="14" width="4" height="6.5" rx="1.5"/>',
  vinyl:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M6.5 12A5.5 5.5 0 0 1 12 6.5"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/>',
  anchor:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4 14c0 4 4 7 8 7s8-3 8-7"/>',
  shell:'<path d="M12 20.5 3.5 10a8.5 8.5 0 0 1 17 0zM12 20.5 7.5 5.5M12 20.5V3.5M12 20.5l4.5-15"/>',
  starfish:`<polygon points="${pts(star(12,12.8,5,10,4.3))}"/>`,
  boat:'<path d="M3 15h18l-3 5H6zM12 15V3l6 10h-6"/>',
  wave:'<path d="M2 10c2-3 4-3 6 0s4 3 6 0 4-3 6 0M2 16c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/>',
  pencil:'<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4M5 15l4 4"/>',
  book:'<path d="M4 5c3-1.5 6-1.5 8 .5v15c-2-2-5-2-8-.5zM20 5c-3-1.5-6-1.5-8 .5v15c2-2 5-2 8-.5z"/>',
  bulb:'<path d="M9 17c0-2-3-4-3-8a6 6 0 0 1 12 0c0 4-3 6-3 8zM9.5 20h5M10.5 22.5h3"/>',
  clip:'<path d="M8 12V7a4 4 0 0 1 8 0v10a6 6 0 0 1-12 0V9"/>',
  glasses:'<circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14c1-1 3-1 4 0M3 13.5 2 9M21 13.5 22 9"/>',
  gift:'<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12M12 9C10 4 6 5 7.5 8c.5 1 2.5 1 4.5 1zM12 9c2-5 6-4 4.5-1-.5 1-2.5 1-4.5 1z"/>',
  envelope:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 7 8.5-7"/>',
  balloon:'<path d="M12 15c-4 0-6-3.5-6-7a6 6 0 0 1 12 0c0 3.5-2 7-6 7zM11 15h2l-1 1.5zM12 16.5c-1.2 2 1.2 3 0 5.5"/>',
  candles:'<path d="M7 21V10h4v11M13 21V10h4v11M4 21h16M9 7.5c-1.2-1 0-2.7 0-4 1.2 1 1.6 2.8 0 4zM15 7.5c-1.2-1 0-2.7 0-4 1.2 1 1.6 2.8 0 4z"/>',
  pomegranate:'<path d="M12 6.5c5 0 8 3.5 8 7.7s-3.5 7.5-8 7.5-8-3.3-8-7.5 3-7.7 8-7.7zM9.5 7 9 3.5l1.7 1.3L12 2.5l1.3 2.3L15 3.5 14.5 7"/>',
  olive:'<path d="M4 20C9 15 14 9 20 4"/><ellipse cx="8.5" cy="13" rx="3.2" ry="1.4" transform="rotate(-70 8.5 13)"/><ellipse cx="11" cy="17" rx="3.2" ry="1.4" transform="rotate(-10 11 17)"/><ellipse cx="13.5" cy="7.5" rx="3.2" ry="1.4" transform="rotate(-70 13.5 7.5)"/><ellipse cx="16.5" cy="11" rx="3.2" ry="1.4" transform="rotate(-10 16.5 11)"/>',
  menorah:'<path d="M12 4.5v15.5M8.5 20.5h7M5 5v3a7 7 0 0 0 14 0V5M7.5 5v3a4.5 4.5 0 0 0 9 0V5M10 5v3a2 2 0 0 0 4 0V5"/>'+[5,7.5,10,12,14,16.5,19].map(x=>`<circle cx="${x}" cy="2.8" r=".6"/>`).join(''),
  magen:`<polygon points="${pts([0,1,2].map(k=>{const a=-Math.PI/2+k*2*Math.PI/3;return [12+10*Math.cos(a),12.5+10*Math.sin(a)];}))}"/><polygon points="${pts([0,1,2].map(k=>{const a=Math.PI/2+k*2*Math.PI/3;return [12+10*Math.cos(a),11.5+10*Math.sin(a)];}))}"/>`,
  kiddush:'<path d="M7 3h10c0 5-2 8-5 8s-5-3-5-8zM12 11v7M8 21h8M9.5 18h5M7.3 6h9.4"/>',
  apple:'<path d="M12 7.5c-2-1.5-7-1.5-7 4.5 0 5 3.5 9 5 9 1 0 1.3-.5 2-.5s1 .5 2 .5c1.5 0 5-4 5-9 0-6-5-6-7-4.5zM12 7.5c0-2 1-3.5 3-4.5"/>',
  cherry:'<circle cx="7" cy="17" r="3.5"/><circle cx="16.5" cy="18" r="3.5"/><path d="M7 13.5C8 8 11 5 15 3M16.5 14.5C16.5 9.5 15.5 7 15 3M15 3c2 0 4 1 5.5 2.5"/>',
  lemon:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="6.3"/><path d="'+Array.from({length:6},(_,k)=>{const a=k*Math.PI/3;return `M12 12L${r(12+6.3*Math.cos(a))} ${r(12+6.3*Math.sin(a))}`;}).join('')+'"/>',
  strawberry:'<path d="M12 21.5c-4-2-7-6-7-10 0-2 2-3 7-3s7 1 7 3c0 4-3 8-7 10zM8 5.5l2 3 2-3.5 2 3.5 2-3"/><circle cx="9.5" cy="12.5" r=".6"/><circle cx="14.5" cy="12.5" r=".6"/><circle cx="12" cy="16" r=".6"/>',
  pear:'<path d="M12 4.5c1 0 1.5 2 1.5 4 0 2 4.5 4 4.5 8a6 6 0 0 1-12 0c0-4 4.5-6 4.5-8 0-2 .5-4 1.5-4zM12 4.5l1.2-2.5"/>',
  umbrella:'<path d="M3 12a9 9 0 0 1 18 0zM12 12v7a2 2 0 0 1-4 0M12 3V2"/>',
  snowflake:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M4 10.3l3.4-.9-.9-3.4M20 13.7l-3.4.9.9 3.4M4 13.7l3.4.9-.9 3.4M20 10.3l-3.4-.9.9-3.4"/>',
  bolt:'<path d="M13.5 2 5 14h6l-1 8 8.5-12h-6z"/>',
};
// Theme: icons, light gradient (four corners), dark gradient, ink for light and dark theme.
const DOODLES={
  space:{icons:['planet','star','rocket','moon','sparkle','comet'],light:['#d8d6fb','#c9e2fb','#f6d6ec','#e3dbfa'],dark:['#1d1b3f','#122641','#33163a','#1a1a33'],ink:['#2a2470','#c9c4ff']},
  coffee:{icons:['cup','croissant','donut','cookie','bean','heart'],light:['#f6e3cc','#f2d7c6','#efe6d3','#f7dcc8'],dark:['#2a1d14','#2d1a16','#241f16','#2c1c12'],ink:['#6b3d1c','#f0c9a3']},
  cats:{icons:['cat','paw','fish','yarn','heart','paw'],light:['#f9dbe4','#fbe7d4','#f4d9f0','#fde2dc'],dark:['#2e1724','#2d1f17','#2a1730','#30191a'],ink:['#8a2b55','#f5b8cf']},
  nature:{icons:['leaf','flower','mushroom','pine','sun','drop'],light:['#d6efd2','#edf2c8','#cfe9e0','#e6f1d1'],dark:['#132a17','#24291a','#10261f','#1a2817'],ink:['#2d5e22','#bde3a8']},
  travel:{icons:['plane','pin','suitcase','compass','camera','mountain'],light:['#cdeaf0','#d8e4fb','#d4f0e2','#f0e9d0'],dark:['#0f2a30','#14203d','#112b20','#29251a'],ink:['#1d5260','#a9dbe6']},
  music:{icons:['notes','note','headphones','vinyl','mic','sparkle'],light:['#e6d6fb','#f8d6e6','#d6dcfb','#f3dcf6'],dark:['#25173f','#331828','#17193d','#2c1633'],ink:['#4c2483','#d7bdfa']},
  sea:{icons:['fish','shell','anchor','starfish','boat','wave'],light:['#c9ecf2','#d3e6fb','#c8efe4','#e0f1f5'],dark:['#0c2730','#10203a','#0c2a24','#132630'],ink:['#0f5468','#9fdcea']},
  study:{icons:['pencil','book','bulb','clip','glasses','cup'],light:['#f6eec9','#d9e5f8','#f3e0cc','#e5ecd0'],dark:['#29250f','#141f33','#2b1f12','#1f2615'],ink:['#5a4a12','#f0dc9a']},
  love:{icons:['heart','envelope','gift','balloon','sparkle','flower'],light:['#fbd8df','#fbe3ee','#f6d3e6','#fde6dc'],dark:['#32151c','#311a27','#2c1427','#33201a'],ink:['#972c48','#f8b5c5']},
  holidays:{icons:['candles','pomegranate','olive','menorah','magen','kiddush'],light:['#d9e3f8','#f3e7c8','#dfe1f7','#e9edd5'],dark:['#141d36','#2a2412','#191b38','#1d2416'],ink:['#24418a','#e8d39a']},
  fruit:{icons:['apple','cherry','lemon','strawberry','pear','leaf'],light:['#f9e9c6','#dff2cf','#fbdcd4','#f3f2c7'],dark:['#2c2510','#182a14','#321815','#29290f'],ink:['#7a3b14','#f6cf98']},
  weather:{icons:['sun','cloud','umbrella','snowflake','bolt','drop'],light:['#cfe3fb','#e7f0fb','#d6ecf6','#f4eccd'],dark:['#11203a','#1a2333','#10263a','#29250f'],ink:['#1d4677','#b5d3fb']},
};
DOODLES.doodles={icons:Object.keys(ICONS),light:['#d4ecd1','#f3ecc5','#cfe6ee','#e6dcf5'],dark:['#132a1c','#29260f','#10243a','#211a33'],ink:['#244b2e','#cfe8c8']};
const DOODLE_TILE=320,DOODLE_ALPHA={light:.16,dark:.11,swatch:.42};

// A small seeded random generator: the same theme always gives the same picture.
const random=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const hash=text=>[...text].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
function doodleTile(key){
  const theme=DOODLES[key],rand=random(hash(key)),n=7,cell=DOODLE_TILE/n,used=[...new Set(theme.icons)];
  let body='',last='';
  for(let row=0;row<n;row++)for(let col=0;col<n;col++){
    let name;do name=theme.icons[Math.floor(rand()*theme.icons.length)];while(name===last&&theme.icons.length>1);last=name;
    const x=(col+.5)*cell+(rand()-.5)*12+(row%2?cell/4:-cell/4),y=(row+.5)*cell+(rand()-.5)*10,angle=Math.round((rand()-.5)*60),scale=r(1+rand()*.25);
    // Icons near an edge are drawn again on the other side, so the tile repeats without cut-offs.
    for(const dx of [0,-DOODLE_TILE,DOODLE_TILE])for(const dy of [0,-DOODLE_TILE,DOODLE_TILE]){
      const px=x+dx,py=y+dy;if(px<-26||px>DOODLE_TILE+26||py<-26||py>DOODLE_TILE+26)continue;
      body+=`<use href="#${name}" transform="translate(${r(px)} ${r(py)}) rotate(${angle}) scale(${scale}) translate(-12 -12)"/>`;
    }
  }
  const defs=used.map(name=>`<g id="${name}">${ICONS[name]}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DOODLE_TILE}" height="${DOODLE_TILE}" viewBox="0 0 ${DOODLE_TILE} ${DOODLE_TILE}"><defs>${defs}</defs><g fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
}
const gradient=([a,b,c,d])=>`radial-gradient(60% 70% at 0% 0%,${a} 0,${a}00 100%),radial-gradient(60% 70% at 100% 0%,${b} 0,${b}00 100%),radial-gradient(60% 70% at 100% 100%,${c} 0,${c}00 100%),radial-gradient(60% 70% at 0% 100%,${d} 0,${d}00 100%),linear-gradient(135deg,${a},${c})`;
const alpha=(hex,a)=>hex+Math.round(a*255).toString(16).padStart(2,'0');

const doodleKeys=BOARD_DOODLES.map(([key])=>key);
const any=suffix=>doodleKeys.map(key=>`html[data-theme][data-bg=${key}]${suffix}`).join(',');
css+='/* Doodles: the gradient sits on <html>, the drawing is a fixed layer under the board, coloured through a mask. */\n'+
  `${any(':not([data-bg=wallpaper]) body')}{background:transparent;}\n`+
  `${any(' body::before')}{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:var(--doodle-ink);-webkit-mask:var(--doodle) 0 0/${DOODLE_TILE}px ${DOODLE_TILE}px repeat;mask:var(--doodle) 0 0/${DOODLE_TILE}px ${DOODLE_TILE}px repeat;}\n`+
  `#bg-doodles .swatch{position:relative;overflow:hidden;width:36px;height:36px;border-radius:12px;background:var(--doodle-bg);}\n`+
  `#bg-doodles .swatch::before{content:"";position:absolute;inset:0;background:var(--doodle-swatch-ink);-webkit-mask:var(--doodle) -6px -4px/120px 120px repeat;mask:var(--doodle) -6px -4px/120px 120px repeat;}\n`+
  `#bg-doodles .swatch svg{position:relative;padding:3px;border-radius:50%;background:var(--surface-0);width:21px;height:21px;}\n`+
  `@media(pointer:coarse){#bg-doodles .swatch{width:40px;height:40px;}}\n`;
for(const [key,label] of BOARD_DOODLES){
  const theme=DOODLES[key];
  css+=`/* ${label} */\n`+
    `html[data-bg=${key}],#bg-doodles .swatch[data-bg=${key}]{--doodle:${uri(doodleTile(key))};--doodle-bg:${gradient(theme.light)};--doodle-ink:${alpha(theme.ink[0],DOODLE_ALPHA.light)};--doodle-swatch-ink:${alpha(theme.ink[0],DOODLE_ALPHA.swatch)};}\n`+
    `html[data-bg=${key}]{--bg:${BACKGROUND_THEME[key]};}\n`+
    `html[data-theme=dark][data-bg=${key}],html[data-theme=dark] #bg-doodles .swatch[data-bg=${key}]{--doodle-bg:${gradient(theme.dark)};--doodle-ink:${alpha(theme.ink[1],DOODLE_ALPHA.dark)};--doodle-swatch-ink:${alpha(theme.ink[1],DOODLE_ALPHA.swatch)};}\n`+
    `html[data-theme=dark][data-bg=${key}]{--bg:${BACKGROUND_THEME_DARK[key]};}\n`+
    `html[data-theme][data-bg=${key}]{background:var(--doodle-bg) fixed;}\n`;
}
css+='/* ornaments:end */';

const file=new URL('./dist/style.css',import.meta.url);
const style=await readFile(file,'utf8');
const block=/\/\* ornaments:start[\s\S]*?\/\* ornaments:end \*\//;
await writeFile(file,block.test(style)?style.replace(block,()=>css):style.trimEnd()+'\n\n'+css+'\n');
console.log(`Wrote ${BOARD_ORNAMENTS.length} ornaments and ${BOARD_DOODLES.length} doodles (${Buffer.byteLength(css)} bytes) into dist/style.css.`);
