// Live background "Облака": fluffy clouds drifting across a summer sky. Clouds sit in three depth layers:
// small, pale and slow far away, big and quicker up close, so the sky has depth and is always visibly on
// the move. Panning the board, moving the mouse, scrolling the list or tilting the phone shifts the layers
// a little: quiet parallax, like the snow and the stars.
// Light theme: a bright day, blue above and hazy near the horizon, with the sun's glow in a corner.
// Dark theme: a moonlit night, blue-grey clouds with silver tops over a few stars.
// Cheap by design: each cloud is a soft picture painted once (a dozen shapes), the sky is cached, and the
// canvas runs at one pixel per screen pixel (clouds are soft, more would not show) at 30 frames a second;
// nothing runs while the tab is hidden, and with "reduce motion" the sky is drawn once and stays still.

// depth: how strongly the layer follows a pan; per: clouds per 1000 px of screen width; w: cloud width, px;
// y: where its middle may be, as a share of the screen height; speed: px/s; a: opacity.
export const CLOUD_LAYERS=[
  {depth:.04,per:3.2,w:[150,250],y:[.06,.5],speed:7,a:.62,flat:.6},
  {depth:.1,per:2,w:[270,430],y:[.12,.66],speed:15,a:.82,flat:.3},
  {depth:.2,per:1.1,w:[440,700],y:[.32,.9],speed:30,a:.95,flat:.1}
];
export const MARGIN=720;
const TAU=Math.PI*2,FRAME=1000/31,KINDS=6;
const between=([low,high],rand)=>low+(high-low)*rand();
const wrap=(value,size)=>((value%size)+size)%size;

/** The shapes of one cloud, in a box 1 wide and .5 high: round puffs heaped over a flat base. flat: 0 cumulus … 1 a thin streak. */
export function cloudPuffs(rand=Math.random,flat=0){
  const puffs=[],base=.4,count=9+Math.floor(rand()*5);
  for(let i=0;i<count;i++){
    const x=.14+.72*(i+rand()*.6)/count,bell=Math.sin(Math.PI*(x-.08)/.84);
    const r=(.07+.11*bell*(.6+.4*rand()))*(1-.55*flat);
    puffs.push({x,y:base-r*(.55+.35*rand())*(1-flat*.6),r});
  }
  // A few puffs on top make the cumulus heap; the streaks stay low.
  for(let i=0,top=Math.round(3*(1-flat));i<top;i++){const x=.32+.36*rand(),r=.08+.06*rand();puffs.push({x,y:base-.12-r*.5,r});}
  return puffs;
}
/** The clouds of a sky of the given size, layer by layer (the far ones first). */
export function makeClouds(width,height,rand=Math.random,layers=CLOUD_LAYERS){
  return layers.map(layer=>{
    const count=Math.max(2,Math.round(layer.per*(width+2*MARGIN)/1000)),field=width+2*MARGIN;
    return Array.from({length:count},(_,i)=>({x:field*(i+rand()*.8)/count,y:between(layer.y,rand),w:between(layer.w,rand),
      kind:Math.floor(rand()*KINDS),speed:layer.speed*(.8+.4*rand()),a:layer.a*(.85+.15*rand()),flip:rand()<.5}));
  });
}
/** Where a cloud's left edge is on screen at a moment: it drifts right and comes back round from the left. */
export function cloudX(cloud,time,width,shift=0){return wrap(cloud.x+cloud.speed*time+shift,width+2*MARGIN)-MARGIN;}

function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}
const LOOKS={
  light:{sky:[[0,'#2f7fd8'],[.45,'#67a8ea'],[.8,'#a9d0f3'],[1,'#dcecf8']],glow:'rgba(255,246,214,.75)',glowAt:[.86,.06],
    body:'255,255,255',shade:'rgba(160,180,212,.45)',rim:'rgba(255,250,235,.0)',stars:0,moon:0},
  dark:{sky:[[0,'#03081a'],[.5,'#0b1a3a'],[.85,'#182c54'],[1,'#22385f']],glow:'rgba(170,190,240,.22)',glowAt:[.8,.14],
    body:'150,164,198',shade:'rgba(28,36,64,.75)',rim:'rgba(225,232,255,.55)',stars:1,moon:1}
};

/** One cloud picture: soft white puffs, shaded grey underneath, lit from above. */
function cloudSprite(puffs,look,flat){
  const W=512,H=256,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d');
  for(const {x,y,r} of puffs){const px=x*W,py=y*W,pr=r*W*1.25,g=c.createRadialGradient(px,py,0,px,py,pr);
    g.addColorStop(0,`rgba(${look.body},.95)`);g.addColorStop(.6,`rgba(${look.body},.85)`);g.addColorStop(.82,`rgba(${look.body},.4)`);g.addColorStop(1,`rgba(${look.body},0)`);
    c.fillStyle=g;c.fillRect(px-pr,py-pr,pr*2,pr*2);}
  c.globalCompositeOperation='source-atop';
  const shade=c.createLinearGradient(0,H*.35,0,H*.8);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,look.shade);
  c.fillStyle=shade;c.fillRect(0,0,W,H);
  if(look.moon){const rim=c.createLinearGradient(0,H*.05,0,H*.45);rim.addColorStop(0,look.rim);rim.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=rim;c.fillRect(0,0,W,H);}
  if(flat>.4){c.globalCompositeOperation='destination-in';c.fillStyle='rgba(0,0,0,.8)';c.fillRect(0,0,W,H);}
  return canvas;
}

export function createClouds({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,scene=null,sprites=[],clouds=[];
  let width=0,height=0,frame=0,last=0,time=0,dark=false,look=LOOKS.light;
  const pan={x:0,y:0},pointer={x:0,y:0},shift={x:0,y:0};

  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;
    scene=document.createElement('canvas');scene.width=width;scene.height=height;
    const s=scene.getContext('2d');
    const sky=s.createLinearGradient(0,0,0,height);for(const [at,c] of look.sky)sky.addColorStop(at,c);
    s.fillStyle=sky;s.fillRect(0,0,width,height);
    const rand=seeded(11);
    if(look.stars){for(let i=0,n=Math.round(width*height/1e6*320);i<n;i++){s.globalAlpha=.15+rand()*.5;s.fillStyle='#dfe7ff';s.fillRect(rand()*width,rand()*height*.8,rand()<.85?1:1.5,rand()<.85?1:1.5);}s.globalAlpha=1;}
    const cx=width*look.glowAt[0],cy=height*look.glowAt[1],r=Math.max(width,height)*.5;
    const glow=s.createRadialGradient(cx,cy,0,cx,cy,r);glow.addColorStop(0,look.glow);glow.addColorStop(1,'rgba(255,255,255,0)');
    s.fillStyle=glow;s.fillRect(0,0,width,height);
    if(look.moon){const mr=Math.max(14,Math.min(width,height)*.03);s.fillStyle='#f4f1e2';s.beginPath();s.arc(cx,cy,mr,0,TAU);s.fill();}
    else{const haze=s.createLinearGradient(0,height*.7,0,height);haze.addColorStop(0,'rgba(255,255,255,0)');haze.addColorStop(1,'rgba(255,255,255,.35)');s.fillStyle=haze;s.fillRect(0,height*.7,width,height*.3);}
    // Cloud pictures: a few shapes per layer, painted once per theme.
    const shapes=seeded(5);
    sprites=CLOUD_LAYERS.map(layer=>Array.from({length:KINDS},()=>cloudSprite(cloudPuffs(shapes,layer.flat),look,layer.flat)));
  }
  function resize(){
    if(!canvas)return;
    const nextW=innerWidth,nextH=innerHeight;canvas.width=nextW;canvas.height=nextH;
    if(!clouds.length||Math.abs(nextW-width)>width*.25)clouds=makeClouds(nextW,nextH);
    width=nextW;height=nextH;paintScene();draw();
  }
  function draw(){
    if(!ctx||!scene)return;
    ctx.drawImage(scene,0,0);
    clouds.forEach((layer,index)=>{const {depth}=CLOUD_LAYERS[index],dx=shift.x*depth,dy=50*Math.tanh(shift.y*depth/50);
      for(const cloud of layer){
        const w=cloud.w,h=w/2,x=cloudX(cloud,time,width,dx),y=cloud.y*height-h*.55+dy;
        if(x>width||x+w<0)continue;
        ctx.globalAlpha=cloud.a;const sprite=sprites[index][cloud.kind];
        if(cloud.flip){ctx.save();ctx.translate(x+w,y);ctx.scale(-1,1);ctx.drawImage(sprite,0,0,w,h);ctx.restore();}
        else ctx.drawImage(sprite,x,y,w,h);
      }
    });
    ctx.globalAlpha=1;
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
    if(motion.matches){shift.x=pan.x;shift.y=pan.y;draw();return;} // A still sky, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onPointer(event){
    if(event.pointerType!=='mouse')return;
    pointer.x=(event.clientX/width-.5)*-80;pointer.y=(event.clientY/height-.5)*-30;
  }
  function onTilt(event){
    if(event.gamma==null||event.beta==null)return;
    const side=Math.max(-30,Math.min(30,event.gamma))/30,tilt=Math.max(-30,Math.min(30,event.beta-40))/30;
    pointer.x=side*-60;pointer.y=tilt*-26;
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
    canvas=document.createElement('canvas');canvas.className='clouds-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');root.prepend(canvas);clouds=[];width=height=0;time=0;shift.x=pan.x;shift.y=pan.y;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('pointermove',onPointer,{passive:true});addEventListener('deviceorientation',onTilt,{passive:true});
    document.addEventListener('scroll',onScroll,{capture:true,passive:true});
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=scene=null;clouds=[];sprites=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('pointermove',onPointer);removeEventListener('deviceorientation',onTilt);
    document.removeEventListener('scroll',onScroll,{capture:true});
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;},
    // The board camera: a pan moves the far clouds a little and the near ones a bit more.
    pan(x,y){pan.x=x*.5;pan.y=y*.3;if(canvas&&motion.matches){shift.x=pan.x;shift.y=pan.y;draw();}}
  };
}
