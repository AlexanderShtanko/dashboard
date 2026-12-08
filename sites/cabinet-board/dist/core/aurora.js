// Live background "Северное сияние": slow green and violet ribbons of an aurora over a dark ridge of pines.
// Each ribbon is a curtain: a wavy lower edge that drifts and folds, rays of light rising from it,
// green at the bottom (with a pink fringe), fading to violet at the top. Calm on purpose: the folds drift
// and the rays shimmer at a slow, steady pace, so it lives but does not pull the eye from the cards.
// Cheap by design: the curtains are drawn on a small canvas (a quarter of the screen) and stretched,
// which also gives the soft glow for free; the sky, the far stars and the hills are cached; at most
// 30 frames a second, nothing runs while the tab is hidden, and with "reduce motion" one still frame.

// Parameters of a ribbon, as shares of the screen: y — where its lower edge sits, len — curtain height.
// waves — the folds of the lower edge: k — cycles per screen width, s — speed (rad/s), a — amplitude.
const TAU=Math.PI*2,MIN_FRAME=1000/31,SCALE=4;
const between=(low,high,rand)=>low+(high-low)*rand();
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));

// Curtain colours, bottom → top: a pink fringe, the bright green body, then violet fading out.
export const AURORA_PALETTES=[
  [[0,'255,110,190',0],[.03,'255,120,200',.45],[.09,'90,255,170',1],[.35,'60,230,150',.55],[.65,'130,90,255',.28],[1,'150,80,255',0]],
  [[0,'120,255,220',0],[.05,'110,255,200',.9],[.3,'70,220,190',.5],[.6,'90,120,255',.3],[1,'170,90,255',0]],
  [[0,'255,120,210',0],[.06,'200,120,255',.75],[.35,'150,90,255',.45],[.7,'110,80,240',.2],[1,'90,60,220',0]]
];

// The ribbons of the sky. Same rand → same sky, so a test can pin it.
export function makeRibbons(rand=Math.random){
  const specs=[
    {y:[.3,.36],len:[.2,.28],palette:0,bright:[.85,1]},
    {y:[.42,.5],len:[.26,.34],palette:0,bright:[.75,.95]},
    {y:[.2,.27],len:[.14,.2],palette:2,bright:[.45,.6]},
    {y:[.52,.58],len:[.18,.24],palette:1,bright:[.4,.55]}
  ];
  return specs.map(spec=>({
    y:between(...spec.y,rand),len:between(...spec.len,rand),palette:spec.palette,bright:between(...spec.bright,rand),
    waves:[
      {k:between(.6,1.1,rand),s:between(.12,.22,rand)*(rand()<.5?-1:1),a:between(.035,.06,rand),p:rand()*TAU},
      {k:between(1.6,2.6,rand),s:between(.2,.35,rand)*(rand()<.5?-1:1),a:between(.02,.035,rand),p:rand()*TAU},
      {k:between(4,6,rand),s:between(.35,.6,rand)*(rand()<.5?-1:1),a:between(.006,.012,rand),p:rand()*TAU}
    ],
    // Where along the screen the ribbon is bright: a slow travelling bump, so parts fade in and out.
    env:{k:between(.5,.9,rand),s:between(.08,.15,rand)*(rand()<.5?-1:1),p:rand()*TAU},
    rays:{k:between(18,30,rand),s:between(.8,1.4,rand),p:rand()*TAU},
    grow:{k:between(.9,1.6,rand),s:between(.15,.3,rand),p:rand()*TAU}
  }));
}
/** Height of the lower edge at u (0…1 across the screen) and time t, as a share of the screen height. */
export function ribbonEdge(ribbon,u,t){
  let y=ribbon.y;for(const w of ribbon.waves)y+=w.a*Math.sin(TAU*w.k*u+w.s*t+w.p);return y;
}
/** How bright the curtain is at u: 0…1. */
export function ribbonLight(ribbon,u,t){
  const {env,rays}=ribbon;
  const bump=clamp(.5+.6*Math.sin(TAU*env.k*u+env.s*t+env.p))**1.6;
  const ray=.7+.3*Math.sin(TAU*rays.k*u+rays.s*t+rays.p)*Math.sin(TAU*rays.k*1.7*u-rays.s*.6*t);
  const breathe=.85+.15*Math.sin(t*.4+env.p);
  return clamp(ribbon.bright*bump*ray*breathe);
}
/** Curtain height at u, as a share of the screen height. */
export function ribbonLength(ribbon,u,t){
  const {grow}=ribbon;return ribbon.len*(.7+.3*Math.sin(TAU*grow.k*u+grow.s*t+grow.p));
}

// A small seeded random, so the hills and the far stars stay put on resize.
function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}
/** The ridge line at x (px) for a screen of the given height: the top of the hills, px from the top. */
export function ridgeLine(x,height){
  const base=height*.9,s=Math.min(1,height/900);
  return base-s*(26+22*Math.sin(x*.0021+1.3)+14*Math.sin(x*.0053+.4)+6*Math.sin(x*.013+2.1));
}

const LOOKS={
  dark:{sky:[[0,'#020611'],[.45,'#061329'],[.8,'#0b2240'],[1,'#123052']],stars:1,glow:1,hill:'#02060d',haze:'rgba(60,200,150,.07)'},
  light:{sky:[[0,'#13285a'],[.5,'#2c4a86'],[.82,'#6f78b0'],[1,'#c8a9c9']],stars:.45,glow:.8,hill:'#141b38',haze:'rgba(120,220,190,.06)'}
};

function curtainSprite(palette){
  const canvas=document.createElement('canvas');canvas.width=1;canvas.height=128;
  const ctx=canvas.getContext('2d'),g=ctx.createLinearGradient(0,128,0,0);
  for(const [at,rgb,a] of palette)g.addColorStop(at,`rgba(${rgb},${a})`);
  ctx.fillStyle=g;ctx.fillRect(0,0,1,128);return canvas;
}

export function createAurora({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,glow=null,gctx=null,scene=null,hills=null,sprites=[],ribbons=[];
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,dark=false,look=LOOKS.light;

  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;
    const W=Math.round(width*ratio),H=Math.round(height*ratio);
    scene=document.createElement('canvas');scene.width=W;scene.height=H;
    const s=scene.getContext('2d');s.setTransform(ratio,0,0,ratio,0,0);
    const sky=s.createLinearGradient(0,0,0,height);for(const [at,c] of look.sky)sky.addColorStop(at,c);
    s.fillStyle=sky;s.fillRect(0,0,width,height);
    // Far stars: still and faint, thinner near the horizon where the air is thick.
    const rand=seeded(7),count=Math.round(width*height/1e6*260*look.stars);
    for(let i=0;i<count;i++){const x=rand()*width,y=rand()*height*.85,r=.4+rand()*rand()*1.1;
      s.globalAlpha=(.25+.6*rand())*(1-y/height)*look.stars+.05;s.fillStyle=rand()<.15?'#ffe6c8':rand()<.3?'#cfe0ff':'#fff';
      s.beginPath();s.arc(x,y,r,0,TAU);s.fill();}
    s.globalAlpha=1;
    // The hills with pines, drawn once.
    hills=document.createElement('canvas');hills.width=W;hills.height=H;
    const h=hills.getContext('2d');h.setTransform(ratio,0,0,ratio,0,0);h.fillStyle=look.hill;
    h.beginPath();h.moveTo(0,height);for(let x=0;x<=width+8;x+=8)h.lineTo(x,ridgeLine(x,height));h.lineTo(width,height);h.closePath();h.fill();
    const trees=seeded(11),scale=Math.min(1,height/900);
    for(let x=-10;x<width+10;x+=4+trees()*10){
      if(Math.sin(x*.004+.7)+trees()*.8<.1)continue; // Clearings between the groves.
      const ground=ridgeLine(x,height)+2,tall=(10+trees()*26)*scale,wide=tall*(.28+trees()*.1);
      h.beginPath();h.moveTo(x,ground-tall);
      for(let tier=1;tier<=4;tier++){const y=ground-tall+tall*tier/4,w=wide*tier/4;h.lineTo(x+w,y);h.lineTo(x+w*.45,y);}
      for(let tier=4;tier>=1;tier--){const y=ground-tall+tall*tier/4,w=wide*tier/4;h.lineTo(x-w*.45,y);h.lineTo(x-w,y);}
      h.closePath();h.fill();
    }
  }
  function resize(){
    if(!canvas)return;
    width=innerWidth;height=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.25:1.5);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    glow.width=Math.ceil(width/SCALE);glow.height=Math.ceil(height/SCALE);
    paintScene();draw();
  }
  function drawCurtains(){
    const W=glow.width,H=glow.height,step=Math.max(1,Math.round(W/360));
    gctx.globalCompositeOperation='source-over';gctx.clearRect(0,0,W,H);gctx.globalCompositeOperation='lighter';
    // A faint haze near the arcs, so the sky around them glows.
    const haze=gctx.createLinearGradient(0,H*.1,0,H*.75);haze.addColorStop(0,'rgba(0,0,0,0)');haze.addColorStop(.5,look.haze);haze.addColorStop(1,'rgba(0,0,0,0)');
    gctx.fillStyle=haze;gctx.fillRect(0,H*.1,W,H*.65);
    ribbons.forEach(ribbon=>{const image=sprites[ribbon.palette];
      for(let x=0;x<W;x+=step){const u=(x+step/2)/W,light=ribbonLight(ribbon,u,time)*look.glow;
        if(light<.02)continue;
        const bottom=ribbonEdge(ribbon,u,time)*H,tall=ribbonLength(ribbon,u,time)*H;
        gctx.globalAlpha=light;gctx.drawImage(image,x,bottom-tall,step,tall*1.04);}
      gctx.globalAlpha=1;
    });
    gctx.globalCompositeOperation='source-over';
  }
  function draw(){
    if(!ctx||!scene)return;
    drawCurtains();
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scene,0,0);
    ctx.globalCompositeOperation='lighter';ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.filter='blur(1px)';ctx.drawImage(glow,0,0,canvas.width,canvas.height);ctx.filter='none';
    ctx.globalCompositeOperation='source-over';ctx.drawImage(hills,0,0);
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<MIN_FRAME)return; // 30 frames are plenty for something this slow.
    const dt=Math.min(.1,(now-last)/1000||0);last=now;time+=dt;draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){draw();return;} // A still aurora, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onTheme(){if(canvas&&dark!==isDark()){paintScene();draw();}}
  const onReduce=()=>{play();};
  function start(){
    if(canvas)return;
    canvas=document.createElement('canvas');canvas.className='aurora-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');glow=document.createElement('canvas');gctx=glow.getContext('2d');
    sprites=AURORA_PALETTES.map(curtainSprite);ribbons=makeRibbons();time=Math.random()*600;
    root.prepend(canvas);
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=glow=gctx=scene=hills=null;sprites=[];ribbons=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;}
  };
}
