// Live background "Камин": a fireplace in a room. A stone surround with an arched firebox and a mantel
// shelf with candles and a clock; inside, a wood fire burns on a bed of coals between two andirons.
// Tongues of flame rise from the logs and lean with the draught, sparks fly up and burn out, the coals
// breathe, the candles waver, and the fire's warm light plays on the sooty bricks, the stone and the floor.
// Light theme: pale stone in a bright room. Dark theme: an evening room lit only by the fire.
// Cheap by design: the room, the surround, the logs and the pool of light are cached pictures; the flame
// is one small picture (160 × 136 points of heat, coloured and stretched over the hearth, which is what
// softens it into fire) drawn three times (the fire, its bloom, its reflection on the hearth stone), at
// 30 frames a second; nothing runs while the tab is hidden, and with "reduce motion" the fire is drawn
// once and stays still.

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
  const w=clamp(width*.32,220,600);
  return {cx:width/2,base:height*.86,w,reach:Math.min(height*.4,w*.82)};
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

/** The fireplace around the fire: the arched opening of the firebox, the stone pillars, the mantel shelf and the hearth slab. */
export function surround(width,height){
  const fire=hearth(width,height),ow=fire.w*1.3,floor=fire.base+fire.w*.035,top=fire.base-fire.reach*1.32;
  const pillar=clamp(Math.min(ow*.17,(width-ow)/2-6),14,150),arch=ow*.2,shelf=clamp(height*.035,16,34);
  return {fire,x:fire.cx-ow/2,w:ow,top,arch,floor,pillar,shelf,mantel:top-pillar*.55-shelf,slab:clamp(height*.03,12,30)};
}
function seeded(seed){return ()=>(seed=seed*16807%2147483647)/2147483647;}
const LOOKS={
  light:{wall:['#efe3d0','#e2d0b6'],stripe:'rgba(150,110,70,.07)',breast:['#f4eadb','#e8d9c2'],floor:['#b98c62','#8f6744'],plank:'rgba(60,35,15,.25)',
    stone:['#ddd4c5','#c6bba9','#b0a492'],joint:'rgba(90,75,55,.28)',shelf:['#7a5335','#553722'],
    brick:['#7a5546','#84604e','#6e4b3d','#7f5a49'],mortar:'#4a342b',soot:'rgba(20,10,6,.6)',shade:'rgba(40,24,12,.18)',
    glow:'rgba(255,170,70,.17)',glowFar:'rgba(255,150,60,0)',log:['#5d3c27','#33200f'],iron:'#201a18',wax:'#fbf3e0',flame:1,bloom:.25,mirror:.12},
  dark:{wall:['#231a18','#15100f'],stripe:'rgba(255,200,150,.025)',breast:['#2a201c','#191311'],floor:['#2c1e16','#120b08'],plank:'rgba(0,0,0,.4)',
    stone:['#4a433e','#37312d','#292421'],joint:'rgba(0,0,0,.4)',shelf:['#3a261a','#21150e'],
    brick:['#3a2019','#42251c','#331b15','#3d2119'],mortar:'#120907',soot:'rgba(0,0,0,.6)',shade:'rgba(0,0,0,.5)',
    glow:'rgba(255,140,50,.6)',glowFar:'rgba(255,110,40,0)',log:['#2e1a10','#120904'],iron:'#060505',wax:'#d8c9ad',flame:1,bloom:.4,mirror:.22}
};

function blob(rgb){
  const size=48,half=24,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(half,half,0,half,half,half);
  g.addColorStop(0,`rgba(${rgb},.9)`);g.addColorStop(.45,`rgba(${rgb},.4)`);g.addColorStop(1,`rgba(${rgb},0)`);
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);return canvas;
}

/* Angles of the mantel clock's hands for a moment, in radians clockwise from 12: the hour hand moves
   between the hours, the minute hand between the minutes, the second hand ticks. Local time. */
export function clockHands(date){
  const sec=date.getSeconds(),min=date.getMinutes()+sec/60,hour=date.getHours()%12+min/60;
  return {hour:hour*TAU/12,minute:min*TAU/60,second:sec*TAU/60};
}

export function createFireplace({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,ctx=null,scene=null,glow=null,front=null,low=null,lowCtx=null,pixels=null,ramp=null,blobs=[],sparks=[],embers=[],candles=[],dial=null,tickTimer=0;
  let width=0,height=0,ratio=1,frame=0,last=0,time=0,dark=false,look=LOOKS.light,S=surround(1,1),fire=S.fire,nextSpark=0;

  // The firebox opening: straight sides and an arched top.
  function opening(c,grow=0){
    const x=S.x-grow,w=S.w+grow*2,top=S.top-grow;
    c.beginPath();c.moveTo(x,S.floor);c.lineTo(x,top+S.arch);c.ellipse(fire.cx,top+S.arch,w/2,S.arch+grow*.4,0,Math.PI,TAU);c.lineTo(x+w,S.floor);c.closePath();
  }
  function log(s,x,y,len,thick,angle,rand){
    s.save();s.translate(x,y);s.rotate(angle);
    const g=s.createLinearGradient(0,-thick/2,0,thick/2);g.addColorStop(0,look.log[0]);g.addColorStop(.55,look.log[1]);g.addColorStop(1,'#0a0503');
    s.fillStyle=g;s.beginPath();s.roundRect(-len/2,-thick/2,len,thick,thick*.45);s.fill();
    // Bark: long furrows, a few knots, charred patches underneath.
    s.lineWidth=1;
    for(let i=0;i<16;i++){const bx=-len/2+len*(.05+.86*rand()),l=len*(.05+.14*rand()),by=-thick*.38+thick*.7*rand();
      s.strokeStyle=rand()<.5?'rgba(0,0,0,.4)':'rgba(255,220,180,.09)';s.beginPath();s.moveTo(bx,by);s.quadraticCurveTo(bx+l/2,by+(rand()-.5)*3,bx+l,by+(rand()-.5)*2);s.stroke();}
    for(let i=0;i<3;i++){const cxk=-len/2+len*(.15+.7*rand());s.fillStyle='rgba(0,0,0,.45)';s.beginPath();s.ellipse(cxk,thick*.28,len*.07,thick*.2,0,0,TAU);s.fill();}
    // Firelight catches the top of the log.
    const lit=s.createLinearGradient(0,-thick/2,0,thick*.1);lit.addColorStop(0,'rgba(255,150,60,.4)');lit.addColorStop(1,'rgba(255,150,60,0)');
    s.fillStyle=lit;s.beginPath();s.roundRect(-len/2,-thick/2,len,thick*.6,thick*.45);s.fill();
    // The cut end: growth rings.
    const ex=len/2-thick*.14;s.fillStyle=dark?'#5a3820':'#a67c52';s.beginPath();s.ellipse(ex,0,thick*.2,thick*.45,0,0,TAU);s.fill();
    s.strokeStyle='rgba(60,30,10,.45)';for(const k of [.72,.45,.2]){s.beginPath();s.ellipse(ex,0,thick*.2*k,thick*.45*k,0,0,TAU);s.stroke();}
    s.restore();
  }
  function stoneBlocks(s,x,y,w,h,rand,rows){
    const g=s.createLinearGradient(x,0,x+w,0);g.addColorStop(0,look.stone[1]);g.addColorStop(.3,look.stone[0]);g.addColorStop(1,look.stone[2]);
    s.fillStyle=g;s.fillRect(x,y,w,h);
    const rh=h/rows;s.strokeStyle=look.joint;s.lineWidth=1.5;s.beginPath();
    for(let r=1;r<rows;r++){s.moveTo(x,y+r*rh);s.lineTo(x+w,y+r*rh);}
    for(let r=0;r<rows;r++)if(w>60){const jx=x+w*(r%2?.38:.62);s.moveTo(jx,y+r*rh);s.lineTo(jx,y+(r+1)*rh);}
    s.stroke();
    for(let i=0,n=Math.round(w*h/900);i<n;i++){s.fillStyle=`rgba(${rand()<.5?'255,255,255':'0,0,0'},${.02+rand()*.05})`;s.fillRect(x+rand()*w,y+rand()*h,2+rand()*6,1+rand()*3);}
  }
  function paintScene(){
    dark=isDark();look=dark?LOOKS.dark:LOOKS.light;S=surround(width,height);fire=S.fire;dial=null;
    blobs=['255,214,110','250,120,30','255,176,60'].map(blob);
    const make=()=>{const c=document.createElement('canvas');c.width=Math.round(width*ratio);c.height=Math.round(height*ratio);const s=c.getContext('2d');s.setTransform(ratio,0,0,ratio,0,0);return [c,s];};
    let s;[scene,s]=make();
    const rand=seeded(13),{cx}=fire,left=S.x-S.pillar,full=S.w+S.pillar*2,far=Math.hypot(width/2,height);
    // The room: wallpaper with faint stripes, a skirting board, a plank floor.
    const wall=s.createLinearGradient(0,0,0,S.floor);wall.addColorStop(0,look.wall[0]);wall.addColorStop(1,look.wall[1]);
    s.fillStyle=wall;s.fillRect(0,0,width,S.floor);
    s.fillStyle=look.stripe;for(let x=cx%46-46;x<width;x+=46)s.fillRect(x,0,14,S.floor);
    const boards=s.createLinearGradient(0,S.floor,0,height);boards.addColorStop(0,look.floor[0]);boards.addColorStop(1,look.floor[1]);
    s.fillStyle=boards;s.fillRect(0,S.floor,width,height-S.floor);
    s.strokeStyle=look.plank;s.lineWidth=1.5;s.beginPath();for(let x=cx%140-140*9;x<width+140*9;x+=140){s.moveTo(cx+(x-cx)*.7,S.floor);s.lineTo(cx+(x-cx)*1.3,height);}s.stroke();
    s.fillStyle=look.stone[2];s.globalAlpha=.5;s.fillRect(0,S.floor-Math.max(7,height*.014),width,Math.max(7,height*.014));s.globalAlpha=1;
    // The chimney breast above the mantel, a little proud of the wall.
    const bx=left-S.pillar*.25,bw=full+S.pillar*.5;
    const breast=s.createLinearGradient(bx,0,bx+bw,0);breast.addColorStop(0,look.breast[1]);breast.addColorStop(.25,look.breast[0]);breast.addColorStop(.75,look.breast[0]);breast.addColorStop(1,look.breast[1]);
    s.fillStyle=breast;s.fillRect(bx,0,bw,S.mantel);
    for(const side of [-1,1]){const ex=side<0?bx:bx+bw,sh=s.createLinearGradient(ex,0,ex+side*26,0);sh.addColorStop(0,'rgba(0,0,0,.22)');sh.addColorStop(1,'rgba(0,0,0,0)');s.fillStyle=sh;s.fillRect(Math.min(ex,ex+side*26),0,26,S.floor);}
    // The surround: stone blocks around the firebox.
    stoneBlocks(s,left,S.mantel+S.shelf,full,S.floor-S.mantel-S.shelf,rand,Math.max(5,Math.round((S.floor-S.mantel)/64)));
    // Inside the firebox: sooty bricks, darker towards the top and the corners.
    s.save();opening(s);s.clip();
    s.fillStyle=look.mortar;s.fillRect(S.x,S.top,S.w,S.floor-S.top);
    const bh=clamp(S.w/14,22,46),bwk=bh*2.2,gap=Math.max(2,bh*.08);
    for(let row=0,y=S.floor-bh;y>S.top-bh;row++,y-=bh)for(let x=S.x-(row%2)*bwk/2-bwk*.2;x<S.x+S.w;x+=bwk){
      s.fillStyle=look.brick[Math.floor(rand()*look.brick.length)];s.beginPath();s.roundRect(x+gap/2,y+gap/2,bwk-gap,bh-gap,2);s.fill();
      s.fillStyle=`rgba(0,0,0,${.05+rand()*.1})`;s.fillRect(x+gap/2,y+gap/2+(bh-gap)*.55,bwk-gap,(bh-gap)*.45);}
    const soot=s.createLinearGradient(0,S.top,0,S.floor);soot.addColorStop(0,look.soot);soot.addColorStop(.55,look.soot.replace(/[\d.]+\)$/,'.3)'));soot.addColorStop(1,'rgba(0,0,0,.12)');
    s.fillStyle=soot;s.fillRect(S.x,S.top,S.w,S.floor-S.top);
    for(const side of [-1,1]){const ex=side<0?S.x:S.x+S.w,sh=s.createLinearGradient(ex,0,ex-side*S.w*.22,0);sh.addColorStop(0,'rgba(0,0,0,.6)');sh.addColorStop(1,'rgba(0,0,0,0)');s.fillStyle=sh;s.fillRect(S.x,S.top,S.w,S.floor-S.top);}
    // The firebox floor, the bed of ash and coals.
    s.fillStyle='#0d0806';s.fillRect(S.x,fire.base-fire.w*.02,S.w,S.floor-fire.base+fire.w*.02);
    for(let i=0;i<70;i++){const k=rand()+rand()-1,x=cx+k*fire.w*.5,y=fire.base+fire.w*(.005+.02*rand()),r=fire.w*(.012+.02*rand());
      s.fillStyle=rand()<.6?'#170d09':'#2b1a12';s.beginPath();s.ellipse(x,y,r*1.3,r,rand()*3,0,TAU);s.fill();}
    s.restore();
    // The edge of the opening: an inner shadow and a rim of cut stone.
    opening(s);s.lineWidth=Math.max(5,S.pillar*.16);s.strokeStyle=look.stone[2];s.stroke();
    opening(s,-Math.max(3,S.pillar*.08));s.lineWidth=2;s.strokeStyle='rgba(0,0,0,.45)';s.stroke();
    opening(s,Math.max(4,S.pillar*.1));s.lineWidth=1.5;s.strokeStyle='rgba(255,255,255,.18)';s.stroke();
    // Keystone at the top of the arch.
    const kw=Math.max(18,S.w*.05),ky=S.top-kw*.2;const key=s.createLinearGradient(0,ky,0,ky+kw*1.3);key.addColorStop(0,look.stone[0]);key.addColorStop(1,look.stone[2]);
    s.fillStyle=key;s.beginPath();s.moveTo(cx-kw*.65,ky-kw*.35);s.lineTo(cx+kw*.65,ky-kw*.35);s.lineTo(cx+kw*.4,ky+kw*.95);s.lineTo(cx-kw*.4,ky+kw*.95);s.closePath();s.fill();
    s.strokeStyle=look.joint;s.lineWidth=1.2;s.stroke();
    // The mantel shelf: wood, with a moulding under it and the shadow it casts on the stone.
    const mx=left-S.pillar*.5,mw=full+S.pillar;
    const under=s.createLinearGradient(0,S.mantel+S.shelf,0,S.mantel+S.shelf*2.4);under.addColorStop(0,'rgba(0,0,0,.45)');under.addColorStop(1,'rgba(0,0,0,0)');
    s.fillStyle=under;s.fillRect(left,S.mantel+S.shelf,full,S.shelf*1.4);
    const wood=s.createLinearGradient(0,S.mantel,0,S.mantel+S.shelf);wood.addColorStop(0,look.shelf[0]);wood.addColorStop(1,look.shelf[1]);
    s.fillStyle=wood;s.fillRect(mx+S.pillar*.3,S.mantel+S.shelf*.7,mw-S.pillar*.6,S.shelf*.75);
    s.beginPath();s.roundRect(mx,S.mantel,mw,S.shelf*.8,3);s.fill();
    s.fillStyle='rgba(255,255,255,.16)';s.fillRect(mx,S.mantel,mw,2);
    s.strokeStyle='rgba(0,0,0,.2)';s.lineWidth=1;for(let i=0;i<5;i++){const y=S.mantel+3+rand()*(S.shelf*.6);s.beginPath();s.moveTo(mx+rand()*mw*.3,y);s.lineTo(mx+mw*(.5+rand()*.5),y+rand()*2);s.stroke();}
    // On the shelf: a clock in the middle, candles on both sides (their flames are lit live).
    const cr=clamp(S.shelf*1.15,18,40),cy=S.mantel-cr*1.05;
    if(cy-cr>4){
      s.fillStyle=look.shelf[1];s.beginPath();s.roundRect(cx-cr*1.25,S.mantel-cr*.45,cr*2.5,cr*.45,3);s.fill();
      s.fillStyle=look.shelf[0];s.beginPath();s.arc(cx,cy,cr*1.08,0,TAU);s.fill();
      s.fillStyle=dark?'#cdbf9f':'#fbf5e6';s.beginPath();s.arc(cx,cy,cr*.86,0,TAU);s.fill();
      s.strokeStyle='#3a2a1c';s.lineWidth=1.2;s.beginPath();for(let i=0;i<12;i++){const a=i*TAU/12;s.moveTo(cx+Math.cos(a)*cr*.7,cy+Math.sin(a)*cr*.7);s.lineTo(cx+Math.cos(a)*cr*.8,cy+Math.sin(a)*cr*.8);}s.stroke();
      dial={x:cx,y:cy,r:cr}; // The hands are drawn live, from the real time.
    }
    candles=[];
    for(const [k,tall] of [[-.42,1.5],[-.34,1.05],[.34,1.2],[.42,1.6]]){
      const x=cx+k*mw,w=clamp(S.shelf*.42,8,15),h=S.shelf*tall;if(S.mantel-h<10)continue;
      const wax=s.createLinearGradient(x-w/2,0,x+w/2,0);wax.addColorStop(0,look.wax);wax.addColorStop(1,dark?'#8d7f66':'#d9cdb4');
      s.fillStyle=wax;s.beginPath();s.roundRect(x-w/2,S.mantel-h,w,h,2);s.fill();
      s.strokeStyle='#2a1c12';s.lineWidth=1.2;s.beginPath();s.moveTo(x,S.mantel-h);s.lineTo(x,S.mantel-h-4);s.stroke();
      candles.push({x,y:S.mantel-h-8,phase:rand()*TAU,f:5+rand()*3});
    }
    // The hearth slab in front of the firebox, and darkness gathering in the far corners of the room.
    stoneBlocks(s,left-S.pillar*.5,S.floor,full+S.pillar,S.slab,rand,1);
    s.fillStyle='rgba(255,255,255,.14)';s.fillRect(left-S.pillar*.5,S.floor,full+S.pillar,2);
    s.fillStyle='rgba(0,0,0,.3)';s.fillRect(left-S.pillar*.5,S.floor+S.slab,full+S.pillar,3);
    const corner=s.createRadialGradient(cx,fire.base,fire.w*.7,cx,fire.base,far);corner.addColorStop(0,'rgba(0,0,0,0)');corner.addColorStop(1,look.shade);
    s.fillStyle=corner;s.fillRect(0,0,width,height);
    // Two logs lie behind the fire.
    const T=fire.w*.09,L=fire.w*.78,y0=fire.base;
    log(s,cx-fire.w*.02,y0-T*1.5,L*.74,T*.9,.14,rand);log(s,cx+fire.w*.05,y0-T*1.75,L*.6,T*.8,-.2,rand);
    // The pool of warm light the fire throws on the bricks, the stone and the floor; drawn brighter and dimmer as it flickers.
    let g;[glow,g]=make();
    const light=g.createRadialGradient(cx,fire.base-fire.reach*.3,fire.w*.1,cx,fire.base-fire.reach*.3,Math.max(fire.w*1.6,far*.8));
    light.addColorStop(0,look.glow);light.addColorStop(.3,look.glow.replace(/[\d.]+\)$/,'.2)'));light.addColorStop(1,look.glowFar);
    g.fillStyle=light;g.fillRect(0,0,width,height);
    // In front of the fire: two logs and the andirons.
    let f;[front,f]=make();
    log(f,cx-fire.w*.06,y0-T*.5,L,T,-.03,rand);log(f,cx+fire.w*.12,y0-T*.62,L*.78,T*.9,.06,rand);
    f.strokeStyle=look.iron;f.fillStyle=look.iron;f.lineCap='round';f.lineJoin='round';
    for(const side of [-1,1]){const ax=cx+side*fire.w*.4,bar=Math.max(4,fire.w*.016),ah=T*2.5;
      f.lineWidth=bar;f.beginPath();f.moveTo(ax,y0+fire.w*.03);f.lineTo(ax,y0-ah);f.stroke();
      f.beginPath();f.moveTo(ax-bar*2.4,y0+fire.w*.032);f.quadraticCurveTo(ax,y0-bar*2.2,ax+bar*2.4,y0+fire.w*.032);f.stroke();
      f.beginPath();f.arc(ax,y0-ah-bar*1.1,bar*1.25,0,TAU);f.fill();
      f.fillStyle='rgba(255,170,90,.35)';f.beginPath();f.arc(ax-side*bar*.45,y0-ah-bar*1.3,bar*.4,0,TAU);f.fill();f.fillStyle=look.iron;}
    // Glowing coals under and between the logs.
    embers=Array.from({length:20},()=>({x:cx+(rand()+rand()-1)*L*.45,y:y0-T*(-.15+1.0*rand()),r:T*(.22+.42*rand()),phase:rand()*TAU,f:.4+rand()*.9}));
    low=document.createElement('canvas');low.width=GW;low.height=GH;lowCtx=low.getContext('2d');pixels=lowCtx.createImageData(GW,GH);
    ramp=new Uint8ClampedArray(1024);for(let i=0;i<256;i++){const [r,gg,b,a]=flameColor(i/255);ramp.set([r,gg,b,a*255*look.flame],i*4);}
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
  // The flame: heat at every point of a small grid, coloured; then stretched over the hearth.
  function paintFlames(){
    const data=pixels.data;
    for(let j=0,at=0;j<GH;j++){const v=1-j/(GH-1);
      for(let i=0;i<GW;i++,at+=4){const c=Math.round(flameHeat((i/(GW-1)*2-1)*.8,v,time)*255)*4;
        data[at]=ramp[c];data[at+1]=ramp[c+1];data[at+2]=ramp[c+2];data[at+3]=ramp[c+3];}}
    lowCtx.putImageData(pixels,0,0);
  }
  // The mantel clock shows the time of this computer.
  function paintHands(still){
    if(!dial)return;
    const {x,y,r}=dial,a=clockHands(new Date());
    const hand=(angle,len,tail,w,color)=>{const dx=Math.sin(angle),dy=-Math.cos(angle);
      ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x-dx*r*tail,y-dy*r*tail);ctx.lineTo(x+dx*r*len,y+dy*r*len);ctx.stroke();};
    ctx.lineCap='round';
    hand(a.hour,.45,.08,Math.max(2,r*.09),'#3a2a1c');hand(a.minute,.68,.1,Math.max(1.5,r*.06),'#3a2a1c');
    if(!still)hand(a.second,.72,.18,1,'#a3341f');
    ctx.fillStyle='#3a2a1c';ctx.beginPath();ctx.arc(x,y,Math.max(1.5,r*.07),0,TAU);ctx.fill();
  }
  function draw(){
    if(!ctx||!scene)return;
    const still=motion.matches,lit=still?.9:flicker(time);
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(scene,0,0);
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=lit;ctx.drawImage(glow,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    ctx.setTransform(ratio,0,0,ratio,0,0);
    paintHands(still);
    paintFlames();
    const half=fire.w*.62,tall=fire.reach*1.12,foot=fire.base-fire.w*.06;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    // The fire's reflection on the polished hearth stone.
    ctx.save();ctx.beginPath();ctx.rect(0,S.floor,width,S.slab);ctx.clip();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=look.mirror*2;
    ctx.translate(0,S.floor);ctx.scale(1,-.35);ctx.drawImage(low,fire.cx-half,-tall,half*2,tall);ctx.restore();
    // Everything that burns stays inside the firebox.
    ctx.save();opening(ctx);ctx.clip();
    ctx.drawImage(low,fire.cx-half,foot-tall,half*2,tall);
    // Bloom: the same flame again, bigger and added as light, which gives the fire its soft halo.
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=look.bloom;ctx.drawImage(low,fire.cx-half*1.3,foot-tall*1.16,half*2.6,tall*1.2);
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(front,0,0);ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.globalCompositeOperation='lighter';
    // Coals breathe slowly, each at its own pace.
    for(const ember of embers){const r=ember.r;ctx.globalAlpha=.45+.22*Math.sin(time*ember.f+ember.phase);ctx.drawImage(blobs[1],ember.x-r,ember.y-r*.6,r*2,r*1.2);ctx.drawImage(blobs[2],ember.x-r*.5,ember.y-r*.3,r,r*.6);}
    for(const spark of sparks){const k=spark.age/spark.life,r=spark.size*(3-1.5*k);ctx.globalAlpha=(1-k)**.6;const dot=blobs[k<.5?0:1];ctx.drawImage(dot,spark.x-r,spark.y-r,r*2,r*2);ctx.drawImage(dot,spark.x-r*.5,spark.y-r*.5,r,r);ctx.drawImage(dot,spark.x-r*.5,spark.y-r*.5,r,r);}
    ctx.restore();
    // Candle flames on the mantel: a small steady light that wavers.
    ctx.globalCompositeOperation='lighter';
    for(const candle of candles){const w=still?0:Math.sin(time*candle.f+candle.phase),r=9+1.5*w;
      ctx.globalAlpha=.3+.05*w;ctx.drawImage(blobs[0],candle.x-r*3,candle.y-r*3,r*6,r*6);
      ctx.globalAlpha=1;ctx.drawImage(blobs[0],candle.x-r*.45+w*.6,candle.y-r*.9,r*.9,r*1.9);ctx.drawImage(blobs[2],candle.x-r*.3+w*.6,candle.y-r*.5,r*.6,r*1.2);}
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<FRAME)return;
    const dt=Math.min(.05,(now-last)/1000||0);last=now;advance(dt);draw();
  }
  function still(){
    draw();
    if(canvas&&!document.hidden)tickTimer=setTimeout(still,60000-Date.now()%60000+50);
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;clearTimeout(tickTimer);tickTimer=0;
    if(!canvas||document.hidden)return;
    if(motion.matches){still();return;} // A still fire, redrawn only when the clock's minute changes.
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
    cancelAnimationFrame(frame);frame=0;clearTimeout(tickTimer);tickTimer=0;dial=null;canvas.remove();canvas=ctx=scene=glow=front=low=lowCtx=pixels=ramp=null;sparks=[];embers=[];candles=[];blobs=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',onReduce);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;}
  };
}
