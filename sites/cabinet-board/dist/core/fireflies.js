// Live background "Светлячки": fireflies over a meadow at the edge of a wood, as close to a photograph as we could get.
// The meadow is a real 3D scene (tens of thousands of blades of grass, daisies, bellflowers, trees grown branch by branch
// and leaf by leaf) rendered with physically based light. Files in fireflies/:
//   day.webp    the last sun of a summer day;
//   light.webp  the meadow in moonlight (red) and in even light from all around (green), and how far away it is (blue);
//   mask.webp   where the land ends and the sky begins;   sway.webp   how freely every blade and leaf moves in the wind.
// Live: gusts run over the grass; each firefly wanders through the air at its own distance, flashes, hides behind what is
// nearer than itself, and really lights up the blades around it. Close ones are out of focus, as a lens would show them.
// Light theme: just after sunset. Dark theme: a moonlit night.
import {createLive,clamp} from './live-gl.js';

/** Metres on a plane six metres in front of the lens, z up from the ground. [left, bottom, width, height] */
export const PICTURES={wide:[-4.2,-.5125,8.4,4.725],tall:[-2.3,-1.7013,4.6,8.4027]};
/** How many fireflies, how high the lens is, and how near and far they fly, metres. */
export const FLIES=30,EYE=1.05,NEAR=1.5,FAR=17;

/** A firefly: where it hovers, how it wanders and how it flashes. */
export function makeFlies(rand=Math.random,count=FLIES){
  return Array.from({length:count},(_,i)=>{
    const away=NEAR+(FAR-NEAR)*((i+rand())/count)**1.5;
    return {away,x:(rand()-.5)*1.36*away,z:.25+rand()**1.3*(.55+away*.13),roam:.25+rand()*.55+away*.03,
      pace:.10+rand()*.16,phase:Array.from({length:6},()=>rand()*Math.PI*2),beat:2.6+rand()*3.4,offset:rand()*10,power:.75+rand()*.5};
  });
}
/** Where it is at a moment: metres to the side, up and away. It drifts along slow loops and never dives into the ground. */
export function flyAt(fly,time){
  const [a,b,c,d,e,f]=fly.phase,t=time*fly.pace*2;
  return {x:fly.x+fly.roam*(Math.sin(t+a)+.45*Math.sin(t*2.3+b)),z:Math.max(.12,fly.z+fly.roam*.42*(Math.sin(t*1.3+c)+.4*Math.sin(t*2.9+d))),away:Math.max(1.2,fly.away+fly.roam*.6*Math.sin(t*.8+e)+.1*Math.sin(t*2+f))};
}
/** Its light: a quick rise, a slow fade, then almost dark until the next flash. 0.03…1.3 */
export function flash(fly,time){
  const t=((time+fly.offset)%fly.beat+fly.beat)%fly.beat;
  const glow=t<.22?t/.22:Math.exp(-(t-.22)*1.75);
  return .03+fly.power*clamp(glow);
}

const SHADER=`
uniform sampler2D tDay,tLight,tMask,tSway;uniform vec4 uFlies[${FLIES}];
float gust(vec2 w){return fbm(vec2(w.x*.22-uTime*.42,w.y*.16+uTime*.05))*1.5-.45;}
void main(){
  vec2 p=at,uv=place(uPicture,p);
  // How far away the thing here is, and how it moves in the wind.
  float away=-log(max(texture(tLight,uv).b,.004))*40.,k=texture(tSway,uv).r;
  float g=gust(vec2(p.x*away/6.,away)),flutter=noise(vec2(p.x*9.+uTime*1.7,p.y*9.-uTime*1.1))-.5;
  vec2 bend=vec2(g*.050+.018*sin(uTime*1.9+p.x*away*.9+away)*max(g,.1)+flutter*.010,-abs(g)*.012+flutter*.004)*k*k*clamp(6./away,.0,1.6);
  p-=bend;uv=place(uPicture,p);
  vec3 lit=texture(tLight,uv).rgb;away=-log(max(lit.b,.004))*40.;float air=lit.b;lit*=lit;lit/=1.001-min(lit,vec3(.98));lit*=.5;
  vec3 day=light(tDay,uv);float cover=texture(tMask,uv).r;
  float h=clamp((at.y-1.)/6.,0.,1.),px=uView.z/uSize.x;
  // Sky.
  float side=exp(-pow((at.x-.7)/3.2,2.));
  float strip=smoothstep(.42,.72,fbm(vec2(at.x*.22+uTime*.004,at.y*1.5))*.8+.3*fbm(vec2(at.x*.7,at.y*5.)))*smoothstep(1.2,2.4,at.y);
  vec3 dusk=mix(vec3(.36,.36,.50),vec3(.085,.135,.32),smoothstep(0.,.75,h))+vec3(1.35,.60,.20)*exp(-h*7.5)*(.35+.75*side)+vec3(.34,.12,.12)*exp(-h*2.8);
  dusk=mix(dusk,vec3(1.30,.56,.36)*(.45+.65*side)*exp(-h*1.2),strip*.6);
  vec3 night=mix(vec3(.0215,.040,.082),vec3(.0045,.0085,.0240),smoothstep(0.,.75,h))+vec3(.012,.017,.026)*exp(-pow(length(at-vec2(3.4,5.2))/3.,2.));
  night=mix(night,night*1.35+.004,strip*.5);
  vec2 far=(at-uPan*.8)/6.;
  if(uNight>0.)night+=(stars(far,40.,1.,.55,px/6.)+stars(far,15.,2.,.4,px/6.)*1.7+stars(far,90.,3.,.5,px/6.)*.3)*.60*smoothstep(1.4,3.2,at.y)*(1.-strip*.7);
  vec3 sky=mix(dusk,night,uNight);
  // Land: evening light or the moon, with mist gathering over the grass far off.
  vec3 land=mix(day*vec3(.92,.86,.84),lit.r*vec3(.052,.083,.158)*1.35,uNight);
  float mist=exp(-pow((at.y-1.12)/.42,2.))*(.45+.8*fbm(vec2(at.x*.5-uTime*.03,at.y*2.2)))*smoothstep(8.,34.,away);
  vec3 haze=mix(vec3(.80,.48,.34)*(.55+.6*side)+vec3(.05,.07,.12),vec3(.024,.041,.074),uNight);
  land=mix(haze,land,pow(air,mix(.34,.5,uNight))*(1.-.72*mist));
  // Fireflies light the blades near them.
  vec3 tint=vec3(.86,1.,.26),glow=vec3(0);
  for(int i=0;i<${FLIES};i++){
    vec4 f=uFlies[i];if(f.w<.02)continue;
    float scale=f.z/6.;vec2 d=at-f.xy;float r=length(d);
    vec3 w=vec3(d*away/6.,away-f.z);
    land+=lit.g*tint*vec3(1.,1.,.8)*f.w*.085/(dot(w,w)+.05)*mix(.55,1.,uNight);
    // The light itself: a point in focus six metres away, a soft disc when it is close.
    float open=f.z<3.2?1.:step(f.z-.15,away)*cover+(1.-cover);
    float disc=.0075/scale+px+.115*max(0.,1./f.z-1./5.5)*6./6.*1.6,e=r/disc;
    float sharp=clamp(.018/disc,.0,1.);
    float core=smoothstep(1.,mix(.86,.2,sharp),e)*mix(.55,3.2,sharp*sharp);
    glow+=(mix(tint,vec3(1.,1.,.72),.55)*core*open+tint*(.055*exp(-r*r/(disc*disc*9.+.004))+.018*exp(-r*5.))*mix(.35,1.,open))*f.w;
  }
  vec3 x=mix(sky,land,cover)+glow*mix(1.05,.95,uNight);
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*mix(.45,.8,uNight);
  color=finish(x*mix(.82,1.75,uNight),uTime);
}`;

const flies=makeFlies(),spots=new Float32Array(FLIES*4);
/** Live background: set(true) starts it, set(false) removes the canvas. pan(x, y): the board moved. */
export const createFireflies=createLive({name:'fireflies',pictures:PICTURES,up:{wide:.1,tall:.45},shader:SHADER,parallax:.015,
  files:[{name:'tDay',file:'{shape}-day.webp'},{name:'tLight',file:'{shape}-light.webp'},{name:'tMask',file:'{shape}-mask.webp'},{name:'tSway',file:'{shape}-sway.webp'}],
  uniforms({time,still,pan,view}){
    flies.forEach((fly,i)=>{const {x,z,away}=flyAt(fly,time),k=6/away,near=.03*(k-1);
      spots.set([x*k+pan.x*near*view[2],EYE+(z-EYE)*k-pan.y*near*view[3],away,still?.6*fly.power:flash(fly,time)],i*4);});
    return {uFlies:{size:4,data:spots}};
  }});
