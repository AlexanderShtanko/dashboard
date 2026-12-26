// Live background "Звёздное небо": the Milky Way over a mountain lake, as close to a photograph as we could get.
// The land is a 3D scene (mountains carved by simulated rivers, forest on the slopes) rendered in several lights;
// the Milky Way is computed the way a long exposure sees it: clouds of stars too faint to tell apart, dust in front of
// them that dims and reddens, pink hydrogen. Files in stars/:
//   sky.webp    the Milky Way;       day.webp  the land at dawn;
//   light.webp  the land by starlight (red) and by the moon (green), as shades of grey,
//               and how clear the air in front of it is (blue);   mask.webp  where the land is.
// The brighter stars are drawn live, so they stay sharp on any screen and twinkle, each at its own pace and stronger
// near the horizon; the sky turns slowly, meteors cross it, and the lake mirrors everything.
// Dark theme: a moonless night. Light theme: dawn, when the last stars are fading.
import {createLive} from './live-gl.js';

/** The two framings, in tangents of the angle from the middle of the horizon: [left, bottom, width, height]. */
export const PICTURES={wide:[-.7,-.17875,1.4,.7875],tall:[-.38,-.27413,.76,1.38827]};
/** The part of the sky the picture of the Milky Way covers, and the point the sky turns around. */
export const SKY=[-1.05,-.42,2.1,1.94],POLE=[-.08,.52];
/** How far the sky has turned, radians: it sways back and forth, so the picture never runs out. */
export function turn(time){return .13*Math.sin(time/150);}

/** Meteors: when the next one flies, where, and how bright it is at this moment. */
export function createMeteors(rand=Math.random){
  let wait=2+rand()*4,life=0,span=1,path=[0,0,0,0],power=0;
  return {
    step(dt,view){
      if(life>0){life-=dt/span;return;}
      if((wait-=dt)>0)return;
      wait=5+rand()*9;life=1;span=.45+rand()*.6;power=.35+rand()*rand()*1.1;
      const angle=-Math.PI*(.16+.68*rand()),length=.10+rand()*.22;
      path=[view[0]+view[2]*(.1+.8*rand()),view[1]+view[3]*(.62+.34*rand()),Math.cos(angle)*length,Math.sin(angle)*length*.7];
    },
    /** [x, y, dx, dy] of the whole path and [how much of it is flown 0…1, brightness]. */
    get now(){const flown=1-Math.max(0,life);return {path,state:[flown,life>0?power*Math.sin(Math.PI*Math.min(1,flown*1.05))**.7:0]};}
  };
}

const SHADER=`
uniform sampler2D tSky,tDay,tLight,tMask;uniform vec4 uSky,uMeteor;uniform vec2 uPole,uFlown;uniform float uTurn;
float cirrus(vec2 p){ // High thin clouds, seen in perspective.
  vec2 q=vec2(p.x,1.)/(p.y+.10);q=q*vec2(.55,.34)+vec2(uTime*.0022,0);
  float a=fbm(q*vec2(1.,2.6)+fbm(q*1.7)*1.3),b=fbm(q*vec2(3.,9.)+a*2.);
  return smoothstep(.36,.66,a*.72+b*.36)*smoothstep(.0,.06,p.y);
}
vec3 heaven(vec2 p,float blur,float px){
  float h=max(p.y,0.);vec2 far=p-uPan*.75,q=far-uPole;float c=cos(uTurn),s=sin(uTurn);q=mat2(c,s,-s,c)*q+uPole;
  float thick=1.-exp(-(h+.012)*11.); // Near the horizon the air swallows the stars.
  vec3 milky=pow(textureLod(tSky,place(uSky,q),blur).rgb,vec3(2.2));milky/=1.001-min(milky,vec3(.985));
  vec3 night=mix(vec3(.0125,.0145,.020),vec3(.0045,.0062,.0125),smoothstep(0.,.55,h))
    +vec3(.050,.028,.014)*exp(-h*13.)*(.65+.5*sin(p.x*3.+1.))+vec3(.004,.0085,.0045)*exp(-pow((h-.16)/.12,2.));
  night+=milky*.135*thick*vec3(1.,.98,.96);
  // Dawn: the sun is still behind the mountains on the left.
  float side=.5+.5*tanh((-.25-p.x)*1.6);
  vec3 dawn=mix(vec3(.23,.40,.66),vec3(.060,.155,.40),smoothstep(.0,.8,h))+vec3(1.05,.48,.20)*exp(-h*(6.6-1.6*side))*(.40+.85*side)+vec3(.24,.10,.13)*exp(-h*2.6);
  dawn+=milky*.055*smoothstep(.12,.6,h);
  float veil=cirrus(far);dawn=mix(dawn,vec3(1.35,.80,.62)*(.55+.55*side)*exp(-h*.9)+vec3(.12,.14,.20),veil*.75);
  vec3 x=mix(dawn,night,uNight);
  vec3 l=stars(q,30.,1.,.55,px)*1.1+stars(q,12.,2.,.42,px)*1.9+stars(q,70.,3.,.6,px)*.4;
  x+=l*thick*mix(.10*smoothstep(.15,.6,h)*(1.-veil),.85,uNight)*exp(-blur*.6);
  if(uFlown.y>0.){
    vec2 d=uMeteor.zw,m=p-uMeteor.xy;float along=dot(m,d)/dot(d,d),off=length(m-d*along)/max(px,.0005);
    float tail=smoothstep(uFlown.x-.55,uFlown.x,along)*step(along,uFlown.x)*step(0.,along);
    x+=mix(vec3(.55,.95,.80),vec3(1.,.93,.85),tail)*tail*tail*exp(-off*off*(.35+.5*(1.-tail)))*uFlown.y*mix(.8,2.2,uNight);
  }
  return x;
}
vec3 scene(vec2 p,float blur,float px){
  vec2 uv=place(uPicture,p);float cover=textureLod(tMask,uv,blur).r;
  vec3 up=cover<.999?heaven(p,blur,px):vec3(0);
  if(cover<.004)return up;
  vec3 lit=textureLod(tLight,uv,blur).rgb;float air=lit.b;lit*=lit;lit/=1.001-min(lit,vec3(.98));
  vec3 day=pow(textureLod(tDay,uv,blur).rgb,vec3(2.2));day/=1.001-min(day,vec3(.98));
  float side=.5+.5*tanh((-.25-p.x)*1.6);
  vec3 land=mix(day*vec3(.78,.72,.80),lit.r*vec3(.030,.040,.062)+lit.g*vec3(.012,.016,.027),uNight);
  vec3 haze=mix(mix(vec3(.40,.40,.52),vec3(1.05,.60,.38),side*.8),vec3(.0140,.0172,.0235),uNight);
  // Mist lies on the water in the morning.
  float mist=exp(-p.y*52.)*(.35+.65*fbm(vec2(p.x*7.+uTime*.012,p.y*30.)));
  land=mix(haze,land,air*(1.-mist*mix(.75,.30,uNight)));
  return mix(up,land,cover);
}
void main(){
  float px=uView.z/uSize.x;vec3 x;
  if(at.y>=0.)x=scene(at,0.,px);
  else{
    vec2 r=ripple(at,uTime*.8)*.7,p=vec2(at.x+r.x,-at.y*1.02+r.y);
    x=scene(p,smoothstep(.0,.2,-at.y)*1.1,px*1.5);
    x=x*mix(.50,.92,pow(1.-clamp(-at.y,0.,1.),5.))*vec3(.92,.98,1.)+mix(vec3(.010,.020,.034),vec3(.0006,.0011,.0022),uNight);
    x*=1.-.3*exp(at.y*420.); // The dark line of the far shore.
  }
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*.45;
  color=finish(x*mix(.72,1.9,uNight),uTime);
}`;

let meteors=createMeteors();
/** Live background: set(true) starts it, set(false) removes the canvas. pan(x, y): the board moved. */
export const createStars=createLive({name:'stars',pictures:PICTURES,up:{wide:.35,tall:.25},shader:SHADER,parallax:.02,
  files:[{name:'tSky',file:'sky.webp',mips:true},{name:'tDay',file:'{shape}-day.webp',mips:true},{name:'tLight',file:'{shape}-light.webp',mips:true},{name:'tMask',file:'{shape}-mask.webp',mips:true}],
  step(dt,state){if(state.view)meteors.step(dt,state.view);},
  uniforms({time,still}){const {path,state}=meteors.now;return {uSky:SKY,uPole:POLE,uTurn:still?0:turn(time),uMeteor:path,uFlown:still?[0,0]:state};}});
