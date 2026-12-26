# A clearing in a snowy forest: firs grown twig by twig, snow lying on every bough, a track leading to a lit cabin.
# python forest.py prev W H spp PASSES | wide | tall     D: an overcast winter day, N: blue dusk, W: the cabin's windows and the lantern
import sys
from fir import *
r=np.random.default_rng(9);CAMP.update(y=-9.,z=1.75)
def gz(x,y):
    x=np.asarray(x,float);y=np.asarray(y,float);p=np.stack([x/7,y/7,0*x],-1).reshape(-1,3)
    z=(fbm(p,4).reshape(x.shape))*.55+.018*np.clip(y-6,0,99)**1.15+.10*np.clip(np.abs(x)-3,0,9)**1.1
    tr=x-track(y);return z-.16*np.exp(-(tr/.42)**2)+.05*np.exp(-((np.abs(tr)-.65)/.18)**2)
def track(y):return -.55+1.25*np.sin(y*.16+.6)+.02*y
na,nr=1500,1300;a=np.linspace(-1.05,1.05,na);d=np.geomspace(1.7,95,nr);AA,DD=np.meshgrid(a,d);X=AA*DD;Y=DD-9.;Z=gz(X,Y)
fine=np.stack([X*2.2,Y*2.2,0*X],-1).reshape(-1,3);Z=Z+fbm(fine,5,.55).reshape(X.shape)*.035*np.clip(1.6-DD/22,.1,1)
# Footprints along the track.
s0=-6.4;i=0
while s0<16:
    x0=track(s0)+(.13 if i%2 else -.13)+r.normal()*.02;dx=(X-x0)/.075;dy=(Y-s0)/.155;q=dx*dx+dy*dy;Z=Z-.085*np.exp(-q**2*.8)+.012*np.exp(-(q-1.9)**2*2);s0+=.36+r.random()*.05;i+=1
idx=np.arange(na*nr).reshape(nr,na);F=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
def m_ground(n,b):
    v=n.co(rand=False);b.inputs['Base Color'].default_value=(.86,.89,.94,1);b.inputs['Roughness'].default_value=.55;b.inputs['Specular IOR Level'].default_value=.3
    n.bump(b,n.math('ADD',n.noise(v,18,7,.65),n.math('MULTIPLY',n.noise(v,260,2,.7),.35)),.018)
M['ground']=mat('ground',m_ground)
def big(name,V,F,m):
    me=bpy.data.meshes.new(name);me.vertices.add(len(V));me.vertices.foreach_set('co',V.astype(np.float32).ravel());me.loops.add(len(F)*4);me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel());me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,len(F)*4,4,dtype=np.int32));me.update(calc_edges=True);me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));me.materials.append(m);o=bpy.data.objects.new(name,me);S.collection.objects.link(o);return o
big('ground',np.stack([X,Y,Z],-1).reshape(-1,3),F,M['ground'])
# ── Snowy fir boughs: one bough with its twigs and the pillow of snow on it is a mesh; a tree is made of copies. ──
import bmesh
def m_needles2(n,b):
    v=n.co(rand=False);cc=n.ramp(n.noise(v,9,3),[(.3,(.014,.042,.022)),(.7,(.040,.088,.038))]);n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.6;b.inputs['Specular IOR Level'].default_value=.25
M['needle2']=mat('needle2',m_needles2)
def bough(seed):
    rr=np.random.default_rng(seed);V=[];F=[];mi=[]
    def quad(p,q,r1,s1,m):
        k=len(V);V.extend([p,q,r1,s1]);F.append((k,k+1,k+2,k+3));mi.append(m)
    axis=lambda t:np.array([t,0,.03*math.sin(t*3)-.26*t*t])
    shoots=[(axis(0),axis(1.),.05)]
    n=26
    for i in range(n):
        t=.10+.88*(i+.5)/n;L=(.44*(1-t)**.8+.07)*(.75+.5*rr.random());sg=1 if i%2 else -1;a=math.radians(52+rr.normal()*7);p=axis(t);q=p+np.array([math.cos(a)*L,sg*math.sin(a)*L,-.16*L-.05*rr.random()]);shoots.append((p,q,.045))
        for j in range(int(L/.085)):
            u=.25+.7*(j+rr.random()*.5)/max(1,int(L/.085));pp=p+(q-p)*u;l=L*(1-u)*.55+.05;sj=1 if j%2 else -1;b2=a*sg+sj*math.radians(42);shoots.append((pp,pp+np.array([math.cos(b2)*l,math.sin(b2)*l,-.10*l]),.04))
    for p,q,nl in shoots:
        L=np.linalg.norm(q-p);d=(q-p)/L;sd=np.cross(d,[0,0,1]);sd/=np.linalg.norm(sd);up=np.cross(sd,d);m=int(L/.0052)
        for i in range(m):
            t=(i+rr.random())/m;c0=p+(q-p)*t;ang=rr.random()*6.283;rad=sd*math.cos(ang)+up*(.7*math.sin(ang)+.25);l=nl*(.6+.5*rr.random())*(1.15-.45*t);tip=c0+(d*.62+rad*.8)*l;w=np.cross(tip-c0,[.2,.4,.9]);w*=.0019/np.linalg.norm(w);quad(c0-w,c0+w,tip+w*.35,tip-w*.35,0)
    # Snow: soft lumps along the shoots, thicker inside, broken near the tips.
    from numpy.linalg import norm
    for p,q,nl in shoots:
        L=norm(q-p);k=int(L/.05)+1
        for i in range(k):
            t=(i+.5)/k
            if rr.random()<.24+.34*t:continue
            c0=p+(q-p)*t;w=.030+.022*rr.random();h=w*(.42+.35*rr.random());d=(q-p)/L;yaw=math.atan2(d[1],d[0]);k0=len(V);ring=[]
            for v0 in range(5):
                f=v0/4*math.pi/2*1.18-.28;rr0=math.cos(f);z=math.sin(f)
                for u0 in range(8):
                    g=u0*math.pi/4;j=1+.22*rr.normal();x=math.cos(g)*rr0*w*1.5*j;y=math.sin(g)*rr0*w*j;V.append(c0+np.array([math.cos(yaw)*x-math.sin(yaw)*y,math.sin(yaw)*x+math.cos(yaw)*y,z*h+.006]))
            for v0 in range(4):
                for u0 in range(8):F.append((k0+v0*8+u0,k0+v0*8+(u0+1)%8,k0+v0*8+8+(u0+1)%8,k0+v0*8+8+u0));mi.append(1)
    me=bpy.data.meshes.new('bough');me.from_pydata([tuple(x) for x in V],[],F);me.materials.append(M['needle2']);me.materials.append(M['snow']);me.polygons.foreach_set('material_index',np.array(mi,np.int32));me.polygons.foreach_set('use_smooth',np.array(mi)==1);return me
BO=[bough(40+i) for i in range(5)]
M['bark2']=mat('bark2',simple((.050,.036,.028),.95))
def firtree(x,y,H,seed,z=None):
    rr=np.random.default_rng(seed);z=float(gz(x,y)) if z is None else z;R=H*(.20+.03*rr.random());levels=int(15+H*1.9)
    v,f=tube([(0,0,-.3),(0,0,H*.5),(0,0,H*.97)],[H*.017,H*.010,H*.002],12);add('trunk',v,f,M['bark2'],loc=(x,y,z))
    for l in range(levels):
        t=(l+.4)/levels;h=H*(.07+.90*t**.95+.012*rr.normal());L0=R*(1-t)**.82+.035*H*.25;n=int(max(4,round(9-4*t)));a0=rr.random()*6.28
        for q in range(n):
            a=a0+6.283*(q+.6*rr.random()-.3)/n;L=L0*(.70+.46*rr.random());tilt=.10-.42*(1-t)+.55*t**3+rr.normal()*.10
            d=np.array([math.cos(a)*math.cos(tilt),math.sin(a)*math.cos(tilt),math.sin(tilt)]);o=inst(BO[rr.integers(5)],(x,y,z+h),basis(d,roll=0),L)
    inst(BO[0],(x,y,z+H*.93),basis((.02,.02,1.)),H*.055)
cnt=0
def put(x,y,H,s):
    global cnt;firtree(x,y,H,s);cnt+=1
# The near trees frame the view; the others are thrown at random, away from the track and the cabin.
CAB=np.array([3.6,17.5])
near=[(-4.9,1.2,7.2),(-6.9,5.2,10.),(5.6,2.6,8.4),(7.6,7.,11.),(-3.9,8.6,6.2),(-8.8,10.5,12.),(2.0,30.,11.),(6.4,14.2,3.0),(-1.9,16.5,3.4),(-5.9,16.,9.5),(9.6,15.,12.5),(1.35,24.,8.),(-4.2,13.0,2.6)]
for i,(x,y,H) in enumerate(near):put(x,y,H,i)
pts=[np.array(p[:2]) for p in near];i=0
while cnt<(95 if sys.argv[1]!='fast' else 25) and i<4000:
    i+=1;y=9+62*r.random()**1.15;x=(r.random()-.5)*2*(y+9)*.82;p=np.array([x,y])
    if abs(x-track(y))<1.6+.05*y and y<34:continue
    if np.linalg.norm((p-CAB)/[1.35,1.])<4.4 or (abs(x-CAB[0]*(y+9)/(CAB[1]+9))<2.7 and y<CAB[1]):continue
    if min(np.linalg.norm(p-q) for q in pts)<1.5+.03*y:continue
    pts.append(p);put(x,y,5.5+7.5*r.random()+.05*y,100+i)
print('trees',cnt,len(bpy.data.objects),flush=True)
# ── The cabin ──
def m_log(n,b):
    v=n.co((1,9,9));cc=n.ramp(n.noise(v,2.2,8,.65),[(.3,(.055,.030,.016)),(.7,(.17,.095,.050))]);n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.8;n.bump(b,n.noise(v,6,6,.6),.01)
M['log']=mat('log',m_log);m_glow('pane',(1,.50,.16),4.2,'W');m_glow('lamp',(1,.52,.18),60,'W')
cx,cy=CAB;cz=float(gz(cx,cy))-.05;WX,WY,HH=4.4,3.6,2.35
for l in range(10):
    z=cz+.12+l*.235
    for s in(-1,1):
        v,f=tube([(-WX/2-.3,0,0),(0,0,.0),(WX/2+.3,0,0)],[.125]*3,14);add('log',v,f,M['log'],loc=(cx,cy+s*WY/2,z))
        v,f=tube([(0,-WY/2-.3,0),(0,0,0),(0,WY/2+.3,0)],[.125]*3,14);add('log',v,f,M['log'],loc=(cx+s*WX/2,cy,z+.1))
g0=WX/2+.1;slope=math.tan(math.radians(38));gt=lambda x:(WX/2+.55-abs(x))*slope-.12
for yy in(-1,1): # planks closing the gable
    for q in range(16):
        x0=-g0+2*g0*q/16;x1=x0+2*g0/16-.004;h0=gt(x0);h1=gt(x1);y0=yy*(WY/2-.02)
        V=np.array([[x0,y0,0],[x1,y0,0],[x1,y0,h1],[x0,y0,h0],[x0,y0-.04,0],[x1,y0-.04,0],[x1,y0-.04,h1],[x0,y0-.04,h0]]);add('plank',V,np.array([[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[3,2,6,7],[0,3,7,4]]),M['log'],False,loc=(cx,cy,cz+HH+.06))
box('beam',(cx,cy-WY/2-.06,cz+HH+.07),(WX+.7,.14,.16),'log');box('att',(cx,cy-WY/2-.08,cz+HH+.62),(.44,.05,.44),'log');box('attp',(cx,cy-WY/2-.115,cz+HH+.62),(.32,.012,.32),'pane')
for s in(-1,1):# roof with a thick, soft-edged load of snow
    ang=math.radians(38);L=(WX/2+.55)/math.cos(ang)
    for th,off,m,ex in((.08,.0,M['log'],0),(.34,.20,M['snow'],.10)):
        v,f=rbox((L+ex,WY+1.1+ex*2,th),min(.15,th*.45),.09);
        if m is M['snow']:v=rough(v,f,.05,1.1,seed=s+3)
        c0=math.cos(ang);s0=math.sin(ang);R=np.array([[c0,0,s0*s],[0,1,0],[-s0*s,0,c0]]);w=(v@R.T)+[s*(WX/2+.55)/2,0,(WX/2+.55)/2*math.tan(ang)+off/c0];add('roof',w,f,m,loc=(cx,cy-.2,cz+HH+.05))
for wx in(-1.05,1.15):
    box('case',(cx+wx,cy-WY/2-.13,cz+1.28),(.98,.07,1.05),'log');box('pane',(cx+wx,cy-WY/2-.17,cz+1.28),(.80,.012,.86),'pane')
    box('mv',(cx+wx,cy-WY/2-.19,cz+1.28),(.045,.03,.86),'log');box('mh',(cx+wx,cy-WY/2-.19,cz+1.34),(.80,.03,.045),'log');v,f=rbox((1.02,.16,.09),.035,.03);add('sl',v,f,M['snow'],loc=(cx+wx,cy-WY/2-.2,cz+.80))
v,f=rbox((.5,.5,1.3),.03,.1);add('chimney',v,f,mat('ch',simple((.13,.11,.10),.9)),loc=(cx+1.05,cy+.3,cz+HH+1.75));v,f=rbox((.62,.62,.24),.1,.05);add('chs',v,f,M['snow'],loc=(cx+1.05,cy+.3,cz+HH+2.5))
CHIM=(cx+1.05,cy+.3,cz+HH+2.6)
# A lantern on a post beside the track.
lx,ly=track(.6)-1.35,.6;lz=float(gz(lx,ly));v,f=tube([(0,0,-.2),(0,0,1.),(.02,0,1.72)],[.045,.042,.04],10);add('post',v,f,M['bark2'],loc=(lx,ly,lz));v,f=tube([(.02,0,1.62),(.18,0,1.68),(.36,0,1.64)],[.022]*3,8);add('arm',v,f,M['bark2'],loc=(lx,ly,lz))
LAN=np.array([lx+.34,ly,lz+1.42]);M['iron2']=mat('iron2',simple((.02,.02,.022),.5))
for sx in(-1,1):
    for sy in(-1,1):box('lb',LAN+[sx*.062,sy*.062,0],(.012,.012,.20),'iron2')
box('lt',LAN+[0,0,.115],(.17,.17,.03),'iron2');box('lb2',LAN-[0,0,.11],(.15,.15,.02),'iron2');v,f=rbox((.18,.18,.07),.03,.02);add('ls',v,f,M['snow'],loc=tuple(LAN+[0,0,.16]));v,f=rbox((.15,.15,.10),.04,.02);add('ps',v,f,M['snow'],loc=(lx+.02,ly,lz+1.76))
v,f=rbox((.05,.05,.09),.02,.01);add('fl',v,f,M['lamp'],loc=tuple(LAN-[0,0,.03]))
# ── Light ──
WORLD['D']=((.80,.89,1),.95);light('D','SUN',(0,0,9),1.15,(1,.93,.84),(58,0,48),angle=.25)
WORLD['N']=((.16,.30,.75),.55);light('N','SUN',(0,0,9),.55,(.55,.72,1),(46,0,-50),angle=.03)
WORLD['W']=((0,0,0),0)
light('W','POINT',tuple(LAN),60,(1,.55,.22),shadow_soft_size=.035)
for wx in(-1.05,1.15):light('W','AREA',(cx+wx,cy-WY/2-.24,cz+1.28),70,(1,.55,.22),(-90,0,180) if False else (90,0,0),shape='RECTANGLE',size=.8,size_y=.86)
def project(p):t=(p[1]-CAMP['y'])/(-CAMP['y']);return [round(float(p[0]/t),4),round(float(CAMP['z']+(p[2]-CAMP['z'])/t),4)]
S.render.film_transparent=True;cam.clip_end=400
import land_common as lc
if __name__=='__main__':
    print('lantern',project(LAN),'chimney',project(CHIM),'windows',[project((cx+w,cy-WY/2,cz+1.28)) for w in(-1.05,1.15)],flush=True)
    k=sys.argv[1]
    if k=='patch':
        camera(2560,1440,13.2,3.05,(.51,.70,.47,.72));cam.clip_end=400
        for p in 'DNWZ':lc.render(p,f'forest_patch_{p}',18)
        sys.exit()
    if k in('prev','fast'):W,H,spp=map(int,sys.argv[2:5]);ps=sys.argv[5];w,mid=13.2,3.05
    else:W,H=(2560,1440) if k=='wide' else (1200,2192);spp=18;ps='DNWZ';w,mid=(13.2,3.05) if k=='wide' else (6.6,3.9)
    camera(W,H,w,mid);cam.clip_end=400
    for p in ps:lc.render(p,f'forest_{k}_{p}',spp)
