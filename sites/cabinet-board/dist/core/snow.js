// Live background "Снегопад": snow falling in several depth layers drawn on one canvas under the board.
// Far flakes are small, sharp and slow; near ones are big, soft and fast. Panning the board and moving
// the mouse shift the layers by their depth, so the snow has real parallax.
// Cheap by design: one canvas, pre-rendered flake sprites, at most 60 frames a second, nothing runs
// while the tab is hidden, and with "reduce motion" the snow is drawn once and stays still.

// depth: how strongly the layer follows a pan; r: radius, px; v: fall speed, px/s; a: opacity;
// soft: where the sprite starts to fade (1 sharp edge … 0 all blur); n: flakes per million px².
export const SNOW_LAYERS=[
  {depth:.12,r:[.9,1.6],v:[14,24],a:[.45,.7],soft:.7,n:130},
  {depth:.3,r:[1.7,2.8],v:[28,44],a:[.65,.9],soft:.55,n:90},
  {depth:.6,r:[3,4.6],v:[52,78],a:[.8,1],soft:.4,n:40},
  {depth:1.1,r:[9,16],v:[85,120],a:[.22,.38],soft:0,n:8}
];
const MARGIN=24,MAX_FLAKES=650,MIN_FRAME=1000/62;
const between=([low,high],rand)=>low+(high-low)*rand();

// The flakes for a field of the given size, layer by layer (the far ones are drawn first).
export function makeFlakes(width,height,rand=Math.random,layers=SNOW_LAYERS){
  const area=width*height/1e6,total=layers.reduce((sum,layer)=>sum+layer.n,0);
  const scale=Math.min(1,MAX_FLAKES/Math.max(1,total*area));
  return layers.map(layer=>{
    // A small phone screen still gets a few flakes of every layer.
    const count=Math.max(layer.n>10?12:2,Math.round(layer.n*area*scale));
    return Array.from({length:count},()=>({x:rand()*(width+2*MARGIN),y:rand()*(height+2*MARGIN),
      r:between(layer.r,rand),v:between(layer.v,rand),a:between(layer.a,rand),
      sway:6+rand()*16,freq:.4+rand()*.9,phase:rand()*Math.PI*2}));
  });
}
// One step of the fall: down by the flake's speed, sideways by the wind and its own swaying.
export function stepFlakes(flakes,layers,dt,time,width,height){
  const fieldW=width+2*MARGIN,fieldH=height+2*MARGIN;
  const wind=10*Math.sin(time*.05)+5*Math.sin(time*.13+1);
  flakes.forEach((layer,index)=>{const speed=.4+layers[index].depth;
    for(const flake of layer){
      flake.y+=flake.v*dt;
      flake.x+=(wind*speed+Math.sin(time*flake.freq+flake.phase)*flake.sway)*dt;
      if(flake.y>fieldH){flake.y-=fieldH;flake.x=Math.random()*fieldW;}
      flake.x=((flake.x%fieldW)+fieldW)%fieldW;
    }
  });
}
const wrap=(value,size)=>((value%size)+size)%size;

function sprite(soft){
  const size=64,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),half=size/2,glow=ctx.createRadialGradient(half,half,0,half,half,half);
  glow.addColorStop(0,'#fff');glow.addColorStop(soft*.9,'#fff');glow.addColorStop(soft*.9+(1-soft*.9)*.45,'rgba(255,255,255,.55)');glow.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,size,size);return canvas;
}

export function createSnow({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  let canvas=null,ctx=null,sprites=[],flakes=[],width=0,height=0,ratio=1,frame=0,last=0,time=0;
  // Parallax: where the layers should be (target) and where they are (eased towards the target).
  const pan={x:0,y:0},pointer={x:0,y:0},shift={x:0,y:0};

  function resize(){
    if(!canvas)return;
    const nextW=innerWidth,nextH=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.5:2);
    canvas.width=Math.round(nextW*ratio);canvas.height=Math.round(nextH*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    if(!flakes.length||Math.abs(nextW*nextH-width*height)>width*height*.25)flakes=makeFlakes(nextW,nextH);
    else{const sx=(nextW+2*MARGIN)/(width+2*MARGIN),sy=(nextH+2*MARGIN)/(height+2*MARGIN);
      flakes.forEach(layer=>layer.forEach(flake=>{flake.x*=sx;flake.y*=sy;}));}
    width=nextW;height=nextH;draw();
  }
  function draw(){
    if(!ctx)return;
    ctx.clearRect(0,0,width,height);
    const fieldW=width+2*MARGIN,fieldH=height+2*MARGIN;
    flakes.forEach((layer,index)=>{const {depth}=SNOW_LAYERS[index],image=sprites[index];
      const dx=shift.x*depth,dy=shift.y*depth;
      for(const flake of layer){
        const x=wrap(flake.x+dx,fieldW)-MARGIN,y=wrap(flake.y+dy,fieldH)-MARGIN,size=flake.r*2;
        ctx.globalAlpha=flake.a;ctx.drawImage(image,x-flake.r,y-flake.r,size,size);
      }
    });
    ctx.globalAlpha=1;
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<MIN_FRAME)return; // 120 Hz screens: 60 frames are plenty for snow.
    const dt=Math.min(.05,(now-last)/1000||0);last=now;time+=dt;
    const ease=Math.min(1,dt*5);
    shift.x+=(pan.x+pointer.x-shift.x)*ease;shift.y+=(pan.y+pointer.y-shift.y)*ease;
    stepFlakes(flakes,SNOW_LAYERS,dt,time,width,height);draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){shift.x=pan.x;shift.y=pan.y;draw();return;} // Still snow, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onPointer(event){
    if(event.pointerType!=='mouse')return;
    // The mouse nudges the layers a little: the nearer the layer, the more it moves.
    pointer.x=(event.clientX/width-.5)*-40;pointer.y=(event.clientY/height-.5)*-24;
  }
  // Phone: tilting the device moves the layers (Android gives the angles without asking).
  function onTilt(event){
    if(event.gamma==null||event.beta==null)return;
    const side=Math.max(-30,Math.min(30,event.gamma))/30,tilt=Math.max(-30,Math.min(30,event.beta-40))/30;
    pointer.x=side*-36;pointer.y=tilt*-24;
  }
  // The list view scrolls instead of panning: the snow follows the scroll, each layer at its own pace.
  function onScroll(event){
    const target=event.target===document?document.scrollingElement:event.target;
    if(!target||!(target===document.scrollingElement||target.id==='board'||target.matches?.('.main')))return;
    pan.y=-target.scrollTop*.5;if(motion.matches){shift.y=pan.y;draw();}
  }
  const onReduce=()=>{play();};
  function start(){
    if(canvas)return;
    canvas=document.createElement('canvas');canvas.className='snow-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');sprites=SNOW_LAYERS.map(layer=>sprite(layer.soft));
    root.prepend(canvas);flakes=[];width=height=0;shift.x=pan.x;shift.y=pan.y;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('pointermove',onPointer,{passive:true});addEventListener('deviceorientation',onTilt,{passive:true});
    document.addEventListener('scroll',onScroll,{capture:true,passive:true});motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=null;flakes=[];sprites=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('pointermove',onPointer);removeEventListener('deviceorientation',onTilt);
    document.removeEventListener('scroll',onScroll,{capture:true});motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;},
    // The board camera: a pan of the board moves the far snow a little and the near snow a lot.
    pan(x,y){pan.x=x*.5;pan.y=y*.5;if(canvas&&motion.matches){shift.x=pan.x;shift.y=pan.y;draw();}}
  };
}
