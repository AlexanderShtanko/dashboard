# An avenue in the rain seen from a third-floor window: what the drops on the glass show upside down and sharp, and the lens shows as discs of light.
# python city.py prev|wide     D: overcast daylight, N: the evening
import sys
from rig import *
import land_common as lc
def box(name,c0,size,m):
    s=np.array(size)/2;V=np.array([[a,b,d] for a in(-1,1) for b in(-1,1) for d in(-1,1)])*s;add(name,V,np.array([[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]),M[m],False,loc=tuple(c0))
r=np.random.default_rng(12);CAMP.update(y=-1.,z=9.5)
def emis(name,col,k):m_glow(name,col,k,'N')
WARM=[(1,.62,.28),(1,.74,.42),(1,.52,.20),(.95,.86,.70),(.60,.78,1.)]
for i,cc in enumerate(WARM):emis(f'win{i}',cc,[1.5,2.0,1.0,1.3,.8][i])
def m_dark(n,b):b.inputs['Base Color'].default_value=(.030,.036,.045,1);b.inputs['Roughness'].default_value=.06;b.inputs['Specular IOR Level'].default_value=.8
M['off']=mat('off',m_dark)
def m_wet(n,b):
    v=n.co(rand=False);p=n.noise(v,.22,5,.6);cc=n.ramp(n.noise(v,3,6,.7),[(.3,(.028,.029,.032)),(.7,(.060,.061,.065))]);n.l(cc,b.inputs['Base Color'])
    n.l(n.ramp(p,[(.42,(.06,.06,.06)),(.60,(.26,.26,.26))]),b.inputs['Roughness']);b.inputs['Specular IOR Level'].default_value=.6;n.bump(b,n.math('ADD',n.noise(v,30,4,.6),n.math('MULTIPLY',n.noise(v,2.,3),.8)),.004)
M['road']=mat('road',m_wet);M['paint']=mat('paint',simple((.45,.45,.43),.35))
FAC=[(.30,.17,.12),(.36,.29,.22),(.20,.19,.19),(.42,.37,.30),(.24,.13,.10),(.33,.32,.31),(.17,.20,.23)]
def m_fac(cc):
    def f(n,b):
        v=n.co();n.l(n.mul(n.ramp(n.noise(v,.6,6,.65),[(.3,(.62,.62,.62)),(.7,(1.1,1.1,1.1))]),cc),b.inputs['Base Color']);b.inputs['Roughness'].default_value=.75;n.bump(b,n.noise(v,8,4,.6),.01)
    return f
for i,cc in enumerate(FAC):M[f'fac{i}']=mat(f'fac{i}',m_fac(cc))
M['trim']=mat('trim',simple((.42,.40,.37),.7));M['metal']=mat('metal',simple((.05,.055,.06),.4))
Q={}
def quad(m,c,u,v):Q.setdefault(m,[]).append([np.array(c)-u-v,np.array(c)+u-v,np.array(c)+u+v,np.array(c)-u+v])
box('road',(0,140,-.1),(16,330,.2),'road');box('walk1',(-13,140,.03),(10,330,.26),'road');box('walk2',(13,140,.03),(10,330,.26),'road')
for k in range(60):quad('paint',(0,2+k*5,.008),np.array([.07,0,0]),np.array([0,1.2,0]))
for k in range(12):quad('paint',(-7+k*1.27,34,.008),np.array([.30,0,0]),np.array([0,1.8,0]))
for sd in(-1,1):
    y=-14.
    while y<250:
        D=11+13*r.random();H=11+17*r.random()+(24*r.random() if y>70 else 0);X=sd*(14+.8*r.random());fl=int(H/3.3);H=fl*3.3+4.6;mt=f'fac{r.integers(7)}';W=16
        box('b',(X+sd*W/2,y+D/2,H/2),(W,D-.12,H),mt);box('cor',(X+sd*W/2-sd*.25,y+D/2,H+.1),(W+.5,D+.1,.5),'trim');box('belt',(X-sd*.12,y+D/2,4.35),(.4,D,.35),'trim')
        n=max(2,int(D/2.5));w=D/n;lit=.30+.35*r.random();tone=r.integers(3)
        for f in range(fl):
            for i in range(n):
                on=r.random()<lit;m=f'win{(tone+r.integers(2))%5 if r.random()<.75 else r.integers(5)}' if on else 'off'
                c0=(X-sd*.06,y+(i+.5)*w,4.6+f*3.3+1.65);quad(m,c0,np.array([0,w*.27,0]),np.array([0,0,.86]))
                if f<7 and y<90:
                    for q in(-1,1):quad('trim',(X-sd*.10,c0[1]+q*w*.29,c0[2]),np.array([0,.05,0]),np.array([0,0,.95]))
                    quad('trim',(X-sd*.12,c0[1],c0[2]-.93),np.array([0,w*.33,0]),np.array([0,0,.07]))
        # Shop fronts and signs.
        cc=[(1,.60,.25),(1,.85,.62),(.55,.85,1),(1,.28,.20),(.35,1,.65),(1,.45,.75)][r.integers(6)];nm=f'shop{int(abs(y)*10)}{sd}';emis(nm,(1,.74,.46) if r.random()<.65 else cc,1.5);emis(nm+'s',cc,9)
        ns=max(1,int(D/5))
        for i in range(ns):quad(nm,(X-sd*.07,y+(i+.5)*D/ns,1.75),np.array([0,D/ns*.42,0]),np.array([0,0,1.35]))
        if r.random()<.8:quad(nm+'s',(X-sd*.20,y+D/2,3.72),np.array([0,D*.22,0]),np.array([0,0,.24]))
        y+=D
for i,m in enumerate(Q):
    P=np.array(Q[m]).reshape(-1,3);add('q',P,np.arange(len(P)).reshape(-1,4),M[m],False)
emis('lampw',(1,.60,.24),120);emis('head',(1,.95,.86),90);emis('tail',(1,.05,.02),36);emis('green',(.10,1,.42),60);emis('red',(1,.06,.03),60);emis('amber',(1,.45,.04),50)
S0,F0=rbox((.42,.62,.16),.06,.05);sv,sf=lathe([(0,-.16),(.10,-.13),(.16,0),(.10,.13),(0,.16)],16)
def lampball(m,p,s=1.):add('l',sv*s,sf,M[m],loc=tuple(p))
for k in range(12):
    for sd in(-1,1):
        yy=9+k*21+(8 if sd>0 else 0);x=sd*8.7;v,f=tube([(0,0,0),(0,0,6.6),(-sd*.4,0,7.3),(-sd*1.7,0,7.5)],[.09,.07,.055,.05],8);add('p',v,f,M['metal'],loc=(x,yy,0));lampball('lampw',(x-sd*1.75,yy,7.38),1.15)
        if k<5:light('N','POINT',(x-sd*1.75,yy,7.1),620,(1,.62,.28),shadow_soft_size=.2)
for sd in(-1,1):
    v,f=tube([(0,0,0),(0,0,5.2),(-sd*2.6,0,5.5)],[.08,.07,.05],8);add('t',v,f,M['metal'],loc=(sd*8.2,31.5,0))
    for q,m in enumerate(('red','amber','green')):
        if m!='amber':lampball(m if (m=='green')==(sd>0) else 'metal',(sd*5.6,31.3,5.75-q*.38),.95)
# Cars.
CAR=[(.55,.55,.56),(.03,.03,.035),(.28,.02,.02),(.05,.09,.18),(.5,.48,.42),(.12,.13,.14)]
for i,cc in enumerate(CAR):
    def f(n,b,cc=cc):b.inputs['Base Color'].default_value=(*cc,1);b.inputs['Roughness'].default_value=.25;b.inputs['Coat Weight'].default_value=1;b.inputs['Coat Roughness'].default_value=.05
    M[f'car{i}']=mat(f'car{i}',f)
def car(x,y,to,i):
    m=M[f'car{i}'];a,f=rbox((1.8,4.4,.62),.22,.12);add('c',a,f,m,loc=(x,y,.68));a,f=rbox((1.55,2.3,.62),.28,.1);add('c',a,f,M['off'],loc=(x,y-.15*to,1.22));a,f=rbox((1.42,1.6,.08),.04,.1);add('c',a,f,m,loc=(x,y-.15*to,1.53))
    for s in(-1,1):
        lampball('head' if to<0 else 'tail',(x+s*.66,y-2.18,.72),.75)
        for q in(-1,1):a,f=lathe([(0,-.1),(.33,-.1),(.33,.1),(0,.1)],20);a=a[:,[2,0,1]];add('w',a,f,M['metal'],loc=(x+s*.82,y+q*1.4,.33))
    if to<0:light('N','SPOT',(x,y-2.3,.75),380,(1,.95,.86),(82,0,180),spot_size=1.1,spot_blend=.6,shadow_soft_size=.1)
for x,to in((-5.4,-1),(-2.1,-1),(2.1,1),(5.4,1)):
    y=13+9*r.random()
    while y<230:
        if not 30<y<38:car(x+r.normal()*.12,y,to,r.integers(6))
        y+=7.5+17*r.random()**1.4
# Trees along the walk: branches and a cloud of small leaves.
def m_leaf(n,b):o=n.n('ShaderNodeNewGeometry');n.l(n.ramp(o.outputs['Random Per Island'],[(0,(.030,.070,.014)),(.6,(.065,.13,.026)),(1,(.14,.17,.035))]),b.inputs['Base Color']);b.inputs['Roughness'].default_value=.45;b.inputs['Transmission Weight'].default_value=.0
M['leaf']=mat('leaf',m_leaf);M['bark3']=mat('bark3',simple((.055,.042,.034),.9))
def treemesh(s):
    q=np.random.default_rng(s);C0=np.array([[q.normal()*.9,q.normal()*.9,4.6+q.random()*2.6] for _ in range(26)]);n=9000;p=C0[q.integers(26,size=n)]+q.normal(size=(n,3))*[.55,.55,.42];d=q.normal(size=(n,3));d/=np.linalg.norm(d,axis=1)[:,None];e=np.cross(d,q.normal(size=(n,3)));e/=np.linalg.norm(e,axis=1)[:,None]
    V=np.stack([p-d*.09,p+e*.05,p+d*.09,p-e*.05],1).reshape(-1,3);me=bpy.data.meshes.new('leaf');me.from_pydata(V.tolist(),[],np.arange(n*4).reshape(-1,4).tolist());me.materials.append(M['leaf']);return me,C0
TM=[treemesh(i) for i in range(4)]
for k in range(15):
    for sd in(-1,1):
        y=4+k*14+r.normal()*1.5;x=sd*(11.2);me,C0=TM[r.integers(4)];s=.85+.35*r.random();o=inst(me,(x,y,0),None,s)
        v,f=tube([(0,0,0),(0,0,2.4),(.1,0,4.8)],[.17,.13,.05],8);add('tr',v*s,f,M['bark3'],loc=(x,y,0))
        for q in range(0,26,4):v,f=tube([(0,0,2.6),tuple(C0[q]*.6+np.array([0,0,1.3])),tuple(C0[q])],[.07,.04,.015],6);add('br',v*s,f,M['bark3'],loc=(x,y,0))
WORLD['D']=((.80,.88,1),1.0);light('D','SUN',(0,0,60),.5,(1,.97,.92),(30,0,20),angle=.8);WORLD['N']=((.10,.12,.22),.10)
print('built',flush=True)
c.max_bounces=4;c.glossy_bounces=2;c.sample_clamp_direct=60
if __name__=='__main__':
    k=sys.argv[1];W,H,spp=(800,450,10) if k=='prev' else (1600,900,20);camera(W,H,1.70,9.5-.13);cam.clip_end=900
    for p in 'DNZ':lc.render(p,f'city_{k}_{p}',spp)
