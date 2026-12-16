// Live background "Светлячки": fireflies over a meadow at dusk. Each firefly wanders on its own slow,
// looping path and lights up in short warm flashes, then glows faintly until the next one. They sit in
// three depth layers: the near ones are bigger, faster and pass in front of the tall grass, which sways
// in the wind. Panning the board, moving the mouse, scrolling the list or tilting the phone shifts the
// layers a little: quiet parallax, like the snow and the stars.
// Light theme: the last light of a summer evening, pink and gold above a dark tree line.
// Dark theme: a deep blue night with a moon, the meadow almost black, the fireflies brighter.
// Cheap by design: the sky, trees and meadow are one cached picture and the grass another; each firefly
// is one draw of a pre-rendered glow, at 30 frames a second; nothing runs while the tab is hidden, and with
// "reduce motion" the meadow is drawn once and stays still.

// depth: how strongly the layer follows a pan; n: fireflies per million px²; size: glow size, px;
// speed: how far it wanders, px; a: brightness of a flash.
export const FIREFLY_LAYERS=[
  {depth:.06,n:48,size:[16,22],speed:[22,40],a:.85},
  {depth:.14,n:28,size:[24,34],speed:[34,60],a:1},
  {depth:.28,n:7,size:[40,56],speed:[50,90],a:1}
];
export const MARGIN=80;
const TAU=Math.PI*2,FRAME=1000/31,MAX_FLIES=220;
const between=([low,high],rand)=>low+(high-low)*rand();
const wrap=(value,size)=>((value%size)+size)%size;
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));

/** The fireflies of a field of the given size, layer by layer (the far ones first). Most hover low, over the grass. */
export function makeFireflies(width,height,rand=Math.random,layers=FIREFLY_LAYERS){
  const area=width*height/1e6,total=layers.reduce((sum,layer)=>sum+layer.n,0);
  const scale=Math.min(1,MAX_FLIES/Math.max(1,total*area));
  return layers.map(layer=>{
    const count=Math.max(layer.n>10?12:3,Math.round(layer.n*area*scale)),reach=between(layer.speed,()=>.5);
    return Array.from({length:count},()=>{
      const ax=between(layer.speed,rand),ay=ax*(.35+.3*rand());
      // Home height: 40…95 % of the screen, thicker towards the grass.
      const y=height*(.4+.55*Math.sqrt(rand()));
      return {x:rand()*(width+2*MARGIN),y:clamp(y,ay,height-ay*.4),ax,ay,
        fx:.25+.35*rand(),fy:.3+.4*rand(),px:rand()*TAU,py:rand()*TAU,
        drift:(rand()-.5)*reach*.5, // A slow lean to one side, so the swarm never stands still.
        size:between(layer.size,rand),a:layer.a*(.75+.25*rand()),
        period:2.4+rand()*3.6,offset:rand()*8,flash:.9+rand()*.5,warm:rand()};
    });
  });
}
/** Where a firefly is at a moment, in field coordinates (x is not wrapped yet). */
export function fireflyAt(fly,time){
  return {x:fly.x+fly.drift*time+fly.ax*(Math.sin(time*fly.fx+fly.px)+.45*Math.sin(time*fly.fx*2.3+fly.px*1.7)),
    y:fly.y+fly.ay*(Math.sin(time*fly.fy+fly.py)+.35*Math.sin(time*fly.fy*1.9+fly.py*.6))/1.35};
}
/** How bright a firefly is: a soft flash of about a second every few seconds, a faint glow in between. */
export const EMBER=.2;
export function fireflyGlow(fly,time){
  const since=wrap(time+fly.offset,fly.period);
  const flash=since<fly.flash?Math.sin(Math.PI*since/fly.flash)**2:0;
  return EMBER+(1-EMBER)*flash;
}

function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}
const LOOKS={
  light:{sky:[[0,'#283567'],[.3,'#5b4f8c'],[.52,'#c77d86'],[.66,'#f2b07a'],[.72,'#f7cf8f']],sun:'rgba(255,214,150,.55)',
    trees:'#2a2c3a',meadow:['#3d4630','#1f2618'],grass:['#283120','#141a0e'],glow:['255,236,140','220,255,150'],moon:0,stars:0,fly:.9},
  dark:{sky:[[0,'#02040c'],[.35,'#071029'],[.6,'#0f1d3a'],[.72,'#1a2b45']],sun:'rgba(120,150,210,.16)',
    trees:'#03060a',meadow:['#0b140f','#040806'],grass:['#07100a','#020503'],glow:['230,255,140','190,255,160'],moon:1,stars:1,fly:1}
};
/** The height of the tree line, as a share of the screen, at a point: rounded crowns, some taller. */
export function treeLine(x,height){
  const crowns=Math.abs(Math.sin(x/38))*14+Math.abs(Math.sin(x/23+1.3))*9+Math.sin(x/170)*16+Math.sin(x/410+2)*22;
  return height*.66-crowns;
}

function glowSprite(rgb){
  const size=64,half=32,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(half,half,0,half,half,half);
  g.addColorStop(0,'rgba(255,255,235,1)');g.addColorStop(.1,`rgba(${rgb},1)`);g.addColorStop(.25,`rgba(${rgb},.5)`);
  g.addColorStop(.55,`rgba(${rgb},.14)`);g.addColorStop(1,`rgba(${rgb},0)`);
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);return canvas;
}

export function createFireflies({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,scene=null,grass=null,sprites=[],flies=[];
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,dark=false,look=LOOKS.light,grassTop=0;
  const pan={x:0,y:0},pointer={x:0,y:0},shift={x:0,y:0};

  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;
    sprites=look.glow.map(glowSprite);
    scene=document.createElement('canvas');scene.width=Math.round(width*ratio);scene.height=Math.round(height*ratio);
    const s=scene.getContext('2d');s.setTransform(ratio,0,0,ratio,0,0);
    const sky=s.createLinearGradient(0,0,0,height*.72);for(const [at,c] of look.sky)sky.addColorStop(at,c);
    s.fillStyle=sky;s.fillRect(0,0,width,height);
    const rand=seeded(7);
    if(look.stars){const count=Math.round(width*height/1e6*260);
      for(let i=0;i<count;i++){const x=rand()*width,y=rand()*height*.6;s.globalAlpha=(.15+rand()*.55)*(1-y/(height*.62));
        s.fillStyle='#e6ecff';s.fillRect(x,y,rand()<.85?.8:1.3,rand()<.85?.8:1.3);}
      s.globalAlpha=1;}
    // The low sun just gone (light) or the moon (dark), with a wide soft glow.
    const cx=width*(dark?.78:.3),cy=dark?height*.16:height*.66,r=Math.max(width,height)*(dark?.35:.55);
    const halo=s.createRadialGradient(cx,cy,0,cx,cy,r);halo.addColorStop(0,look.sun);halo.addColorStop(1,'rgba(0,0,0,0)');
    s.fillStyle=halo;s.fillRect(0,0,width,height);
    if(look.moon){const mr=Math.max(14,Math.min(width,height)*.028);
      s.fillStyle='#f3f0dc';s.beginPath();s.arc(cx,cy,mr,0,TAU);s.fill();
      s.fillStyle='rgba(180,175,150,.25)';for(const [dx,dy,k] of [[-.3,-.2,.22],[.25,.15,.18],[-.05,.35,.12]]){s.beginPath();s.arc(cx+dx*mr,cy+dy*mr,mr*k,0,TAU);s.fill();}}
    // Trees on the far side of the meadow.
    s.fillStyle=look.trees;s.beginPath();s.moveTo(0,height);for(let x=0;x<=width+8;x+=8)s.lineTo(x,treeLine(x,height));s.lineTo(width,height);s.fill();
    // The meadow, a little lighter where it meets the trees.
    const top=height*.68,field=s.createLinearGradient(0,top,0,height);field.addColorStop(0,look.meadow[0]);field.addColorStop(1,look.meadow[1]);
    s.fillStyle=field;s.beginPath();s.moveTo(0,top+6);for(let x=0;x<=width+40;x+=40)s.quadraticCurveTo(x+20,top-4+Math.sin(x/97)*5,x+40,top+Math.sin(x/61)*4);
    s.lineTo(width,height);s.lineTo(0,height);s.fill();
    // Far grass: short blades along the meadow, still.
    s.strokeStyle=look.grass[0];s.lineWidth=1;s.globalAlpha=.8;
    for(let i=0,n=Math.round(width/3);i<n;i++){const x=rand()*width,y=top+rand()*(height-top),h=4+rand()*10*(y-top)/(height-top+1)+3;
      s.beginPath();s.moveTo(x,y);s.quadraticCurveTo(x+(rand()-.5)*4,y-h*.6,x+(rand()-.5)*6,y-h);s.stroke();}
    s.globalAlpha=1;
    // Near grass: tall blades and a few seed heads, its own picture so it can sway.
    grassTop=height*.74;const gh=height-grassTop;
    grass=document.createElement('canvas');grass.width=Math.round((width+40)*ratio);grass.height=Math.round(gh*ratio);
    const g=grass.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);g.translate(20,0);
    for(let i=0,n=Math.round(width/2.2);i<n;i++){
      const x=rand()*width,tall=rand()<.12,h=gh*(tall?.75+rand()*.25:.25+rand()*.45),lean=(rand()-.5)*h*.35;
      g.strokeStyle=look.grass[rand()<.5?0:1];g.lineWidth=tall?1.6:1+rand()*1.6;g.lineCap='round';
      g.beginPath();g.moveTo(x,gh+2);g.quadraticCurveTo(x+lean*.2,gh-h*.55,x+lean,gh-h);g.stroke();
      if(tall&&rand()<.5){g.fillStyle=look.grass[1];g.beginPath();g.ellipse(x+lean,gh-h-3,1.8,4.5,lean/h,0,TAU);g.fill();}
    }
  }
  function resize(){
    if(!canvas)return;
    const nextW=innerWidth,nextH=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.25:1.5);
    canvas.width=Math.round(nextW*ratio);canvas.height=Math.round(nextH*ratio);
    if(!flies.length||Math.abs(nextW*nextH-width*height)>width*height*.25)flies=makeFireflies(nextW,nextH);
    else{const sx=(nextW+2*MARGIN)/(width+2*MARGIN),sy=nextH/height;flies.forEach(layer=>layer.forEach(fly=>{fly.x*=sx;fly.y*=sy;}));}
    width=nextW;height=nextH;paintScene();draw();
  }
  function drawLayer(index){
    const {depth}=FIREFLY_LAYERS[index],dx=shift.x*depth,dy=60*Math.tanh(shift.y*depth/60),fieldW=width+2*MARGIN,still=motion.matches;
    for(const fly of flies[index]){
      const at=fireflyAt(fly,time),x=wrap(at.x+dx,fieldW)-MARGIN,y=at.y+dy;
      if(x<-40||x>width+40||y<-40||y>height+40)continue;
      const light=(still?.35+.65*(fly.warm>.6):fireflyGlow(fly,time))*fly.a*look.fly,size=fly.size*(.75+.45*light);
      ctx.globalAlpha=clamp(light);ctx.drawImage(sprites[fly.warm<.55?0:1],x-size/2,y-size/2,size,size);
    }
  }
  function draw(){
    if(!ctx||!scene)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scene,0,0);ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.globalCompositeOperation='lighter';drawLayer(0);drawLayer(1);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    // The wind leans the tall grass from its roots, slow gusts with a little flutter.
    const wind=motion.matches?0:.05*Math.sin(time*.55)+.025*Math.sin(time*1.7+1)+.03;
    ctx.save();ctx.translate(-20,height);ctx.transform(1,0,-wind,1,0,0);ctx.drawImage(grass,0,-(height-grassTop),width+40,height-grassTop);ctx.restore();
    ctx.globalCompositeOperation='lighter';drawLayer(2);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<FRAME)return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;time+=dt;
    const ease=Math.min(1,dt*4);shift.x+=(pan.x+pointer.x-shift.x)*ease;shift.y+=(pan.y+pointer.y-shift.y)*ease;
    draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){shift.x=pan.x;shift.y=pan.y;draw();return;} // A still evening, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onPointer(event){
    if(event.pointerType!=='mouse')return;
    pointer.x=(event.clientX/width-.5)*-60;pointer.y=(event.clientY/height-.5)*-30;
  }
  function onTilt(event){
    if(event.gamma==null||event.beta==null)return;
    const side=Math.max(-30,Math.min(30,event.gamma))/30,tilt=Math.max(-30,Math.min(30,event.beta-40))/30;
    pointer.x=side*-50;pointer.y=tilt*-26;
  }
  function onScroll(event){
    const target=event.target===document?document.scrollingElement:event.target;
    if(!target||!(target===document.scrollingElement||target.id==='board'||target.matches?.('.main')))return;
    pan.y=-target.scrollTop*.3;if(motion.matches){shift.y=pan.y;draw();}
  }
  function onTheme(){if(canvas&&dark!==isDark()){paintScene();draw();}}
  const onReduce=()=>{play();};
  function start(){
    if(canvas)return;
    canvas=document.createElement('canvas');canvas.className='fireflies-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');root.prepend(canvas);flies=[];width=height=0;time=Math.random()*20;shift.x=pan.x;shift.y=pan.y;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('pointermove',onPointer,{passive:true});addEventListener('deviceorientation',onTilt,{passive:true});
    document.addEventListener('scroll',onScroll,{capture:true,passive:true});
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=scene=grass=null;flies=[];sprites=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('pointermove',onPointer);removeEventListener('deviceorientation',onTilt);
    document.removeEventListener('scroll',onScroll,{capture:true});
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;},
    // The board camera: a pan moves the far fireflies a little and the near ones a bit more (up and down only a little, so they stay over the meadow).
    pan(x,y){pan.x=x*.5;pan.y=y*.3;if(canvas&&motion.matches){shift.x=pan.x;shift.y=pan.y;draw();}}
  };
}
