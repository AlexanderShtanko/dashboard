// Live background "Снегопад": snow falling in a forest clearing, as close to a photograph as we could get.
// The forest is a real 3D scene (firs grown needle by needle with snow lying on every bough, footprints leading to a
// log cabin, a lantern by the track) rendered with physically based light. Files in snow/:
//   day.webp    an overcast winter day;
//   light.webp  the same place by the last blue light of the evening (red) and by the lantern and the windows (green), as shades of grey,
//               and how far away everything is (blue): air whitens what is distant, and far flakes fall behind the near trees;
//   mask.webp   where the forest is.
// Live on top of it: snow in eight depths, from fine powder between the trunks to big soft flakes out of focus right in
// front of the lens, all carried by one wind; flakes light up near the lantern; smoke rises from the chimney.
// Panning the board shifts the flakes by their depth, so the snow has real parallax.
import {createLive} from './live-gl.js';

/** Metres on a plane nine metres in front of the lens, z up from the ground. [left, bottom, width, height] */
export const PICTURES={wide:[-6.6,-.6625,13.2,7.425],tall:[-3.3,-2.128,6.6,12.056]};
/** Depths of the snow. away: metres; cell: distance between flakes; size: of a flake, in cells; soft: 0 sharp … 1 out of focus; fall: m/s; glow: how bright. */
export const SNOW_LAYERS=[
  {away:38,cell:.42,size:.10,soft:.6,fall:1.0,glow:.50},
  {away:24,cell:.50,size:.095,soft:.6,fall:1.05,glow:.62},
  {away:15,cell:.52,size:.085,soft:.5,fall:1.1,glow:.75},
  {away:9,cell:.50,size:.075,soft:.45,fall:1.15,glow:.88},
  {away:5.5,cell:.46,size:.070,soft:.5,fall:1.2,glow:.95},
  {away:3.2,cell:.42,size:.072,soft:.75,fall:1.25,glow:.90},
  {away:1.7,cell:.42,size:.095,soft:1,fall:1.3,glow:.62},
  {away:.8,cell:.46,size:.150,soft:1,fall:1.3,glow:.30}
];
/** The lantern, the middle of the cabin's windows, the top of the chimney. */
export const LAMP=[-.70,1.395],WINDOWS=[1.33,1.75],CHIMNEY=[1.5616,2.98];

/** Speed of the wind, m/s: it turns slowly, with gusts on top. */
export function wind(time){return .28*Math.sin(time*.05)+.16*Math.sin(time*.13+1)+.22*Math.max(0,Math.sin(time*.21+2))**4;}
/** The flame in the lantern, 0.8…1.1. */
export function lampGlow(time){return .96+.07*Math.sin(time*6.1)*Math.sin(time*1.7+1)+.05*Math.sin(time*11.3+2)*Math.sin(time*.9);}

const LAYERS=SNOW_LAYERS.length,SHADER=`
uniform sampler2D tDay,tLight,tMask;uniform vec4 uFlakes[${LAYERS}],uLook[${LAYERS}];uniform vec2 uLamp,uWindows,uChimney;uniform float uFlame,uWind,uSmoke;
// One depth of snow around a screen point p, metres at that depth.
float flakes(vec2 p,vec4 k,float soft,float seed){
  float cell=k.y,r0=k.z;p/=cell;p.y+=uTime*k.w/cell;
  // Every column falls at its own pace; flakes swing as they fall.
  float col=floor(p.x),pace=hash(vec2(col,seed*3.3));p.y+=pace*31.+uTime*k.w/cell*(pace-.5)*.35;
  vec2 id=vec2(col,floor(p.y)),f=fract(p);float a=hash(id+seed*7.1),b=hash(id.yx+seed*3.7),c=hash(id+seed*1.3+.5);
  float r=r0*(.40+1.05*c*c),room=.5-r;
  vec2 at=.5+vec2((a-.5)*room+sin(uTime*(.5+1.1*b)+a*6.28)*room*.5,(b-.5)*2.*room);
  vec2 d=(f-at)/r;float t=uTime*(a-.5)*1.5+b*6.;d=mat2(cos(t),sin(t),-sin(t),cos(t))*d;
  // Clumps of crystals are never round.
  float lump=1.+(1.-soft)*.26*sin(atan(d.y,d.x)*3.+a*20.)*(.5+.5*sin(atan(d.y,d.x)*5.+b*20.));
  return smoothstep(1.,1.-max(soft,.62),length(d)*lump)*(.35+.65*b);
}
void main(){
  vec2 p=at,uv=place(uPicture,p);
  vec3 lit=texture(tLight,uv).rgb;
  float cover=texture(tMask,uv).r,clear=lit.b,away=cover>.5?-log(max(clear,.0005))*60.:400.;
  lit*=lit;lit/=1.001-min(lit,vec3(.985));
  vec3 day=light(tDay,uv);
  float h=clamp((p.y-1.)/6.,0.,1.),gust=fbm(vec2(p.x*.35-uTime*.10,p.y*.6+uTime*.03));
  // The sky is one low cloud; it is brighter towards the horizon.
  float cloud=fbm(vec2(p.x*.16+uTime*.006,p.y*.34));
  vec3 skyDay=mix(vec3(.86,.90,.97),vec3(.58,.67,.80),h)*(.86+.28*cloud),skyNight=mix(vec3(.034,.060,.130),vec3(.010,.021,.056),h)*(.72+.56*cloud);
  vec3 sky=mix(skyDay,skyNight,uNight),haze=mix(vec3(.74,.80,.90),vec3(.030,.053,.118),uNight);
  // The lantern and the windows light the falling snow around them.
  vec2 a=p-uLamp,b=(p-uWindows)*vec2(.8,1.);float halo=uFlame*(.10/(dot(a,a)*3.+.10)+.05*exp(-dot(a,a)*.45))+.13*exp(-dot(b,b)*.55);
  vec3 warm=vec3(1.,.50,.18);
  vec3 dusk=lit.r*vec3(.060,.112,.262)*1.05+lit.g*warm*1.25*mix(1.,uFlame,exp(-dot(a,a)*.12));
  vec3 land=mix(day*vec3(.60,.61,.635)*(1.-.10*gust)+lit.g*warm*.10,dusk,uNight);
  float air=pow(clear,.62*(.8+.5*gust));land=mix(haze,land,air);
  vec3 x=mix(sky,land,cover);
  // Smoke from the chimney leans with the wind and thins out.
  float up=p.y-uChimney.y;
  if(up>0.&&up<3.2){
    float lean=uSmoke*(.35*up+.10*up*up),w=.07+.17*up;vec2 q=vec2((p.x-uChimney.x-lean-.10*sin(up*3.-uTime*.8)*up)/w,up);
    float puff=fbm(vec2(q.x*.9+3.,up*2.3-uTime*.62))*1.5-.32;
    float s=exp(-q.x*q.x*1.2)*clamp(puff,0.,1.)*smoothstep(3.2,.4,up)*smoothstep(0.,.08,up)*.75*(1.-cover*step(away,24.));
    x=mix(x,mix(vec3(.62,.67,.75),vec3(.050,.070,.125),uNight)+warm*.05*exp(-up*2.)*uNight,s);
  }
  // Light hanging in the snowy air.
  x+=warm*halo*mix(.10,.55,uNight);
  for(int i=0;i<${LAYERS};i++){
    vec4 f=uFlakes[i];if(f.x>away+2.)continue;
    float scale=f.x/9.;vec2 q=vec2(p.x,p.y-1.75)*scale+vec2(-uWind,0)-uPan*vec2(1.,1.)*9.;
    float s=flakes(q+vec2(float(i)*3.7,float(i)*1.9),f,uLook[i].x,float(i)+1.)*uLook[i].y;
    vec3 c=mix(vec3(1.02,1.04,1.08)*(.92+.2*h),vec3(.13,.195,.36),uNight)+warm*halo*mix(.1,3.4,uNight);
    x=mix(x,c,clamp(s,0.,1.)*mix(.92,.85,uNight));
  }
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*mix(.22,.6,uNight);
  color=finish(x*mix(1.05,1.55,uNight),uTime);
}`;
const pack=list=>({size:4,data:new Float32Array(list.flat())});
const FLAKES=pack(SNOW_LAYERS.map(layer=>[layer.away,layer.cell,layer.size,layer.fall])),LOOK=pack(SNOW_LAYERS.map(layer=>[layer.soft,layer.glow,0,0]));

let blown=0; // How far the wind has carried the snow, metres.
/** Live background: set(true) starts it, set(false) removes the canvas. pan(x, y): the board moved. */
export const createSnow=createLive({name:'snow',pictures:PICTURES,up:{wide:.12,tall:.45},shader:SHADER,parallax:.012,
  files:[{name:'tDay',file:'{shape}-day.webp'},{name:'tLight',file:'{shape}-light.webp'},{name:'tMask',file:'{shape}-mask.webp'}],
  step(dt,{time}){blown=(blown+wind(time)*dt)%1000;},
  uniforms({time,still}){return {uFlakes:FLAKES,uLook:LOOK,uLamp:LAMP,uWindows:WINDOWS,uChimney:CHIMNEY,uFlame:still?1:lampGlow(time),uWind:blown,uSmoke:.5+wind(time)};}});
