// Live background "Новогодняя комната": a living room on New Year's Eve, as close to a photograph as we could get.
// The room is a real 3D scene (the fir is grown twig by twig, with glass baubles, gifts, garlands and lanterns)
// rendered with physically based light. What ships in newyear/ is that light, taken apart:
//   day.webp   the room lit by the snowy window;   glow.webp  the same room lit by every bulb, the star and the lanterns;
//   mix.webp   how much of the glow comes from each of the three chains of bulbs on the tree;
//   glass.webp where the open air shows through the window: snow falls there.
// The page adds them up live, so when a chain on the tree fades, the light on the wall and on the gifts fades with it.
// Light theme: a winter day. Dark theme: moonlight outside, and the room is lit by the tree.
import {createLive,clamp} from './live-gl.js';

const TAU=Math.PI*2;
// Metres on the plane of the tree: x from its trunk, z up from the floor. [left, bottom, width, height]
export const PICTURES={wide:[-2.45,-.393125,4.9,2.75625],tall:[-1.275,-1.379,2.55,4.658]};
/** The star on top of the tree, the candles in the lanterns, the panes of the window. */
export const STAR=[0.0,2.2623],CANDLES=[[1.1789,0.9422],[1.3509,0.9081]],GLASS=[-1.8479,0.9653,0.911,1.0142];
/** Light of the bulbs: warm white, then red, green, blue, amber, pink. */
export const BULB_COLORS=[[1,.62,.28],[1,.1,.06],[.1,1,.22],[.12,.32,1],[1,.42,.05],[1,.16,.5]];
// Every bulb that can be seen: x, z (mm), chain, colour. Taken from the scene.
const LIST=[654,248,0,0,-634,313,0,0,-664,283,1,0,-548,207,2,2,-431,201,0,0,-312,211,1,0,-45,196,0,0,100,195,1,0,246,208,2,5,370,206,0,0,575,250,2,4,687,322,2,1,671,328,0,0,552,384,2,2,-611,374,0,0,-650,392,1,0,-635,394,2,2,-651,332,0,0,-565,345,1,0,-509,343,2,3,-318,308,1,0,-187,331,2,5,-54,285,0,0,87,288,1,0,210,302,2,4,333,313,0,0,450,318,1,0,527,353,2,1,607,366,0,0,636,381,1,0,-556,468,1,0,-517,422,2,5,-431,434,0,0,-311,426,1,0,-193,417,2,4,-63,404,0,0,73,415,1,0,191,412,2,1,309,426,0,0,430,446,1,0,515,472,2,2,553,480,0,0,580,506,1,0,632,528,2,3,-568,568,0,0,-609,571,2,5,-582,548,0,0,-417,548,0,0,-69,520,0,0,280,547,0,0,488,545,2,3,531,588,0,0,-568,660,1,0,-562,670,2,4,-464,635,2,1,-400,646,0,0,-304,642,1,0,-190,642,2,2,-75,627,0,0,46,651,1,0,162,677,2,3,276,670,0,0,353,665,1,0,447,663,2,5,548,699,1,0,546,734,2,4,532,744,1,0,-541,768,1,0,-535,753,2,1,-512,737,0,0,-490,785,1,0,-432,782,2,2,-293,735,1,0,-181,768,2,3,32,752,1,0,144,742,2,5,249,774,0,0,321,806,1,0,395,789,2,4,453,798,0,0,488,813,1,0,533,816,2,1,503,834,0,0,350,849,1,0,-520,880,2,2,-452,884,1,0,-414,858,2,3,-364,891,0,0,-271,852,1,0,-181,860,2,5,-77,903,0,0,225,895,0,0,301,906,1,0,373,910,2,1,267,967,2,5,-328,964,0,0,-178,1009,2,4,-84,996,0,0,14,1010,1,0,105,1012,2,1,193,1028,0,0,282,1023,1,0,428,1051,1,0,460,1065,0,0,29,1081,2,1,-399,1116,1,0,-346,1120,2,4,-240,1099,1,0,-164,1126,2,1,-81,1136,0,0,6,1133,1,0,89,1162,2,2,177,1166,0,0,246,1146,1,0,311,1160,2,3,348,1154,0,0,380,1158,1,0,412,1156,0,0,-388,1231,0,0,-351,1244,1,0,-328,1273,2,1,-219,1264,1,0,-147,1255,2,2,-1,1289,1,0,145,1290,0,0,270,1283,2,5,366,1277,2,4,368,1305,0,0,-86,1343,1,0,-336,1365,1,0,-339,1393,0,0,-311,1362,1,0,-275,1383,2,2,-194,1439,1,0,57,1438,2,5,120,1453,0,0,172,1436,1,0,228,1462,2,4,263,1456,0,0,295,1468,1,0,309,1474,2,1,-270,1591,0,0,-262,1558,1,0,-192,1597,0,0,-112,1604,2,5,-8,1589,1,0,137,1625,1,0,174,1633,2,1,205,1632,0,0,216,1650,1,0,215,1662,2,3,-176,1786,1,0,-69,1875,2,4,-41,1871,0,0,-7,1894,1,0,23,1883,2,1,52,1917,0,0,72,1912,1,0,92,1925,2,2,101,1919,0,0,107,1958,2,3];
export const BULBS=[];for(let i=0;i<LIST.length;i+=4)BULBS.push({x:LIST[i]/1000,z:LIST[i+1]/1000,chain:LIST[i+2],color:LIST[i+3],phase:(i*.6180339)%1,pace:.7+.6*((i*.7548777)%1)});
const WALL=[-2300,2224,-2233,2160,-2168,2164,-2109,2126,-2042,2074,-1981,2020,-1916,2010,-1853,2007,-1787,1973,-1724,1975,-1660,2007,-1600,1964,-1531,2039,-1472,2054,-1406,2085,-1342,2111,-1280,2182,-1214,2186,-1129,2234,-1065,2164,-1002,2115,-939,2061,-876,2066,-812,2038,-749,1976,-686,1997,-620,1975,-557,1996,-494,1988,-431,1985,-366,2033,-303,2046,-239,2052,-175,2120,-111,2157,-48,2231,37,2217,101,2173,165,2135,228,2079,292,2069,355,2015,419,2011,483,1981,547,1974,611,1964,673,2009,737,1975,803,2025,866,2050,928,2098,991,2135,1056,2151,1122,2201,1206,2214,1270,2189,1330,2140,1398,2100,1459,2045,1524,2014,1588,1995,1652,1999,1714,1996,1781,1979,1840,2000,1906,1987,1972,2050,2035,2076,2095,2047,2160,2137,2221,2176,2284,2216];
export const GARLAND=[];for(let i=0;i<WALL.length;i+=2)GARLAND.push([WALL[i]/1000,WALL[i+1]/1000]);

/** How bright each of the three chains on the tree is, 0.45…1.15: they swell and sink one after another. */
export function chainGlow(chain,time){return .8+.35*Math.sin(TAU*(time/9+chain/3))*(.75+.25*Math.sin(time*.23+chain));}
/** One bulb's own twinkle on top of its chain, 0.25…1. */
export function bulbGlow(bulb,time){const wave=.5+.5*Math.sin(TAU*(time*bulb.pace*.32+bulb.phase));return .25+.75*wave*wave;}
/** The garland on the wall: a wave of light runs along it, 0.35…1. */
export function garlandGlow(index,time){return .35+.65*(.5+.5*Math.sin(index*.42-time*1.5))**2;}
/** The star breathes slowly, 0.8…1. */
export function starGlow(time){return .9+.1*Math.sin(time*.9)*Math.cos(time*.37);}
/** A candle flame in a lantern: mostly steady, sometimes it dips. 0.7…1.15 */
export function candleGlow(time,seed=0){return clamp(.95+.09*Math.sin(time*7.3+seed)*Math.sin(time*2.1+seed*2)+.08*Math.sin(time*13.7+seed*5)*Math.sin(time*.8+seed),.7,1.15);}

const SHADER=`
uniform sampler2D tDay,tGlow,tMix,tGlass;uniform vec4 uGlass;uniform vec3 uChains;uniform vec2 uLamps;uniform float uStar;
void main(){
  vec2 uv=place(uPicture,at);
  vec3 day=light(tDay,uv),glow=light(tGlow,uv),part=texture(tMix,uv).rgb;
  vec2 g=place(uGlass,at);float open=all(greaterThan(g,vec2(0)))&&all(lessThan(g,vec2(1)))?texture(tGlass,g).r:0.;
  float rest=max(0.,1.-part.r-part.g-part.b);
  vec2 a=at-vec2(1.1789,0.9422),b=at-vec2(1.3509,0.9081);
  float near=1.+(uLamps.x-1.)*exp(-dot(a,a)*9.)+(uLamps.y-1.)*exp(-dot(b,b)*9.);
  float power=dot(part,uChains)+rest*uStar*near;
  // Moonlight in the room is faint; the snow outside is bright under it.
  vec3 moon=mix(vec3(.020,.031,.062),vec3(.060,.105,.22),open);
  vec3 x=day*mix(vec3(1.3),moon,uNight)+glow*power*mix(.34,1.,uNight);
  // Light spilling inside the lens around everything bright.
  x+=textureLod(tGlow,uv,5.).rgb*vec3(.030,.022,.014)*mix(.3,1.,uNight)*(.5+.5*uStar);
  if(open>.01){
    float s=0.;vec2 p=at;
    s+=.55*snow(p,.035,.10,.055,.5,1.)+.65*snow(p,.06,.17,.07,.5,2.)+.8*snow(p,.12,.30,.075,.7,3.)+.5*snow(p,.26,.5,.11,1.,4.);
    x=mix(x,mix(vec3(1.15),vec3(.20,.26,.40),uNight),open*clamp(s,0.,1.)*mix(.85,.7,uNight));
  }
  vec2 v=(at-uView.xy)/uView.zw-.5;x*=1.-dot(v,v)*mix(.18,.55,uNight);
  color=finish(x,uTime);
}`;

/** The points of light: every bulb, the star, the flames. */
export function sparkles({time,night,still}){
  const list=[],t=still?3:time,k=.35+.65*night;
  for(const bulb of BULBS){const c=BULB_COLORS[bulb.color],g=bulbGlow(bulb,t)*chainGlow(bulb.chain,t);list.push(bulb.x,bulb.z,.034+.018*g,k*g*(bulb.color?1.25:.85),...c);}
  GARLAND.forEach(([x,z],i)=>{const g=garlandGlow(i,t);list.push(x,z,.026+.014*g,k*g*.7,...BULB_COLORS[0]);});
  list.push(STAR[0],STAR[1],.42,k*.55*starGlow(t),1,.74,.38);
  CANDLES.forEach(([x,z],i)=>{list.push(x,z+.012,.15,k*.7*candleGlow(t,i*3),1,.55,.2);});
  return list;
}

/** Live background: set(true) starts it, set(false) removes the canvas. */
export const createNewYear=createLive({name:'newyear',pictures:PICTURES,up:{wide:.55,tall:.6},shader:SHADER,core:.2,
  files:[{name:'tDay',file:'{shape}-day.webp'},{name:'tGlow',file:'{shape}-glow.webp',mips:true},{name:'tMix',file:'{shape}-mix.webp'},{name:'tGlass',file:'glass.webp'}],
  uniforms({time,still}){const t=still?3:time;
    return {uGlass:GLASS,uChains:[0,1,2].map(chain=>chainGlow(chain,t)),uStar:starGlow(t),uLamps:CANDLES.map((_,i)=>candleGlow(t,i*3))};},
  spots:sparkles});
