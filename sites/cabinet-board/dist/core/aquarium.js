// Live background "Аквариум": a planted aquarium, as close to a photograph as we could get.
// The tank is a real 3D scene (driftwood, stones, moss, ferns, a lawn, long ribbons of vallisneria) rendered with
// physically based light. Files in aquarium/:
//   lamps.webp  the tank under its lamps;
//   water.webp  the same in light from all around (red), how much each surface faces up (green);
//   depth.webp  how far away it is;   mask.webp   where the tank ends in open water;   sway.webp   how freely every leaf moves in the current;
//   fish.webp   five kinds of fish, modelled and rendered scale by scale and ray by ray, and a bubble.
// Live: the net of light from the ripples above runs over the sand and the fish, shafts of light stand in the water,
// leaves sway, bubbles rise. The fish swim at their own depth, pass behind the wood and the leaves, bend their bodies
// with every stroke of the tail and turn around as fish do; the small ones keep together in a shoal.
// Light theme: the lamps are on. Dark theme: blue moonlight.
import {createLive,clamp} from './live-gl.js';

/** One unit is 40 cm; the plane measured is 1.5 units in front of the lens. [left, bottom, width, height] */
export const PICTURES={wide:[-1.31,-.1369,2.62,1.47375],tall:[-.67,-.5439,1.34,2.4478]};
/** The lens: how high it is and how far from the plane measured. */
export const LENS={z:.42,away:1.5};
/** Kinds of fish. size: length of the body; box: the picture in body lengths; cell: its place on the sheet; speed: units a second; beat: strokes of the tail; bend: how strongly it bends. */
export const KINDS={
  discus:{size:.34,box:[1.42,1.5],cell:[.35189,.00049,.65592,.48291],speed:.075,beat:4.2,bend:.42},
  angel:{size:.27,box:[1.75,2.75],cell:[.00033,.00049,.34147,.80518],speed:.07,beat:3.6,bend:.40},
  betta:{size:.17,box:[2.1,1.75],cell:[.35189,.5083,.72038,.96826],speed:.085,beat:5,bend:.62},
  ram:{size:.17,box:[1.48,1.1],cell:[.66699,.00049,.98405,.354],speed:.10,beat:6.5,bend:.5},
  tetra:{size:.115,box:[1.36,.46],cell:[.66699,.38135,.93197,.51514],speed:.17,beat:9,bend:.5}
};
const BUBBLE=[.80762,.60596,.86947,.69873];
const PI=Math.PI,between=(low,high,rand)=>low+(high-low)*rand();

/** How far to the side the tank can be seen at a depth (half of the width), for a screen this many units wide. */
const reach=(away,half)=>half*away/LENS.away;
/** The water the fish use: away from the lens, and up from the sand. */
export const WATER={near:1.25,far:2.95,low:.30,high:1.12};

function aim(fish,half,rand){
  // Mostly along the glass: a fish seen from the side is the one worth looking at.
  const away=clamp(fish.away+between(-.45,.45,rand),WATER.near,WATER.far),side=reach(away,half)*1.05;
  const x=between(-side,side,rand),z=between(WATER.low+.14*(away-WATER.near),fish.high??WATER.high,rand);
  fish.goal={x,away,z};fish.patience=between(5,13,rand);
}
/** The inhabitants for a screen `half` units to each side: big ones, a few small ones and a shoal. */
export function makeShoal(half,rand=Math.random){
  const list=[],add=(kind,extra={})=>{
    const away=between(WATER.near+.15,WATER.far-.3,rand),side=reach(away,half)*.85;
    const fish={kind,x:between(-side,side,rand),away,z:between(.4,1,rand),yaw:rand()<.5?0:PI,pitch:0,pace:1,phase:rand()*9,scale:between(.88,1.12,rand),...extra};
    aim(fish,half,rand);if(!extra.follow)fish.yaw=fish.goal.x>=fish.x?0:PI;list.push(fish);return fish;};
  const wide=half>1;
  add('discus');if(wide)add('discus');add('angel');add('angel');if(wide)add('angel');add('betta',{high:.85});
  for(let i=0;i<(wide?3:2);i++)add('ram',{high:.55});
  for(let shoal=0;shoal<(wide?2:1);shoal++){
    const lead=add('tetra',{lead:true});
    for(let i=0;i<(wide?11:9);i++){const spot={x:between(-.42,.30,rand),away:between(-.30,.30,rand),z:between(-.14,.14,rand),wave:rand()*9};
      add('tetra',{follow:lead,spot,x:lead.x+spot.x,away:lead.away+spot.away,z:lead.z+spot.z,yaw:lead.yaw});}
  }
  return list;
}
/** One step of the swimming. */
export function stepShoal(list,dt,time,half,rand=Math.random){
  for(const fish of list){
    const kind=KINDS[fish.kind];
    if(fish.follow){
      const lead=fish.follow,to=Math.cos(lead.yaw)>=0?1:-1,{spot}=fish,drift=.05*Math.sin(time*.7+spot.wave);
      fish.goal={x:lead.x+(spot.x+drift)*to,away:clamp(lead.away+spot.away,1.05,3.2),z:lead.z+spot.z+.03*Math.sin(time*.9+spot.wave*2)};
    }else if((fish.patience-=dt)<0||Math.hypot(fish.goal.x-fish.x,fish.goal.z-fish.z)<.10)aim(fish,half,rand);
    const dx=fish.goal.x-fish.x,dz=fish.goal.z-fish.z,da=fish.goal.away-fish.away,far=Math.hypot(dx,dz,da);
    // It faces where it is going and turns through the side it is nearer to; slow and even, never on the spot.
    const side=fish.follow&&far<.12?Math.cos(fish.follow.yaw):dx,want=side>=0?0:PI,lean=clamp(da*.9,-.55,.55);
    const goalYaw=want===0?lean:PI-lean,turn=clamp((goalYaw-fish.yaw)*2.2,-2.4,2.4)*(1+1.6*Math.abs(Math.sin(fish.yaw))**3);
    fish.yaw+=turn*dt;
    const effort=fish.follow?clamp(.35+far*3.2,.35,2.4):.75+.35*Math.sin(time*.31+fish.phase)+.6*Math.max(0,Math.sin(time*.17+fish.phase*3))**8;
    fish.pace+=(effort-fish.pace)*Math.min(1,dt*2);
    const v=kind.speed*fish.pace*(1-.45*Math.min(1,Math.abs(turn)/2)),ahead=Math.cos(fish.yaw);
    fish.x+=v*ahead*dt;fish.away+=v*Math.sin(fish.yaw)*.8*dt;
    const climb=clamp(dz*1.4,-.45,.45)*v;fish.z+=climb*dt;
    if(fish.follow){fish.z+=dz*.5*dt;fish.away+=da*.3*dt;}
    fish.pitch+=(clamp(climb/(v+.02)*.8,-.32,.32)-fish.pitch)*Math.min(1,dt*2.5);
    fish.phase+=dt*kind.beat*(.45+.75*fish.pace);
    fish.away=clamp(fish.away,1.02,3.3);fish.z=clamp(fish.z,.2,1.5);
  }
  return list;
}

const COMMON=`
// The net of light under a rippling surface.
float net(vec2 p,float t){
  p=mod(p*5.2,6.28318)-250.;vec2 i=p;float c=1.;
  for(int n=0;n<4;n++){float k=t*(1.-3.2/float(n+1));i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(p.x/(sin(i.x+k)/.005),p.y/(cos(i.y+k)/.005)));}
  c/=4.;c=1.17-pow(c,1.4);return min(pow(abs(c),8.),1.6);
}
vec3 water(float z){return mix(mix(vec3(.008,.085,.110),vec3(.085,.390,.440),smoothstep(-.35,1.65,z)),mix(vec3(.0012,.0070,.0230),vec3(.0090,.0480,.1250),smoothstep(-.2,1.8,z)),uNight);}
vec3 lampColor(){return mix(vec3(.98,1.,.95)*.80,vec3(.055,.115,.270),uNight);}
vec3 inWater(vec2 p,float away){return vec3(p.x*away/1.5,.42+(p.y-.42)*away/1.5,away);}
`;
const SHADER=`
uniform sampler2D tLamps,tWater,tMask,tSway,tDepth;
${COMMON}
void main(){
  vec2 p=at-uPan*.35,uv=place(uPicture,p);
  float away=-log(max(texture(tDepth,uv).r,.004))*3.,k=texture(tSway,uv).r;
  // The current: slow, wide swells, and a small tremble at the tips.
  vec2 q=vec2(p.x*away,away);
  float swell=sin(uTime*.55+q.x*1.1+q.y*2.)*.6+sin(uTime*.83-q.x*2.3+q.y)*.4,tremble=noise(vec2(q.x*7.+uTime*.6,p.y*6.-uTime*.4))-.5;
  p-=vec2(swell*.020+tremble*.010,tremble*.003)*k*k*(1.5/away)*smoothstep(-.1,.5,p.y);uv=place(uPicture,p);
  vec3 w=texture(tWater,uv).rgb;away=-log(max(texture(tDepth,uv).r,.004))*3.;float cover=texture(tMask,uv).r;
  float all=w.r*w.r;all/=1.001-min(all,.98);
  vec3 at3=inWater(p,away),lamps=light(tLamps,uv);
  // On the sand the net has to lie flat and unbroken, so there the distance comes from the slope of the bed.
  float soft=-log(max(textureLod(tDepth,uv,3.).r,.004))*3.,bed=.60/max(.02,.43-p.y);
  at3=inWater(p,mix(bed,soft,smoothstep(.02,.16,p.y)));
  vec2 fall=at3.xz+vec2(at3.y*.18,at3.y*.10);float c=net(fall,uTime*.42+3.)*.75+net(fall*1.37+4.,uTime*.31+9.)*.45;
  float up=smoothstep(.15,.95,w.g);
  vec3 x=lamps*lampColor()*(.74+2.3*c*up+.4*c)+all*mix(vec3(.040,.095,.095),vec3(.0022,.0062,.0165),uNight);
  vec3 deep=water(at.y);
  x=mix(deep,x,exp(-max(away-1.,0.)/mix(6.2,4.6,uNight)));
  x=mix(deep,x,cover);
  // Shafts of light, slanting from the lamps; dust drifting through them.
  vec2 s=vec2((at.x-.25)/(2.9-at.y),at.y);float beam=noise(vec2(s.x*17.+uTime*.10,uTime*.13))*noise(vec2(s.x*41.-uTime*.16,uTime*.09+5.));
  float shaft=smoothstep(.18,.75,beam)*smoothstep(-.1,1.5,at.y)*(1.-.45*cover*exp(-away*.5));
  x+=mix(vec3(.060,.110,.105),vec3(.0085,.0240,.0560),uNight)*shaft;
  float dust=snow(at+vec2(uTime*.006,uTime*.012),.085,.004,.030,.8,3.)+snow(at+vec2(-uTime*.004,uTime*.02),.17,.006,.022,.9,8.);
  x+=dust*mix(vec3(.10,.15,.14),vec3(.010,.022,.045),uNight)*(.35+shaft);
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*mix(.45,.8,uNight);
  color=finish(x*mix(1.10,1.75,uNight),uTime);
}`;
const FISH=`
uniform sampler2D tFish,tDepth,tMask;
${COMMON}
void main(){ // trait: away, 1 for a fish and 0 for a bubble, a number of its own, —
  vec4 f=textureLod(tFish,skin,max(0.,log2(length(fwidth(skin)*vec2(1536,1024)))-.35));if(f.a<.01)discard;
  vec2 p=at-uPan*.35,uv=place(uPicture,p);float away=trait.x;
  // What is nearer hides it.
  float behind=-log(max(texture(tDepth,uv).r,.004))*3.,open=mix(1.,smoothstep(-.10,.05,behind-away),texture(tMask,uv).r);
  float a=f.a*open;if(a<.01)discard;
  vec3 c=pow(f.rgb,vec3(2.2));c/=1.001-min(c,vec3(.985));
  vec3 at3=inWater(at,away);float glint=net(at3.xz*1.2+vec2(at3.y*.18,at3.y*.35)+trait.z,uTime*.42+3.);
  float turned=1.+.42*lean*trait.y; // Flanks catch the light as the body bends.
  vec3 x=c*(lampColor()*(.95+1.1*glint)*turned*1.05+mix(vec3(.10,.17,.17),vec3(.010,.022,.050),uNight));
  x=mix(water(at.y),x,exp(-max(away-1.,0.)/mix(6.2,4.6,uNight)));
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*mix(.45,.8,uNight);
  color=vec4(finish(x*mix(1.10,1.75,uNight),uTime).rgb*a,a);
}`;

// Bubbles rise in two thin strings from the sand, swinging and growing a little on the way.
const STRINGS=[[-1.02,2.05,.16],[1.22,1.85,.13]];
export function bubbles(time){
  const list=[];
  STRINGS.forEach(([x,away,z],s)=>{for(let i=0;i<13;i++){
    const life=5.2+(i%4)*.5,t=((time+i*life/13*1.7+s*3)%life)/life,shy=Math.sin(Math.floor((time+i*life/13*1.7+s*3)/life)*12.9+i*78.2);
    if(shy<-.25)continue;
    list.push({x:x+.018*Math.sin(t*22+i)+.03*t*Math.sin(i*2.4),away:away+.03*Math.cos(t*17+i),z:z+t*2.1,size:(.012+.010*Math.abs(shy))*(1+.5*t)});}});
  return list;
}

let shoal=[],half=1.31;
/** Everything that is drawn on strips, far ones first: 16 numbers each. */
function strips({time,still}){
  const list=shoal.map(fish=>{const kind=KINDS[fish.kind],k=LENS.away/fish.away,size=kind.size*fish.scale*k;
    return [fish.x*k,LENS.z+(fish.z-LENS.z)*k,kind.box[0]*size,kind.box[1]*size,fish.yaw,fish.pitch,-fish.phase*1.6,kind.bend*(.55+.45*Math.min(1.6,fish.pace)),...kind.cell,fish.away,1,fish.scale*9,0];});
  if(!still)for(const b of bubbles(time)){const k=LENS.away/b.away,size=b.size*k;list.push([b.x*k,LENS.z+(b.z-LENS.z)*k,size,size,0,0,0,0,...BUBBLE,b.away,0,0,0]);}
  return list.sort((a,b)=>b[12]-a[12]).flat();
}

/** Live background: set(true) starts it, set(false) removes the canvas. pan(x, y): the board moved. */
export const createAquarium=createLive({name:'aquarium',pictures:PICTURES,up:{wide:.25,tall:.35},shader:SHADER,parallax:.02,
  files:[{name:'tLamps',file:'{shape}-lamps.webp'},{name:'tWater',file:'{shape}-water.webp'},{name:'tDepth',file:'{shape}-depth.webp',mips:true},{name:'tMask',file:'{shape}-mask.webp'},{name:'tSway',file:'{shape}-sway.webp'},{name:'tFish',file:'fish.webp',mips:true}],
  resized({width,height}){const next=Math.min(1.31,.67*Math.max(1,width/height));if(!shoal.length||Math.abs(next-half)>.3){half=next;shoal=makeShoal(half);}},
  step(dt,{time}){stepShoal(shoal,dt,time,half);},
  sprites:{shader:FISH,list:strips}});
