// Live background "Северное сияние": the northern lights over a mountain lake in winter, as close to a photograph as
// we could get. The mountains were carved by simulated rivers, forested and lit in a 3D renderer; the aurora is a film of
// sheets of light standing on the magnetic field a hundred kilometres up, computed the way the real sky adds them up:
// green oxygen from 100 km, a red fringe far above it, a violet hem below. Files in aurora/:
//   day.webp    the land at dusk;   light.webp  the land lit by the aurora (red) and by the moon (green), as shades of grey,
//               and how clear the air in front of it is (blue);   mask.webp  where the land is;
//   aurora.webm  the lights, a seamless loop.
// The page puts them together live: the snow takes its colour from the lights burning above it at this very moment,
// and the lake mirrors all of it through moving ripples.
// Dark theme: night. Light theme: the blue hour, when the lights are out but the horizon still glows.
import {createLive} from './live-gl.js';

/** The two framings, in tangents of the angle from the middle of the horizon: [left, bottom, width, height]. */
export const PICTURES={wide:[-.7,-.17875,1.4,.7875],tall:[-.38,-.27413,.76,1.38827]};
/** The part of the sky the film covers. */
export const FILM=[-.84,0,1.68,1.2];

const SHADER=`
uniform sampler2D tDay,tLight,tMask,tFilm;uniform vec4 uFilm;
vec3 lights(vec2 p,float blur){
  p.x*=1.-.16*p.y; // Rays run along the magnetic field and seem to meet high overhead.
  vec3 c=textureLod(tFilm,place(uFilm,p),blur).rgb;return 3.*c*c;
}
vec3 heaven(vec2 p,float blur,float px){
  float h=max(p.y,0.);
  vec3 night=mix(vec3(.0085,.0125,.026),vec3(.0022,.0035,.0095),smoothstep(0.,.75,h))+vec3(.004,.009,.008)*exp(-h*9.);
  vec3 dusk=mix(vec3(.040,.095,.235),vec3(.012,.034,.115),smoothstep(.05,.9,h))+vec3(.62,.27,.15)*exp(-h*8.5)*(.72+.4*p.x)+vec3(.16,.11,.17)*exp(-h*3.4);
  vec3 x=mix(dusk,night,uNight);
  vec3 a=lights(p,blur);
  a/=1.+.35*a.g;x+=a*mix(.50,.78,uNight)*smoothstep(.0,.05,h);
  vec3 s=stars(p,46.,1.,.62,px)+stars(p,17.,2.,.40,px)*1.5+stars(p,110.,3.,.5,px)*.32;
  return x+s*mix(.16,.62,uNight)*smoothstep(.01,.16,h)*exp(-blur*.7)/(1.+3.*a.g);
}
vec3 scene(vec2 p,float blur,float px){
  vec2 uv=place(uPicture,p);float cover=textureLod(tMask,uv,blur).r;
  vec3 up=cover<.999?heaven(p,blur,px):vec3(0);
  if(cover<.004)return up;
  vec3 lit=textureLod(tLight,uv,blur).rgb;float air=lit.b;lit*=lit;lit/=1.001-min(lit,vec3(.98));
  vec3 day=textureLod(tDay,uv,blur).rgb;day=pow(day,vec3(2.2));day/=1.001-min(day,vec3(.98));
  // What the lights above this very slope look like from here, blurred: that is what falls on the snow.
  vec3 above=lights(vec2(p.x*.8,.42),6.5)*.55+lights(vec2(p.x,.62),7.5)*.45;
  above=max(above,vec3(0));
  vec3 night=lit.r*mix(above,vec3(dot(above,vec3(.33))),.45)*1.25+lit.g*vec3(.014,.022,.044);
  vec3 dusk=day*vec3(.20,.21,.33)+lit.r*above*.9;
  vec3 land=mix(dusk,night,uNight),haze=mix(vec3(.21,.155,.19),vec3(.010,.017,.026)+above*.12,uNight);
  land=mix(haze,land,air);
  return mix(up,land,cover);
}
void main(){
  float px=uView.z/uSize.x;vec3 x;
  if(at.y>=0.)x=scene(at,0.,px);
  else{
    vec2 r=ripple(at,uTime),p=vec2(at.x+r.x,-at.y*1.02+r.y);
    x=scene(p,smoothstep(.0,.2,-at.y)*1.1,px*1.6);
    float grazing=pow(1.-clamp(-at.y,0.,1.),5.);
    x=x*mix(.55,.92,grazing)*mix(vec3(.90,.97,1.),vec3(.82,.95,1.),uNight)+mix(vec3(.010,.022,.045),vec3(.0008,.002,.0045),uNight);
    x*=1.-.35*exp(at.y*420.); // The dark line of the far shore.
  }
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*.45;
  color=finish(x*mix(1.25,1.55,uNight),uTime);
}`;

/** Live background: set(true) starts it, set(false) removes the canvas. */
export const createAurora=createLive({name:'aurora',pictures:PICTURES,up:{wide:.35,tall:.25},shader:SHADER,
  files:[{name:'tDay',file:'{shape}-day.webp',mips:true},{name:'tLight',file:'{shape}-light.webp',mips:true},{name:'tMask',file:'{shape}-mask.webp',mips:true},{name:'tFilm',file:'aurora.webp',mips:true}],
  film:{name:'tFilm',file:'aurora.webm',mips:true},uniforms:()=>({uFilm:FILM})});
