// Live background "Звёздное небо": a deep night sky with the Milky Way, stars that twinkle softly and
// shooting stars every few seconds; the whole sky drifts slowly sideways. Stars sit in three depth
// layers, so the drift, panning the board, moving the mouse,
// scrolling the list or tilting the phone moves the near ones a little more: quiet parallax.
// Light theme: an early evening sky, deep blue above a warm sunset strip, with the first stars.
// Cheap by design: the sky, the Milky Way and the faint dust of stars are cached; only a few hundred
// stars are drawn live, at 30 frames a second (60 while a shooting star flies), nothing runs while
// the tab is hidden, and with "reduce motion" the sky is drawn once and stays still (no shooting stars).

// depth: how strongly the layer follows a pan; n: stars per million px²; r: radius, px; a: brightness;
// tw: how deep the twinkle goes (0 steady … 1 goes out); f: twinkle speed, rad/s.
export const STAR_LAYERS=[
  {depth:.05,n:260,r:[.55,1.05],a:[.4,.8],tw:.8,f:[1,3]},
  {depth:.12,n:80,r:[.9,1.6],a:[.6,.95],tw:.7,f:[.8,2.4]},
  {depth:.24,n:16,r:[1.5,2.5],a:[.85,1],tw:.55,f:[.5,1.4],spikes:true}
];
export const MARGIN=60;
const TAU=Math.PI*2,SLOW=1000/31,FAST=1000/62,MAX_STARS=650;
const TINTS=['255,255,255','205,222,255','255,236,212','190,210,255','255,214,190'];
const between=([low,high],rand)=>low+(high-low)*rand();
const wrap=(value,size)=>((value%size)+size)%size;
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));

// The live stars of a field of the given size, layer by layer (the far ones first).
export function makeStars(width,height,rand=Math.random,layers=STAR_LAYERS){
  const area=width*height/1e6,total=layers.reduce((sum,layer)=>sum+layer.n,0);
  const scale=Math.min(1,MAX_STARS/Math.max(1,total*area));
  return layers.map(layer=>{
    const count=Math.max(layer.n>20?20:3,Math.round(layer.n*area*scale));
    return Array.from({length:count},()=>({x:rand()*(width+2*MARGIN),y:rand()*(height+2*MARGIN),
      r:between(layer.r,rand),a:between(layer.a,rand),tint:Math.floor(rand()**2*TINTS.length),
      f:between(layer.f,rand),phase:rand()*TAU,tw:layer.tw*(.6+.4*rand())}));
  });
}
/** Brightness of a star at a moment: a slow, uneven twinkle (two sines, so it never looks like a pulse). */
export function twinkle(star,time){
  const wave=.5+.25*Math.sin(time*star.f+star.phase)+.25*Math.sin(time*star.f*2.37+star.phase*1.7);
  return star.a*(1-star.tw*wave);
}
/** A shooting star: starts high, flies down and to the side, lives under a second and a half. */
export function makeMeteor(width,height,rand=Math.random){
  const side=rand()<.5?-1:1,angle=(12+rand()*28)*Math.PI/180,speed=700+rand()*600;
  return {x:width*(.15+rand()*.7),y:height*(.04+rand()*.4),vx:side*Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
    len:180+rand()*180,life:.8+rand()*.7,age:0,width:1.6+rand()*1};
}
/** One step of a shooting star; false once it has burnt out. */
export function stepMeteor(meteor,dt){
  meteor.age+=dt;meteor.x+=meteor.vx*dt;meteor.y+=meteor.vy*dt;return meteor.age<meteor.life;
}
/** Brightness of a shooting star: flares up fast, fades out slower. */
export function meteorLight(meteor){
  const k=clamp(meteor.age/meteor.life);return k<.2?k/.2:1-((k-.2)/.8)**1.5;
}
/** Seconds until the next shooting star: every few seconds, never a shower. */
// The sky turns slowly: the star layers drift sideways, the near ones faster (px/s at depth 1).
export const DRIFT=40;
export function nextMeteor(dark,rand=Math.random){return dark?4+rand()*6:8+rand()*10;}

function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}
const LOOKS={
  dark:{sky:[[0,'#01030a'],[.5,'#040b1d'],[.85,'#0a1730'],[1,'#13213d']],dust:1,milky:1,stars:1,horizon:0},
  light:{sky:[[0,'#0e1d44'],[.45,'#1f3a73'],[.75,'#4a5f98'],[.9,'#a98aa8'],[1,'#f0b68e']],dust:.35,milky:0,stars:.85,horizon:.72}
};

function starSprite(rgb,spikes){
  const size=64,half=32,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(half,half,0,half,half,half);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,`rgba(${rgb},.95)`);g.addColorStop(.3,`rgba(${rgb},.28)`);g.addColorStop(1,`rgba(${rgb},0)`);
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  if(spikes){ // Faint cross-shaped rays, like a bright star seen through the eye.
    for(const [w,h] of [[size,1.2],[1.2,size]]){const ray=ctx.createRadialGradient(half,half,0,half,half,half);
      ray.addColorStop(0,`rgba(${rgb},.55)`);ray.addColorStop(1,`rgba(${rgb},0)`);ctx.fillStyle=ray;ctx.fillRect(half-w/2,half-h/2,w,h);}
  }
  return canvas;
}

export function createStars({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,scene=null,sprites=[],stars=[],meteor=null,nextAt=0,drift=0;
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,dark=false,look=LOOKS.light;
  const pan={x:0,y:0},pointer={x:0,y:0},shift={x:0,y:0};

  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;
    scene=document.createElement('canvas');scene.width=Math.round(width*ratio);scene.height=Math.round(height*ratio);
    const s=scene.getContext('2d');s.setTransform(ratio,0,0,ratio,0,0);
    const sky=s.createLinearGradient(0,0,0,height);for(const [at,c] of look.sky)sky.addColorStop(at,c);
    s.fillStyle=sky;s.fillRect(0,0,width,height);
    const rand=seeded(3),diag=Math.hypot(width,height);
    // The Milky Way: a soft band across the sky, thick with faint stars, with a dark lane of dust.
    if(look.milky){
      s.save();s.translate(width*.5,height*.45);s.rotate(-.42);
      for(let i=0;i<46;i++){const x=(rand()-.5)*diag*1.1,y=(rand()-.5)*height*.16,r=height*(.06+rand()*.12);
        const g=s.createRadialGradient(x,y,0,x,y,r),c=rand()<.35?'255,226,200':'170,190,255';
        g.addColorStop(0,`rgba(${c},${.035+rand()*.035})`);g.addColorStop(1,`rgba(${c},0)`);s.fillStyle=g;s.fillRect(x-r,y-r,r*2,r*2);}
      const band=Math.round(diag*height/1e6*1400);
      for(let i=0;i<band;i++){const x=(rand()-.5)*diag*1.1,y=(rand()+rand()+rand()-1.5)*height*.09;
        s.globalAlpha=.15+rand()*.45;s.fillStyle='#fff';s.fillRect(x,y,rand()<.8?.7:1.1,rand()<.8?.7:1.1);}
      s.globalAlpha=1;
      for(let i=0;i<14;i++){const x=(rand()-.5)*diag,y=(rand()-.5)*height*.03,r=height*(.03+rand()*.04);
        const g=s.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(2,4,12,.35)');g.addColorStop(1,'rgba(2,4,12,0)');s.fillStyle=g;s.fillRect(x-r,y-r,r*2,r*2);}
      s.restore();
    }
    // Faint dust of distant stars, still.
    const dust=Math.round(width*height/1e6*700*look.dust);
    for(let i=0;i<dust;i++){const x=rand()*width,y=rand()*height,fade=look.horizon?clamp(1-y/(height*look.horizon)):1;
      s.globalAlpha=(.12+rand()*.4)*fade;s.fillStyle=rand()<.2?'#ffe8d0':'#dfe8ff';s.fillRect(x,y,rand()<.85?.8:1.2,rand()<.85?.8:1.2);}
    s.globalAlpha=1;
    // A glow along the horizon: city-free night in the dark theme, the last of the sunset in the light one.
    const glow=s.createLinearGradient(0,height*.78,0,height);
    glow.addColorStop(0,'rgba(0,0,0,0)');glow.addColorStop(1,dark?'rgba(60,90,150,.18)':'rgba(255,190,140,.35)');
    s.fillStyle=glow;s.fillRect(0,height*.78,width,height*.22);
  }
  function resize(){
    if(!canvas)return;
    const nextW=innerWidth,nextH=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.5:2);
    canvas.width=Math.round(nextW*ratio);canvas.height=Math.round(nextH*ratio);
    if(!stars.length||Math.abs(nextW*nextH-width*height)>width*height*.25)stars=makeStars(nextW,nextH);
    else{const sx=(nextW+2*MARGIN)/(width+2*MARGIN),sy=(nextH+2*MARGIN)/(height+2*MARGIN);
      stars.forEach(layer=>layer.forEach(star=>{star.x*=sx;star.y*=sy;}));}
    width=nextW;height=nextH;paintScene();draw();
  }
  function drawMeteor(){
    if(!meteor)return;
    const light=meteorLight(meteor)*(dark?1:.8),speed=Math.hypot(meteor.vx,meteor.vy);
    const ux=meteor.vx/speed,uy=meteor.vy/speed,tail=meteor.len*(.4+.6*clamp(meteor.age/(meteor.life*.4)));
    const g=ctx.createLinearGradient(meteor.x,meteor.y,meteor.x-ux*tail,meteor.y-uy*tail);
    g.addColorStop(0,`rgba(255,255,255,${light})`);g.addColorStop(.25,`rgba(200,220,255,${light*.5})`);g.addColorStop(1,'rgba(160,190,255,0)');
    ctx.strokeStyle=g;ctx.lineWidth=meteor.width;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(meteor.x,meteor.y);ctx.lineTo(meteor.x-ux*tail,meteor.y-uy*tail);ctx.stroke();
    ctx.globalAlpha=light;ctx.drawImage(sprites[0][0],meteor.x-10,meteor.y-10,20,20);ctx.globalAlpha=1;
  }
  function draw(){
    if(!ctx||!scene)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scene,0,0);ctx.setTransform(ratio,0,0,ratio,0,0);
    const fieldW=width+2*MARGIN,fieldH=height+2*MARGIN,still=motion.matches;
    stars.forEach((layer,index)=>{const {depth,spikes}=STAR_LAYERS[index],dx=shift.x*depth,dy=shift.y*depth,set=sprites[spikes?1:0];
      for(const star of layer){
        const x=wrap(star.x+dx,fieldW)-MARGIN,y=wrap(star.y+dy,fieldH)-MARGIN;
        if(x<-10||x>width+10||y<-10||y>height+10)continue;
        const fade=look.horizon?clamp(1.15-y/(height*look.horizon)):1;if(fade<=0)continue;
        const size=star.r*(spikes?7:5);
        ctx.globalAlpha=(still?star.a*(1-star.tw*.5):twinkle(star,time))*fade*look.stars;
        ctx.drawImage(set[star.tint],x-size/2,y-size/2,size,size);
      }
    });
    ctx.globalAlpha=1;drawMeteor();
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<(meteor?FAST:SLOW))return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;time+=dt;
    const ease=Math.min(1,dt*4);
    drift+=DRIFT*dt;shift.x+=(pan.x+pointer.x+drift-shift.x)*ease;shift.y+=(pan.y+pointer.y-shift.y)*ease;
    if(meteor&&!stepMeteor(meteor,dt))meteor=null;
    if(!meteor&&time>=nextAt){meteor=makeMeteor(width,height);nextAt=time+nextMeteor(dark);}
    draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){meteor=null;shift.x=pan.x;shift.y=pan.y;draw();return;} // A still sky, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onPointer(event){
    if(event.pointerType!=='mouse')return;
    pointer.x=(event.clientX/width-.5)*-50;pointer.y=(event.clientY/height-.5)*-30;
  }
  function onTilt(event){
    if(event.gamma==null||event.beta==null)return;
    const side=Math.max(-30,Math.min(30,event.gamma))/30,tilt=Math.max(-30,Math.min(30,event.beta-40))/30;
    pointer.x=side*-44;pointer.y=tilt*-26;
  }
  function onScroll(event){
    const target=event.target===document?document.scrollingElement:event.target;
    if(!target||!(target===document.scrollingElement||target.id==='board'||target.matches?.('.main')))return;
    pan.y=-target.scrollTop*.5;if(motion.matches){shift.y=pan.y;draw();}
  }
  function onTheme(){if(canvas&&dark!==isDark()){paintScene();draw();}}
  const onReduce=()=>{play();};
  function start(){
    if(canvas)return;
    canvas=document.createElement('canvas');canvas.className='stars-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');sprites=[TINTS.map(rgb=>starSprite(rgb,false)),TINTS.map(rgb=>starSprite(rgb,true))];
    root.prepend(canvas);stars=[];width=height=0;meteor=null;time=0;drift=0;nextAt=1.5+Math.random()*2.5;shift.x=pan.x;shift.y=pan.y;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('pointermove',onPointer,{passive:true});addEventListener('deviceorientation',onTilt,{passive:true});
    document.addEventListener('scroll',onScroll,{capture:true,passive:true});
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=scene=null;stars=[];sprites=[];meteor=null;
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('pointermove',onPointer);removeEventListener('deviceorientation',onTilt);
    document.removeEventListener('scroll',onScroll,{capture:true});
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;},
    // The board camera: a pan of the board moves the far stars a little and the near ones a bit more.
    pan(x,y){pan.x=x*.5;pan.y=y*.5;if(canvas&&motion.matches){shift.x=pan.x;shift.y=pan.y;draw();}}
  };
}
