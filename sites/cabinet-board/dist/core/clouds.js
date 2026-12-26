// Live background "Облака": cumulus drifting over, as close to a photograph as we could get.
// The clouds are a volume of droplets: sunlight was followed into them, scattered and followed out to the lens.
// Files in clouds/: sky0…sky7.webp, eight moments of the same sky. Each holds the light apart: sunlight in the cloud (red),
// the light of the blue sky in it (green), and how much of the sky it hides (blue).
// Live: between two moments the clouds are carried along by the wind (faster the higher they stand above the horizon,
// as perspective wants) while one moment turns into the next, so they boil and change shape as they pass.
// Light theme: the sun. Dark theme: the same clouds in moonlight, with stars in the gaps.
import {createLive} from './live-gl.js';

/** The two framings, in tangents of the angle from the middle of the horizon: [left, bottom, width, height]. */
export const PICTURES={wide:[-.7,.02,1.4,.7875],tall:[-.375,.03,.75,1.37]};
/** What the pictures of the clouds cover, how many there are, seconds from one to the next, and how far the wind carries a cloud in between (at the top of the sky, tangents). */
export const COVER=[-.86,.02,1.72,1.4],MOMENTS=8,PACE=15,DRIFT=26*8/1500;
/** Which moments are on screen: [first, second, how far between them 0…1]. */
export function momentsAt(time){const at=(time/PACE)%MOMENTS,first=Math.floor(at);return [first,(first+1)%MOMENTS,at-first];}

const PAIR=Array.from({length:MOMENTS},(_,i)=>`if(k==${i})return textureLod(tSky${i},uv,0.).rgb;`).join('');
const SHADER=`
uniform sampler2D ${Array.from({length:MOMENTS},(_,i)=>'tSky'+i).join(',')};uniform vec4 uCover;uniform vec3 uMoments;
vec3 stored(int k,vec2 uv){${PAIR}return vec3(0);}
vec3 moment(int k,vec2 p){vec3 c=stored(k,place(uCover,p));c.rg*=c.rg;c.rg/=1.001-min(c.rg,vec2(.98));return c;}
void main(){
  float px=uView.z/uSize.x,h=max(at.y,0.),t=uMoments.z;
  vec2 p=at+uPan*.9;float drift=${DRIFT.toFixed(5)}*max(p.y,0.);
  // Both moments, moved to where the wind has them now.
  vec3 a=moment(int(uMoments.x),vec2(p.x-drift*t,p.y)),b=moment(int(uMoments.y),vec2(p.x+drift*(1.-t),p.y));
  // From the last moment back to the first the sky is a different one: old clouds melt away in patches, new ones gather.
  float turn=int(uMoments.x)==${MOMENTS-1}?smoothstep(-.30,.30,t*1.6-.3-fbm(vec2(p.x-drift*t,p.y)*3.4+7.)):t;
  vec3 c=mix(a,b,turn);
  vec2 lit=c.rg;float hide=c.b;
  // Clear sky: deep overhead, pale at the horizon, brighter towards the sun on the right.
  float side=.5+.5*tanh(at.x*1.4);
  vec3 day=mix(vec3(.085,.215,.56),vec3(.035,.115,.40),smoothstep(.1,1.2,h))+vec3(.47,.53,.50)*exp(-h*5.2)+vec3(.09,.085,.07)*side*exp(-h*1.3);
  float veil=smoothstep(.45,.95,fbm(vec2(at.x*1.1+uTime*.002,1.)/(h+.35)*vec2(1.6,5.)+fbm(vec2(at.x,h)*3.)*1.2))*.10*smoothstep(.1,.5,h);
  day+=veil*vec3(.9,.95,1.);
  vec3 night=mix(vec3(.0165,.026,.060),vec3(.0050,.0095,.0270),smoothstep(0.,.9,h))+vec3(.020,.026,.040)*exp(-h*5.)+vec3(.012,.016,.024)*side;
  vec2 far=at-uPan*.5;
  if(uNight>0.)night+=(stars(far,34.,1.,.55,px)+stars(far,13.,2.,.4,px)*1.6+stars(far,80.,3.,.5,px)*.3)*.55*smoothstep(.02,.3,h)*(1.-hide);
  lit.x*=mix(mix(.66,1.,smoothstep(.10,.95,lit.x)),1.,uNight); // By day the shaded sides stay a little darker.
  vec3 sun=mix(vec3(1.06,.99,.88),vec3(.135,.165,.225),uNight),blue=mix(vec3(.265,.365,.560),vec3(.0135,.0205,.042),uNight);
  vec3 cloud=lit.x*sun+lit.y*blue;
  // The further a cloud, the more air lies in front of it.
  float air=exp(-1700./max(p.y,.02)/26000.);
  vec3 haze=mix(vec3(.60,.71,.84),vec3(.031,.042,.075),uNight);
  vec3 x=mix(day,night,uNight)*(1.-hide)+mix(haze*hide,cloud,air);
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*mix(.18,.55,uNight);
  color=finish(x*mix(.80,1.65,uNight),uTime);
}`;

/** Live background: set(true) starts it, set(false) removes the canvas. pan(x, y): the board moved. */
export const createClouds=createLive({name:'clouds',pictures:PICTURES,up:{wide:.3,tall:.3},shader:SHADER,parallax:.02,
  files:Array.from({length:MOMENTS},(_,i)=>({name:'tSky'+i,file:`sky${i}.webp`})),
  uniforms:({time,still})=>({uCover:COVER,uMoments:momentsAt(still?0:time)})});
