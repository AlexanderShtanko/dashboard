// Live background "Дождь на стекле": rain on a window above an evening avenue, as close to a photograph as we could get.
// The avenue is a real 3D scene (houses, wet asphalt, cars, street lamps) rendered with physically based light.
// Files in rain/, for the day and for the night:
//   *-soft.webp   the view as a lens focused on the glass sees it: every lamp and headlight becomes a disc;
//   *-sharp.webp  the same view in focus: that is what each drop, a tiny lens, shows upside down.
// Live: drops land, grow, run together and slide down, wiping the mist off the glass and leaving beads behind.
// Their shapes (slopes and thickness) are painted on a canvas, and a shader bends the light of the avenue through them.
// Cars keep moving behind the glass. Nothing runs while the tab is hidden; with "reduce motion" the glass stands still.
import {createLive,clamp} from './live-gl.js';

const DRY_EVERY=.45;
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

// ── The shapes of the drops ──
// A drop as the shader needs it: red and green are the slope of its surface, blue the thickness, alpha where it is.
// Real drops are never round: each sprite has its own wavy outline and sags a little.
export function dropShape(u,v,seed){
  const angle=Math.atan2(v,u),edge=1-.035*(2+Math.sin(angle*2+seed*2.1)+.55*Math.sin(angle*3+seed*3.7)+.2*Math.sin(angle*4+seed*5.3)),d=Math.hypot(u,v)/edge;
  return d>=1?0:Math.pow(1-d*d,.62)*(1+.22*v);
}
function dropSprite(seed,size=96){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size),e=2/size,byte=x=>clamp(Math.round(x*255),0,255);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=((i+.5)/size*2-1)*1.04,v=((j+.5)/size*2-1)*1.04,h=dropShape(u,v,seed),at=(j*size+i)*4;
    const gx=(dropShape(u-e,v,seed)-dropShape(u+e,v,seed))/(2*e),gy=(dropShape(u,v-e,seed)-dropShape(u,v+e,seed))/(2*e),k=1/Math.sqrt(1+gx*gx+gy*gy);
    let cover=0;for(const [a,b] of [[-.25,-.25],[.25,-.25],[-.25,.25],[.25,.25]])cover+=dropShape(u+a*e,v+b*e,seed)>0?.25:0;
    image.data[at]=byte(.5+.5*gx*k);image.data[at+1]=byte(.5+.5*gy*k);image.data[at+2]=byte(h*.8);image.data[at+3]=byte(cover);}
  ctx.putImageData(image,0,0);return canvas;
}
/** Traffic behind the glass: cars on four lanes, metres to the side and away. Lights: white coming, red going. */
export const LANES=[[-5.4,-1],[-2.1,-1],[2.1,1],[5.4,1]],CARS=8;
/** Where car i is at a given time, metres away (12…170). */
export function carAway(i,time){const lane=LANES[i%4],length=158,run=(time*(8.5+(i%3)*1.6)+i*61.8)%length;return 12+(lane[1]>0?run:length-run);}

/** What the pictures show, in tangents of the angle from the middle of the horizon: [left, bottom, width, height]. */
export const PICTURES={wide:[-.85,-.608125,1.7,.95625]};
const SHADER=`
uniform sampler2D tDay,tDaySharp,tNight,tNightSharp,tDrops,tFog;uniform vec4 uCars[${CARS}];
vec3 behind(vec2 p){
  vec2 uv=place(uPicture,p);vec3 x=vec3(0);
  if(uNight<1.)x+=light(tDay,uv)*(1.-uNight)*.74;
  if(uNight>0.)x+=light(tNight,uv)*uNight*.92;
  float px=uView.z/uSize.x*1.5;
  for(int i=0;i<${CARS};i++){ // Headlights out of focus.
    vec4 c=uCars[i];vec3 tint=c.w>0.?vec3(1.,.93,.82):vec3(1.,.045,.02);
    for(float s=-1.;s<2.;s+=2.){
      vec2 d=p-c.xy-vec2(s*c.z,0);float r=length(d)/.0357,disc=smoothstep(1.+px/.0357,1.-px/.0357,r)*(.72+.38*r*r);
      vec2 m=(p-vec2(c.x+s*c.z,c.y*1.17))/vec2(1.,1.9);float wet=smoothstep(1.35,.55,length(m)/.0357);
      x+=tint*(disc*.62+wet*.10)*abs(c.w)*mix(.16,1.,uNight);}}
  return x;
}
vec3 through(vec2 p,float blur){
  vec2 uv=clamp(place(uPicture,p),.004,.996);vec3 d=vec3(0),n=vec3(0);
  if(uNight<1.){d=pow(textureLod(tDaySharp,uv,blur).rgb,vec3(2.2));d/=1.001-min(d,vec3(.985));}
  if(uNight>0.){n=pow(textureLod(tNightSharp,uv,blur).rgb,vec3(2.2));n/=1.001-min(n,vec3(.985));}
  return d*(1.-uNight)*.78+n*uNight*1.15;
}
void main(){
  vec2 s=(at-uView.xy)/uView.zw,g=vec2(s.x,1.-s.y),one=1./uSize;
  vec4 d=texture(tDrops,g);float fog=texture(tFog,g).r;
  vec3 x=behind(at);
  // Breath of cold on the glass: it veils the view with the light around it.
  vec2 uv=place(uPicture,at);
  vec3 veil=mix(pow(textureLod(tDay,uv,6.).rgb,vec3(2.2))*1.25,pow(textureLod(tNight,uv,6.).rgb,vec3(2.2))*1.15,uNight);
  float grain=.86+.28*noise(gl_FragCoord.xy*.55)*noise(gl_FragCoord.xy*.13);
  x=mix(x,x*.62+veil*.42*grain,fog*.72);
  // A drop throws a soft shadow just below itself.
  x*=1.-.26*texture(tDrops,g-vec2(0,5.*one.y)).a*(1.-d.a);
  if(d.a>.01){
    vec2 n=(d.rg*2.-1.)*1.02;n.y=-n.y;float slope=min(1.,length(n)),thick=d.b;
    // A lens: the whole avenue, upside down.
    vec2 c=uPicture.xy+uPicture.zw*vec2(.5,.52);
    vec2 q=c+(at-c)*.30-n*vec2(.62,.40)*(.55+.45*slope);
    vec3 r=through(q,2.3+slope*1.1);
    float rim=smoothstep(.70,.995,slope);
    r*=mix(1.10,.20,rim*rim)*(.90+.25*thick);
    r+=through(c-n*vec2(.2,.45),5.)*.30*smoothstep(.45,.85,slope)*max(0.,-n.y);  // light gathered at the lower edge
    vec3 N=vec3(n,sqrt(max(0.,1.-dot(n,n))));
    float glint=pow(max(0.,dot(N,normalize(vec3(-.42,.60,.68)))),90.);
    r+=mix(vec3(.95,1.,1.05),vec3(.55,.50,.46),uNight)*glint;
    x=mix(x,r,d.a);
  }
  vec2 v=s-.5;x*=1.-dot(v,v)*mix(.35,.75,uNight);
  color=finish(x*mix(1.,1.22,uNight),uTime);
}`;

// ── The glass ──
let shapes=null,glass=null,beads=null,fog=null,drops=[],width=0,height=0,ratio=1,dry=0;
const scaled=(canvas,scale)=>{canvas.width=Math.max(2,Math.round(width*scale));canvas.height=Math.max(2,Math.round(height*scale));canvas.getContext('2d').setTransform(scale,0,0,scale,0,0);};
const shapeOf=drop=>shapes[(drop.kind??=Math.floor(Math.random()*shapes.length))];
function bead(x,y,r){beads.getContext('2d').drawImage(shapes[Math.floor(Math.random()*shapes.length)],x-r,y-r,r*2,r*2);}
function addBeads(count){for(let i=0;i<count;i++)bead(Math.random()*width,Math.random()*height,.9+Math.random()**3*3);}
function rub(canvas,x,y,rx,ry,strength=1){
  const c=canvas.getContext('2d');c.globalCompositeOperation='destination-out';c.globalAlpha=strength;
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();c.globalAlpha=1;c.globalCompositeOperation='source-over';
}
function wipe(x,y,r){rub(beads,x,y-r*.3,r*.95,r*1.25);rub(fog,x,y-r*.4,r*.92,r*1.3,.55);}
function dryOut(){
  // Beads fade, and mist settles again where it was wiped.
  let c=beads.getContext('2d');c.globalCompositeOperation='destination-out';c.globalAlpha=.05;c.fillRect(0,0,width,height);c.globalAlpha=1;c.globalCompositeOperation='source-over';
  c=fog.getContext('2d');c.globalAlpha=.035;c.fillStyle='#fff';c.fillRect(0,0,width,height);c.globalAlpha=1;
}
function paintDrops(){
  const c=glass.getContext('2d');c.clearRect(0,0,width,height);c.drawImage(beads,0,0,width,height);
  for(const drop of drops){
    const {x,y,r}=drop,run=drop.moving?Math.min(.55,drop.vy/520):0,rx=r*(1-.16*run),ry=r*(1.04+run);
    c.drawImage(shapeOf(drop),x-rx,y-ry,rx*2,ry*2);
  }
}
function resizeGlass(state){
  if(!shapes){shapes=Array.from({length:10},(_,i)=>dropSprite(i*1.7+.4));[glass,beads,fog]=[0,0,0].map(()=>document.createElement('canvas'));}
  if(state.width===width&&state.height===height&&drops.length)return;
  const fresh=!drops.length||Math.abs(state.width*state.height-width*height)>width*height*.25;
  width=state.width;height=state.height;ratio=Math.min(devicePixelRatio||1,1.5,2200/Math.max(width,height));
  scaled(glass,ratio);scaled(beads,ratio);scaled(fog,.4);
  const c=fog.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,width,height);
  if(fresh)drops=makeDrops(width,height);else drops=drops.filter(drop=>drop.x<width+20&&drop.y<height+20);
  addBeads(Math.round(RAIN.mist*width*height/1e6*3.2));
  // The glass has been rained on for a while: some drops have already run down it.
  for(let i=0;i<Math.round(width/70);i++){let x=Math.random()*width;const end=height*(.2+Math.random()*.9),r=5+Math.random()*9;for(let y=-10;y<end;y+=r*.5){x+=(Math.random()-.5)*r*.35;wipe(x,y,r);if(Math.random()<.28)bead(x+(Math.random()-.5)*r*.6,y-r*2,r*(.12+Math.random()*.2));}}
  paintDrops();
}
function rainOn(dt){
  if(!glass)return;
  addBeads(Math.round(RAIN.mist*width*height/1e6*dt+Math.random()*.5));
  if((dry+=dt)>DRY_EVERY){dry=0;dryOut();}
  stepDrops(drops,dt,width,height,Math.random,{trail:bead,wipe});paintDrops();
}

/** Live background: set(true) starts it, set(false) removes the canvas. */
export const createRain=createLive({name:'rain',pictures:PICTURES,up:{wide:.5},shader:SHADER,
  files:[{name:'tDay',file:'day-soft.webp',mips:true},{name:'tDaySharp',file:'day-sharp.webp',mips:true},{name:'tNight',file:'night-soft.webp',mips:true},{name:'tNightSharp',file:'night-sharp.webp',mips:true}],
  resized:resizeGlass,step:rainOn,picturesOf:()=>({tDrops:glass,tFog:fog}),
  uniforms({time,still}){
    const cars=[];
    for(let i=0;i<CARS;i++){const [side,to]=LANES[i%4],away=carAway(i,still?0:time)+1,fade=clamp((172-away)/45)*clamp((away-12)/6);
      cars.push(side/away,-8.78/away,.66/away,(to<0?1:-1)*fade*clamp(26/away,.25,1));}
    return {uCars:{size:4,data:new Float32Array(cars)}};
  }});
