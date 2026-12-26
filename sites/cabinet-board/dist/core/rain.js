// Live background "Дождь на стекле": rain drops on a window, with blurred city lights behind it.
// Three layers, all under the board:
// - the view: blurred bokeh lights, painted once per size/theme on a small canvas (CSS stretches it);
// - fine droplets: kept on two offscreen canvases (a mask and their shading), added a little every
//   frame, wiped where a big drop runs down and slowly drying out;
// - big drops: objects that grow, merge, slide down, leave a trail and show the lights through
//   themselves upside down, as a real drop does (a lens flips the picture).
// Cheap by design: canvas 2D only, at most 60 frames a second, nothing runs while the tab is hidden,
// and with "reduce motion" the glass is drawn once and stays still.

const MIN_FRAME=1000/62,DRY_EVERY=.45;
export const RAIN={
  drops:55,      // big drops per million px² (at most MAX_DROPS)
  spawn:2.2,     // new big drops per second per million px²
  mist:700,      // fine droplets per second per million px²
  r:[8,22],    // radius of a new drop, px
  maxR:38,       // a drop never grows past this
  move:15        // drops bigger than this start to slide
};
const MAX_DROPS=110;
const between=(low,high,rand)=>low+(high-low)*rand();

/** A new drop somewhere on the glass. */
export function makeDrop(width,height,rand=Math.random,y=rand()*height){
  const r=between(RAIN.r[0],RAIN.r[1],rand)*(.55+.45*rand());
  return {x:rand()*width,y,r,vy:0,vx:0,moving:false,trail:0,sticky:rand()*2};
}
/** A glass with some drops already on it, so it does not start dry. */
export function makeDrops(width,height,rand=Math.random){
  const count=Math.min(MAX_DROPS,Math.round(RAIN.drops*width*height/1e6*.7));
  return Array.from({length:Math.max(6,count)},()=>makeDrop(width,height,rand));
}
/**
 * One step of the rain: new drops land, big ones slide and merge, the ones off the glass go.
 * on.trail(x,y,r) leaves a fine droplet behind a sliding drop; on.wipe(x,y,r) clears the mist it ran through.
 */
export function stepDrops(drops,dt,width,height,rand=Math.random,on={}){
  const area=width*height/1e6,limit=Math.min(MAX_DROPS,Math.max(8,Math.round(RAIN.drops*area)));
  // New drops land while the glass has room.
  // New drops keep landing; when the glass is full, the smallest still drops give way to them.
  let landing=RAIN.spawn*area*dt;
  while(landing>0){if(rand()<landing)drops.push(makeDrop(width,height,rand));landing-=1;}
  if(drops.length>limit){
    const still=drops.filter(drop=>!drop.moving).sort((a,b)=>a.r-b.r);
    for(let i=0;i<still.length&&i<drops.length-limit;i++)still[i].dead=true;
  }
  for(const drop of drops){
    if(drop.dead)continue;
    if(!drop.moving){
      // A heavy drop breaks loose sooner or later; a small one dries out slowly.
      if(drop.r>RAIN.move&&rand()<dt*(drop.r-RAIN.move)*.35){drop.moving=true;drop.vy=12;}
      else if(drop.r<RAIN.move*.5){drop.r-=dt*.15;if(drop.r<1.5)drop.dead=true;}
      continue;
    }
    // Sliding: heavier drops run faster; the glass catches them now and then, so they stutter.
    const top=drop.r*22;
    drop.vy=Math.max(6,Math.min(top,drop.vy+(drop.r-RAIN.move*.5)*40*dt));
    if(rand()<dt*drop.sticky){drop.vy*=.15;drop.vx=(rand()-.5)*drop.r*1.6;}
    drop.vx*=Math.max(0,1-dt*3);
    const before=drop.y;drop.y+=drop.vy*dt;drop.x+=drop.vx*dt;
    on.wipe?.(drop.x,drop.y,drop.r);
    // It loses water on the way: a trail of fine droplets, and now and then a small drop that stays.
    drop.trail+=drop.y-before;
    const gap=drop.r*(.5+rand()*.9);
    if(drop.trail>gap){drop.trail=0;
      const r=drop.r*between(.12,.28,rand);on.trail?.(drop.x+(rand()-.5)*drop.r*.5,drop.y-drop.r*.9,r);
      drop.r=Math.sqrt(Math.max(1,drop.r*drop.r-r*r*.35));
      if(rand()<.1){const r2=drop.r*between(.22,.38,rand);drops.push({x:drop.x+(rand()-.5)*drop.r*.4,y:drop.y-drop.r*1.3,r:r2,vy:0,vx:0,moving:false,trail:0,sticky:rand()*2});drop.r=Math.sqrt(Math.max(1,drop.r*drop.r-r2*r2*.6));}
    }
    if(drop.r<RAIN.move*.5){drop.moving=false;drop.vy=0;} // Too small to run: it stops.
    if(drop.y-drop.r>height+4)drop.dead=true;
  }
  // A drop takes in every smaller one it touches.
  const live=drops.filter(drop=>!drop.dead).sort((a,b)=>b.r-a.r);
  for(let i=0;i<live.length;i++){const big=live[i];if(big.dead)continue;
    for(let j=i+1;j<live.length;j++){const small=live[j];if(small.dead)continue;
      const dx=big.x-small.x,dy=big.y-small.y,reach=(big.r+small.r)*.72;
      if(dx*dx+dy*dy<reach*reach){
        big.r=Math.min(RAIN.maxR,Math.sqrt(big.r*big.r+small.r*small.r*.85));small.dead=true;
        if(big.moving)big.vy+=small.r*3;
      }
    }
  }
  let kept=0;for(const drop of drops)if(!drop.dead)drops[kept++]=drop;drops.length=kept;
  return drops;
}

// ── The view behind the glass ──
// Lights are spread by a seeded generator, so the same window looks the same on every resize.
function seeded(seed){return()=>(seed=seed*16807%2147483647)/2147483647;}
const NIGHT={sky:['#070b1a','#141532','#2a1a3a','#1a1426'],glow:'#ff9d5c',
  colors:['#ffb35c','#ffcf7a','#ff7a45','#ff4d5e','#f5f0e0','#7ec8ff','#59e0c5','#d58cff'],count:70,alpha:[.35,.85],mode:'lighter'};
const DAY={sky:['#8ea4bc','#b4c3d1','#98ad96','#62806a'],glow:'#fff6e0',
  colors:['#ffffff','#eef4f8','#d9e6c8','#7fa37a','#5f8a6a','#f3e3b5','#c8d6e6','#e9a7a0'],count:60,alpha:[.3,.7],mode:'source-over'};
export function sceneLights(dark){
  const look=dark?NIGHT:DAY,rand=seeded(dark?7919:104729);
  return Array.from({length:look.count},()=>{
    // At night most lights are low, like a street; by day the brightness is up in the sky.
    const low=dark?.12+.88*Math.sqrt(rand()):rand();
    return {x:rand(),y:dark?low:low*.95,r:.015+rand()**2*.075,color:look.colors[Math.floor(rand()*look.colors.length)],a:between(look.alpha[0],look.alpha[1],rand)};
  });
}
function paintScene(canvas,dark,soft){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,look=dark?NIGHT:DAY,unit=Math.max(w,h);
  const sky=ctx.createLinearGradient(0,0,0,h);look.sky.forEach((color,i)=>sky.addColorStop(i/(look.sky.length-1),color));
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.5,h*1.05,0,w*.5,h*1.05,h*.9);glow.addColorStop(0,look.glow+(dark?'40':'90'));glow.addColorStop(1,look.glow+'00');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation=look.mode;
  for(const light of sceneLights(dark)){
    const x=light.x*w,y=light.y*h,r=light.r*unit*(soft?1.3:1),g=ctx.createRadialGradient(x,y,0,x,y,r);
    // Out of focus, a light is a disc with a soft edge; through a drop it is a crisp little disc.
    g.addColorStop(0,light.color);g.addColorStop(soft?.35:.78,light.color);g.addColorStop(1,light.color+'00');
    ctx.globalAlpha=light.a*(soft?.85:1);ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
}

// The look of a drop: a dark rim, a bright lower edge where it gathers light, a glint on top.
function dropShade(size=128){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),h=size/2;
  let g=ctx.createRadialGradient(h,h*.92,0,h,h,h);
  g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.62,'rgba(0,0,0,0)');g.addColorStop(.9,'rgba(0,0,0,.28)');g.addColorStop(1,'rgba(0,0,0,.5)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(h,h,h,0,Math.PI*2);ctx.fill();
  g=ctx.createRadialGradient(h,h*.55,h*.55,h,h*.8,h*1.05);
  g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.85,'rgba(255,255,255,.22)');g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.save();ctx.beginPath();ctx.arc(h,h,h*.97,0,Math.PI*2);ctx.clip();ctx.fillStyle=g;ctx.fillRect(0,h,size,h);ctx.restore();
  g=ctx.createRadialGradient(h*.72,h*.6,0,h*.72,h*.6,h*.26);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(h*.72,h*.6,h*.26,h*.18,-.5,0,Math.PI*2);ctx.fill();
  return canvas;
}
function dropMask(size=32){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),h=size/2,g=ctx.createRadialGradient(h,h,0,h,h,h);
  g.addColorStop(0,'#000');g.addColorStop(.8,'#000');g.addColorStop(1,'#0000');
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);return canvas;
}

export function createRain({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  let view=null,glass=null,ctx=null,sharp=null,mask=null,shade=null,shadeSprite=null,maskSprite=null;
  let drops=[],width=0,height=0,ratio=1,frame=0,last=0,dry=0,dark=null;
  const off=()=>{const canvas=document.createElement('canvas');return canvas;};
  const isDark=()=>document.documentElement.dataset.theme==='dark';

  function paintView(){
    dark=isDark();
    // The view on screen is very blurred: a small canvas, blurred, stretched by CSS to the window.
    const scale=.25;view.width=Math.max(8,Math.round(width*scale));view.height=Math.max(8,Math.round(height*scale));
    const tmp=off();tmp.width=view.width;tmp.height=view.height;paintScene(tmp,dark,true);
    const vctx=view.getContext('2d');vctx.drawImage(tmp,0,0);
    if('filter' in vctx){vctx.filter='blur(6px)';vctx.drawImage(tmp,0,0);vctx.filter='none';}
    // Through the water the lights are sharp: a sharper copy for the drops to show.
    sharp.width=Math.max(8,Math.round(width*.5));sharp.height=Math.max(8,Math.round(height*.5));paintScene(sharp,dark,false);
  }
  function addMist(count){
    const mctx=mask.getContext('2d'),sctx=shade.getContext('2d');
    for(let i=0;i<count;i++){const x=Math.random()*width,y=Math.random()*height,r=.8+Math.random()**3*2.6,d=r*2;
      mctx.drawImage(maskSprite,x-r,y-r,d,d);sctx.drawImage(shadeSprite,x-r,y-r,d,d);}
  }
  function trail(x,y,r){const d=r*2;mask.getContext('2d').drawImage(maskSprite,x-r,y-r,d,d);shade.getContext('2d').drawImage(shadeSprite,x-r,y-r,d,d);}
  function wipe(x,y,r){
    for(const canvas of [mask,shade]){const c=canvas.getContext('2d');c.globalCompositeOperation='destination-out';
      c.beginPath();c.ellipse(x,y-r*.3,r*.95,r*1.25,0,0,Math.PI*2);c.fill();c.globalCompositeOperation='source-over';}
  }
  function dryOut(){
    for(const canvas of [mask,shade]){const c=canvas.getContext('2d');c.globalCompositeOperation='destination-out';
      c.globalAlpha=.06;c.fillRect(0,0,width,height);c.globalAlpha=1;c.globalCompositeOperation='source-over';}
  }
  function resize(){
    if(!glass)return;
    const nextW=innerWidth,nextH=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.5:2);
    const fresh=!drops.length||Math.abs(nextW*nextH-width*height)>width*height*.25;
    width=nextW;height=nextH;
    for(const canvas of [glass,mask,shade]){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);canvas.getContext('2d').setTransform(ratio,0,0,ratio,0,0);}
    ctx=glass.getContext('2d');
    paintView();
    if(fresh)drops=makeDrops(width,height);
    else drops=drops.filter(drop=>drop.x<width+20&&drop.y<height+20);
    addMist(Math.round(RAIN.mist*width*height/1e6*2.5));
    draw();
  }
  function draw(){
    if(!ctx)return;
    ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,width,height);
    // Fine droplets: clear spots in the blur, each with its own little rim.
    ctx.drawImage(mask,0,0,width,height);
    ctx.globalCompositeOperation='source-in';ctx.drawImage(sharp,0,0,width,height);
    ctx.globalCompositeOperation='source-over';ctx.drawImage(shade,0,0,width,height);
    const kx=sharp.width/width,ky=sharp.height/height;
    for(const drop of drops){
      const {x,y,r}=drop,stretch=drop.moving?1+Math.min(.35,drop.vy/900):1,ry=r*stretch;
      // A faint shadow under the drop makes it sit on the glass.
      ctx.globalAlpha=dark?.35:.18;ctx.fillStyle='#000';ctx.beginPath();ctx.ellipse(x,y+r*.18,r*.98,ry*.98,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
      // Through the drop: a wide piece of the view, upside down and sharp.
      ctx.save();ctx.beginPath();ctx.ellipse(x,y,r,ry,0,0,Math.PI*2);ctx.clip();
      const span=r*6;ctx.translate(x,y);ctx.scale(-1,-1);
      ctx.drawImage(sharp,(x-span/2)*kx,(y-span/2)*ky,span*kx,span*ky,-r,-ry,r*2,ry*2);
      ctx.restore();
      ctx.drawImage(shadeSprite,x-r,y-ry,r*2,ry*2);
    }
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<MIN_FRAME)return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;
    addMist(Math.round(RAIN.mist*width*height/1e6*dt+Math.random()*.5));
    dry+=dt;if(dry>DRY_EVERY){dry=0;dryOut();}
    stepDrops(drops,dt,width,height,Math.random,{trail,wipe});draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!glass||document.hidden)return;
    if(motion.matches){draw();return;} // Still rain on the glass, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onTheme(){if(glass&&dark!==isDark()){paintView();draw();}}
  const onReduce=()=>{play();};
  function start(){
    if(glass)return;
    view=off();view.className='rain-layer rain-view';view.setAttribute('aria-hidden','true');
    glass=off();glass.className='rain-layer';glass.setAttribute('aria-hidden','true');
    sharp=off();mask=off();shade=off();shadeSprite=dropShade();maskSprite=dropMask();
    root.prepend(glass);root.prepend(view);drops=[];width=height=0;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!glass)return;
    cancelAnimationFrame(frame);frame=0;view.remove();glass.remove();
    view=glass=ctx=sharp=mask=shade=null;drops=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;}
  };
}
