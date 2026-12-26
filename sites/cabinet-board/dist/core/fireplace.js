// Live background "Камин": a wood fire in a stone fireplace, as close to a photograph as we could get.
// The room is a real 3D scene (stone by stone, brick by brick, with bark, coals and brass) rendered with
// physically based light, and the flame is a simulation of burning gas rising around those very logs.
// What ships is the light, taken apart, so that the page can put it together live:
//   day.webp    the room lit by the window;           fire.webp   the same room lit by the fire and the candles;
//   mix.webp    how much of that light comes from the left half of the fire (red) and from the candles (green);
//   embers.webp the glowing coals and logs;           flames.webm twelve seconds of flame, a seamless loop.
// A shader adds them up: the light on the bricks and the floor follows the flame that is burning at this very
// moment, left and right apart, the coals breathe, the candles waver, hot air shimmers, sparks fly up the
// chimney, and the clock on the mantel shows the real time.
// Light theme: daylight from the window. Dark theme: moonlight, and the room is lit by the fire.
// Cheap by design: one pass over a few pictures at 30 frames a second; nothing runs while the tab is hidden,
// and with "reduce motion" the fire stands still. Until the pictures are loaded, and where WebGL is missing,
// the page shows a still of the same fireplace (style.css).

const TAU=Math.PI*2,FRAME=1000/31,MAX_SPARKS=28,DIR='./fireplace/';
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));

// Everything is measured in metres on the front plane of the fireplace: x from its middle, z up from the floor.
/** What the two pictures of the room show: one for wide screens, one for tall ones. [left, bottom, width, height] */
export const PICTURES={wide:[-1.81,-.283125,3.62,2.03625],tall:[-1.15,-1.15,2.3,4.2]};
/** Where the flame film and the picture of the embers lie. */
export const FLAMES=[-.46,.07,.92,1],EMBERS=[-.62,-.02,1.24,.62];
/** The mantel clock's dial and the tips of the candles' wicks. */
export const DIAL={x:0,z:1.4807,r:.0933},CANDLES=[[-.8064,1.4978,.044],[-.6937,1.4443,.041],[.708,1.464,.043],[.8206,1.5275,.045]];

/** The part of the room a screen shows: which picture, and [left, bottom, width, height] of the view inside it.
    The picture always covers the screen; what does not fit is cut mostly from the wall above or the floor below. */
export function view(width,height){
  const aspect=width/height,name=aspect<1.2?'tall':'wide',[left,bottom,w,h]=PICTURES[name];
  const vw=Math.min(w,h*aspect),vh=vw/aspect;
  return {name,rect:[left+(w-vw)/2,bottom+(h-vh)*(name==='wide'?.66:.42),vw,vh]};
}
/** A spark: thrown up from the logs, drifts and wobbles, lives one to three seconds. Metres and seconds. */
export function makeSpark(rand=Math.random){
  return {x:(rand()-.5)*.42,z:.24+rand()*.12,vx:(rand()-.5)*.16,vz:.3+.55*rand(),life:.9+rand()*1.7,age:0,wobble:rand()*TAU,size:.0016+rand()*.0022};
}
export function stepSpark(spark,dt){
  spark.age+=dt;spark.x+=(spark.vx+Math.sin(spark.age*5+spark.wobble)*.05)*dt;spark.z+=spark.vz*dt;spark.vz*=1-.35*dt;
  return spark.age<spark.life;
}
/** How bright a spark is: it flares at once, burns out, and is gone by the time it reaches the arch. */
export function sparkGlow(spark){return (1-spark.age/spark.life)**.7*clamp((.9-spark.z)/.12);}
/* Angles of the mantel clock's hands for a moment, in radians clockwise from 12: the hour hand moves
   between the hours, the minute hand between the minutes, the second hand ticks. Local time. */
export function clockHands(date){
  const sec=date.getSeconds(),min=date.getMinutes()+sec/60,hour=date.getHours()%12+min/60;
  return {hour:hour*TAU/12,minute:min*TAU/60,second:sec*TAU/60};
}

const ROOM_VERTEX=`#version 300 es
uniform vec4 uView;out vec2 at;
void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;at=uView.xy+uView.zw*p;gl_Position=vec4(p*2.-1.,0,1);}`;
const ROOM_FRAGMENT=`#version 300 es
precision highp float;
in vec2 at;out vec4 color;
uniform sampler2D uDay,uFire,uMix,uEmbers,uFlames;
uniform vec4 uPicture,uFlameBox,uEmberBox;uniform vec3 uHands,uDial;uniform vec3 uCandles[4];uniform vec4 uView;uniform float uTime,uNight,uSecond,uPixel;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
// The pictures keep highlights brighter than white: x/(1+x), then gamma.
vec3 light(sampler2D t,vec2 uv){vec3 c=min(pow(texture(t,uv).rgb,vec3(2.2)),.985);return c/(1.-c);}
vec2 place(vec4 box,vec2 p){vec2 uv=(p-box.xy)/box.zw;return vec2(uv.x,1.-uv.y);}
float flame(vec2 uv,float lod){float v=max(textureLod(uFlames,uv,lod).r-.035,0.);return v*v;}
float seg(vec2 p,float a,float tail,float len,float w0,float w1,float soft){
  vec2 d=vec2(sin(a),cos(a));float t=clamp(dot(p,d),-tail,len);return smoothstep(soft,-soft,length(p-d*t)-mix(w0,w1,clamp(t/len,0.,1.)));}
vec3 film(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 f=place(uFlameBox,at),p=at;
  // Hot air above the fire bends the view of the bricks a little.
  float inside=smoothstep(.62,.40,abs(at.x))*smoothstep(.30,.45,at.y)*smoothstep(1.0,.80,at.y);
  if(inside>0.){float heat=inside*(.35+3.*flame(f,4.));vec2 q=vec2(at.x*26.,at.y*17.-uTime*2.6);p+=heat*.0026*(vec2(noise(q),noise(q+31.))-.5);}
  vec2 uv=place(uPicture,p);
  // The light of the flame right now: its left and right halves, from the coarse levels of the film.
  vec2 now=vec2(textureLod(uFlames,vec2(.32,.62),7.).r,textureLod(uFlames,vec2(.68,.62),7.).r)/vec2(.178,.201);
  now=mix(vec2(1),now,.62);
  vec3 share=texture(uMix,uv).rgb;
  float waver=.94+.06*sin(uTime*5.3+at.x*3.)*sin(uTime*2.1+at.x*5.);
  float burn=share.r*now.x+max(0.,1.-share.r-share.g)*now.y;
  vec3 day=light(uDay,uv);
  vec3 sum=day*mix(vec3(1),vec3(.026,.036,.058),uNight);
  sum+=light(uFire,uv)*(burn*mix(.27,.42,uNight)+share.g*waver*mix(.5,1.,uNight));
  // Coals breathe slowly, each patch at its own pace, and flare a little when the flame does.
  vec2 e=place(uEmberBox,at);
  if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){
    float edge=smoothstep(0.,.16,e.x)*smoothstep(1.,.84,e.x)*smoothstep(0.,.2,e.y)*smoothstep(1.,.86,e.y);
    float breath=.45+.75*noise(at*13.+vec2(uTime*.21,-uTime*.34))+.35*noise(at*31.-vec2(uTime*.5,uTime*.2));
    sum+=light(uEmbers,e)*edge*breath*mix(.8,.95,uNight)*(.6+.4*(now.x+now.y)*.5);}
  // The clock's hands: ink on the dial, lit by whatever lights the dial, with a soft shadow.
  vec2 c=(at-uDial.xy)/uDial.z;
  if(dot(c,c)<1.){vec2 s=c-vec2(.022,-.034);float px=uView.z/uDial.z*uPixel*.6;
    float dark=max(seg(s,uHands.x,.1,.46,.030,.018,.03),seg(s,uHands.y,.12,.74,.022,.010,.03));sum*=1.-.35*dark;
    float ink=max(max(seg(c,uHands.x,.1,.46,.040,.022,px),seg(c,uHands.y,.12,.74,.030,.013,px)),smoothstep(.062,.045,length(c)));sum*=1.-.95*ink;
    if(uSecond>0.){float red=max(seg(c,uHands.z,.2,.80,.010,.007,px),smoothstep(.04,.028,length(c)));sum=mix(sum,sum*.2+vec3(.20,.016,.010)*(day.r*mix(1.,.05,uNight)+.05),red);}}
  // Candle flames.
  for(int i=0;i<4;i++){vec2 q=(at-uCandles[i].xy)/uCandles[i].z;
    if(abs(q.x)<5.&&q.y>-5.&&q.y<6.){float k=float(i)*2.4,t=uTime;
      float sway=.10*sin(t*2.3+k)+.06*sin(t*5.7+k*3.)+.03*sin(t*11.+k),tall=1.+.07*sin(t*3.1+k*2.)+.04*sin(t*9.+k);
      float y=q.y/tall,x=q.x-sway*y*y;
      float body=.165*pow(sin(3.1416*pow(clamp(y+.06,0.,1.),.62)),1.15);
      float inside=smoothstep(body+.03,body-.045,abs(x))*step(-.06,y)*step(y,.94);
      vec3 tone=mix(vec3(.10,.16,.55),vec3(1.,.60,.20)*5.5,smoothstep(.0,.38,y+.05));
      sum=mix(sum,tone*(.75+.25*smoothstep(body,0.,abs(x))),inside*.93);
      vec2 g=q-vec2(0,.45);sum+=vec3(1.,.46,.14)*(.16*exp(-dot(g,g)*.55)+.05*exp(-dot(g,g)*.09))*waver*smoothstep(5.,3.,length(g));}}
  // The flame itself, and the glow it leaves in the lens.
  if(f.x>-.6&&f.x<1.6&&f.y>-.5&&f.y<1.5){
    float body=f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.?flame(f,0.):0.;
    vec2 g=clamp(f,.02,.98);float far=smoothstep(.6,.0,length(f-g));
    float halo=(flame(g,4.)*.10+flame(g,5.5)*.12+flame(g,7.)*.10)*far;
    sum+=vec3(1.,.235,.032)*(body+halo*mix(.6,1.,uNight))*6.2;}
  color=vec4(pow(film(sum),vec3(1./2.2))+(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.,1);
}`;
const SPARK_VERTEX=`#version 300 es
in vec4 spark;uniform vec4 uView;uniform float uScale;out float glow;
void main(){glow=spark.w;gl_Position=vec4((spark.xy-uView.xy)/uView.zw*2.-1.,0,1);gl_PointSize=max(3.,spark.z*uScale*6.);}`;
const SPARK_FRAGMENT=`#version 300 es
precision mediump float;in float glow;out vec4 color;
void main(){float d=length(gl_PointCoord-.5)*2.;color=vec4((vec3(1.,.72,.34)*smoothstep(.42,.1,d)+vec3(.9,.28,.05)*.45*exp(-d*d*5.)*(1.-d))*glow*step(d,1.),1);}`;

function program(gl,vertex,fragment){
  const made=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(made,shader);}
  gl.linkProgram(made);
  if(!gl.getProgramParameter(made,gl.LINK_STATUS)){if(!gl.isContextLost())console.warn('Fireplace:',gl.getProgramInfoLog(made)||'the shader does not work here');return null;}
  const at={};for(let i=0,n=gl.getProgramParameter(made,gl.ACTIVE_UNIFORMS);i<n;i++){const name=gl.getActiveUniform(made,i).name.replace('[0]','');at[name]=gl.getUniformLocation(made,name);}
  return {made,at};
}
async function picture(name){const image=new Image();image.src=DIR+name;await image.decode();return image;}

export function createFireplace({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark';
  let canvas=null,gl=null,room=null,points=null,buffer=null,film=null,textures={},shown='',seen=null,run=0;
  let width=0,height=0,sharp=1,slow=0,frame=0,last=0,time=0,night=0,filmAt=-1,sparks=[],nextSpark=0,tickTimer=0;

  function texture(unit,source,mips=false){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,textures[unit]??=gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    if(mips)gl.generateMipmap(gl.TEXTURE_2D);
  }
  function prepare(){
    textures={};shown='';filmAt=-1;
    room=program(gl,ROOM_VERTEX,ROOM_FRAGMENT);points=program(gl,SPARK_VERTEX,SPARK_FRAGMENT);buffer=gl.createBuffer();
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    return !!room&&!!points;
  }
  // The pictures for this shape of screen; the first call also brings the embers and a still of the flame.
  async function load(){
    const id=run,name=view(innerWidth,innerHeight).name;
    if(shown===name)return;
    try{
      const files=[`${name}-day.webp`,`${name}-fire.webp`,`${name}-mix.webp`,...(shown?[]:['embers.webp','flames.webp'])];
      const images=await Promise.all(files.map(picture));
      if(id!==run||!gl||gl.isContextLost()||view(innerWidth,innerHeight).name!==name)return;
      images.forEach((image,unit)=>{if(unit<4||filmAt<0)texture(unit,image,unit===4||unit<2);});
      shown=name;resize();play();
    }catch(error){if(id===run)console.warn('Fireplace: the pictures did not load.',error);}
  }
  function startFilm(){
    if(film||motion.matches)return;
    film=document.createElement('video');film.muted=true;film.loop=true;film.playsInline=true;film.preload='auto';film.src=DIR+'flames.webm';
  }
  function resize(){
    if(!canvas)return;
    const wanted=view(innerWidth,innerHeight).name;if(shown&&wanted!==shown)load();
    width=innerWidth;height=innerHeight;
    const ratio=Math.min(devicePixelRatio||1,coarse.matches?1.5:2,2560/Math.max(width,height))*sharp;
    canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
    draw();
  }
  function advance(dt){
    time+=dt;night=clamp(night+(isDark()?1:-1)*dt/.7);
    sparks=sparks.filter(spark=>stepSpark(spark,dt));
    if(time>=nextSpark){
      // Now and then the wood cracks and throws a handful at once.
      const count=Math.random()<.08?7:1;nextSpark=time+.12+Math.random()*.75;
      for(let i=0;i<count&&sparks.length<MAX_SPARKS;i++)sparks.push(makeSpark());
    }
  }
  function draw(){
    if(!gl||!shown||gl.isContextLost())return;
    const still=motion.matches;if(still)night=isDark()?1:0;
    if(!still&&film&&film.readyState>=2&&film.currentTime!==filmAt){filmAt=film.currentTime;texture(4,film,true);}
    const {name,rect}=view(width,height),box=PICTURES[shown],a=clockHands(new Date());
    // While the pictures for a turned screen are on their way, the old ones are stretched to cover it.
    const seenRect=name===shown?rect:[box[0],box[1]+box[3]*.2,box[2],box[3]*.5],at=room.at;
    gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.BLEND);gl.useProgram(room.made);
    ['uDay','uFire','uMix','uEmbers','uFlames'].forEach((key,unit)=>gl.uniform1i(at[key],unit));
    gl.uniform4fv(at.uView,seenRect);gl.uniform4fv(at.uPicture,box);gl.uniform4fv(at.uFlameBox,FLAMES);gl.uniform4fv(at.uEmberBox,EMBERS);
    gl.uniform3f(at.uHands,a.hour,a.minute,a.second);gl.uniform3f(at.uDial,DIAL.x,DIAL.z,DIAL.r);gl.uniform3fv(at.uCandles,CANDLES.flat());
    gl.uniform1f(at.uTime,still?0:time);gl.uniform1f(at.uNight,night*night*(3-2*night));gl.uniform1f(at.uSecond,still?0:1);gl.uniform1f(at.uPixel,1/canvas.width);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(!sparks.length||still)return;
    gl.useProgram(points.made);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.uniform4fv(points.at.uView,seenRect);gl.uniform1f(points.at.uScale,canvas.width/seenRect[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(sparks.flatMap(s=>[s.x,s.z,s.size,sparkGlow(s)])),gl.DYNAMIC_DRAW);
    const slot=gl.getAttribLocation(points.made,'spark');gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,4,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.POINTS,0,sparks.length);gl.disableVertexAttribArray(slot);
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<FRAME)return;
    const gap=now-last,dt=Math.min(.05,gap/1000||0);last=now;advance(dt);draw();
    // A weak graphics card: draw fewer points rather than fewer frames.
    slow=gap>60&&gap<1000?slow+1:Math.max(0,slow-.5);if(slow>24&&sharp>.6){sharp*=.72;slow=0;resize();}
  }
  function still(){
    draw();
    if(canvas&&!document.hidden)tickTimer=setTimeout(still,60000-Date.now()%60000+50);
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;clearTimeout(tickTimer);tickTimer=0;
    if(!canvas||!shown||document.hidden||motion.matches)film?.pause();
    if(!canvas||!shown||document.hidden)return;
    if(motion.matches){still();return;} // A still fire, redrawn only when the clock's minute changes.
    startFilm();film.play().catch(()=>{}); // Where films may not start by themselves, the still flame burns on.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  const wake=()=>{if(film?.paused&&frame)film.play().catch(()=>{});};
  const onTheme=()=>{if(motion.matches)draw();};
  const onLost=event=>{event.preventDefault();shown='';canvas.style.visibility='hidden';play();};
  const onBack=()=>{if(canvas&&prepare()){canvas.style.visibility='';load();}};
  function start(){
    if(canvas)return;
    run++;canvas=document.createElement('canvas');canvas.className='fireplace-layer';canvas.setAttribute('aria-hidden','true');
    gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,powerPreference:'low-power'});
    if(!gl||!prepare()){canvas=gl=null;return;} // The still from style.css stays.
    root.prepend(canvas);time=Math.random()*50;night=isDark()?1:0;nextSpark=0;sharp=1;slow=0;
    canvas.addEventListener('webglcontextlost',onLost);canvas.addEventListener('webglcontextrestored',onBack);
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);addEventListener('pointerdown',wake);
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',play);
    load();
  }
  function stop(){
    if(!canvas)return;
    run++;cancelAnimationFrame(frame);frame=0;clearTimeout(tickTimer);tickTimer=0;
    canvas.removeEventListener('webglcontextlost',onLost);canvas.removeEventListener('webglcontextrestored',onBack);
    if(film){film.pause();film.removeAttribute('src');film.load();film=null;}
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // Gives the pictures' memory back at once.
    canvas.remove();canvas=gl=room=points=buffer=null;textures={};shown='';filmAt=-1;sparks=[];
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);removeEventListener('pointerdown',wake);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',play);
  }
  return {
    set(on){if(on)start();else stop();},
    get running(){return !!frame;}
  };
}
