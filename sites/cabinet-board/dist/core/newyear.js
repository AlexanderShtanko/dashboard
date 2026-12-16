// Live background "Новогодняя комната": a room dressed for the New Year. A fir tree stands in the middle
// with baubles and a string of lights that twinkle, a golden star on top glows and slowly turns its rays,
// gifts lie underneath, a garland of bulbs runs along the ceiling in a chasing wave, a wreath hangs on
// the wall and snow falls outside the window.
// Light theme: a bright winter afternoon. Dark theme: evening, the room lit by the tree and the garlands.
// Cheap by design: the room, the tree, the gifts and the window are one cached picture; a frame is that
// picture plus about a hundred and fifty small glows (bulbs, snowflakes, the star), at 30 frames a second;
// nothing runs while the tab is hidden, and with "reduce motion" the room is drawn once and stays still.

export const BULB_COLORS=['255,92,80','255,204,84','96,224,128','96,172,255','255,128,224'];
const TAU=Math.PI*2,FRAME=1000/31;
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));
function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}

/** Where things stand in a room of the given size: the tree (centre, top, foot, half-width) and the window. */
export function room(width,height){
  const foot=height*.9,top=height*.15,half=Math.min((foot-top)*.34,width*.42),floor=height*.8;
  const ww=clamp(width*.19,110,300),wx=Math.max(12,width*.5-half-ww-width*.07);
  return {cx:width/2,top,foot,half,floor,window:{x:wx,y:height*.16,w:ww,h:Math.min(ww*1.25,height*.42)}};
}
/** Half-width of the tree at a height, as a share of its full half-width. v: 0 at the tip … 1 at the lowest boughs.
    Five tiers, each flaring out and tucking back in under the next. */
export const TIERS=5;
export function treeEdge(v){
  if(v<0||v>1)return 0;
  const tier=Math.min(TIERS-1,Math.floor(v*TIERS)),within=v*TIERS-tier;
  return (.1+.9*(tier+.35+.65*within)/TIERS)*(.82+.18*within);
}
/** The bulbs of the tree's string of lights: strands slanting across the tree, alternating direction. u: -1…1 across, v: down the tree. */
export function treeBulbs(rand=Math.random,strands=7,per=9){
  const bulbs=[];
  for(let s=0;s<strands;s++){const v0=.16+.78*s/(strands-1),dir=s%2?1:-1,count=Math.round(per*(.45+.55*v0));
    for(let i=0;i<count;i++){const t=(i+.5)/count,v=clamp(v0+dir*(t-.5)*.07+.035*Math.sin(Math.PI*t),.05,.99);
      bulbs.push({u:(t*2-1)*.86,v,color:(s+i)%BULB_COLORS.length,f:1.2+rand()*2.2,phase:rand()*TAU});}}
  return bulbs;
}
/** How bright a tree bulb is at a moment, .25…1: each twinkles at its own pace, never fully out. */
export function bulbGlow(bulb,time){
  const wave=.5+.5*Math.sin(time*bulb.f+bulb.phase);
  return .25+.75*wave*wave;
}
/** The ceiling garland: a wave of light runs along the bulbs. index: the bulb's place in the row. */
export function chaseGlow(index,time){return .3+.7*(.5+.5*Math.sin(time*2.4-index*.85))**2;}
/** The star on top: a slow, soft pulse, .7…1. */
export function starGlow(time){return .85+.1*Math.sin(time*1.7)+.05*Math.sin(time*4.3+1);}
/** Snowflakes outside the window, in window coordinates 0…1. */
export function makeFlakes(count,rand=Math.random){
  return Array.from({length:count},()=>({x:rand(),y:rand(),r:.6+rand()*1.6,speed:.06+rand()*.1,sway:rand()*TAU,f:.5+rand()}));
}
export function stepFlake(flake,dt){
  flake.y+=flake.speed*dt;flake.x+=Math.sin(flake.sway+flake.y*8*flake.f)*.02*dt;
  if(flake.y>1){flake.y-=1;}if(flake.x<0)flake.x+=1;if(flake.x>1)flake.x-=1;
}

const LOOKS={
  light:{wall:['#f3e3cf','#e6cfb4'],trim:'#fbf3e6',floor:['#c79a6b','#a87a4e'],plank:'rgba(80,50,25,.22)',rug:['#b5403a','#8c2e2c'],
    sky:['#a9c6e6','#dfeaf5'],hills:'#f4f8fc',firs:'#7f9bb0',frame:'#fffaf2',sill:'#efe3d2',
    tree:['#2f8a4c','#1c6a3a','#145230'],needle:['#49a866','#0f4426'],trunk:'#6a4428',shade:'rgba(60,40,20,.0)',
    glow:.55,halo:.0,bauble:1,star:['#ffe48a','#f4b62e'],wire:'#3b5a3f',flake:'255,255,255',dim:0},
  dark:{wall:['#2a2233','#1b1624'],trim:'#3a3046',floor:['#3b2a20','#221810'],plank:'rgba(0,0,0,.35)',rug:['#5c2026','#3a1418'],
    sky:['#0a1230','#1c2c58'],hills:'#5d6f98',firs:'#101a34',frame:'#4a3f55',sill:'#3a3046',
    tree:['#1c5a34','#103f25','#0a2c1a'],needle:['#2c7a48','#072214'],trunk:'#33221a',shade:'rgba(6,4,14,.35)',
    glow:1,halo:.5,bauble:.8,star:['#fff0a8','#ffc83e'],wire:'#0c2416',flake:'210,224,255',dim:1}
};
const BAUBLES=['#e2493f','#f0b83a','#3f7fe0','#e9e4dc','#c94fc0','#e2493f','#f0b83a'];
const GIFTS=[['#d8423c','#ffe08a'],['#3d74d6','#ffffff'],['#2f9c5e','#ffd35a'],['#8a4fc8','#ffe08a'],['#e8a23a','#c8322e'],['#e9e4dc','#d8423c']];

function glowSprite(rgb){
  const size=64,half=32,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(half,half,0,half,half,half);
  g.addColorStop(0,'rgba(255,255,245,1)');g.addColorStop(.1,`rgba(${rgb},1)`);g.addColorStop(.28,`rgba(${rgb},.45)`);
  g.addColorStop(.6,`rgba(${rgb},.12)`);g.addColorStop(1,`rgba(${rgb},0)`);
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);return canvas;
}

export function createNewYear({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,scene=null,sprites=[],gold=null,bulbs=[],chain=[],flakes=[],wreath=[];
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,dark=false,look=LOOKS.light,R=room(1,1);

  const treeX=(u,v)=>R.cx+u*treeEdge(v)*R.half,treeY=v=>R.top+(R.foot-R.top)*(.06+.84*v);
  function star(s,x,y,r,fill){
    s.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.45:r;s.lineTo(x+Math.cos(a)*k,y+Math.sin(a)*k);}
    s.closePath();s.fillStyle=fill;s.fill();
  }
  function gift(s,x,base,w,h,[box,ribbon],rand){
    const y=base-h;
    const g=s.createLinearGradient(x,y,x+w,y);g.addColorStop(0,box);g.addColorStop(1,box);
    s.fillStyle=g;s.beginPath();s.roundRect(x,y,w,h,3);s.fill();
    s.fillStyle='rgba(0,0,0,.16)';s.fillRect(x+w*.62,y,w*.38,h);s.fillStyle='rgba(255,255,255,.14)';s.fillRect(x,y,w,h*.12);
    s.fillStyle=ribbon;const rw=Math.max(4,w*.13);s.fillRect(x+w/2-rw/2,y,rw,h);s.fillRect(x,y+h*.42,w,rw*.9);
    // The bow: two loops and a knot.
    for(const side of [-1,1]){s.beginPath();s.ellipse(x+w/2+side*rw*1.1,y-rw*.5,rw*1.1,rw*.6,side*-.5,0,TAU);s.fill();}
    s.beginPath();s.arc(x+w/2,y-rw*.2,rw*.55,0,TAU);s.fill();
    if(rand()<.5){s.fillStyle='rgba(255,255,255,.35)';for(let i=0;i<6;i++){s.beginPath();s.arc(x+w*(.12+.76*rand()),y+h*(.15+.7*rand()),Math.max(1.5,w*.03),0,TAU);s.fill();}}
  }
  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;R=room(width,height);
    sprites=BULB_COLORS.map(glowSprite);gold=glowSprite('255,214,110');
    scene=document.createElement('canvas');scene.width=Math.round(width*ratio);scene.height=Math.round(height*ratio);
    const s=scene.getContext('2d');s.setTransform(ratio,0,0,ratio,0,0);
    const rand=seeded(2027),{cx,top,foot,half,floor}=R,W=R.window;
    // Wall, skirting board, wooden floor.
    const wall=s.createLinearGradient(0,0,0,floor);wall.addColorStop(0,look.wall[0]);wall.addColorStop(1,look.wall[1]);
    s.fillStyle=wall;s.fillRect(0,0,width,floor);
    const boards=s.createLinearGradient(0,floor,0,height);boards.addColorStop(0,look.floor[0]);boards.addColorStop(1,look.floor[1]);
    s.fillStyle=boards;s.fillRect(0,floor,width,height-floor);
    s.strokeStyle=look.plank;s.lineWidth=1.5;s.beginPath();
    for(let x=cx%150-150*8;x<width+150*8;x+=150){s.moveTo(cx+(x-cx)*.72,floor);s.lineTo(cx+(x-cx)*1.25,height);}s.stroke();
    s.fillStyle=look.trim;s.fillRect(0,floor-Math.max(8,height*.016),width,Math.max(8,height*.016));
    // The window: winter outside, snowy hills and firs, a frame with a cross and a sill with snow on it.
    const sky=s.createLinearGradient(0,W.y,0,W.y+W.h);sky.addColorStop(0,look.sky[0]);sky.addColorStop(1,look.sky[1]);
    s.fillStyle=sky;s.fillRect(W.x,W.y,W.w,W.h);
    s.save();s.beginPath();s.rect(W.x,W.y,W.w,W.h);s.clip();
    if(dark){const mx=W.x+W.w*.72,my=W.y+W.h*.2,halo=s.createRadialGradient(mx,my,0,mx,my,W.w*.5);halo.addColorStop(0,'rgba(200,215,255,.5)');halo.addColorStop(1,'rgba(200,215,255,0)');
      s.fillStyle=halo;s.fillRect(W.x,W.y,W.w,W.h);s.fillStyle='#f3f1e2';s.beginPath();s.arc(mx,my,W.w*.07,0,TAU);s.fill();}
    s.fillStyle=look.firs;for(let i=0;i<7;i++){const fx=W.x+W.w*(i+.5*rand())/6,fh=W.h*(.16+.14*rand()),fy=W.y+W.h*.8;
      s.beginPath();s.moveTo(fx,fy-fh);s.lineTo(fx+fh*.3,fy);s.lineTo(fx-fh*.3,fy);s.fill();}
    s.fillStyle=look.hills;s.beginPath();s.moveTo(W.x,W.y+W.h);for(let x=0;x<=W.w;x+=8)s.lineTo(W.x+x,W.y+W.h*(.78+.05*Math.sin(x/W.w*5+1)));s.lineTo(W.x+W.w,W.y+W.h);s.fill();
    s.restore();
    const bar=Math.max(5,W.w*.045);s.strokeStyle=look.frame;s.lineWidth=bar;s.strokeRect(W.x-bar/2,W.y-bar/2,W.w+bar,W.h+bar);
    s.lineWidth=bar*.6;s.beginPath();s.moveTo(W.x+W.w/2,W.y);s.lineTo(W.x+W.w/2,W.y+W.h);s.moveTo(W.x,W.y+W.h*.45);s.lineTo(W.x+W.w,W.y+W.h*.45);s.stroke();
    s.fillStyle=look.sill;s.fillRect(W.x-bar*2,W.y+W.h+bar/2,W.w+bar*4,bar*1.2);
    // A wreath on the other wall: a ring of fir with a red bow; its bulbs are lit live.
    const wr=clamp(width*.055,34,80),wxc=Math.min(width-wr-14,cx+half+width*.07+wr),wyc=height*.3;
    for(let i=0;i<90;i++){const a=rand()*TAU,d=wr*(.78+.3*rand());s.fillStyle=look.needle[rand()<.6?0:1];s.globalAlpha=.9;
      s.beginPath();s.ellipse(wxc+Math.cos(a)*d,wyc+Math.sin(a)*d,wr*.2,wr*.09,a+rand(),0,TAU);s.fill();}
    s.globalAlpha=1;s.fillStyle='#d8423c';for(const side of [-1,1]){s.beginPath();s.ellipse(wxc+side*wr*.22,wyc+wr*.92,wr*.24,wr*.13,side*.5,0,TAU);s.fill();}
    s.beginPath();s.arc(wxc,wyc+wr*.92,wr*.1,0,TAU);s.fill();
    wreath=Array.from({length:8},(_,i)=>({x:wxc+Math.cos(i/8*TAU)*wr*.92,y:wyc+Math.sin(i/8*TAU)*wr*.92,color:i%BULB_COLORS.length,f:1+rand()*2,phase:rand()*TAU}));
    // The ceiling garland: a wire in swags, bulbs hang on it and are lit live.
    chain=[];const span=clamp(width/6,150,260),swags=Math.ceil(width/span),sw=width/swags,y0=height*.035,sag=Math.min(height*.07,sw*.3);
    s.strokeStyle=look.wire;s.lineWidth=2;s.beginPath();
    for(let k=0;k<swags;k++){const x0=k*sw;s.moveTo(x0,y0);s.quadraticCurveTo(x0+sw/2,y0+sag*2,x0+sw,y0);
      for(let i=0;i<6;i++){const t=(i+.5)/6;chain.push({x:x0+sw*t,y:y0+sag*2*2*t*(1-t)+7,color:(k*6+i)%BULB_COLORS.length});}}
    s.stroke();
    for(const bulb of chain){s.fillStyle=`rgb(${BULB_COLORS[bulb.color]})`;s.globalAlpha=dark?.55:.9;s.beginPath();s.ellipse(bulb.x,bulb.y,3.2,4.6,0,0,TAU);s.fill();}
    s.globalAlpha=1;
    // Evening: the room dims; the lights below then stand out.
    if(look.dim){s.fillStyle=look.shade;s.fillRect(0,0,width,height);}
    // The tree lights the wall behind it a little.
    if(look.halo){const hy=(top+foot)/2,halo=s.createRadialGradient(cx,hy,half*.2,cx,hy,half*2.6);halo.addColorStop(0,`rgba(255,196,120,${look.halo*.32})`);halo.addColorStop(1,'rgba(255,196,120,0)');s.fillStyle=halo;s.fillRect(0,0,width,height);}
    // A rug and the tree's shadow, the trunk.
    const rugW=half*1.9,rugY=foot+height*.035;const rug=s.createLinearGradient(0,rugY-height*.05,0,rugY+height*.05);rug.addColorStop(0,look.rug[0]);rug.addColorStop(1,look.rug[1]);
    s.fillStyle=rug;s.beginPath();s.ellipse(cx,rugY,rugW,height*.055,0,0,TAU);s.fill();
    s.strokeStyle='rgba(255,230,190,.35)';s.lineWidth=2;s.beginPath();s.ellipse(cx,rugY,rugW*.9,height*.044,0,0,TAU);s.stroke();
    s.fillStyle='rgba(0,0,0,.28)';s.beginPath();s.ellipse(cx,foot+height*.02,half*1.05,height*.022,0,0,TAU);s.fill();
    const tw=half*.13;s.fillStyle=look.trunk;s.fillRect(cx-tw/2,treeY(.97),tw,foot-treeY(.97)+height*.012);
    // The tree: five tiers of boughs, the lowest drawn first, each with a scalloped hem and needles.
    for(let tier=TIERS-1;tier>=0;tier--){
      const v0=tier/TIERS,v1=(tier+1)/TIERS,yTop=treeY(Math.max(0,v0-.1)),yLow=treeY(v1),wLow=treeEdge(v1-1e-6)*half,wTop=treeEdge(Math.max(0,v0-.1))*half*.25;
      const g=s.createLinearGradient(cx-wLow,0,cx+wLow,0);g.addColorStop(0,look.tree[1]);g.addColorStop(.42,look.tree[0]);g.addColorStop(1,look.tree[2]);
      s.fillStyle=g;s.beginPath();s.moveTo(cx-wTop,yTop);
      s.quadraticCurveTo(cx-wLow*.5,yLow-(yLow-yTop)*.3,cx-wLow,yLow);
      const scallops=5+tier*2;for(let i=0;i<scallops;i++){const xa=cx-wLow+2*wLow*(i+.5)/scallops,xb=cx-wLow+2*wLow*(i+1)/scallops,dip=(yLow-yTop)*.11;
        s.quadraticCurveTo(xa,yLow-dip*(1.2-.4*Math.abs((i+.5)/scallops-.5)),xb,yLow-(i===scallops-1?0:dip*.25*rand()));}
      s.quadraticCurveTo(cx+wLow*.5,yLow-(yLow-yTop)*.3,cx+wTop,yTop);s.closePath();s.fill();
      s.lineWidth=1.2;s.lineCap='round';
      for(let i=0,n=Math.round(wLow*(yLow-yTop)/90);i<n;i++){const k=rand()**.6,y=yTop+(yLow-yTop)*k,reach=wTop+(wLow-wTop)*k**1.2,x=cx+(rand()*2-1)*reach*.94,len=4+rand()*7;
        s.strokeStyle=look.needle[rand()<.55?0:1];s.globalAlpha=.5;s.beginPath();s.moveTo(x,y);s.lineTo(x+(x-cx)/half*len*.8,y+len);s.stroke();}
      s.globalAlpha=1;
    }
    // The wire of the string of lights, then baubles.
    bulbs=treeBulbs(seeded(77));
    s.strokeStyle=look.wire;s.lineWidth=1.3;s.globalAlpha=.8;let prev=null;
    for(const bulb of bulbs){const x=treeX(bulb.u,bulb.v),y=treeY(bulb.v);if(prev&&Math.abs(prev.v-bulb.v)<.06){s.beginPath();s.moveTo(prev.x,prev.y);s.lineTo(x,y);s.stroke();}prev={x,y,v:bulb.v};}
    s.globalAlpha=1;
    for(let i=0;i<26;i++){const v=.14+.82*(i+rand()*.8)/26,u=(rand()*2-1)*.8,x=treeX(u,v),y=treeY(v)+half*.02,r=half*(.035+.02*rand())*(.7+.5*v);
      const color=BAUBLES[i%BAUBLES.length];s.fillStyle='rgba(0,0,0,.25)';s.fillRect(x-.6,y-r-r*.5,1.2,r*.5);
      s.fillStyle=color;s.globalAlpha=look.bauble;s.beginPath();s.arc(x,y,r,0,TAU);s.fill();s.globalAlpha=1;
      const shade=s.createRadialGradient(x-r*.35,y-r*.4,r*.05,x,y,r);shade.addColorStop(0,'rgba(255,255,255,.75)');shade.addColorStop(.35,'rgba(255,255,255,.08)');shade.addColorStop(1,'rgba(0,0,0,.38)');
      s.fillStyle=shade;s.beginPath();s.arc(x,y,r,0,TAU);s.fill();}
    // The star on top (its glow is drawn live).
    const sr=half*.15,sy=treeY(0)-sr*.5;const sg=s.createLinearGradient(0,sy-sr,0,sy+sr);sg.addColorStop(0,look.star[0]);sg.addColorStop(1,look.star[1]);star(s,cx,sy,sr,sg);
    star(s,cx-sr*.08,sy-sr*.1,sr*.45,'rgba(255,255,255,.35)');
    // Gifts under the tree, the back row first.
    const base=foot+height*.03,unit=half*.42;let n=0;
    for(const [dx,w,h,back] of [[-1.55,1.05,.8,1],[-.35,.8,1.1,1],[.7,1.15,.7,1],[-2.15,.8,.55,0],[-1.1,.95,.6,0],[.1,.7,.5,0],[1.05,.9,.75,0]])
      gift(s,cx+dx*unit,base+(back?-height*.012:height*.012),w*unit,h*unit,GIFTS[n++%GIFTS.length],rand);
  }
  function resize(){
    if(!canvas)return;
    width=innerWidth;height=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.25:1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    if(!flakes.length)flakes=makeFlakes(46);
    paintScene();draw();
  }
  function draw(){
    if(!ctx||!scene)return;
    const still=motion.matches,W=R.window;
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scene,0,0);ctx.setTransform(ratio,0,0,ratio,0,0);
    // Snow outside, seen through the panes.
    ctx.fillStyle=`rgba(${look.flake},.9)`;ctx.beginPath();
    for(const flake of flakes){const x=W.x+flake.x*W.w,y=W.y+flake.y*W.h;ctx.moveTo(x+flake.r,y);ctx.arc(x,y,flake.r,0,TAU);}
    ctx.fill();
    ctx.globalCompositeOperation='lighter';
    const power=look.glow;
    chain.forEach((bulb,i)=>{const light=(still?.7:chaseGlow(i,time))*power,size=30+26*light;ctx.globalAlpha=clamp(light);ctx.drawImage(sprites[bulb.color],bulb.x-size/2,bulb.y-size/2,size,size);});
    for(const bulb of wreath){const light=(still?.7:bulbGlow(bulb,time))*power,size=20+16*light;ctx.globalAlpha=clamp(light);ctx.drawImage(sprites[bulb.color],bulb.x-size/2,bulb.y-size/2,size,size);}
    const unit=R.half*.085;
    for(const bulb of bulbs){const light=(still?.75:bulbGlow(bulb,time))*power,size=unit*(1.6+2.2*light),x=treeX(bulb.u,bulb.v),y=treeY(bulb.v);
      ctx.globalAlpha=clamp(light);ctx.drawImage(sprites[bulb.color],x-size/2,y-size/2,size,size);}
    // The star: a breathing halo and thin rays that slowly turn.
    const pulse=still?.9:starGlow(time),sr=R.half*.15,sx=R.cx,sy=treeY(0)-sr*.5,halo=sr*(5+3*pulse);
    ctx.globalAlpha=clamp((.55+.45*look.dim)*pulse);ctx.drawImage(gold,sx-halo/2,sy-halo/2,halo,halo);
    ctx.globalAlpha=clamp(.5*pulse);ctx.strokeStyle='rgba(255,236,170,.9)';ctx.lineWidth=1.4;ctx.lineCap='round';ctx.beginPath();
    for(let i=0;i<8;i++){const a=(still?0:time*.18)+i*TAU/8,len=sr*(i%2?1.9:2.9)*(.8+.3*pulse);ctx.moveTo(sx+Math.cos(a)*sr*.9,sy+Math.sin(a)*sr*.9);ctx.lineTo(sx+Math.cos(a)*len,sy+Math.sin(a)*len);}
    ctx.stroke();
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<FRAME)return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;time+=dt;for(const flake of flakes)stepFlake(flake,dt);draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){draw();return;} // A still room, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onTheme(){if(canvas&&dark!==isDark()){paintScene();draw();}}
  const onReduce=()=>{play();};
  function start(){
    if(canvas)return;
    canvas=document.createElement('canvas');canvas.className='newyear-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');root.prepend(canvas);time=0;flakes=[];
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=scene=gold=null;sprites=[];bulbs=[];chain=[];flakes=[];wreath=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;}
  };
}
