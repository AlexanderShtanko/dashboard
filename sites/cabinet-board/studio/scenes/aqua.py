# A planted aquarium: driftwood, stones, moss, ferns, long ribbons of vallisneria. python aqua.py prev W H spp PASSES | wide | tall
# T: the lamps above, F: light from everywhere in the water, W: how freely each leaf sways, U: how much a surface faces up (that is where caustics fall), Z: distance
import sys
sys.argv=[sys.argv[0]]+sys.argv[1:]
from rig import *
import land_common as lc
src=open('meadow.py').read();a=src.index('def leafy');b=src.index("CL=[clump(");exec(src[a:b].split("flat('white'")[0]+src[src.index('def mesh('):b])
r=np.random.default_rng(33);CAMP.update(y=-1.5,z=.42)
# Units: tens of centimetres… one unit is 40 cm of a two-metre tank.
def gz(x,y):
    x=np.asarray(x,float);y=np.asarray(y,float);p=np.stack([x*.9,y*.9,0*x],-1).reshape(-1,3);return fbm(p,4).reshape(x.shape)*.07+.16*ss(.1,2.2,y)+.10*ss(.5,1.8,np.abs(x-.15))*ss(-.6,.8,y)-.02
n1,n2=1100,700;X,Y=np.meshgrid(np.linspace(-3.6,3.6,n1),np.linspace(-1.35,3.4,n2));Z=gz(X,Y);pp=np.stack([X,Y,0*X],-1).reshape(-1,3);rip=np.sin(Y*34+fbm(pp*2.2,3).reshape(X.shape)*9)*.0045*ss(.35,-.4,Y)
add('sand',np.stack([X,Y,Z+rip],-1).reshape(-1,3),np.stack([(i:=np.arange(n1*n2).reshape(n2,n1))[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4),None or mat('sand',lambda n,b:(n.l(n.mul(n.ramp(n.noise(n.co(rand=False),420,2,.6),[(.35,(.30,.24,.17)),(.5,(.55,.47,.36)),(.68,(.78,.72,.60))]),n.ramp(n.noise(n.co(rand=False),3,5),[(.3,(.75,.75,.75)),(.7,(1.1,1.1,1.1))])),b.inputs['Base Color']),setattr(b.inputs['Roughness'],'default_value',.85),n.bump(b,n.noise(n.co(rand=False),420,3,.6),.004))))
# Pebbles.
def m_stone(n,b):
    v=n.co();cc=n.ramp(n.math('ADD',n.math('MULTIPLY',n.noise(v,5,9,.68),.75),n.math('MULTIPLY',n.noise(v,34,5,.6),.25)),[(.32,(.055,.062,.066)),(.50,(.16,.17,.17)),(.60,(.27,.27,.255)),(.72,(.48,.47,.43))]);ge=n.n('ShaderNodeNewGeometry');s=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Normal'],s.inputs[0]);al=n.math('MULTIPLY',n.math('SUBTRACT',n.math('ADD',s.outputs[2],n.math('MULTIPLY',n.noise(v,9,6,.7),.9)),1.02),2.2,True)
    m=n.n('ShaderNodeMix',data_type='RGBA');n.l(al,m.inputs[0]);n.l(cc,m.inputs[6]);m.inputs[7].default_value=(.045,.085,.022,1);n.l(m.outputs[2],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.8;n.bump(b,n.noise(v,16,9,.7),.03)
M['stone']=mat('stone',m_stone)
def rock(s,x,y,sc,sq=(1,.8,.75)):
    q=np.random.default_rng(s);v,f=rbox((1,1,1),.33,.022);v=v/np.linalg.norm(v,axis=1)[:,None]*(.72+.28*np.linalg.norm(v,axis=1)[:,None]);p=v*1.7+s*3.1
    d=1+.30*ridged(p,5)[:,None]-.15+.22*fbm(p*.7+9,3)[:,None]
    for k in range(7):nn=q.normal(size=3);nn/=np.linalg.norm(nn);h=v@nn;cut=.52+.22*q.random();v=v-np.outer(np.maximum(0,h-cut)*.88,nn)
    v=v*d*np.array(sq)*sc;an=q.random()*6.28;c0,s0=math.cos(an),math.sin(an);v=v@np.array([[c0,s0,0],[-s0,c0,0],[0,0,1]]);add('rock',v,f,M['stone'],loc=(x,y,float(gz(x,y))+.10*sc))
for q in((1,-.95,.55,.40,(1.25,.8,.8)),(2,-1.55,.95,.52,(1.1,.8,1.05)),(3,-.42,.18,.19,(1.2,.9,.7)),(4,1.35,.75,.46,(1.2,.8,.85)),(5,.98,.22,.20,(1.1,.9,.65)),(6,-1.32,.10,.16),(7,1.95,.30,.26,(1.2,.9,.8)),(8,.30,1.15,.38,(1.2,.8,.7)),(9,-2.3,.35,.30),(10,1.62,-.10,.10),(11,-.70,-.12,.075),(12,.62,-.02,.085)):rock(*q)
PB=[]
for i in range(5):
    v,f=rbox((1,.8,.6),.28,.09);v=rough(v,f,.09,1.6,seed=i);me=bpy.data.meshes.new('pb');me.from_pydata(v.tolist(),[],f.tolist());me.materials.append(M['stone']);me.polygons.foreach_set('use_smooth',np.ones(len(f),bool));PB.append(me)
for i in range(420):
    x=(r.random()-.5)*5.4;y=-.9+2.6*r.random();k=np.exp(-abs(x+.95)*1.2)+np.exp(-abs(x-1.4)*1.2)
    if r.random()<k*1.1:inst(PB[i%5],(x,y,float(gz(x,y))+.004),basis(r.normal(size=3)*[1,1,.2]),.018+.045*r.random()**2)
# ── Driftwood ──
def m_wood(n,b):v=n.co((1,1,.16),rand=False);n.l(n.ramp(n.noise(v,22,9,.7),[(.3,(.030,.017,.010)),(.55,(.105,.060,.034)),(.78,(.21,.135,.080))]),b.inputs['Base Color']);b.inputs['Roughness'].default_value=.85;n.bump(b,n.noise(v,34,8,.72),.018)
M['wood']=mat('wood',m_wood);WOOD=[]
def branch(p,d,L,R,lv,q):
    P=[np.array(p,float)];dd=np.array(d,float);dd/=np.linalg.norm(dd);n=14
    for i in range(n):dd=dd+q.normal(size=3)*.17+np.array([0,0,-.012 if lv==0 else .02]);dd[1]+=.35*max(0,.75-P[-1][1])-.25*max(0,P[-1][1]-1.5);dd/=np.linalg.norm(dd);P.append(P[-1]+dd*L/n)
    P=bez(P,60) if False else np.array(P);rr=R*(np.linspace(1,.16,n+1)*(1+.16*q.normal(size=n+1)));v,f=tube([tuple(x) for x in P],list(rr),22 if lv<2 else 12);c0=P[np.clip((np.arange(len(v))/len(v)*(n+1)).astype(int),0,n)]
    v=rough(v,f,R*.28,2.2/R*.12,seed=q.random()*50);add('wood',v,f,M['wood']);WOOD.extend([(x,R) for x in P])
    if lv<3:
        for k in range((4,3,2)[lv]):
            j=q.integers(4,n);o=np.cross(dd,q.normal(size=3));o/=np.linalg.norm(o);o[2]=abs(o[2])*.8;o[1]*=.35;o[0]+=.25;b0=P[j];nd=(P[j]-P[j-1]);nd/=np.linalg.norm(nd);branch(b0,nd*.7+o*.8,L*(.50+.25*q.random()),rr[j]*.62,lv+1,q)
q0=np.random.default_rng(4);branch((-1.35,.85,.10),(.95,.0,.42),2.1,.115,0,q0);branch((-1.15,1.0,.12),(.15,.05,1.),1.15,.095,1,q0);branch((1.65,1.05,.10),(-.75,.05,.75),1.15,.080,1,q0);branch((-1.0,.75,.05),(-.8,-.15,.35),.9,.075,1,q0)
# ── Plants ──
leafy('val',[(0,(.035,.115,.018)),(.6,(.075,.20,.030)),(1,(.16,.28,.050))],.45,.35)
leafy('hair',[(0,(.045,.15,.020)),(.6,(.085,.24,.030)),(1,(.15,.32,.050))],.40,.4)
leafy('fern',[(0,(.018,.065,.014)),(.6,(.032,.105,.020)),(1,(.065,.155,.030))],.30,.35)
leafy('red',[(0,(.24,.028,.030)),(.5,(.42,.055,.050)),(1,(.55,.16,.080))],.45,.4)
leafy('stemg',[(0,(.070,.20,.025)),(.6,(.13,.32,.038)),(1,(.26,.42,.060))],.45,.4)
leafy('moss',[(0,(.022,.070,.012)),(.6,(.045,.120,.018)),(1,(.085,.175,.030))],.35,.6)
leafy('anu',[(0,(.012,.055,.014)),(1,(.026,.095,.022))],.15,.22)
def ribbons(s,n,H,W,m,lean=.35,top=1.62):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):
        b0=np.array([q.normal()*.045,q.normal()*.045,-.01]);h=H*(.55+.6*q.random());az=q.random()*6.28;dr=np.array([math.cos(az),math.sin(az)*.6,0]);w=W*(.7+.5*q.random());tw=q.random()*3;k0=len(V);seg=26;p=b0.copy();ph=q.random()*6.28
        for j in range(seg+1):
            t=j/seg;bend=lean*t*t;up=np.array([0,0,1.])*(1-.75*max(0,t-.72)/.28)+dr*bend*1.8+np.array([math.sin(t*5+ph),math.cos(t*4+ph),0])*.16*t;up/=np.linalg.norm(up)
            if j:p=p+up*h/seg
            sd=np.cross(up,[math.cos(tw+t*2.2),math.sin(tw+t*2.2),0]);sd/=np.linalg.norm(sd)+1e-6;ww=w*(1-t**5)*(.7+.3*min(1,t*5));V+=[p-sd*ww,p+up*0+np.cross(sd,up)*ww*.25,p+sd*ww];T+=[t]*3
        for j in range(seg):
            for u in(0,1):k=k0+3*j+u;F.append((k,k+1,k+4,k+3));mi.append(0)
    return mesh('rib',V,F,T,[m],mi)
def tuft(s,n,H,W,m,sp=.02):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):blade(V,F,T,mi,q,np.array([q.normal()*sp,q.normal()*sp,-.004]),H*(.5+.7*q.random()),W,.2+.6*q.random(),q.random()*6.28,0,4)
    return mesh('tuft',V,F,T,[m],mi)
def leafm(V,F,T,mi,p,d,up,L,W,m,fold=.25,droop=.3,t0=.6,wav=0.):
    d=d/np.linalg.norm(d);sd=np.cross(d,up);sd/=np.linalg.norm(sd)+1e-6;nn=np.cross(sd,d);k0=len(V);n=7
    for j in range(n+1):
        t=j/n;w=W*math.sin(math.pi*min(1,t*.96+.03))**.75*(1-.25*t);c0=p+d*L*t-np.array([0,0,1])*droop*L*t*t+nn*.10*L*math.sin(t*3);z=wav*math.sin(t*16);V+=[c0-sd*w+nn*w*(fold+z),c0,c0+sd*w+nn*w*(fold-z)];T+=[t0+(1-t0)*t]*3
    for j in range(n):
        for u in(0,1):k=k0+3*j+u;F.append((k,k+1,k+4,k+3));mi.append(m)
def stems(s,n,H,L,W,m,per=3,gap=.021):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):
        p=np.array([q.normal()*.05,q.normal()*.05,0]);h=H*(.65+.45*q.random());k=int(h/gap);ph=q.random()*6.28;dd=np.array([q.normal()*.12,q.normal()*.12,1.])
        for j in range(k):
            t=j/k;pp=p+dd*h*t+np.array([math.sin(t*4+ph),math.cos(t*3+ph),0])*.02*t
            for u in range(per):
                an=ph+j*1.1+u*6.283/per;e=np.array([math.cos(an),math.sin(an),.45+.7*t**3]);leafm(V,F,T,mi,pp,e,np.array([0,0,1.]),L*(1-.55*t**4)*(.8+.4*q.random()),W*(1-.5*t**4),0,.2,.35,.3+.7*t)
    return mesh('stem',V,F,T,[m],mi)
def fern(s,n,H):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):an=q.random()*6.28;el=.5+1.2*q.random();leafm(V,F,T,mi,np.array([q.normal()*.03,q.normal()*.03,0]),np.array([math.cos(an),math.sin(an)*.8,el]),np.array([0,0,1.]),H*(.6+.6*q.random()),H*.075,0,.12,.45,.15,.12)
    return mesh('fern',V,F,T,['fern'],mi)
def anubias(s,n,H):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):an=q.random()*6.28;d=np.array([math.cos(an),math.sin(an)*.8,.5+.5*q.random()]);p=d/np.linalg.norm(d)*H*(.5+.6*q.random());leafm(V,F,T,mi,p,np.array([d[0],d[1],.15]),np.array([0,0,1.]),H*.95,H*.27,0,.12,.35,.6)
    return mesh('anu',V,F,T,['anu'],mi)
def mossball(s,n):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):
        d=q.normal(size=3);d[2]=abs(d[2])*.8-.15;d/=np.linalg.norm(d);p=d*.035*q.random()
        for j in range(7):
            t=j/7;c0=p+d*.055*t-np.array([0,0,.018*t*t]);an=q.random()*6.28;e=np.cross(d,[math.cos(an),math.sin(an),.3]);leafm(V,F,T,mi,c0,e+d*.8,np.array([0,0,1.]),.010,.0026,0,.1,.2,.4)
    return mesh('moss',V,F,T,['moss'],mi)
VAL=[ribbons(i,13,1.55,.0125,'val') for i in range(6)];HAIR=[tuft(20+i,46,.075,.0011,'hair',.028) for i in range(6)];TALLH=[tuft(40+i,60,.24,.0013,'hair',.03) for i in range(3)]
RED=[stems(60+i,7,.78,.058,.0125,'red',4) for i in range(3)];GRN=[stems(70+i,7,.70,.050,.0135,'stemg',4) for i in range(3)];FE=[fern(80+i,17,.36) for i in range(4)];AN=[anubias(90+i,12,.13) for i in range(3)];MO=[mossball(100+i,48) for i in range(4)]
def pl(me,x,y,s,dz=0.):o=inst(me[r.integers(len(me))],(x,y,float(gz(x,y))+dz),None,s);a=r.random()*6.28;o.rotation_euler=(r.normal()*.05,r.normal()*.05,a);return o
for i in range(95):x=(r.random()-.5)*6.;y=1.75+1.3*r.random();(pl(VAL,x,y,.80+.35*r.random()) if abs(x-.35)>.55 or r.random()<.25 else None)
for i in range(26):pl(VAL,-1.95-.8*r.random(),1.0+.8*r.random(),.75+.3*r.random());pl(VAL,2.1+.7*r.random(),1.0+.8*r.random(),.75+.3*r.random())
for i in range(16):pl(RED,1.10+.16*r.normal()*2,1.45+.18*r.normal(),.85+.3*r.random())
for i in range(9):pl(RED,-2.15+.2*r.normal(),.95+.15*r.normal(),.6+.25*r.random())
for i in range(18):pl(GRN,-.15+.22*r.normal(),1.75+.15*r.normal(),.75+.3*r.random());pl(GRN,1.95+.2*r.normal(),.90+.16*r.normal(),.55+.3*r.random())
# A green lawn in front, thinning out into the sand.
for i in range(5200):
    x=(r.random()-.5)*5.6;y=-1.05+2.6*r.random();e=fbm(np.array([[x*1.1+3,y*1.1,0]]),3)[0];edge=.42-.95*np.exp(-((x-.35)/.75)**2)*1.0+e*.9+.55*ss(-1.0,.6,y)-.25*np.exp(-((x-.35-.25*y)/.35)**2)
    if r.random()<ss(.12,.50,edge):pl(HAIR,x,y,.85+.5*r.random())
for i in range(50):pl(TALLH,(-1.7 if r.random()<.5 else 1.75)+.35*r.normal(),.35+.25*r.normal(),.8+.4*r.random())
wd=[w for w in WOOD if w[0][2]>.15]
for i in range(26):
    p,R=wd[r.integers(len(wd))];o=inst(FE[r.integers(4)] if i%3 else AN[r.integers(3)],tuple(p+[0,-R*.6,R*.5]),None,(.65+.45*r.random())*(.62 if p[2]>.75 else 1.));o.rotation_euler=(-.25+r.normal()*.2,r.normal()*.25,r.random()*6.28)
for i in range(330):
    p,R=wd[r.integers(len(wd))];q=p+r.normal(size=3)*R*.35+[0,0,R*.55];o=inst(MO[r.integers(4)],tuple(q),None,.6+.6*r.random());o.rotation_euler=(r.normal()*.4,r.normal()*.4,r.random()*6.28)
for x,y in((-.62,.28),(-1.2,.22),(.88,.10),(1.18,.42),(-.28,.42),(1.75,.12)):pl(AN,x,y,1.05+.4*r.random(),.03)
for i in range(14):pl(FE,(-1.0 if r.random()<.55 else 1.45)+.45*r.normal(),.75+.2*r.normal(),.7+.3*r.random(),.08)
# ── Light ──
light('T','AREA',(0,.6,3.1),330,(1,1,1),(0,0,0),shape='RECTANGLE',size=5.6,size_y=1.0);light('T','AREA',(.2,-.9,3.0),70,(1,1,1),(16,0,0),shape='RECTANGLE',size=4.4,size_y=.6);WORLD['T']=((.30,.62,.66),.10);WORLD['F']=((1,1,1),1.)
S.render.film_transparent=True;c.max_bounces=5;c.diffuse_bounces=2;c.transmission_bounces=3
def special(kind,name):
    m=mat(kind,lambda n,b:None);t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission')
    if kind=='W':at=t.nodes.new('ShaderNodeAttribute');at.attribute_name='tip';t.links.new(at.outputs['Fac'],e.inputs['Strength'])
    else:g=t.nodes.new('ShaderNodeNewGeometry');s=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(g.outputs['Normal'],s.inputs[0]);t.links.new(s.outputs[2],e.inputs['Strength'])
    t.links.new(e.outputs[0],o.inputs[0]);S.view_layers[0].material_override=m;c.use_denoising=False;lc.render('OFF',name,8);S.view_layers[0].material_override=None;c.use_denoising=True
if __name__=='__main__':
    k=sys.argv[1];print('built',len(bpy.data.objects),flush=True)
    if k=='prev':W,H,spp=map(int,sys.argv[2:5]);ps=sys.argv[5];w,mid=2.62,.60
    else:W,H=(2560,1440) if k=='wide' else (1200,2192);spp=22;ps='TFWUZ';w,mid=(2.62,.60) if k=='wide' else (1.34,.68)
    camera(W,H,w,mid);cam.clip_start=.02
    for p in ps:
        if p in 'WU':special(p,f'aqua_{k}_{p}')
        else:lc.render(p,f'aqua_{k}_{p}',spp if k=='prev' else 16 if p=='T' else 10)
