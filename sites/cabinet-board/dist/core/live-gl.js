// The engine of the photographic live backgrounds: pictures, a film if there is one, and a shader that
// puts them together thirty times a second. Each background (fireplace.js, newyear.js, …) says what to load
// and how to draw; everything they share lives here: loading, wide and tall framings, light and dark themes,
// "reduce motion", hidden tabs, slow graphics cards, lost graphics contexts.
// Until the pictures are loaded, and where WebGL 2 is missing, the page shows a still of the same scene (style.css).

const FRAME=1000/31;
export const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));

/** The part of a scene a screen shows: which picture, and [left, bottom, width, height] of the view inside it.
    pictures: {wide, tall}, each [left, bottom, width, height] in the scene's own units; up: how the spare height
    is shared, 0 = all cut above, 1 = all cut below. The picture always covers the screen. */
export function frameOf(pictures,up,width,height){
  const aspect=width/height,name=pictures.tall&&aspect<1.2?'tall':'wide',[left,bottom,w,h]=pictures[name];
  const vw=Math.min(w,h*aspect),vh=vw/aspect;
  return {name,rect:[left+(w-vw)/2,bottom+(h-vh)*(up[name]??.5),vw,vh]};
}

/** Pieces every shader here uses. The pictures keep highlights brighter than white: x/(1+x), then gamma. */
export const GLSL=`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 light(sampler2D t,vec2 uv){vec3 c=min(pow(texture(t,uv).rgb,vec3(2.2)),.985);return c/(1.-c);}
vec2 place(vec4 box,vec2 p){vec2 uv=(p-box.xy)/box.zw;return vec2(uv.x,1.-uv.y);}
vec3 film(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
// One depth of falling snow. cell: distance between flakes; fall: speed; size: of a flake in cells; soft: 0 sharp … 1 out of focus.
float snow(vec2 p,float cell,float fall,float size,float soft,float seed){
  p/=cell;p.y+=uTime*fall/cell;float column=floor(p.x);
  p.y+=hash(vec2(column,seed))*17.;vec2 id=vec2(column,floor(p.y)),f=fract(p);
  float a=hash(id+seed*7.1),b=hash(id.yx+seed*3.7),c=hash(id+seed*1.3+.5);
  float r=size*(.55+.9*c),room=.5-r;
  vec2 at=.5+vec2((a-.5)*room+sin(uTime*(.6+b)+a*6.28)*room*.5,(b-.5)*2.*room);
  float d=length(f-at)/r;return smoothstep(1.,1.-max(soft,.08),d)*(.45+.55*c);
}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
// Stars on a grid of cells: few bright, many faint, each with its own colour and its own twinkle. px: size of a screen point.
vec3 stars(vec2 p,float cells,float seed,float share,float px){
  vec2 q=p*cells,id=floor(q),f=q-id;float a=hash(id+seed);if(a>share)return vec3(0);
  float b=hash(id+seed*3.1+.7),c=hash(id.yx+seed*5.3),e=hash(id+seed*9.7+2.);
  float r=max(px,.00042)*cells*(.72+1.0*pow(b,24.));vec2 at=.15+.7*vec2(c,e);if(r>.15)r=.15;
  float d=length(f-at)/r,power=.07+.22*b*b*b+pow(b,22.)*2.2;
  float blink=1.+(.32+.35*b)*sin(uTime*(2.+5.*c)+e*40.)*sin(uTime*(.7+1.9*e)+c*30.);
  vec3 tint=mix(vec3(1.,.74,.52),vec3(.70,.82,1.12),smoothstep(.1,.75,fract(a*91.7)));
  return tint*(exp(-d*d*1.6)+.05*b*exp(-d*.9))*power*blink;
}
// The picture of a landscape by a lake: sky above the horizon (y = 0), its mirror below. Ripples lie flat, so they grow towards us.
vec2 ripple(vec2 p,float t){
  float y=max(-p.y,.0015),z=1./y;vec2 q=vec2(p.x*z,z);
  float near=smoothstep(.004,.16,y);
  float a=noise(q*vec2(2.2,5.)+vec2(t*.25,t*.9))-.5,b=noise(q*vec2(7.,17.)-vec2(t*.4,-t*1.7))-.5,c=noise(q*vec2(.35,.9)+t*.05);
  return vec2(a*.012+b*.004,abs(a*.055+b*.030))*near*(.25+1.1*c);
}
vec4 finish(vec3 x,float t){return vec4(pow(film(x),vec3(1./2.2))+(hash(gl_FragCoord.xy+fract(t))-.5)/255.,1);}`;
const VERTEX=`#version 300 es
uniform vec4 uView;out vec2 at;
void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;at=uView.xy+uView.zw*p;gl_Position=vec4(p*2.-1.,0,1);}`;
const HEAD=`#version 300 es
precision highp float;precision highp int;
in vec2 at;out vec4 color;
uniform vec4 uView,uPicture;uniform vec2 uSize,uPan;uniform float uTime,uNight,uStill;`;
// Points of light: x, z, radius, brightness, then a colour. A bright core, a soft halo and, for big ones, a faint star.
const POINT_VERTEX=`#version 300 es
in vec4 spot;in vec3 tint;uniform vec4 uView;uniform vec2 uSize;out float glow;out vec3 hue;out float big;
void main(){glow=spot.w;hue=tint;gl_Position=vec4((spot.xy-uView.xy)/uView.zw*2.-1.,0,1);float s=spot.z*2.*uSize.x/uView.z;gl_PointSize=clamp(s,2.,512.);big=smoothstep(24.,60.,s);if(s<2.)glow*=s*s*.25;}`;
const POINT_FRAGMENT=`#version 300 es
precision mediump float;in float glow;in vec3 hue;in float big;out vec4 color;uniform float uCore;
void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;float fade=(1.-d)*(1.-d);
  float core=smoothstep(uCore,uCore*.35,d),halo=exp(-d*d*9.)*.5+exp(-d*d*2.5)*.10;
  float star=big*(exp(-abs(p.x)*26.)*exp(-abs(p.y)*5.)+exp(-abs(p.y)*26.)*exp(-abs(p.x)*5.))*.35;
  color=vec4((mix(hue,vec3(1),.72)*core+hue*(halo+star)*fade)*glow,1);}`;
// Swimming things: a picture on a strip that bends along its length, so the far end sweeps from side to side as a tail does,
// and turns as a whole. Seen from the side, a bend shows as shortening and as a change of light, which is what is drawn.
const STRIP=18,SPRITE_VERTEX=`#version 300 es
in vec4 spot,turn,cell,look;uniform vec4 uView;out vec2 at,skin;out vec4 trait;out float lean;
// spot: x, z, width, height; turn: yaw, pitch, phase, how strongly it bends; cell: its place in the picture; look: whatever the shader wants.
void main(){
  float c=float(gl_VertexID>>1)/float(${STRIP-1}),side=float(gl_VertexID&1);vec2 along=vec2(0);float bend=0.;
  for(int i=0;i<16;i++){float t=(float(i)+.5)/16.*(1.-c);float w=smoothstep(.18,1.,t);bend=turn.w*w*sin(turn.z-t*4.2);along+=vec2(cos(bend),sin(bend))*(1.-c)/16.;}
  float yaw=turn.x,front=cos(yaw);front=(front<0.?-1.:1.)*max(abs(front),.15); // Even head-on a fish is not a line.
  vec2 body=vec2((.38-along.x)*front+along.y*sin(yaw),side-.5)*spot.zw;
  float p=turn.y*sign(cos(yaw));body=mat2(cos(p),sin(p),-sin(p),cos(p))*body;
  at=spot.xy+body;skin=mix(cell.xy,cell.zw,vec2(c,1.-side));trait=look;lean=sin(bend+yaw);
  gl_Position=vec4((at-uView.xy)/uView.zw*2.-1.,0,1);}`;

function program(gl,vertex,fragment,name){
  const made=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(made,shader);}
  gl.linkProgram(made);
  if(!gl.getProgramParameter(made,gl.LINK_STATUS)){
    if(!gl.isContextLost())console.warn(`Live background ${name}:`,gl.getAttachedShaders(made).map(shader=>gl.getShaderInfoLog(shader)).join('\n')||gl.getProgramInfoLog(made));
    return null;}
  const at={};for(let i=0,n=gl.getProgramParameter(made,gl.ACTIVE_UNIFORMS);i<n;i++){const label=gl.getActiveUniform(made,i).name.replace('[0]','');at[label]=gl.getUniformLocation(made,label);}
  return {made,at};
}
async function picture(url){const image=new Image();image.src=url;await image.decode();return image;}

/** A live background.
    name: its key, the folder with its files and the class of its canvas (<name>-layer);
    pictures, up: see frameOf; files: [{name, file, mips, repeat}], where {shape} in a file name becomes wide or tall;
    film: {name, file} — a looping film whose still is among the files under the same name;
    shader: the body of the fragment shader (declares its own uniforms, writes `color`); core: size of a point's bright core;
    step(dt, state): moves things; uniforms(state): {name: number | array} for the shader; spots(state): [x, z, radius, brightness, r, g, b, …];
    sprites: {shader, list(state)}: pictures on bending strips, 16 numbers each (see SPRITE_VERTEX), far ones first;
    picturesOf(state): extra canvases to upload every frame, {name: canvas}; parallax: what share of the screen the scene moves by, at most, when the board is moved.
    state: {time, night 0…1, still, view, shape, width, height, pan}. */
export function createLive({name,pictures,up,files=[],film=null,shader,core=.16,step=()=>{},uniforms=()=>({}),spots=null,picturesOf=null,parallax=null,sprites=null,resized=()=>{},ratio=1}){
 function create({root=document.body}={}){
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const isDark=()=>document.documentElement.dataset.theme==='dark',DIR=`./${name}/`;
  const units={};[...files.map(file=>file.name),...(picturesOf?Object.keys(picturesOf(null)):[])].forEach(key=>{units[key]??=Object.keys(units).length;});
  let canvas=null,gl=null,room=null,points=null,strips=null,buffer=null,reel=null,textures={},loaded=new Map(),shown='',run=0,busy='';
  let sharp=1,slow=0,frame=0,last=0,reelAt=-1,timer=0,smooth=0;
  const state={time:0,night:0,still:false,view:null,shape:'wide',width:1,height:1,pan:{x:0,y:0}};

  function texture(key,source,mips=false,repeat=false){
    gl.activeTexture(gl.TEXTURE0+units[key]);gl.bindTexture(gl.TEXTURE_2D,textures[key]??=gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat==='x'?gl.CLAMP_TO_EDGE:wrap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    if(mips)gl.generateMipmap(gl.TEXTURE_2D);
  }
  function prepare(){
    textures={};loaded=new Map();shown='';reelAt=-1;
    room=program(gl,VERTEX,HEAD+GLSL+shader,name);points=spots?program(gl,POINT_VERTEX,POINT_FRAGMENT,name):null;strips=sprites?program(gl,SPRITE_VERTEX,HEAD.replace('in vec2 at;','in vec2 at,skin;in vec4 trait;in float lean;')+GLSL+sprites.shader,name):null;buffer=gl.createBuffer();
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    return !!room&&(!spots||!!points)&&(!sprites||!!strips);
  }
  const shapeNow=()=>frameOf(pictures,up,innerWidth,innerHeight).name;
  async function load(){
    const id=run,shape=shapeNow();if(shown===shape||busy===shape)return;busy=shape;
    try{
      const wanted=files.map(file=>({...file,url:DIR+file.file.replace('{shape}',shape)})).filter(file=>loaded.get(file.name)!==file.url);
      const images=await Promise.all(wanted.map(file=>picture(file.url)));
      if(id!==run||!gl||gl.isContextLost()||shapeNow()!==shape)return;
      wanted.forEach((file,i)=>{if(file.name===film?.name&&reelAt>=0)return;texture(file.name,images[i],file.mips,file.repeat);loaded.set(file.name,file.url);});
      shown=shape;resize();play();
    }catch(error){if(id===run)console.warn(`Live background ${name}: the pictures did not load.`,error);}
    finally{if(id===run){if(busy===shape)busy='';if(canvas&&shapeNow()!==shape)load();}} // The screen was turned meanwhile.
  }
  function startReel(){
    if(!film||reel||motion.matches)return;
    reel=document.createElement('video');reel.muted=true;reel.loop=true;reel.playsInline=true;reel.preload='auto';reel.src=DIR+film.file.replace('{shape}',shown);
  }
  function resize(){
    if(!canvas)return;
    if(shown&&shapeNow()!==shown)load();
    state.width=innerWidth;state.height=innerHeight;
    const scale=Math.min(devicePixelRatio||1,coarse.matches?1.5:2,2560/Math.max(innerWidth,innerHeight))*sharp*ratio;
    canvas.width=Math.max(1,Math.round(innerWidth*scale));canvas.height=Math.max(1,Math.round(innerHeight*scale));
    resized(state);draw();
  }
  function draw(){
    if(!gl||!shown||gl.isContextLost())return;
    state.still=motion.matches;if(state.still)state.night=isDark()?1:0;
    if(!state.still&&reel&&reel.readyState>=2&&reel.currentTime!==reelAt){reelAt=reel.currentTime;texture(film.name,reel,film.mips);}
    const {name:shape,rect}=frameOf(pictures,up,state.width,state.height),box=pictures[shown];
    if(parallax){ // The view is a little smaller than the picture and slides inside it.
      const m=parallax,w=rect[2],h=rect[3];
      rect[0]+=w*(m-state.pan.x*m);rect[1]+=h*(m+state.pan.y*m);rect[2]*=1-2*m;rect[3]*=1-2*m;}
    // While the pictures for a turned screen are on their way, the old ones are stretched to cover it.
    state.view=shape===shown?rect:[box[0],box[1]+box[3]*.2,box[2],box[3]*.5];state.shape=shown;
    const night=state.night*state.night*(3-2*state.night);
    const own=uniforms(state),canvases=picturesOf?picturesOf(state):null;
    if(canvases)for(const [key,source] of Object.entries(canvases))if(source)texture(key,source);
    const values={uView:state.view,uPicture:box,uSize:[canvas.width,canvas.height],uTime:state.still?0:state.time,uNight:night,uStill:state.still?1:0,uPan:[-state.pan.x*(parallax??0)*state.view[2],state.pan.y*(parallax??0)*state.view[3]],...own};
    const use=({made,at})=>{
      gl.useProgram(made);
      for(const [key,unit] of Object.entries(units))gl.uniform1i(at[key]??null,unit);
      for(const [key,value] of Object.entries(values)){
        const place=at[key];if(!place)continue;
        if(typeof value==='number')gl.uniform1f(place,value);
        else if(value.size)gl[`uniform${value.size}fv`](place,value.data);
        else gl[`uniform${value.length}fv`](place,value);}};
    gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.BLEND);use(room);gl.drawArrays(gl.TRIANGLES,0,3);
    const shoal=sprites?sprites.list(state):[];
    if(shoal.length){
      use(strips);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(shoal),gl.DYNAMIC_DRAW);
      const parts=['spot','turn','cell','look'].map(part=>gl.getAttribLocation(strips.made,part));
      parts.forEach((part,i)=>{if(part<0)return;gl.enableVertexAttribArray(part);gl.vertexAttribPointer(part,4,gl.FLOAT,false,64,i*16);gl.vertexAttribDivisor(part,1);});
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,STRIP*2,shoal.length/16);
      parts.forEach(part=>{if(part<0)return;gl.vertexAttribDivisor(part,0);gl.disableVertexAttribArray(part);});
    }
    const list=spots?spots(state):[];
    if(!list.length)return;
    gl.useProgram(points.made);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.uniform4fv(points.at.uView,state.view);gl.uniform2f(points.at.uSize,canvas.width,canvas.height);gl.uniform1f(points.at.uCore,core);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(list),gl.DYNAMIC_DRAW);
    const spot=gl.getAttribLocation(points.made,'spot'),tint=gl.getAttribLocation(points.made,'tint');
    gl.enableVertexAttribArray(spot);gl.enableVertexAttribArray(tint);gl.vertexAttribPointer(spot,4,gl.FLOAT,false,28,0);gl.vertexAttribPointer(tint,3,gl.FLOAT,false,28,16);
    gl.drawArrays(gl.POINTS,0,list.length/7);gl.disableVertexAttribArray(spot);gl.disableVertexAttribArray(tint);
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<FRAME)return;
    const gap=now-last,dt=Math.min(.05,gap/1000||0);last=now;
    state.time+=dt;state.night=clamp(state.night+(isDark()?1:-1)*dt/.7);step(dt,state);draw();
    // A weak graphics card: draw fewer points rather than fewer frames.
    smooth=smooth?smooth*.9+gap*.1:gap;slow=gap>60&&gap<1000?slow+1:Math.max(0,slow-.5);
    if(slow>24&&sharp>.6){sharp*=.72;slow=0;resize();}
  }
  function still(){
    draw();
    if(canvas&&!document.hidden)timer=setTimeout(still,60000-Date.now()%60000+50);
  }
  function play(){
    cancelAnimationFrame(frame);frame=0;clearTimeout(timer);timer=0;
    if(!canvas||!shown||document.hidden||motion.matches)reel?.pause();
    if(!canvas||!shown||document.hidden)return;
    if(motion.matches){still();return;} // A still scene; redrawn once a minute for what shows the time.
    startReel();reel?.play().catch(()=>{}); // Where films may not start by themselves, the still stays.
    last=performance.now();frame=requestAnimationFrame(tick);
  }
  const wake=()=>{if(reel?.paused&&frame)reel.play().catch(()=>{});};
  const onTheme=()=>{if(motion.matches)draw();};
  const onLost=event=>{event.preventDefault();shown='';canvas.style.visibility='hidden';play();};
  const onBack=()=>{if(canvas&&prepare()){canvas.style.visibility='';load();}};
  function start(){
    if(canvas)return;
    run++;busy='';canvas=document.createElement('canvas');canvas.className=`live-layer ${name}-layer`;canvas.setAttribute('aria-hidden','true');
    gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,powerPreference:'low-power'});
    if(!gl||!prepare()){canvas=gl=null;return;} // The still from style.css stays.
    root.prepend(canvas);state.time=Math.random()*50;state.night=isDark()?1:0;sharp=1;slow=0;
    canvas.addEventListener('webglcontextlost',onLost);canvas.addEventListener('webglcontextrestored',onBack);
    addEventListener('resize',resize);document.addEventListener('visibilitychange',play);addEventListener('pointerdown',wake);
    addEventListener('cabinet-theme',onTheme);motion.addEventListener('change',play);
    load();
  }
  function stop(){
    if(!canvas)return;
    run++;busy='';cancelAnimationFrame(frame);frame=0;clearTimeout(timer);timer=0;
    canvas.removeEventListener('webglcontextlost',onLost);canvas.removeEventListener('webglcontextrestored',onBack);
    if(reel){reel.pause();reel.removeAttribute('src');reel.load();reel=null;}
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // Gives the pictures' memory back at once.
    canvas.remove();canvas=gl=room=points=strips=buffer=null;textures={};loaded=new Map();shown='';reelAt=-1;
    removeEventListener('resize',resize);document.removeEventListener('visibilitychange',play);removeEventListener('pointerdown',wake);
    removeEventListener('cabinet-theme',onTheme);motion.removeEventListener('change',play);
  }
  return {
    set(on){if(on)start();else stop();},
    /** The board moved to x, y (screen pixels): scenes with depth follow a little. */
    pan(x,y){if(parallax){state.pan.x=Math.tanh(x/2400);state.pan.y=Math.tanh(y/2400);if(canvas&&motion.matches)draw();}},
    get running(){return !!frame;}
  };
 }
 // What the scene is made of, for the tests: the styles cut their stills the same way.
 return Object.assign(create,{scene:{name,pictures,up,files,film,parallax}});
}
