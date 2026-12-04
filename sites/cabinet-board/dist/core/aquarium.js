// Live background "Аквариум": fish of several kinds swim in three depth layers of a lit aquarium.
// Far fish are small, slow and hazy; near ones are big and sharp. Sand, stones, swaying plants, light
// rays and bubbles sit at their own depths, so panning the board, moving the mouse, scrolling the list
// or tilting the phone moves every layer at its own pace: real parallax, like the snow.
// Cheap by design: one canvas, fish bodies pre-rendered once per kind (only the tail is drawn live),
// the water and the sand strips cached, at most 60 frames a second, nothing runs while the tab is
// hidden, and with "reduce motion" the aquarium is drawn once and stays still.

// depth: how strongly the layer follows a pan; len: fish length, px; v: swim speed, px/s;
// n: fish per million px²; school: neon tetras swimming together (0 = no school); band: where they swim (share of height).
export const FISH_LAYERS=[
  {depth:.18,len:[20,30],v:[12,22],n:6,school:11,band:[.08,.7],kinds:['clown','tang','gold','angel','betta']},
  {depth:.45,len:[44,70],v:[22,38],n:5,school:8,band:[.1,.72],kinds:['clown','tang','gold','angel','betta']},
  {depth:1,len:[120,170],v:[34,52],n:1.3,school:0,band:[.16,.66],kinds:['clown','tang','angel','gold','betta']}
];
export const FISH_KINDS=['clown','tetra','angel','tang','gold','betta'];
export const MARGIN=240;
const MAX_FISH=70,MIN_FRAME=1000/62,SPRITE=256,TAU=Math.PI*2;
const between=([low,high],rand)=>low+(high-low)*rand();
const wrap=(value,size)=>((value%size)+size)%size;
// The shortest way from a to b on a ring of the given size (fish wrap around the field).
const toward=(from,to,size)=>{const d=wrap(to-from,size);return d>size/2?d-size:d;};

// The fish of a field of the given size, layer by layer (the far ones are drawn first).
export function makeFish(width,height,rand=Math.random,layers=FISH_LAYERS){
  const area=width*height/1e6,fieldW=width+2*MARGIN;
  const total=layers.reduce((sum,layer)=>sum+layer.n*area+layer.school,0);
  const scale=Math.min(1,MAX_FISH/Math.max(1,total));
  return layers.map(layer=>{
    const fish=[],[top,bottom]=layer.band;
    const one=extra=>{const dir=rand()<.5?-1:1,y=height*(top+(bottom-top)*rand());
      return {kind:layer.kinds[Math.floor(rand()*layer.kinds.length)],len:between(layer.len,rand),v:between(layer.v,rand),
        x:rand()*fieldW,y,ty:y,dir,f:dir,pitch:0,amp:2+rand()*5,freq:.5+rand()*.7,phase:rand()*TAU,
        tail:rand()*TAU,tailF:5+rand()*4,leader:-1,ox:0,oy:0,...extra};};
    // A phone still gets a couple of fish in every layer.
    const count=Math.max(layer.n>2?3:1,Math.round(layer.n*area*scale));
    for(let i=0;i<count;i++)fish.push(one());
    if(layer.school){
      const lead=one({kind:'tetra',len:between(layer.len,rand)*.7,v:between(layer.v,rand)*1.2});lead.tailF=9;fish.push(lead);
      const leader=fish.length-1,size=Math.max(5,Math.round(layer.school*Math.min(1,scale*1.2)));
      for(let i=1;i<size;i++){
        // Members keep a loose place behind and around the leader.
        const ox=lead.len*(.9+rand()*3.2),oy=(rand()-.5)*lead.len*2.6;
        fish.push({...lead,len:lead.len*(.85+rand()*.3),x:wrap(lead.x-lead.dir*ox,fieldW),y:lead.y+oy,ty:lead.y+oy,
          phase:rand()*TAU,tail:rand()*TAU,tailF:9+rand()*3,leader,ox,oy});
      }
    }
    return fish;
  });
}

// One step of swimming: along the fish's way, turning round now and then, drifting up and down
// inside its band; tetras follow their leader. x wraps around the field, y never leaves the band.
export function stepFish(layers,specs,dt,time,width,height,rand=Math.random){
  const fieldW=width+2*MARGIN;
  layers.forEach((fish,index)=>{const [top,bottom]=specs[index].band,low=height*top,high=height*bottom;
    for(const one of fish){
      const y0=one.y;
      if(one.leader>=0){
        const lead=fish[one.leader];one.dir=lead.dir;
        const pull=Math.min(1,dt*1.6);
        one.x=wrap(one.x+lead.dir*lead.v*dt*.9+toward(one.x,lead.x-lead.dir*one.ox,fieldW)*pull,fieldW);
        one.y+=(Math.max(low,Math.min(high,lead.y+one.oy))-one.y)*pull;
      }else{
        if(rand()<dt*.025)one.dir=-one.dir; // Now and then a fish turns round.
        const speed=one.v*(.75+.35*Math.sin(time*.3+one.phase))*Math.max(.2,Math.abs(one.f));
        one.x=wrap(one.x+one.dir*speed*dt,fieldW);
        if(Math.abs(one.ty-one.y)<3||rand()<dt*.04)one.ty=low+(high-low)*rand();
        one.ty=Math.max(low,Math.min(high,one.ty));
        one.y+=Math.sign(one.ty-one.y)*Math.min(Math.abs(one.ty-one.y),one.v*.35*dt);
      }
      one.y=Math.max(low,Math.min(high,one.y));
      // Facing: eases through 0 when the fish turns, which reads as the fish turning its body.
      one.f+=Math.sign(one.dir-one.f)*Math.min(Math.abs(one.dir-one.f),dt*2.6);
      const rise=(one.y-y0)/Math.max(dt,1e-3)/Math.max(8,one.v);
      one.pitch+=(Math.max(-.35,Math.min(.35,rise*.6))-one.pitch)*Math.min(1,dt*3);
      one.tail+=dt*one.tailF;
    }
  });
}

// Bubbles rise from two airstones and here and there from the sand, wobbling as they go.
export function makeBubbles(width,height,rand=Math.random){
  const fieldW=width+2*MARGIN,count=Math.round(Math.min(60,18+width*height/1e6*18));
  const sources=[fieldW*(.22+rand()*.1),fieldW*(.68+rand()*.1)];
  const bubbles=Array.from({length:count},(_,i)=>({src:i%3===2?-1:i%2,x:0,y:rand()*height,r:1.5+rand()*3.5,v:40+rand()*50,phase:rand()*TAU}));
  bubbles.forEach(bubble=>{bubble.x=bubble.src<0?rand()*fieldW:sources[bubble.src]+(rand()-.5)*10;});
  return {sources,bubbles};
}
export function stepBubbles(state,dt,time,width,height,rand=Math.random){
  const fieldW=width+2*MARGIN;
  for(const bubble of state.bubbles){
    bubble.y-=bubble.v*dt*(1+bubble.r*.08);
    bubble.x=wrap(bubble.x+Math.sin(time*3+bubble.phase)*bubble.r*4*dt,fieldW);
    if(bubble.y<-12){bubble.y=height*(.86+rand()*.06);bubble.r=1.5+rand()*3.5;
      bubble.x=bubble.src<0?rand()*fieldW:state.sources[bubble.src]+(rand()-.5)*10;}
  }
}

// The sand line: gentle dunes that repeat exactly every `period` px, so the strip wraps without a seam.
export function sandLine(x,period,base,amp,seed=0){
  return base+amp*(.55*Math.sin(TAU*2*x/period+seed)+.3*Math.sin(TAU*5*x/period+seed*2.1)+.15*Math.sin(TAU*11*x/period+seed*3.7));
}

// ───────── Look: light theme = a bright tropical tank by day, dark theme = the tank at night under blue light ─────────
const LOOKS={
  light:{water:['#a6ecf2','#3bb3cc','#167c9b','#0b5a78'],glow:'rgba(255,255,240,.45)',veil:'40,150,182',veils:[.42,.12,0],
    sand:['#f1dcae','#d9bd85'],farSand:['#8fcdd0','#6fb2bb'],stone:['#8b989b','#5b6a70'],farStone:['#6fa9b3','#5a95a2'],
    plants:['#4cb860','#2f9450','#86cf62','#d0623f','#3aa38a'],farPlants:['#4aa596','#3f9488'],rays:.16,bubble:'rgba(255,255,255,.75)',dim:0},
  dark:{water:['#0c3358','#0a2647','#061733','#030c1d'],glow:'rgba(90,150,255,.28)',veil:'4,16,40',veils:[.55,.2,0],
    sand:['#3b4560','#2a3249'],farSand:['#1a2d4b','#15253f'],stone:['#2f3a52','#1d2538'],farStone:['#1a2a46','#14223a'],
    plants:['#1f6a55','#185444','#2b7a52','#6b2f4a','#1d6470'],farPlants:['#163f4f','#123646'],rays:.06,bubble:'rgba(170,205,255,.55)',dim:.18}
};

// ───────── Fish bodies, drawn once per kind into sprites (length 1, nose at +.5, tail root at -.32) ─────────
function bodyPath(ctx,h,hb=h){
  ctx.beginPath();ctx.moveTo(.5,0);
  ctx.bezierCurveTo(.48,-h*.75,.14,-h*1.08,-.1,-h*.82);
  ctx.bezierCurveTo(-.22,-h*.66,-.3,-h*.34,-.33,-.045);
  ctx.lineTo(-.33,.045);
  ctx.bezierCurveTo(-.3,hb*.34,-.22,hb*.66,-.1,hb*.82);
  ctx.bezierCurveTo(.14,hb*1.08,.48,hb*.75,.5,0);ctx.closePath();
}
function fin(ctx,points,fill){ctx.beginPath();ctx.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=6)ctx.bezierCurveTo(...points.slice(i,i+6));ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
function eye(ctx,x,y,r){
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  ctx.fillStyle='#111';ctx.beginPath();ctx.arc(x+r*.15,y,r*.62,0,TAU);ctx.fill();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x+r*.35,y-r*.3,r*.22,0,TAU);ctx.fill();
}
function shade(ctx,h,hb){
  const g=ctx.createLinearGradient(0,-h,0,hb);g.addColorStop(0,'rgba(0,0,0,.22)');g.addColorStop(.45,'rgba(0,0,0,0)');g.addColorStop(.8,'rgba(255,255,255,.12)');g.addColorStop(1,'rgba(255,255,255,.22)');
  ctx.fillStyle=g;ctx.fillRect(-.5,-h,1.1,h+hb);
}
const KIND={
  clown:{h:.25,tail:'fan',tailColor:'#ff7a1c',edge:'#2a1306',draw(ctx){
    const h=.25;
    fin(ctx,[.05,-.2,.0,-.34,-.2,-.36,-.26,-.2],'#ff8a2a');fin(ctx,[-.02,.2,-.06,.32,-.2,.32,-.24,.16],'#ff8a2a');
    bodyPath(ctx,h);ctx.save();ctx.clip();
    const g=ctx.createLinearGradient(.5,0,-.33,0);g.addColorStop(0,'#ff9a3c');g.addColorStop(1,'#f0600e');ctx.fillStyle=g;ctx.fillRect(-.5,-.5,1.1,1);
    ctx.lineWidth=.014;ctx.strokeStyle='#1d0c04';
    for(const [x,w,bend] of [[.25,.06,.04],[-.01,.09,.05],[-.27,.04,.02]]){
      ctx.beginPath();ctx.moveTo(x-w+bend,-.4);ctx.quadraticCurveTo(x-w-bend,0,x-w+bend,.4);ctx.lineTo(x+w+bend,.4);ctx.quadraticCurveTo(x+w-bend,0,x+w+bend,-.4);ctx.closePath();
      ctx.fillStyle='#fffaf2';ctx.fill();ctx.stroke();}
    shade(ctx,h,h);ctx.restore();
    fin(ctx,[.16,.07,.1,.16,.02,.18,.0,.12],'rgba(255,150,60,.95)');
    eye(ctx,.38,-.04,.045);}},
  tetra:{h:.13,hb:.15,tail:'fork',tailColor:'rgba(225,235,245,.55)',draw(ctx){
    const h=.13,hb=.15;
    fin(ctx,[-.05,-.12,-.1,-.24,-.18,-.24,-.2,-.1],'rgba(225,235,245,.55)');
    bodyPath(ctx,h,hb);ctx.save();ctx.clip();
    ctx.fillStyle='#c9d6e2';ctx.fillRect(-.5,-.5,1.1,1);
    ctx.fillStyle='#e43a4f';ctx.fillRect(-.36,.0,.4,.3);
    const g=ctx.createLinearGradient(.45,0,-.3,0);g.addColorStop(0,'#3fe9ff');g.addColorStop(1,'#2f6dff');
    ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(.42,-.04);ctx.quadraticCurveTo(.1,-.075,-.33,-.04);ctx.lineTo(-.33,.0);ctx.quadraticCurveTo(.1,-.015,.42,-.01);ctx.fill();
    shade(ctx,h,hb);ctx.restore();
    eye(ctx,.37,-.03,.042);}},
  angel:{h:.33,tail:'fan',tailColor:'rgba(225,228,236,.75)',draw(ctx){
    const h=.33;
    // Tall fins, with the body's dark bars running on into them.
    for(const s of [-1,1]){ctx.save();fin(ctx,[.2,.26*s,.05,.52*s,-.12,.74*s,-.2,.72*s,-.18,.5*s,-.25,.28*s,-.3,.12*s],'rgba(220,224,232,.85)');ctx.clip();
      ctx.fillStyle='rgba(38,38,48,.7)';for(const [x,w] of [[.08,.06],[-.15,.05]]){ctx.beginPath();ctx.moveTo(x+.07,-.8);ctx.lineTo(x+w+.07,-.8);ctx.lineTo(x+w-.05,.8);ctx.lineTo(x-.05,.8);ctx.fill();}
      ctx.restore();}
    bodyPath(ctx,h);ctx.save();ctx.clip();
    const g=ctx.createLinearGradient(0,-h,0,h);g.addColorStop(0,'#c9ccd4');g.addColorStop(.5,'#f2f3f6');g.addColorStop(1,'#d9dbe2');ctx.fillStyle=g;ctx.fillRect(-.5,-.5,1.1,1);
    ctx.fillStyle='rgba(38,38,48,.82)';
    for(const [x,w] of [[.33,.03],[.08,.06],[-.15,.05]]){ctx.beginPath();ctx.moveTo(x+.07,-.8);ctx.lineTo(x+w+.07,-.8);ctx.lineTo(x+w-.05,.8);ctx.lineTo(x-.05,.8);ctx.fill();}
    ctx.fillStyle='rgba(255,200,90,.35)';ctx.beginPath();ctx.ellipse(.3,-.14,.12,.08,0,0,TAU);ctx.fill();
    shade(ctx,h,h);ctx.restore();
    // Long feelers under the chin.
    ctx.strokeStyle='rgba(230,232,240,.8)';ctx.lineWidth=.012;ctx.beginPath();ctx.moveTo(.22,.18);ctx.quadraticCurveTo(.12,.45,-.05,.62);ctx.stroke();
    eye(ctx,.39,-.06,.045);}},
  tang:{h:.3,tail:'fan',tailColor:'#ffd21f',draw(ctx){
    const h=.3;
    fin(ctx,[.3,-.24,.1,-.38,-.2,-.36,-.3,-.16],'#1f5fd8');fin(ctx,[.15,.26,0,.36,-.2,.34,-.3,.15],'#1f5fd8');
    bodyPath(ctx,h);ctx.save();ctx.clip();
    const g=ctx.createLinearGradient(.5,-.2,-.3,.2);g.addColorStop(0,'#3b8bff');g.addColorStop(1,'#1747c9');ctx.fillStyle=g;ctx.fillRect(-.5,-.5,1.1,1);
    ctx.fillStyle='#0a1030';ctx.beginPath();ctx.moveTo(.34,-.1);ctx.bezierCurveTo(.2,-.32,-.1,-.2,-.3,-.07);ctx.lineTo(-.33,.02);ctx.bezierCurveTo(-.2,-.02,-.05,-.1,0,-.02);
    ctx.bezierCurveTo(.08,.06,.2,.02,.26,-.04);ctx.bezierCurveTo(.2,-.12,.08,-.16,.04,-.14);ctx.bezierCurveTo(.16,-.2,.28,-.16,.34,-.1);ctx.fill();
    ctx.fillStyle='#ffd21f';ctx.beginPath();ctx.moveTo(-.33,-.05);ctx.lineTo(-.24,0);ctx.lineTo(-.33,.05);ctx.fill();
    shade(ctx,h,h);ctx.restore();
    ctx.strokeStyle='#0a1030';ctx.lineWidth=.02;ctx.beginPath();ctx.moveTo(.3,-.24);ctx.quadraticCurveTo(.05,-.4,-.28,-.17);ctx.stroke();
    eye(ctx,.38,-.06,.042);}},
  gold:{h:.27,hb:.3,tail:'veil',tailColor:'rgba(255,150,50,.9)',draw(ctx){
    const h=.27,hb=.3;
    fin(ctx,[.1,-.24,.02,-.44,-.18,-.42,-.24,-.2],'rgba(255,155,55,.92)');fin(ctx,[-.06,.26,-.12,.42,-.22,.4,-.24,.2],'rgba(255,155,55,.9)');
    bodyPath(ctx,h,hb);ctx.save();ctx.clip();
    const g=ctx.createLinearGradient(0,-h,0,hb);g.addColorStop(0,'#ff8a1c');g.addColorStop(.6,'#ffb43a');g.addColorStop(1,'#ffd27a');ctx.fillStyle=g;ctx.fillRect(-.5,-.5,1.1,1);
    ctx.strokeStyle='rgba(180,80,0,.25)';ctx.lineWidth=.012;
    for(let i=0;i<7;i++)for(let j=0;j<6;j++){const x=.2-i*.07+(j%2)*.035,y=-.2+j*.08;ctx.beginPath();ctx.arc(x,y,.04,-1.2,1.2);ctx.stroke();}
    shade(ctx,h,hb);ctx.restore();
    fin(ctx,[.18,.12,.12,.24,.04,.26,.02,.16],'rgba(255,170,70,.8)');
    eye(ctx,.37,-.05,.05);}},
  betta:{h:.17,hb:.17,tail:'veil',tailColor:'rgba(200,20,80,.8)',draw(ctx){
    const h=.17;
    fin(ctx,[.0,-.15,-.1,-.42,-.32,-.48,-.36,-.12],'rgba(150,20,120,.85)');
    fin(ctx,[.15,.15,.05,.5,-.25,.6,-.36,.12],'rgba(180,20,90,.85)');
    bodyPath(ctx,h);ctx.save();ctx.clip();
    const g=ctx.createLinearGradient(.5,0,-.33,0);g.addColorStop(0,'#d62a4a');g.addColorStop(1,'#7c1a8f');ctx.fillStyle=g;ctx.fillRect(-.5,-.5,1.1,1);
    ctx.fillStyle='rgba(80,160,255,.35)';ctx.beginPath();ctx.ellipse(-.05,-.02,.22,.06,0,0,TAU);ctx.fill();
    shade(ctx,h,h);ctx.restore();
    fin(ctx,[.22,.06,.14,.2,.06,.22,.06,.12],'rgba(230,60,90,.85)');
    eye(ctx,.38,-.035,.04);}}
};
function fishSprite(kind){
  // The sprite covers x -.42….58 and y -.8….8 of a fish of length 1.
  const canvas=document.createElement('canvas');canvas.width=SPRITE;canvas.height=Math.round(SPRITE*1.6);
  const ctx=canvas.getContext('2d');ctx.setTransform(SPRITE,0,0,SPRITE,.42*SPRITE,.8*SPRITE);
  KIND[kind].draw(ctx);return canvas;
}
function tail(ctx,kind,wag,wave){
  const spec=KIND[kind];ctx.save();ctx.translate(-.31,0);ctx.rotate(wag);ctx.fillStyle=spec.tailColor;ctx.beginPath();
  if(spec.tail==='fork'){ctx.moveTo(.01,-.04);ctx.lineTo(-.17,-.15);ctx.lineTo(-.1,0);ctx.lineTo(-.17,.15);ctx.lineTo(.01,.04);}
  else if(spec.tail==='fan'){const s=kind==='angel'?1.25:1;
    ctx.moveTo(.01,-.05);ctx.quadraticCurveTo(-.1*s,-.2*s,-.2*s,-.22*s+wave*.3);ctx.quadraticCurveTo(-.15*s,0,-.2*s,.22*s+wave*.3);ctx.quadraticCurveTo(-.1*s,.2*s,.01,.05);}
  else{ctx.moveTo(.01,-.05);ctx.bezierCurveTo(-.12,-.34,-.4,-.36,-.46,-.12+wave);ctx.quadraticCurveTo(-.32,0+wave*.6,-.46,.14+wave);ctx.bezierCurveTo(-.4,.38,-.12,.32,.01,.05);}
  ctx.closePath();ctx.fill();
  if(spec.edge){ctx.strokeStyle=spec.edge;ctx.lineWidth=.016;ctx.stroke();}
  ctx.restore();
}

// ───────── Plants: blades of weed rooted in the sand, swaying with the water ─────────
export function makePlants(fieldW,rand=Math.random){
  const group=(count,height,width)=>Array.from({length:count},()=>{const x=rand()*fieldW,blades=3+Math.floor(rand()*5),colour=Math.floor(rand()*5);
    return {x,colour,blades:Array.from({length:blades},()=>({dx:(rand()-.5)*width*3,h:between(height,rand),w:width*(.6+rand()*.8),lean:(rand()-.5)*.5,phase:rand()*TAU,freq:.4+rand()*.5}))};});
  return {far:group(Math.round(fieldW/140),[50,130],5),mid:group(Math.round(fieldW/260),[120,320],11),near:group(Math.max(2,Math.round(fieldW/900)),[260,480],22)};
}
function blade(ctx,x,y,b,time,colour){
  const sway=Math.sin(time*b.freq+b.phase+x*.004)*.35,steps=8,left=[],right=[];
  let px=x+b.dx,py=y,angle=-Math.PI/2+b.lean*.4;
  for(let i=0;i<=steps;i++){const t=i/steps,w=b.w*(1-t*.85)*(.6+.4*Math.sin(t*Math.PI+.4));
    const nx=Math.cos(angle+Math.PI/2)*w/2,ny=Math.sin(angle+Math.PI/2)*w/2;left.push(px+nx,py+ny);right.push(px-nx,py-ny);
    angle+=(b.lean*.25+sway*t)*.28;px+=Math.cos(angle)*b.h/steps;py+=Math.sin(angle)*b.h/steps;}
  ctx.beginPath();ctx.moveTo(left[0],left[1]);for(let i=2;i<left.length;i+=2)ctx.lineTo(left[i],left[i+1]);ctx.lineTo(px,py);
  for(let i=right.length-2;i>=0;i-=2)ctx.lineTo(right[i],right[i+1]);ctx.closePath();ctx.fillStyle=colour;ctx.fill();
}

export function createAquarium({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  let canvas=null,ctx=null,water=null,farBed=null,nearBed=null,sprites={},fish=[],bubbles=null,plants=null,rays=[];
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,look=LOOKS.light,dark=null;
  const pan={x:0,y:0},pointer={x:0,y:0},shift={x:0,y:0};
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  const field=()=>width+2*MARGIN;
  // Up and down the parallax is kept small: the tank has a floor, so it must not slide off the screen.
  const lift=y=>48*Math.tanh(y/260);
  const offscreen=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));const x=c.getContext('2d');x.setTransform(ratio,0,0,ratio,0,0);return [c,x];};

  function paintWater(){
    let c;[water,c]=offscreen(width,height);
    const g=c.createLinearGradient(0,0,0,height);look.water.forEach((colour,i)=>g.addColorStop(i/(look.water.length-1),colour));
    c.fillStyle=g;c.fillRect(0,0,width,height);
    const glow=c.createRadialGradient(width*.35,-height*.1,0,width*.35,-height*.1,height*.9);glow.addColorStop(0,look.glow);glow.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=glow;c.fillRect(0,0,width,height);
  }
  // One sand strip per depth, as wide as the field and seamless, with its stones baked in.
  function paintBed(base,amp,seed,colours,stones,count,size){
    const top=base-amp-size*1.2,stripH=height+90-top,P=field();
    const [bed,c]=offscreen(P,stripH);c.translate(0,-top);
    let state=seed*977+1;const rand=()=>(state=state*16807%2147483647)/2147483647;
    // Stones first, half sunk in the sand; each drawn at x and x±P, so the seam has no cut.
    for(let i=0;i<count;i++){const x=rand()*P,r=size*(.4+rand()*.8),y=sandLine(x,P,base,amp,seed)+r*.15,sq=.55+rand()*.3;
      for(const at of [x-P,x,x+P]){const g=c.createRadialGradient(at-r*.3,y-r*.5,r*.1,at,y,r);g.addColorStop(0,stones[0]);g.addColorStop(1,stones[1]);
        c.fillStyle=g;c.beginPath();c.ellipse(at,y,r,r*sq,(rand()-.5)*.3,0,TAU);c.fill();}}
    const g=c.createLinearGradient(0,base-amp,0,height+90);g.addColorStop(0,colours[0]);g.addColorStop(1,colours[1]);
    c.fillStyle=g;c.beginPath();c.moveTo(0,height+90);
    for(let x=0;x<=P;x+=8)c.lineTo(x,sandLine(x,P,base,amp,seed));c.lineTo(P,height+90);c.closePath();c.fill();
    // A few pebbles and grains on top.
    c.fillStyle='rgba(255,255,255,.12)';
    for(let i=0;i<P/6;i++){const x=rand()*P,y=sandLine(x,P,base,amp,seed)+4+rand()*(height+80-base);c.fillRect(x,y,1.5,1.5);}
    return {canvas:bed,top,P};
  }
  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;paintWater();
    farBed=paintBed(height*.8,10,1,look.farSand,look.farStone,Math.round(field()/260),26);
    nearBed=paintBed(height*.9,16,2,look.sand,look.stone,Math.round(field()/420),48);
  }
  function resize(){
    if(!canvas)return;
    const nextW=innerWidth,nextH=innerHeight;ratio=Math.min(devicePixelRatio||1,coarse.matches?1.5:2);
    canvas.width=Math.round(nextW*ratio);canvas.height=Math.round(nextH*ratio);
    if(!fish.length||Math.abs(nextW*nextH-width*height)>width*height*.25||Math.abs(nextW-width)>200){
      width=nextW;height=nextH;fish=makeFish(width,height);bubbles=makeBubbles(width,height);plants=makePlants(field());
      rays=Array.from({length:6},(_,i)=>({x:(i+.3+Math.random()*.4)/6,w:30+Math.random()*90,phase:Math.random()*TAU}));
    }else{const sx=(nextW+2*MARGIN)/field(),sy=nextH/height;
      fish.forEach(layer=>layer.forEach(one=>{one.x*=sx;one.y*=sy;one.ty*=sy;}));
      bubbles.bubbles.forEach(b=>{b.x*=sx;b.y*=sy;});bubbles.sources=bubbles.sources.map(x=>x*sx);
      for(const group of Object.values(plants))group.forEach(p=>{p.x*=sx;});
      width=nextW;height=nextH;}
    sprites=Object.fromEntries(FISH_KINDS.map(kind=>[kind,fishSprite(kind)]));
    paintScene();draw();
  }
  const at=(x,dx)=>wrap(x+dx,field())-MARGIN;
  function drawBed(bed,dx,dy){
    const x=-MARGIN+wrap(dx,bed.P),w=bed.P,h=bed.canvas.height/ratio;
    ctx.drawImage(bed.canvas,x,bed.top+dy,w,h);ctx.drawImage(bed.canvas,x-w,bed.top+dy,w,h);
  }
  function drawPlants(group,dx,dy,base,amp,seed,colours){
    const P=field();
    for(const plant of group){const x=at(plant.x,dx);if(x<-200||x>width+200)continue;
      const y=sandLine(plant.x,P,base,amp,seed)+dy+4,colour=colours[plant.colour%colours.length];
      for(const b of plant.blades)blade(ctx,x,y,b,time,colour);}
  }
  function drawFish(layer,dx,dy){
    for(const one of layer){
      if(Math.abs(one.f)<.03)continue;
      const x=at(one.x,dx),y=one.y+dy+Math.sin(time*one.freq+one.phase)*one.amp;
      if(x<-one.len||x>width+one.len)continue;
      const wag=Math.sin(one.tail)*.32,wave=Math.sin(one.tail-1.2)*.05;
      ctx.setTransform(ratio,0,0,ratio,ratio*x,ratio*y);ctx.rotate(one.pitch*Math.sign(one.f));ctx.scale(one.len*one.f,one.len);
      tail(ctx,one.kind,wag,wave);
      ctx.drawImage(sprites[one.kind],-.42,-.8,1,1.6);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
  }
  function drawRays(dx){
    if(!look.rays)return;
    ctx.globalCompositeOperation='lighter';
    for(const ray of rays){const x=wrap(ray.x*width+dx*.4,width+300)-150,sway=Math.sin(time*.12+ray.phase)*70,pulse=.6+.4*Math.sin(time*.4+ray.phase*2);
      const g=ctx.createLinearGradient(0,0,0,height*.85);g.addColorStop(0,`rgba(255,255,235,${look.rays*pulse})`);g.addColorStop(1,'rgba(255,255,235,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,-10);ctx.lineTo(x+ray.w,-10);ctx.lineTo(x+ray.w*2.2+sway+120,height*.85);ctx.lineTo(x+sway+120,height*.85);ctx.closePath();ctx.fill();}
    ctx.globalCompositeOperation='source-over';
  }
  function drawBubbles(dx,dy){
    ctx.strokeStyle=look.bubble;ctx.lineWidth=1;ctx.fillStyle=look.bubble;
    for(const b of bubbles.bubbles){const x=at(b.x,dx),y=b.y+dy;if(x<-10||x>width+10)continue;
      ctx.globalAlpha=.8;ctx.beginPath();ctx.arc(x,y,b.r,0,TAU);ctx.stroke();
      ctx.globalAlpha=.6;ctx.beginPath();ctx.arc(x-b.r*.35,y-b.r*.35,b.r*.28,0,TAU);ctx.fill();}
    ctx.globalAlpha=1;
  }
  const veil=alpha=>{if(!alpha)return;ctx.fillStyle=`rgba(${look.veil},${alpha})`;ctx.fillRect(0,0,width,height);};
  function draw(){
    if(!ctx||!water)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(water,0,0);ctx.setTransform(ratio,0,0,ratio,0,0);
    const sy=lift(shift.y),d=depth=>[shift.x*depth,sy*depth];
    let [dx,dy]=d(.1);drawRays(dx);
    // Far: hazy sand, weed and small fish, then a veil of water over them.
    [dx,dy]=d(FISH_LAYERS[0].depth);drawBed(farBed,dx,dy);drawPlants(plants.far,dx,dy,height*.8,10,1,look.farPlants);drawFish(fish[0],dx,dy);
    veil(look.veils[0]);
    // Middle: the main sand with its weed and airstones, bubbles, and the middle fish.
    [dx,dy]=d(.6);drawBed(nearBed,dx,dy);drawPlants(plants.mid,dx,dy,height*.9,16,2,look.plants);drawBubbles(dx,dy);
    [dx,dy]=d(FISH_LAYERS[1].depth);drawFish(fish[1],dx,dy);
    veil(look.veils[1]);
    // Near: a few big fish and tall weed right at the glass.
    [dx,dy]=d(FISH_LAYERS[2].depth);drawFish(fish[2],dx,dy);
    [dx,dy]=d(1.3);drawPlants(plants.near,dx,dy+40,height*.98,10,3,look.plants);
    veil(look.dim);
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<MIN_FRAME)return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;time+=dt;
    const ease=Math.min(1,dt*4);
    shift.x+=(pan.x+pointer.x-shift.x)*ease;shift.y+=(pan.y+pointer.y-shift.y)*ease;
    stepFish(fish,FISH_LAYERS,dt,time,width,height);stepBubbles(bubbles,dt,time,width,height);draw();
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){shift.x=pan.x;shift.y=pan.y;draw();return;} // A still aquarium, drawn once.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  function onPointer(event){
    if(event.pointerType!=='mouse')return;
    pointer.x=(event.clientX/width-.5)*-60;pointer.y=(event.clientY/height-.5)*-30;
  }
  function onTilt(event){
    if(event.gamma==null||event.beta==null)return;
    const side=Math.max(-30,Math.min(30,event.gamma))/30,tilt=Math.max(-30,Math.min(30,event.beta-40))/30;
    pointer.x=side*-50;pointer.y=tilt*-28;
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
    canvas=document.createElement('canvas');canvas.className='aquarium-layer';canvas.setAttribute('aria-hidden','true');
    ctx=canvas.getContext('2d');root.prepend(canvas);fish=[];width=height=0;shift.x=pan.x;shift.y=pan.y;
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);
    addEventListener('pointermove',onPointer,{passive:true});addEventListener('deviceorientation',onTilt,{passive:true});
    document.addEventListener('scroll',onScroll,{capture:true,passive:true});
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',onReduce);
    resize();play();
  }
  function stop(){
    if(!canvas)return;
    cancelAnimationFrame(frame);frame=0;canvas.remove();canvas=ctx=water=farBed=nearBed=null;fish=[];sprites={};
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('pointermove',onPointer);removeEventListener('deviceorientation',onTilt);
    document.removeEventListener('scroll',onScroll,{capture:true});
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;},
    // The board camera: a pan moves the far fish a little and the near fish a lot.
    pan(x,y){pan.x=x*.5;pan.y=y*.5;if(canvas&&motion.matches){shift.x=pan.x;shift.y=pan.y;draw();}}
  };
}
