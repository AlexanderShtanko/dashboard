// Live background "Камин": a wood fire in a brick hearth. Tongues of flame rise from the logs and lean
// with the draught, sparks fly up and burn out, the embers breathe and the warm light on the bricks
// flickers with the fire.
// Light theme: a sandstone hearth in a bright room. Dark theme: sooty bricks lit only by the fire.
// Cheap by design: the bricks, the logs and the pool of light are cached pictures; the flame is one
// small picture (160 × 136 points of heat, coloured and stretched over the hearth, which is what softens
// it into fire), at 30 frames a second; nothing runs while the tab is hidden, and with "reduce motion"
// the fire is drawn once and stays still.

// Colour of the fire by heat, 0…1: nothing, dark red, orange, yellow, almost white. [heat, r, g, b, opacity]
export const FLAME_RAMP=[[0,90,10,0,0],[.1,130,22,4,0],[.28,205,52,10,.6],[.48,246,122,22,.88],[.68,255,190,62,.96],[.86,255,234,150,1],[1,255,249,222,1]];
const TAU=Math.PI*2,FRAME=1000/31,GW=160,GH=136,MAX_SPARKS=40;
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));

// Smooth value noise, 0…1, the same every run.
const PERM=(()=>{let seed=41;const table=Array.from({length:256},(_,i)=>i);
  for(let i=255;i>0;i--){seed=seed*16807%2147483647;const j=seed%(i+1);[table[i],table[j]]=[table[j],table[i]];}
  return new Uint8Array([...table,...table]);})();
function noise(x,y){
  const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,X=xi&255,Y=yi&255;
  const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
  const a=PERM[PERM[X]+Y],b=PERM[PERM[X+1]+Y],c=PERM[PERM[X]+Y+1],d=PERM[PERM[X+1]+Y+1];
  return (a+(b-a)*sx+(c+(d-c)*sx-(a+(b-a)*sx))*sy)/255;
}

/** Where the fire sits on a screen of the given size: centre, base line, width and how high the flames reach. */
export function hearth(width,height){
  const w=clamp(width*.44,240,820);
  return {cx:width/2,base:height*.87,w,reach:Math.min(height*.52,w*.8)};
}
/** How hot the fire is at a point and a moment, 0…1. u: -1…1 across the fire, v: 0 at the logs … 1 at the tip of the
    tallest flame. A wide bright body at the bottom narrows upward; rising noise tears it into tongues that lick,
    lean with the draught and break off. Continuous in time, so the fire flows instead of flickering. */
export function flameHeat(u,v,time){
  if(v<0||v>1)return 0;
  const x=u+(noise(v*2.4-time*1.9,time*.4+7)-.5)*.5*v+.1*Math.sin(time*.6)*v;
  const wide=.5*(1-v)**.5+.03,side=Math.abs(x)/wide;
  if(side>=1)return 0;
  const body=1-side*side,tongues=.5+.5*noise(x*3.6+11,time*.8);
  const rising=.5*noise(x*4.6,v*2.9-time*2.4)+.5*noise(x*9.2+5,v*5.4-time*3.8);
  return clamp((body*tongues*(1.3-v*.95)+(rising-.5)*(.75+1.2*v)*Math.min(1,body*2.5)*Math.min(1,(1-v)*5)-v*.2)*Math.min(1,v/.05+.35));
}
/** The colour of a heat, as [r, g, b, opacity 0…1]. */
export function flameColor(heat){
  const h=clamp(heat);let i=1;while(i<FLAME_RAMP.length-1&&FLAME_RAMP[i][0]<h)i++;
  const low=FLAME_RAMP[i-1],high=FLAME_RAMP[i],k=(h-low[0])/(high[0]-low[0]);
  return [1,2,3,4].map(n=>low[n]+(high[n]-low[n])*k);
}
/** A spark: thrown up from the logs, drifts and wobbles, lives one to three seconds. */
export function makeSpark(fire,rand=Math.random){
  return {x:fire.cx+(rand()-.5)*fire.w*.6,y:fire.base-fire.w*.1,vx:(rand()-.5)*fire.w*.25,vy:-fire.reach*(.5+.7*rand()),
    life:1+rand()*2,age:0,wobble:rand()*TAU,size:1+rand()*1.6};
}
export function stepSpark(spark,dt){
  spark.age+=dt;spark.x+=(spark.vx+Math.sin(spark.age*5+spark.wobble)*26)*dt;spark.y+=spark.vy*dt;spark.vy*=1-.5*dt;
  return spark.age<spark.life;
}
/** How bright the fire's light on the walls is at a moment, about .8…1: a soft, uneven breathing, not a strobe. */
export function flicker(time){
  return .9+.05*Math.sin(time*3.1)+.03*Math.sin(time*6.7+1.3)+.02*Math.sin(time*11.3+.7);
}

function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}
const LOOKS={
  light:{wall:['#c9a98c','#a9805f'],brick:['#b98f6f','#c49c7c','#ad8263','#bd9474'],mortar:'#e2cfb8',floor:['#8a6a52','#5e4636'],
    shade:'rgba(60,30,14,.5)',glow:'rgba(255,170,70,.5)',glowFar:'rgba(255,150,60,0)',log:['#5a3a26','#3a2416'],soot:'rgba(40,22,14,.55)',flame:.95},
  dark:{wall:['#241410','#120907'],brick:['#3a2019','#42251c','#331b15','#3d2119'],mortar:'#140a08',floor:['#1c0f0b','#0a0504'],
    shade:'rgba(0,0,0,.72)',glow:'rgba(255,140,50,.62)',glowFar:'rgba(255,110,40,0)',log:['#2e1a10','#140a06'],soot:'rgba(0,0,0,.6)',flame:1}
};

function blob(rgb){
  const size=48,half=24,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(half,half,0,half,half,half);
  g.addColorStop(0,`rgba(${rgb},.9)`);g.addColorStop(.45,`rgba(${rgb},.4)`);g.addColorStop(1,`rgba(${rgb},0)`);
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);return canvas;
}

export function createFireplace({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,scene=null,glow=null,front=null,low=null,lowCtx=null,pixels=null,ramp=null,blobs=[],sparks=[],embers=[];
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,dark=false,look=LOOKS.light,fire=hearth(1,1),nextSpark=0;

  function log(s,x,y,len,thick,angle,rand){
    s.save();s.translate(x,y);s.rotate(angle);
    const g=s.createLinearGradient(0,-thick/2,0,thick/2);g.addColorStop(0,look.log[0]);g.addColorStop(1,look.log[1]);
    s.fillStyle=g;s.beginPath();s.roundRect(-len/2,-thick/2,len,thick,thick*.45);s.fill();
    s.strokeStyle='rgba(0,0,0,.35)';s.lineWidth=1;
    for(let i=0;i<7;i++){const bx=-len/2+len*(.08+.84*rand()),l=len*(.06+.1*rand());s.beginPath();s.moveTo(bx,-thick*.3+thick*.6*rand());s.lineTo(bx+l,-thick*.3+thick*.6*rand());s.stroke();}
    // The cut end: lighter rings.
    s.fillStyle=dark?'#4a2c1a':'#8a6444';s.beginPath();s.ellipse(len/2-thick*.12,0,thick*.2,thick*.44,0,0,TAU);s.fill();
    s.strokeStyle='rgba(0,0,0,.3)';s.beginPath();s.ellipse(len/2-thick*.12,0,thick*.1,thick*.24,0,0,TAU);s.stroke();
    s.restore();
  }
  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;fire=hearth(width,height);
    blobs=['255,214,110','250,120,30','255,176,60'].map(blob);
    const make=()=>{const c=document.createElement('canvas');c.width=Math.round(width*ratio);c.height=Math.round(height*ratio);const s=c.getContext('2d');s.setTransform(ratio,0,0,ratio,0,0);return [c,s];};
    let s;[scene,s]=make();
    const rand=seeded(13),floorY=fire.base+fire.w*.03;
    // The back wall: rows of bricks, every other row shifted by half a brick.
    const wall=s.createLinearGradient(0,0,0,floorY);wall.addColorStop(0,look.wall[0]);wall.addColorStop(1,look.wall[1]);
    s.fillStyle=look.mortar;s.fillRect(0,0,width,height);
    const bh=clamp(height/13,44,74),bw=bh*2.3,gap=Math.max(3,bh*.07);
    for(let row=0,y=floorY-bh;y>-bh;row++,y-=bh)for(let x=-(row%2)*bw/2-bw*.2;x<width;x+=bw){
      s.fillStyle=look.brick[Math.floor(rand()*look.brick.length)];s.beginPath();s.roundRect(x+gap/2,y+gap/2,bw-gap,bh-gap,3);s.fill();
      s.fillStyle=`rgba(0,0,0,${.03+rand()*.07})`;s.fillRect(x+gap/2,y+gap/2+(bh-gap)*.55,bw-gap,(bh-gap)*.45);}
    s.globalAlpha=.25;s.fillStyle=wall;s.fillRect(0,0,width,floorY);s.globalAlpha=1;
    // Soot above the fire, and darkness gathering in the corners.
    const soot=s.createRadialGradient(fire.cx,fire.base-fire.reach*.9,0,fire.cx,fire.base-fire.reach*.9,fire.w*.8);
    soot.addColorStop(0,look.soot);soot.addColorStop(1,'rgba(0,0,0,0)');s.fillStyle=soot;s.fillRect(0,0,width,floorY);
    const far=Math.hypot(width/2,height),corner=s.createRadialGradient(fire.cx,fire.base,fire.w*.5,fire.cx,fire.base,far);
    corner.addColorStop(0,'rgba(0,0,0,0)');corner.addColorStop(1,look.shade);s.fillStyle=corner;s.fillRect(0,0,width,height);
    // The hearth floor: stone slabs.
    const floor=s.createLinearGradient(0,floorY,0,height);floor.addColorStop(0,look.floor[0]);floor.addColorStop(1,look.floor[1]);
    s.fillStyle=floor;s.fillRect(0,floorY,width,height-floorY);
    s.strokeStyle='rgba(0,0,0,.3)';s.lineWidth=2;s.beginPath();s.moveTo(0,floorY);s.lineTo(width,floorY);
    for(let x=fire.cx%260-260;x<width;x+=260){s.moveTo(x,floorY);s.lineTo(fire.cx+(x-fire.cx)*1.5,height);}s.stroke();
    // Ash under the grate.
    const ash=s.createRadialGradient(fire.cx,fire.base+fire.w*.03,0,fire.cx,fire.base+fire.w*.03,fire.w*.62);
    ash.addColorStop(0,'rgba(20,12,10,.75)');ash.addColorStop(1,'rgba(20,12,10,0)');s.fillStyle=ash;
    s.save();s.translate(0,fire.base+fire.w*.03);s.scale(1,.16);s.translate(0,-(fire.base+fire.w*.03));s.fillRect(0,-height*3,width,height*8);s.restore();
    // The pool of warm light the fire throws on the wall and floor; drawn brighter and dimmer as it flickers.
    let g;[glow,g]=make();
    const light=g.createRadialGradient(fire.cx,fire.base-fire.reach*.3,fire.w*.1,fire.cx,fire.base-fire.reach*.3,Math.max(fire.w*1.5,far*.75));
    light.addColorStop(0,look.glow);light.addColorStop(.35,look.glow.replace(/[\d.]+\)$/,'.2)'));light.addColorStop(1,look.glowFar);
    g.fillStyle=light;g.fillRect(0,0,width,height);
    // Logs and the iron grate, drawn over the back flames.
    let f;[front,f]=make();
    const T=fire.w*.085,L=fire.w*.78,y0=fire.base;
    // Two logs lie behind the fire (in the scene), two in front of it, so the flames come up between them.
    log(s,fire.cx-fire.w*.02,y0-T*1.5,L*.74,T*.9,.14,rand);log(s,fire.cx+fire.w*.05,y0-T*1.75,L*.6,T*.8,-.2,rand);
    log(f,fire.cx-fire.w*.06,y0-T*.5,L,T,-.03,rand);log(f,fire.cx+fire.w*.12,y0-T*.62,L*.78,T*.9,.06,rand);
    f.strokeStyle=dark?'#070505':'#1c1614';f.lineWidth=Math.max(3,fire.w*.012);f.lineCap='round';
    f.beginPath();f.moveTo(fire.cx-fire.w*.5,y0+2);f.lineTo(fire.cx+fire.w*.5,y0+2);
    for(const k of [-.46,-.23,0,.23,.46]){f.moveTo(fire.cx+fire.w*k,y0+2);f.lineTo(fire.cx+fire.w*k,y0-T*.9);}
    for(const k of [-.44,.44]){f.moveTo(fire.cx+fire.w*k,y0+2);f.lineTo(fire.cx+fire.w*k*1.04,y0+fire.w*.04);}
    f.stroke();
    // Glowing cracks in the logs.
    embers=Array.from({length:13},()=>({x:fire.cx+(rand()-.5)*L*.8,y:y0-T*(.15+.9*rand()),r:T*(.25+.5*rand()),phase:rand()*TAU,f:.4+rand()*.9}));
    low=document.createElement('canvas');low.width=GW;low.height=GH;lowCtx=low.getContext('2d');pixels=lowCtx.createImageData(GW,GH);
    ramp=new Uint8ClampedArray(1024);for(let i=0;i<256;i++){const [r,g,b,a]=flameColor(i/255);ramp.set([r,g,b,a*255*look.flame],i*4);}
  }
  function resize(){
    if(!canvas)return;
    width=innerWidth;height=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.25:1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    sparks=[];paintScene();draw();
  }
  function advance(dt){
    time+=dt;sparks=sparks.filter(spark=>stepSpark(spark,dt));
    if(time>=nextSpark){nextSpark=time+.08+Math.random()*.5;if(sparks.length<MAX_SPARKS)sparks.push(makeSpark(fire));}
  }
  // The flame: heat at every point of a small grid, coloured and stretched over the hearth.
  function drawFlames(){
    const data=pixels.data;
    for(let j=0,at=0;j<GH;j++){const v=1-j/(GH-1);
      for(let i=0;i<GW;i++,at+=4){const c=Math.round(flameHeat((i/(GW-1)*2-1)*.8,v,time)*255)*4;
        data[at]=ramp[c];data[at+1]=ramp[c+1];data[at+2]=ramp[c+2];data[at+3]=ramp[c+3];}}
    lowCtx.putImageData(pixels,0,0);
    const half=fire.w*.62,tall=fire.reach*1.12,foot=fire.base-fire.w*.06;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(low,fire.cx-half,foot-tall,half*2,tall);
  }
  function draw(){
    if(!ctx||!scene)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scene,0,0);
    const lit=motion.matches?.9:flicker(time);
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=lit;ctx.drawImage(glow,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    ctx.setTransform(ratio,0,0,ratio,0,0);
    drawFlames();
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(front,0,0);ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.globalCompositeOperation='lighter';
    // Embers breathe slowly, each at its own pace.
    for(const ember of embers){const r=ember.r;ctx.globalAlpha=.42+.2*Math.sin(time*ember.f+ember.phase);ctx.drawImage(blobs[1],ember.x-r,ember.y-r*.6,r*2,r*1.2);ctx.drawImage(blobs[2],ember.x-r*.5,ember.y-r*.3,r,r*.6);}
    for(const spark of sparks){const k=spark.age/spark.life,r=spark.size*(3-1.5*k);ctx.globalAlpha=(1-k)**.6;const dot=blobs[k<.5?0:1];ctx.drawImage(dot,spark.x-r,spark.y-r,r*2,r*2);ctx.drawImage(dot,spark.x-r*.5,spark.y-r*.5,r,r);ctx.drawImage(dot,spark.x-r*.5,spark.y-r*.5,r,r);}
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<FRAME)return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;advance(dt);draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){draw();return;} // A still fire, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onTheme(){if(canvas&&dark!==isDark()){paintScene();draw();}}
  const onReduce=()=>{play();};
  function start(){
    if(canvas)return;
    canvas=document.createElement('canvas');canvas.className='fireplace-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');root.prepend(canvas);time=Math.random()*50;nextSpark=0;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=scene=glow=front=low=lowCtx=pixels=ramp=null;sparks=[];embers=[];blobs=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;}
  };
}
