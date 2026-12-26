import bpy,numpy as np,math,sys,os
from geo import *
from layout import *
S=bpy.context.scene
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
EMIT=[] # (value node, base)
def mat(name,build):
    m=bpy.data.materials.new(name)
    try:m.use_nodes=True
    except Exception:pass
    t=m.node_tree;t.nodes.clear();out=t.nodes.new('ShaderNodeOutputMaterial');b=t.nodes.new('ShaderNodeBsdfPrincipled');t.links.new(b.outputs[0],out.inputs[0]);build(N(t),b);return m
class N:
    def __init__(s,t):s.t=t
    def n(s,k,**kw):
        x=s.t.nodes.new(k)
        for a,v in kw.items():
            if a.startswith('i_'):x.inputs[a[2:].replace('_',' ')].default_value=v
            else:setattr(x,a,v)
        return x
    def l(s,a,b):s.t.links.new(a,b)
    def co(s,scale=(1,1,1),kind='Object',rand=True):
        c=s.n('ShaderNodeTexCoord');m=s.n('ShaderNodeMapping');m.inputs['Scale'].default_value=scale;s.l(c.outputs[kind],m.inputs[0])
        if rand:
            o=s.n('ShaderNodeObjectInfo');v=s.n('ShaderNodeVectorMath',operation='SCALE');v.inputs[0].default_value=(37,17,53);s.l(o.outputs['Random'],v.inputs['Scale']);s.l(v.outputs[0],m.inputs['Location'])
        return m.outputs[0]
    def noise(s,vec,scale,detail=6,rough=.55,dist=0):
        x=s.n('ShaderNodeTexNoise');x.inputs['Scale'].default_value=scale;x.inputs['Detail'].default_value=detail;x.inputs['Roughness'].default_value=rough;x.inputs['Distortion'].default_value=dist;s.l(vec,x.inputs['Vector']);return x.outputs[0]
    def ramp(s,f,stops):
        r=s.n('ShaderNodeValToRGB');e=r.color_ramp.elements
        while len(e)<len(stops):e.new(.5)
        for q,(p,c) in zip(e,stops):q.position=p;q.color=tuple(c)+(1,) if len(c)==3 else c
        s.l(f,r.inputs[0]);return r.outputs[0]
    def mul(s,a,b,f=1.,mode='MULTIPLY'):
        m=s.n('ShaderNodeMix',data_type='RGBA',blend_type=mode);m.inputs[0].default_value=f
        s.l(a,m.inputs[6]);s.l(b,m.inputs[7]) if not isinstance(b,tuple) else setattr(m.inputs[7],'default_value',b+(1,));return m.outputs[2]
    def math(s,op,a,b=None,clamp=False):
        m=s.n('ShaderNodeMath',operation=op,use_clamp=clamp)
        for i,v in enumerate((a,b)):
            if v is None:continue
            if isinstance(v,(int,float)):m.inputs[i].default_value=v
            else:s.l(v,m.inputs[i])
        return m.outputs[0]
    def bump(s,b,h,dist=.002,strength=1):
        x=s.n('ShaderNodeBump');x.inputs['Distance'].default_value=dist;x.inputs['Strength'].default_value=strength;s.l(h,x.inputs['Height']);s.l(x.outputs[0],b.inputs['Normal'])
    def attr(s,name):return s.n('ShaderNodeAttribute',attribute_name=name)
g=lambda v:(v,v,v)
def soot(n,col,lo,hi,amt):
    """Darken towards black where the smoke has been: with height, unevenly."""
    ge=n.n('ShaderNodeNewGeometry');x=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Position'],x.inputs[0])
    f=n.math('DIVIDE',n.math('SUBTRACT',x.outputs[2],lo),hi-lo);f=n.math('ADD',f,n.math('MULTIPLY',n.math('SUBTRACT',n.noise(ge.outputs['Position'],7,5),.5),1.3),True)
    return n.mul(col,n.ramp(f,[(0,g(1)),(1,g(1-amt))]))
def m_brick(n,b):
    v=n.co();o=n.n('ShaderNodeObjectInfo')
    c=n.ramp(o.outputs['Random'],[(0,(.27,.105,.058)),(.3,(.36,.16,.088)),(.55,(.30,.125,.075)),(.8,(.42,.215,.125)),(1,(.20,.085,.058))])
    c=n.mul(c,n.ramp(n.noise(v,22,8,.65),[(.25,g(.45)),(.7,g(1.25))]));c=n.mul(c,n.ramp(n.noise(v,140,3),[(.35,g(.7)),(.6,g(1.1))]))
    c=soot(n,c,.12,.98,.95);n.l(c,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.92;n.bump(b,n.noise(v,190,7,.7),.0022)
def m_mortar(n,b):
    v=n.co(rand=False);c=n.ramp(n.noise(v,30,8),[(.3,(.15,.125,.105)),(.7,(.32,.28,.24))]);n.l(soot(n,c,.25,.85,.94),b.inputs['Base Color']);b.inputs['Roughness'].default_value=.95;n.bump(b,n.noise(v,160,8,.75),.004)
def m_stone(n,b):
    v=n.co();o=n.n('ShaderNodeObjectInfo')
    c=n.ramp(o.outputs['Random'],[(0,(.50,.44,.35)),(.5,(.57,.51,.42)),(1,(.44,.385,.31))])
    c=n.mul(c,n.ramp(n.noise(v,5,9,.62,.6),[(.3,(.72,.68,.62)),(.52,g(1)),(.72,(1.12,1.08,1.0))]))
    c=n.mul(c,n.ramp(n.noise(v,45,8,.7),[(.3,g(.62)),(.5,g(1)),(.75,g(1.1))]))
    p=n.ramp(n.noise(v,85,3,.5),[(.27,g(.25)),(.36,g(1))]);c=n.mul(c,p,.8)
    n.l(c,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.82
    h=n.math('ADD',n.noise(v,60,9,.72),n.math('MULTIPLY',p,.6));n.bump(b,h,.0035)
def m_joint(n,b):b.inputs['Base Color'].default_value=(.36,.32,.26,1);b.inputs['Roughness'].default_value=.95;n.bump(b,n.noise(n.co(rand=False),150,6,.7),.003)
def m_slate(n,b):
    v=n.co();c=n.ramp(n.noise(v,6,10,.65,1.2),[(.3,(.045,.047,.050)),(.55,(.085,.086,.088)),(.75,(.15,.145,.14))]);n.l(c,b.inputs['Base Color'])
    n.l(n.ramp(n.noise(v,18,6),[(.3,g(.28)),(.7,g(.5))]),b.inputs['Roughness']);n.bump(b,n.noise(v,26,9,.65),.0035)
def wood(cols,ax,ro=(.3,.5),scale=1.,bump=.0012):
    def f(n,b):
        sc=[14*scale]*3;sc[ax]=.9*scale;v=n.co(tuple(sc));fs=[90*scale]*3;fs[ax]=2.2*scale;vf=n.co(tuple(fs))
        o=n.n('ShaderNodeObjectInfo');c=n.ramp(n.noise(v,1.0,7,.6,1.6),[(.28,cols[0]),(.5,cols[1]),(.72,cols[2])])
        c=n.mul(c,n.ramp(o.outputs['Random'],[(0,g(.62)),(1,g(1.18))]));fi=n.noise(vf,1.6,6,.65);c=n.mul(c,n.ramp(fi,[(.33,g(.45)),(.5,g(1)),(.8,g(1.1))]),.75)
        n.l(c,b.inputs['Base Color']);n.l(n.ramp(fi,[(.3,g(ro[1])),(.7,g(ro[0]))]),b.inputs['Roughness']);n.bump(b,fi,bump)
    return f
def m_plaster(col):
    def f(n,b):
        v=n.co(rand=False);c=n.ramp(n.noise(v,1.7,8,.6),[(.3,tuple(x*.88 for x in col)),(.7,col)]);n.l(c,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.9
        n.bump(b,n.math('ADD',n.noise(v,9,5,.5),n.math('MULTIPLY',n.noise(v,120,5,.6),.25)),.006)
    return f
def m_paint(col):
    def f(n,b):b.inputs['Base Color'].default_value=col+(1,);b.inputs['Roughness'].default_value=.42;n.bump(b,n.noise(n.co(),70,5),.0006)
    return f
def m_iron(n,b):
    v=n.co();b.inputs['Base Color'].default_value=(.028,.026,.025,1);b.inputs['Metallic'].default_value=.75;n.l(n.ramp(n.noise(v,60,6),[(.3,g(.38)),(.7,g(.62))]),b.inputs['Roughness']);n.bump(b,n.noise(v,110,6,.6),.0012)
def m_brass(n,b):
    v=n.co();n.l(n.ramp(n.noise(v,14,7),[(.3,(.48,.29,.10)),(.7,(.78,.54,.22))]),b.inputs['Base Color']);b.inputs['Metallic'].default_value=1;n.l(n.ramp(n.noise(v,30,6),[(.3,g(.2)),(.75,g(.42))]),b.inputs['Roughness'])
def m_wax(n,b):
    b.inputs['Base Color'].default_value=(.86,.77,.60,1);b.inputs['Roughness'].default_value=.45;b.inputs['Subsurface Weight'].default_value=1;b.inputs['Subsurface Radius'].default_value=(1,.55,.25);b.inputs['Subsurface Scale'].default_value=.018
def emissive(n,b,key,k):
    a=n.attr('emit').outputs['Fac'];v=n.n('ShaderNodeValue');v.outputs[0].default_value=0;EMIT.append((v,k));
    c=n.ramp(a,[(0,(.9,.05,.004)),(.35,(1,.14,.012)),(1,(1,.36,.06))]);n.l(c,b.inputs['Emission Color']);n.l(n.math('MULTIPLY',n.math('POWER',a,1.6),v.outputs[0]),b.inputs['Emission Strength'])
def m_log(n,b):
    n.l(n.attr('col').outputs['Color'],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.88;b.inputs['Specular IOR Level'].default_value=.25;n.bump(b,n.noise(n.co(),260,6,.7),.0012);emissive(n,b,'E',7.)
def m_coal(n,b):
    n.l(n.attr('col').outputs['Color'],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.9;b.inputs['Specular IOR Level'].default_value=.2;n.bump(b,n.noise(n.co(),300,6,.7),.0016);emissive(n,b,'E',9.)
def m_ash(n,b):
    v=n.co(rand=False);n.l(n.ramp(n.noise(v,24,8,.7),[(.3,(.07,.065,.06)),(.55,(.22,.21,.20)),(.75,(.40,.385,.37))]),b.inputs['Base Color']);b.inputs['Roughness'].default_value=1;n.bump(b,n.noise(v,130,8,.75),.006)
def simple(col,ro=.6,me=0.):
    def f(n,b):b.inputs['Base Color'].default_value=col+(1,);b.inputs['Roughness'].default_value=ro;b.inputs['Metallic'].default_value=me
    return f
M={k:mat(k,f) for k,f in dict(brick=m_brick,mortar=m_mortar,stone=m_stone,joint=m_joint,slate=m_slate,plaster=m_plaster((.66,.57,.46)),breast=m_plaster((.74,.67,.57)),paint=m_paint((.60,.555,.475)),
  beam=wood([(.055,.026,.012),(.15,.075,.034),(.25,.14,.070)],0,(.42,.62),.9,.004),floor=wood([(.12,.058,.025),(.25,.135,.062),(.37,.22,.115)],1,(.22,.42),1.,.0009),case=wood([(.03,.011,.005),(.085,.031,.013),(.15,.06,.026)],0,(.14,.28),3,.0003),
  iron=m_iron,brass=m_brass,wax=m_wax,log=m_log,coal=m_coal,ash=m_ash,dial=simple((.80,.75,.62),.4),ink=simple((.012,.010,.009),.5),wick=simple((.01,.008,.007),.9),
  run=simple((.80,.75,.62),.4),ceramic=simple((.27,.33,.32),.25),twig=simple((.13,.075,.04),.8),leaf=simple((.29,.33,.22),.7),page=simple((.68,.60,.46),.9),b1=simple((.20,.035,.030),.55),b2=simple((.035,.075,.085),.55),b3=simple((.22,.13,.045),.55),bristle=simple((.10,.06,.03),.9)).items()}
def box(name,c,size,m,r=.004,res=.03,amp=0,freq=20,chip=0,seed=0):
    v,f=rbox(size,r,res)
    if amp or chip:v=rough(v,f,amp,freq,seed,chip)
    return add(name,v,f,M[m],loc=c)
for k in('log','coal'):M[k].cycles.emission_sampling='NONE'
# ── Room ──
def plane(name,x0,x1,z0,z1,y,m):return add(name,np.array([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],float),np.array([[0,1,2,3]]),M[m],False)
WY,BY=.22,.10 # the wall, the chimney breast
plane('wallL',-4,-1.13,-.1,4,WY,'plaster');plane('wallR',1.13,4,-.1,4,WY,'plaster')
v,f=rbox((2.30,.14,3.2),.012,.05);add('breast',rough(v,f,.004,3),f,M['breast'],loc=(0,BY+.07,1.30+1.6))
for sx in(-1,1):box('breastside',(sx*1.02,BY+.07,.65),(.26,.14,1.32),'breast',.012,.05,.003,3)
for sx in(-1,1): # painted panelling and a skirting board on both sides
    x=sx*1.16
    for i in range(4):
        cx=sx*(1.16+.33+i*.66);box('panel',(cx,WY-.006,.52),(.46,.016,.60),'paint',.006,.05)
        for (dx,dz,w,h) in((0,.33,.56,.035),(0,-.33,.56,.035),(-.262,0,.035,.66),(.262,0,.035,.66)):box('mould',(cx+dx,WY-.008,.52+dz),(w,.028,h),'paint',.010,.05)
    X=sx*(1.13+1.4);box('back',(X,WY,.48),(2.8,.012,.96),'paint',.002,.3);box('rail',(X,WY-.014,.965),(2.8,.05,.045),'paint',.014,.2);box('rail2',(X,WY-.008,.93),(2.8,.03,.03),'paint',.01,.2)
    box('skirt',(X,WY-.012,.075),(2.8,.035,.15),'paint',.012,.2)
rr=np.random.default_rng(11)
w=.128
for i in range(-24,25):
    y=-4.6-rr.random()*1.2
    while y<.25:
        L=.9+rr.random()*1.1;o=box('plank',(i*w,y+L/2,-.012),(w-.0022,L-.002,.024),'floor',.0022,.2);o.rotation_euler=((rr.random()-.5)*.0012,(rr.random()-.5)*.006,0);y+=L
plane('under',-4,4,-3,-2.9,0,'wick')
# ── Hearth slab, surround ──
for i,(x0,x1) in enumerate(((-1.10,-.36),(-.36,.37),(.37,1.10))):box('slab',((x0+x1)/2,-.13,.033),(x1-x0-.004,.76,.074),'slate',.007,.010,.0035,9,.003,i+1)
PW=.27;PX=OW/2
zc=FB+SPR+RISE-((OW/2)**2+RISE**2)/(2*RISE);R0=((OW/2)**2+RISE**2)/(2*RISE);TH=math.asin(OW/2/R0);ZT=1.205
D=.27;Y0=0. # depth of the surround, its face
for sx in(-1,1):
    z=FB;hs=[.15,.17,.175,.165];k=0
    for h in hs:
        parts=[(0,1)] if k%2==0 else [(0,.56),(.56,1)]
        if k==0:h=.15
        for a,b in parts:
            cx=sx*(PX+PW*(a+b)/2);pl=.02 if k==0 else 0
            v,f=rbox((PW*(b-a)-.006+pl*2,D+pl*2,h-.006),.010,.0055);add('stone',rough(v,f,.0045,11,k*3+sx+a*9,.004),f,M['stone'],loc=(cx,D/2,z+h/2))
        z+=h;k+=1
    box('joint',(sx*(PX+PW/2),D/2,FB+SPR/2),(PW-.018,D-.014,SPR),'joint',.004,.1)
nv=11
for i in range(nv):
    a0,a1=-TH+2*TH*i/nv,-TH+2*TH*(i+1)/nv;key=i==nv//2
    v,f=rbox((1,D+(.045 if key else 0),1),.02,.0125);v0=v.copy();v0=v0+0
    # Corner radius was made for a unit block: rescale it into the wedge.
    t=v[:,0]+.5;q=v[:,2]+.5;am=a0+(a1-a0)*t;gapA=.0030/R0;am=np.clip(am,a0+gapA,a1-gapA) if False else a0+gapA+(a1-a0-2*gapA)*t
    out=np.minimum((ZT-zc)/np.cos(am),(PX+PW+.0)/np.maximum(np.abs(np.sin(am)),1e-3));drop=.03 if key else 0
    rad=(R0-drop)+(out-.003-(R0-drop))*q
    p=np.stack([rad*np.sin(am),v[:,1]*1.,zc+rad*np.cos(am)],-1);c=p.mean(0);p=p-c
    p=rough(p,f,.0045,11,i*5.3+2,.004);add('vouss',p,f,M['stone'],loc=(c[0],D/2-(.022 if key else 0),c[2]))
zs=FB+SPR;z1=zc+(PX+PW)/math.tan(TH);
for sx in(-1,1):
    v,f=rbox((1,D,1),.02,.0125);t=v[:,0]+.5;q=v[:,2]+.5;p=np.stack([PX+.012+(PW-.012)*t,v[:,1],zs+.003+(np.maximum((z1-zs)*t-.007,.0004))*q],-1);p[:,0]*=sx
    if sx<0:f=f[:,::-1]
    c=p.mean(0);add('springer',rough(p-c,f,.0045,11,sx*3+31,.004),f,M['stone'],loc=(c[0],D/2,c[2]))
    box('joint',(sx*(PX+PW-.05),D/2,zs+.06),(.07,D-.014,.14),'joint',.004,.1)
# joint body behind the wedges
n=60;a=np.linspace(-TH,TH,n);out=np.minimum((ZT-zc)/np.cos(a),(PX+PW)/np.maximum(np.abs(np.sin(a)),1e-3))-.010;ri=R0+.010
pts=[]
for y in(.010,D-.01):
    pts+= [np.stack([ri*np.sin(a),np.full(n,y),zc+ri*np.cos(a)],-1),np.stack([out*np.sin(a),np.full(n,y),zc+out*np.cos(a)],-1)]
V=np.concatenate(pts);I=np.arange(4*n).reshape(4,n);qs=lambda A,B:np.stack([A[:-1],A[1:],B[1:],B[:-1]],-1)
add('jointarch',V,np.concatenate([qs(I[0],I[1]),qs(I[3],I[2]),qs(I[0],I[2]),qs(I[1],I[3])]),M['joint'],False)
TW=2*(PX+PW)
box('cornice',(0,.105,ZT+.018),(TW+.06,.27,.036),'stone',.012,.008,.002,14,.002,4);box('cornice2',(0,.09,ZT+.045),(TW+.13,.30,.022),'stone',.010,.008,.002,14,.0015,8)
# The mantel: an old hewn oak beam.
v,f=rbox((TW+.30,.36,.066),.010,.007);v2=v.copy();v=rough(v,f,.006,5,3,.004);nn=vnormals(v,f);gr=ridged(np.stack([v[:,0]*1.3,v[:,1]*42,v[:,2]*42],-1),4);v=v-nn*(.0035*ss(.72,1,gr))[:,None]
add('beam',v,f,M['beam'],loc=(0,.045,MANTEL-.034))
# ── Firebox: brick by brick ──
BH,BL,GP=.062,.205,.009
def bricks(p0,p1,z0,z1,off):
    p0,p1=np.array(p0),np.array(p1);d=p1-p0;L=np.linalg.norm(d);d/=L;nrm=np.array([d[1],-d[0]]);ang=math.atan2(d[1],d[0]);row=0;z=z0
    while z<z1:
        x=-(BL/2 if (row+off)%2 else 0)
        while x<L:
            a,b=max(x,0),min(x+BL-GP,L)
            if b-a>.02:
                v,f=rbox((b-a,.06,BH-GP),.005,.006);k=rr.random()*90;v=rough(v,f,.0035,24,k,.006);c=p0+d*(a+b)/2-nrm*(.03-.004*rr.random())
                o=add('brick',v,f,M['brick'],loc=(c[0],c[1],z+(BH-GP)/2));o.rotation_euler=((rr.random()-.5)*.01,(rr.random()-.5)*.012,ang+(rr.random()-.5)*.012)
            x+=BL
        z+=BH;row+=1
    q=np.array([[p0[0],p0[1],z0-.02],[p1[0],p1[1],z0-.02],[p1[0],p1[1],z1+.05],[p0[0],p0[1],z1+.05]]);q[:,:2]-=nrm*.009;s=int(L/.01);t=int((z1-z0+.07)/.01)
    A,B=np.meshgrid(np.linspace(0,1,s),np.linspace(0,1,t));vv=np.stack([q[0][0]+(q[1][0]-q[0][0])*A,q[0][1]+(q[1][1]-q[0][1])*A,q[0][2]+(q[3][2]-q[0][2])*B],-1).reshape(-1,3)
    I=np.arange(s*t).reshape(t,s);ff=np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4);vv=vv+vnormals(vv,ff)*(.004*fbm(vv*40,4))[:,None];add('mortar',vv,ff,M['mortar'])
B0,B1,XB=D-.0,.655,.455
bricks((-XB-.03,B1),(XB+.03,B1),FB,1.25,0);bricks((-PX-.005,B0),(-XB,B1),FB,1.25,1);bricks((XB,B1),(PX+.005,B0),FB,1.25,1)
box('behind',(0,.80,.7),(1.8,.05,1.5),'wick',.004,.5)
for sx in(-1,1):box('behind',(sx*.80,.55,.7),(.05,.5,1.5),'wick',.004,.5)
box('throat',(0,.46,1.33),(1.5,.6,.1),'wick',.004,.3)
for i in range(7):
    for j in range(4):box('tile',(-.6+i*.2,.31+j*.105,FB-.02),(.196,.101,.045),'brick',.004,.008,.002,24,.003,i*7+j)
# ── Logs, coals, ash ──
def char(k):
    def f(V):
        x,y,z=V.T;hx=1-ss(.16,.37,np.abs(x+.0));low=[.75,.8,.85,.75,1.4][k];return np.clip(low*hx+.25*ss(.42,.12,z)*hx-.02,0,1.2)
    return f
for k,l in enumerate(LOGS):
    v,f,at=make_log(l['p0'],l['p1'],l['r'],l['seed'],l['split'],char(k),l['twist'],nu=420,ds=.0014);add('log%d'%k,v,f,M['log'],attrs=at)
def heap(x,y):return FB+.052*np.exp(-(x/.30)**4-((y-.385)/.15)**2)
n=260;A,B=np.meshgrid(np.linspace(-.56,.56,n),np.linspace(.20,.66,n//2));v=np.stack([A,B,heap(A,B)-.002],-1).reshape(-1,3);v[:,2]+=.012*fbm(v*16,6)+.004*fbm(v*70,4)-.006*ss(.34,.52,np.abs(v[:,0]))
I=np.arange(v.shape[0]).reshape(n//2,n);add('ash',v,np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4),M['ash'])
for i in range(620):
    x=np.clip(rr.normal()*.17,-.42,.42);y=np.clip(.375+rr.normal()*.075,.235,.58);r=.006+.017*rr.random()**1.8
    v,f=rbox((r*2.2,r*1.9,r*1.6),r*.5,r*.24);v=v+vnormals(v,f)*(r*.38*fbm(v/r*.8+i*3.3,4))[:,None]
    a=rr.random(3)*6.28;ca,sa=np.cos(a),np.sin(a);Rm=np.array([[ca[2],-sa[2],0],[sa[2],ca[2],0],[0,0,1]])@np.array([[ca[1],0,sa[1]],[0,1,0],[-sa[1],0,ca[1]]])@np.array([[1,0,0],[0,ca[0],-sa[0]],[0,sa[0],ca[0]]])
    p=v@Rm.T;lift=r*.55+.035*rr.random()**2*math.exp(-(x/.22)**2);w=p+np.array([x,y,heap(x,y)+lift]);nz=vnormals(p,f)[:,2]
    heat=math.exp(-(x/.24)**2-((y-.37)/.11)**2)*(.35+.8*rr.random());cr=worley(p/r*1.3+i)[:,:2];ck=1-ss(.02,.25,cr[:,1]-cr[:,0])
    em=np.clip(heat*(.25+.55*ck+.5*ss(.3,-.6,nz)+.6*fbm(p/r*1.1+i,3)),0,1);ash=ss(.0,.5,nz*.6+fbm(p/r*1.5+i*2,3))*(.3+.6*rr.random())*(1-ck)
    col=np.array([.013,.012,.011])*(1-ash[:,None])+np.array([.30,.285,.27])*ash[:,None]*.75;add('coal',w,f,M['coal'],attrs=dict(col=col,emit=em))
# ── Andirons ──
for sx in(-1,1):
    x=sx*.30;y=.155
    prof=[(0,.0),(.016,.0),(.020,.006),(.012,.012),(.010,.05),(.015,.058),(.015,.066),(.009,.074),(.0085,.13),(.013,.138),(.0165,.148),(.013,.158),(.008,.166),(.009,.20),(.014,.206),(.014,.212),(.007,.218),(.013,.226),(.0205,.240),(.0225,.252),(.0205,.264),(.013,.276),(.005,.284),(.0,.288)]
    v,f=lathe(prof);add('post',v,f,M['iron'],loc=(x,y,FB+.075))
    for s2 in(-1,1):
        p=bez([(x,y,FB+.085),(x+s2*.035,y-.006,FB+.088),(x+s2*.055,y-.01,FB+.03),(x+s2*.075,y-.014,FB+.006),(x+s2*.098,y-.016,FB+.016)],24);v,f=tube(p,np.linspace(.0105,.0065,24));add('foot',v,f,M['iron'])
    p=np.array([(x,y,FB+.075),(x,.30,FB+.052),(x,.52,FB+.052),(x,.56,FB+.004)]);v,f=tube(p,.009);add('bar',v,f,M['iron'])
# ── On the mantel ──
cx,cy,cz,cr=CLOCK
Rx=lambda v:np.stack([v[:,0],-v[:,2],v[:,1]],-1) # a lathe along the view axis
v,f=lathe([(0,0),(cr+.030,0),(cr+.034,.006),(cr+.034,.055),(cr+.028,.064),(cr+.020,.066),(cr+.013,.060),(cr+.010,.058),(0,.058)],128);add('case',Rx(v),f,M['case'],loc=(cx,cy+.05,cz))
v,f=lathe([(cr+.013,.058),(cr+.0115,.0685),(cr+.007,.071),(cr+.002,.067),(cr-.001,.058)],128);add('bezel',Rx(v),f,M['brass'],loc=(cx,cy+.05,cz))
DY=cy+.05-.0590
v,f=lathe([(0,0),(cr,0)],128);add('dial',Rx(v),f,M['dial'],loc=(cx,DY,cz))
box('foot0',(0,cy+.02,MANTEL+.012),(.30,.10,.026),'case',.006,.05);box('foot1',(0,cy+.02,MANTEL+.030),(.24,.085,.016),'case',.006,.05)
for sx in(-1,1):
    v,f=lathe([(0,0),(.012,0),(.015,.006),(.010,.012),(0,.013)],32);add('knob',v,f,M['brass'],loc=(sx*.125,cy-.0,MANTEL+.025))
for i in range(60):
    a=i*math.pi/30;big=i%5==0;r0=cr*(.90 if big else .925);r1=cr*.955;wd=.0011 if big else .0004;d=np.array([math.sin(a),math.cos(a)]);q=np.array([d[1],-d[0]])
    P4=[d*r0-q*wd,d*r0+q*wd,d*r1+q*wd,d*r1-q*wd];add('tick',np.array([[p[0],0,p[1]] for p in P4]),np.array([[0,1,2,3]]),M['ink'],False,loc=(cx,DY-.0003,cz))
for i,t in enumerate('XII I II III IIII V VI VII VIII IX X XI'.split()):
    a=i*math.pi/6;c=bpy.data.curves.new('n','FONT');c.body=t;c.size=.0215;c.align_x='CENTER';c.align_y='CENTER';c.offset=.00035;o=bpy.data.objects.new('num',c);S.collection.objects.link(o)
    flip=math.pi if 3<i<9 else 0;o.rotation_euler=(math.pi/2,-0,0);import mathutils
    o.rotation_euler=(mathutils.Matrix.Rotation(a+flip,3,'Y')@mathutils.Matrix.Rotation(math.pi/2,3,'X')).to_euler();rr0=cr*.775;o.location=(cx+math.sin(a)*rr0,DY-.0004,cz+math.cos(a)*rr0);o.data.materials.append(M['ink'])
for i,(x,y,h,r) in enumerate(CANDLES):
    v,f=lathe([(0,.004),(.012,.0),(.034,.0),(.037,.003),(.034,.007),(.016,.010),(.011,.016),(.015,.024),(r+.004,.030),(r+.006,.040),(r+.004,.042),(0,.040)],64);add('stick',v,f,M['brass'],loc=(x,y,MANTEL))
    v,f=lathe([(0,.036),(r,.036),(r*1.0,h*.5),(r*.985,h-.006),(r*.93,h-.001),(r*.8,h-.003),(r*.45,h-.008),(0,h-.009)],72)
    v[:,:2]*=(1+.02*fbm(v*np.array([40,40,14])+i*9,3))[:,None];top=v[:,2]>h-.02;v[top,2]+=.004*perlin(v[top]*np.array([50,50,0])+i*3);add('candle',v,f,M['wax'],loc=(x,y,MANTEL))
    for k in range(3): # wax that ran down
        a=rr.random()*6.28;L=h*(.2+.4*rr.random());p=np.array([[math.cos(a)*r*1.0,math.sin(a)*r*1.0,h-.004-L*t] for t in np.linspace(0,1,14)]);v,f=tube(p,np.concatenate([np.linspace(.002,.0026,11),[.0036,.0038,.0012]]),10);add('drip',v,f,M['run'],loc=(x,y,MANTEL))
    p=bez([(0,0,h-.012),(0,0,h+.004),(.002,0,h+.010)],8);v,f=tube(p,.0011,8);add('wick',v,f,M['wick'],loc=(x,y,MANTEL))
x=-.545
for i,(m,w,h) in enumerate((('b1',.030,.165),('b3',.022,.150),('b2',.036,.180),('b1',.020,.158))): # books standing
    o=box('cover',(x+w/2,.02,MANTEL+h/2),(w,.125,h),m,.004,.01,.0005,30);x+=w+.0012
    for q in(.12,.2,.8,.88):box('band',(o.location.x,.02-.0632,MANTEL+h*q),(w*.9,.0012,.0022),'brass',.0004,.02)
v,f=lathe([(0,0),(.030,0),(.036,.006),(.052,.040),(.058,.070),(.050,.102),(.028,.130),(.019,.146),(.020,.160),(.026,.168),(.022,.169),(.015,.158),(.014,.14)],96);add('vase',rough(v,f,.0012,20),f,M['ceramic'],loc=(.47,.01,MANTEL))
for i in range(9): # dried branches with leaves
    a=(i-4)*.17+rr.normal()*.05;L=.22+.13*rr.random();b0=np.array([.47,.01,MANTEL+.12]);d=np.array([math.sin(a),-.25+.4*rr.random(),math.cos(a)]);pth=bez([b0,b0+d*L*.4,b0+d*L*.75+[math.sin(a)*.03,0,0],b0+d*L+[math.sin(a)*.09,0,-.02]],18);v,f=tube(pth,np.linspace(.0016,.0006,18),6);add('twig',v,f,M['twig'])
    for k in range(5,18):
        for s2 in(-1,1):
            c=pth[k];l=.011+.010*rr.random();n1=rr.normal(size=3);n1/=np.linalg.norm(n1);t=np.array([s2*math.cos(a),n1[1]*.8,.5]);t/=np.linalg.norm(t);w=np.cross(t,n1);w/=np.linalg.norm(w)
            q=np.array([c,c+t*l*.5+w*l*.36,c+t*l,c+t*l*.5-w*l*.36]);add('leaf',q,np.array([[0,1,2,3]]),M['leaf'],False)
# ── Beside the hearth: stacked firewood in an iron hoop, fire irons ──
HX,HY,HR=-1.47,-.06,.265;t=np.linspace(0,2*np.pi,90)
for y in(HY-.09,HY+.10):
    v,f=tube(np.stack([HX+HR*np.cos(t),np.full(90,y),HR+.035+HR*np.sin(t)],-1),.0085,12);add('hoop',v,f,M['iron'])
for sx in(-1,1):
    v,f=tube([(HX+sx*.13,HY-.13,.008),(HX+sx*.13,HY-.09,.055),(HX+sx*.13,HY+.10,.055),(HX+sx*.13,HY+.14,.008)],.0085);add('leg',v,f,M['iron'])
cir=[];r2=np.random.default_rng(8)
for rmax in(.062,.052,.043,.034,.026):
    for _ in range(4000):
        r=rmax*(.88+.16*r2.random());a=r2.random()*6.28;d=(HR-.012-r)*math.sqrt(r2.random());c=np.array([d*math.cos(a),d*math.sin(a)])
        if all(np.hypot(*(c-q))>r+s-.002 for q,s in cir):cir.append((c,r))
for i,(c,r) in enumerate(cir):
    s=None if i%3 else [(r2.random()*6.28,.45)];v,f,at=make_log((HX+c[0],HY-.17-r2.random()*.03,HR+.035+c[1]),(HX+c[0]*.98,HY+.15,HR+.035+c[1]*.98),r,20+i*1.7,s,None,r2.random()*6,nu=200,ds=.004,bend=.002,barkcol=(.12,.085,.06) if i%4 else (.26,.24,.21));add('wood',v,f,M['log'],attrs=at)
TX,TY=1.36,-.03
v,f=lathe([(0,0),(.085,0),(.092,.008),(.085,.018),(.03,.026),(.014,.04),(.010,.06),(.010,.62),(.016,.63),(.010,.645),(.012,.66),(.022,.675),(.022,.69),(.010,.705),(0,.708)],72);add('stand',v,f,M['iron'],loc=(TX,TY,0))
for sx in(-1,0,1):
    x=TX+sx*.082;y=TY-(.05 if sx==0 else .0);v,f=tube([(TX,TY,.60),(x,y-.012,.60)],.005);add('arm',v,f,M['iron'])
    v,f=tube([(x,y-.02,.17 if sx else .12),(x,y-.02,.62)],.0052);add('rod',v,f,M['iron']);v,f=lathe([(0,.60),(.008,.60),(.010,.62),(.007,.64),(.011,.67),(.012,.70),(.007,.725),(.011,.74),(.008,.755),(0,.758)],32);add('grip',v,f,M['brass'],loc=(x,y-.02,0))
v,f=lathe([(0,.05),(.036,.052),(.040,.10),(.030,.15),(.014,.18),(.010,.19)],48);v[:,1]*=.45;add('brush',rough(v,f,.004,70),f,M['bristle'],loc=(TX-.082,TY-.02,0))
A,B=np.meshgrid(np.linspace(-1,1,24),np.linspace(0,1,24));v=np.stack([A*.045*(1-.35*B**3),.012*(A**2)-.004,.045+B*.13],-1).reshape(-1,3);I=np.arange(576).reshape(24,24);add('shovel',v,np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4),M['iron'],loc=(TX+.082,TY-.03,0))
v,f=tube(bez([(TX,TY-.07,.14),(TX,TY-.07,.07),(TX+.035,TY-.07,.055),(TX+.03,TY-.07,.095)],16),np.linspace(.0055,.002,16));add('hook',v,f,M['iron'])

# ── Lights: one group per picture ──
LI={}
def light(gp,kind,loc,energy,col,**kw):
    d=bpy.data.lights.new(gp,kind);d.energy=energy;d.color=col
    for k,v in kw.items():setattr(d,k,v)
    o=bpy.data.objects.new(gp,d);S.collection.objects.link(o);o.location=loc;o.visible_camera=False;LI.setdefault(gp,[]).append(o);return o
FIRE=(1,.40,.125)
for sx,k in((-1,'L'),(1,'R')):
    light(k,'POINT',(sx*.13,.34,.44),13,FIRE,shadow_soft_size=.06);light(k,'POINT',(sx*.10,.36,.60),9,FIRE,shadow_soft_size=.06);light(k,'POINT',(sx*.24,.30,.36),5,FIRE,shadow_soft_size=.04);light(k,'POINT',(sx*.07,.215,.40),4,FIRE,shadow_soft_size=.04)
    o=light(k,'AREA',(sx*.75,-1.7,.16),9,(1,.46,.19),shape='RECTANGLE',size=2.2,size_y=1.6);o.rotation_euler=(math.radians(128),0,math.radians(sx*6)) # the glow of the lit floor
    o=light(k,'AREA',(sx*1.3,-3.8,1.5),11,(1,.50,.24),shape='RECTANGLE',size=2.6,size_y=2.4);o.rotation_euler=(math.radians(88),0,math.radians(sx*14)) # and of the far walls
for x,y,h,r in CANDLES:light('C','POINT',(x,y,MANTEL+h+.020),.55,(1,.50,.19),shadow_soft_size=.006)
o=light('C','AREA',(.0,-.75,1.62),.55,(1,.56,.25),shape='RECTANGLE',size=.5,size_y=.3);o.rotation_euler=(math.radians(76),0,0) # the clock stays readable at night
# Day: a tall window on the left, in front of the wall, and the soft light of the room.
o=light('D','AREA',(-3.1,-2.3,1.9),170,(.86,.93,1),shape='RECTANGLE',size=1.5,size_y=2.0);o.rotation_euler=mathutils.Euler((math.radians(80),0,math.radians(-52)))
o=light('D','AREA',(1.5,-4.6,3.2),42,(1,.95,.88),shape='RECTANGLE',size=4,size_y=3);o.rotation_euler=mathutils.Euler((math.radians(52),0,math.radians(18)))
wd=bpy.data.worlds.new('w');S.world=wd
try:wd.use_nodes=True
except Exception:pass
bg=[x for x in wd.node_tree.nodes if x.type=='BACKGROUND'][0];bg.inputs[0].default_value=(.95,.97,1,1)
for x,y,e in((-.17,.33,1.),(0,.36,1.5),(.17,.33,1.),(-.05,.24,.5),(.1,.235,.5)):light('E','POINT',(x,y,FB+.115),e*1.1,(1,.26,.045),shadow_soft_size=.03)
# The sun (at night the moon) through a paned window: its light falls slantwise on the wall and the floor.
sd=mathutils.Vector((.62,.70,-.42)).normalized();o=light('D','SUN',(0,0,0),3.2,(1,.90,.74),angle=math.radians(1.6));o.rotation_euler=sd.to_track_quat('-Z','Y').to_euler()
def gobo(x,z,w,h):
    c=mathutils.Vector((x,WY,z))-sd*3.4;yq=[]
    for a,b in((-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)):yq.append(tuple(c+mathutils.Vector((a,0,b))))
    o=add('gobo',np.array(yq),np.array([[0,1,2,3]]),M['wick'],False);o.visible_camera=o.visible_diffuse=o.visible_glossy=o.visible_transmission=False
WX,WZ,WW,WH=.98,1.02,1.15,1.75 # where the window's light lands on the wall
for q in((WX-WW/2-4,WZ,8,12),(WX+WW/2+4,WZ,8,12),(WX,WZ+WH/2+3,WW,6),(WX,WZ-WH/2-3,WW,6)):gobo(*q)
gobo(WX,WZ,.05,WH)
for k in(-1,0,1):gobo(WX,WZ+k*WH/4,WW,.035)
def setpass(p):
    for k,l in LI.items():
        for o in l:o.hide_render=k!=p
    bg.inputs[1].default_value=.22 if p=='D' else 0
    for v,k in EMIT:v.outputs[0].default_value=k if p=='E' else 0
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);S.collection.objects.link(co);S.camera=co
def camera(W,H,width=None,zc_=None):
    """W×H pixels showing `width` metres of the plane y=0, its middle at height zc_."""
    width=width or CAM['W'];zc_=CAM['zc'] if zc_ is None else zc_
    co.location=(0,CAM['y'],CAM['z']);co.rotation_euler=(math.pi/2,0,0);cam.sensor_fit='HORIZONTAL';cam.sensor_width=36;cam.lens=36*-CAM['y']/width
    cam.shift_y=(zc_-CAM['z'])/width;S.render.resolution_x=W;S.render.resolution_y=H;S.render.resolution_percentage=100
S.render.engine='CYCLES';c=S.cycles;c.device='CPU';c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.max_bounces=6;c.diffuse_bounces=4;c.glossy_bounces=3;c.transmission_bounces=2;c.use_adaptive_sampling=True;c.adaptive_threshold=.02
c.caustics_reflective=False;c.caustics_refractive=False;c.sample_clamp_indirect=4
S.render.use_persistent_data=True;S.view_settings.view_transform='Standard'
S.render.image_settings.file_format='OPEN_EXR';S.render.image_settings.color_depth='16'
S.render.threads_mode='AUTO'
def render(p,path,spp):
    setpass(p);c.samples=spp;S.render.filepath=path;bpy.ops.render.render(write_still=True)
def load(path):
    im=bpy.data.images.load(path);im.colorspace_settings.name='Non-Color';a=np.empty(im.size[0]*im.size[1]*im.channels,np.float32);im.pixels.foreach_get(a);a=a.reshape(im.size[1],im.size[0],-1)[::-1,:,:3].copy();bpy.data.images.remove(im);return a
