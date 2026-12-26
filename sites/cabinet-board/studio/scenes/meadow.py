# A meadow by a wood at the end of a summer day. python meadow.py prev W H spp PASSES | wide | tall
# D: the sun has just set, N: moonlight, A: light from everywhere (what a firefly can light up), T: how freely each blade sways, Z: distance
import sys
from rig import *
import land_common as lc
r=np.random.default_rng(21);CAMP.update(y=-6.,z=1.05)
def gz(x,y):
    x=np.asarray(x,float);y=np.asarray(y,float);p=np.stack([x/9,y/9,0*x],-1).reshape(-1,3);return fbm(p,4).reshape(x.shape)*.45+.012*np.clip(y-4,0,99)+.05*np.clip(np.abs(x)-5-.2*y,0,20)
a=np.linspace(-1.1,1.1,500);d=np.geomspace(1.2,120,420);AA,DD=np.meshgrid(a,d);X=AA*DD;Y=DD-6.;Z=gz(X,Y);idx=np.arange(500*420).reshape(420,500);F=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
def m_soil(n,b):v=n.co(rand=False);n.l(n.ramp(n.noise(v,2.5,8,.7),[(.3,(.018,.024,.008)),(.7,(.050,.060,.020))]),b.inputs['Base Color']);b.inputs['Roughness'].default_value=.95;n.bump(b,n.noise(v,12,6,.7),.05)
M['soil']=mat('soil',m_soil);add('ground',np.stack([X,Y,Z],-1).reshape(-1,3),F,M['soil'])
# ── Grass ──
def leafy(name,stops,tr=.35,ro=.5):
    def f(n,b):
        o=n.n('ShaderNodeObjectInfo');g=n.n('ShaderNodeNewGeometry');k=n.math('ADD',n.math('MULTIPLY',o.outputs['Random'],.5),n.math('MULTIPLY',g.outputs['Random Per Island'],.5));cc=n.ramp(k,stops);t=n.attr('tip').outputs['Fac'];cc=n.mul(cc,n.ramp(t,[(0,(.35,.38,.35)),(1,(1.25,1.2,1.05))]))
        n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=ro;b.inputs['Specular IOR Level'].default_value=.35
        tl=n.n('ShaderNodeBsdfTranslucent');n.l(n.mul(cc,(1.5,1.6,.8)),tl.inputs[0]);mx=n.n('ShaderNodeMixShader');mx.inputs[0].default_value=tr;out=[x for x in n.t.nodes if x.type=='OUTPUT_MATERIAL'][0];n.l(b.outputs[0],mx.inputs[1]);n.l(tl.outputs[0],mx.inputs[2]);n.l(mx.outputs[0],out.inputs[0])
    M[name]=mat(name,f)
leafy('grass',[(0,(.030,.062,.012)),(.5,(.060,.110,.022)),(.85,(.105,.140,.034)),(1,(.24,.20,.085))])
leafy('leaf',[(0,(.020,.048,.010)),(.6,(.040,.085,.016)),(1,(.085,.115,.024))],.30)
leafy('stem',[(0,(.045,.080,.020)),(1,(.10,.13,.04))],.2)
def flat(name,cc,tr=.35):
    def f(n,b):
        b.inputs['Base Color'].default_value=(*cc,1);b.inputs['Roughness'].default_value=.6;tl=n.n('ShaderNodeBsdfTranslucent');tl.inputs[0].default_value=(*cc,1);mx=n.n('ShaderNodeMixShader');mx.inputs[0].default_value=tr;out=[x for x in n.t.nodes if x.type=='OUTPUT_MATERIAL'][0];n.l(b.outputs[0],mx.inputs[1]);n.l(tl.outputs[0],mx.inputs[2]);n.l(mx.outputs[0],out.inputs[0])
    M[name]=mat(name,f)
flat('white',(.72,.72,.68));flat('yolk',(.80,.42,.03),.1);flat('blue',(.10,.14,.62));flat('pink',(.55,.13,.34));flat('straw',(.42,.33,.16));flat('fluff',(.62,.60,.55))
def mesh(name,V,F,T,mats,mi):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,v)) for v in V],[],[tuple(map(int,f)) for f in F]);at=me.attributes.new('tip','FLOAT','POINT');at.data.foreach_set('value',np.array(T,np.float32))
    for m in mats:me.materials.append(M[m])
    me.polygons.foreach_set('material_index',np.array(mi,np.int32));me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));return me
def blade(V,F,T,mi,q,base,h,w,lean,az,m=0,seg=6,top=None):
    s=len(V);dr=np.array([math.cos(az),math.sin(az),0]);sd=np.array([-dr[1],dr[0],0]);tw=q.normal()*.5
    for i in range(seg+1):
        t=i/seg;c0=base+dr*lean*h*t**2.1+np.array([0,0,h*(t-.30*lean*t**2.4)]);ww=w*(1-t**2.2)*(.55+.9*min(1,t*3)*(1-t*.3))+.0004;e=sd*math.cos(tw*t)+np.array([0,0,1])*math.sin(tw*t)*.3;V+=[c0-e*ww,c0+e*ww];T+=[t,t]
    for i in range(seg):k=s+2*i;F.append((k,k+1,k+3,k+2));mi.append(m)
    return c0
def clump(s,n,hh,ww):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(n):blade(V,F,T,mi,q,np.array([q.normal()*.07,q.normal()*.07,-.02]),hh*(.45+.75*q.random()),ww*(.7+.6*q.random()),.15+.75*q.random()**1.4,q.random()*6.283)
    return mesh('clump',V,F,T,['grass'],mi)
CL=[clump(i,44,.42,.0034) for i in range(6)]+[clump(10+i,30,.62,.0040) for i in range(4)]
def seedhead(s):# tall grass gone to seed
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(5):
        az=q.random()*6.28;h=.75+.45*q.random();le=.10+.25*q.random();b0=np.array([q.normal()*.05,q.normal()*.05,0]);tip=blade(V,F,T,mi,q,b0,h,.0011,le,az,0)
        dr=np.array([math.cos(az)*le,math.sin(az)*le,.9]);dr/=np.linalg.norm(dr)
        for j in range(46):
            u=j/46;p=tip-dr*(.16*(1-u));an=q.random()*6.28;L=.016*(1-.6*u);o=np.array([math.cos(an),math.sin(an),.9])*L;w=np.array([-math.sin(an),math.cos(an),0])*.0017;k=len(V);V+=[p-w,p+w,p+o+w*.4,p+o-w*.4];T+=[1]*4;F.append((k,k+1,k+2,k+3));mi.append(1)
    return mesh('seed',V,F,T,['stem','straw'],mi)
SH=[seedhead(i) for i in range(5)]
def daisy(s):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(3):
        h=.34+.24*q.random();az=q.random()*6.28;tip=blade(V,F,T,mi,q,np.array([q.normal()*.06,q.normal()*.06,0]),h,.0014,.15*q.random(),az,0);ax=np.array([q.normal()*.35,-.35+q.normal()*.3,1.]);ax/=np.linalg.norm(ax);e=np.cross(ax,[1,0,0]);e/=np.linalg.norm(e);g=np.cross(ax,e);R=.021+.006*q.random()
        for j in range(16):
            an=j/16*6.283+q.normal()*.06;o=e*math.cos(an)+g*math.sin(an);w=np.cross(ax,o)*.0040;k=len(V);dz=ax*(-.004+.004*q.normal());V+=[tip+o*.005-w*.6,tip+o*.005+w*.6,tip+o*R*.7+w+dz*.3,tip+o*R*.7-w+dz*.3,tip+o*R+dz+w*.4,tip+o*R+dz-w*.4];T+=[1]*6;F+=[(k,k+1,k+2,k+3),(k+3,k+2,k+4,k+5)];mi+=[1,1]
        k=len(V);V.append(tip+ax*.005);T.append(1)
        for j in range(10):an=j/10*6.283;V.append(tip+(e*math.cos(an)+g*math.sin(an))*.0072+ax*.001);T.append(1)
        for j in range(10):F.append((k,k+1+j,k+1+(j+1)%10));mi.append(2)
    return mesh('daisy',V,F,T,['stem','white','yolk'],mi)
def bell(s,col):
    q=np.random.default_rng(s);V=[];F=[];T=[];mi=[]
    for i in range(3):
        h=.40+.28*q.random();tip=blade(V,F,T,mi,q,np.array([q.normal()*.05,q.normal()*.05,0]),h,.0016,.12,q.random()*6.28,0)
        for j in range(22):
            u=j/22;p=tip-np.array([0,0,.16*(1-u)]);an=j*2.4;o=np.array([math.cos(an),math.sin(an),.25]);w=np.array([-math.sin(an),math.cos(an),0])*.0055*(1-.5*u);L=.018*(1-.55*u);k=len(V);V+=[p-w*.4,p+w*.4,p+o*L+w,p+o*L-w];T+=[1]*4;F.append((k,k+1,k+2,k+3));mi.append(1)
    return mesh('bell',V,F,T,['stem',col],mi)
FL=[daisy(1),daisy(2),bell(3,'blue'),bell(4,'pink'),daisy(5)]
def scatter(n,y0,y1,pw,meshes,sc,dens=None):
    y=y0+(y1-y0)*r.random(n)**pw;x=(r.random(n)-.5)*2*(y+6)*.86;z=gz(x,y);k=np.ones(n,bool)
    if dens is not None:k=r.random(n)<dens(x,y)
    for i in np.where(k)[0]:o=bpy.data.objects.new('g',meshes[r.integers(len(meshes))]);S.collection.objects.link(o);o.location=(x[i],y[i],z[i]);s=sc*(.7+.6*r.random());o.scale=(s,s,s);o.rotation_euler=(r.normal()*.08,r.normal()*.08,r.random()*6.28)
nz=lambda f,s:(lambda x,y:ss(-.15,.25,fbm(np.stack([x*f+s,y*f,0*x],-1),3)))
q0=.6 if sys.argv[1]=='prev' else 1.
scatter(int(9000*q0),-4.5,3.,1.0,CL,1.);scatter(int(15000*q0),2.,14.,1.1,CL,1.15);scatter(int(16000*q0),12.,60.,1.3,CL[6:],1.7)
scatter(900,-4.3,8,1.,SH,.95,nz(.5,3));scatter(1500,6,34,1.2,SH,1.1,nz(.3,8));scatter(1100,-4.3,6,1.,FL,1.,nz(.7,20));scatter(2600,5,26,1.2,FL,1.2,nz(.4,30))
print('grass',len(bpy.data.objects),flush=True)
# ── The wood ──
def m_bark(n,b):v=n.co((1,1,.25));n.l(n.ramp(n.noise(v,9,8,.7),[(.35,(.020,.015,.011)),(.7,(.085,.068,.052))]),b.inputs['Base Color']);b.inputs['Roughness'].default_value=.95;n.bump(b,n.noise(v,14,6,.7),.04)
M['bark']=mat('bark',m_bark)
def treem(s,H,W,nl,leaf):
    q=np.random.default_rng(s);bv=[];bf=[];k=0;tips=[]
    def grow(p,d,L,R,lv):
        nonlocal k
        P=[p];dd=d
        for i in range(5):dd=dd+q.normal(size=3)*.13+np.array([0,0,.05 if lv else 0]);dd/=np.linalg.norm(dd);P.append(P[-1]+dd*L/5)
        v,f=tube([tuple(x) for x in P],list(np.linspace(R,R*.55,6)),max(5,10-2*lv));bv.append(v);bf.append(f+k);k+=len(v)
        if lv>=2:tips.extend(P[1:])
        if lv<4:
            for i in range(5 if lv==0 else 3+(q.random()<.5)):
                u=q.random()*.65+.35;j=int(u*5);b0=P[min(5,j)];an=q.random()*6.283;o=np.cross(dd,[math.cos(an),math.sin(an),.1]);o/=np.linalg.norm(o);nd=dd*.55+o*(.85 if lv else 1.)*W;nd/=np.linalg.norm(nd);grow(b0,nd,L*(.58+.2*q.random()),R*.52*(1-.35*u),lv+1)
    grow(np.zeros(3),np.array([0,0,1.]),H*.42,H*.022,0);tips=np.array(tips);n=nl;c0=tips[q.integers(len(tips),size=n)];p=c0+q.normal(size=(n,3))*H*.019;d=q.normal(size=(n,3));d[:,2]-=.4;d/=np.linalg.norm(d,axis=1)[:,None];e=np.cross(d,q.normal(size=(n,3)));e/=np.linalg.norm(e,axis=1)[:,None]
    V=np.stack([p,p+d*leaf*.5+e*leaf*.32,p+d*leaf,p+d*leaf*.5-e*leaf*.32],1).reshape(-1,3);lm=bpy.data.meshes.new('leaves');lm.vertices.add(n*4);lm.vertices.foreach_set('co',V.astype(np.float32).ravel());lm.loops.add(n*4);lm.loops.foreach_set('vertex_index',np.arange(n*4,dtype=np.int32));lm.polygons.add(n);lm.polygons.foreach_set('loop_start',np.arange(0,n*4,4,dtype=np.int32));lm.update(calc_edges=True);at=lm.attributes.new('tip','FLOAT','POINT');at.data.foreach_set('value',np.tile(np.array([.55,.6,.8,.6],np.float32),n));lm.materials.append(M['leaf'])
    wm=bpy.data.meshes.new('wood');wv=np.vstack(bv);wf=np.vstack(bf);wm.from_pydata(wv.tolist(),[],wf.tolist());wm.materials.append(M['bark']);wm.polygons.foreach_set('use_smooth',np.ones(len(wf),bool));return lm,wm
TR=[treem(1,11,.85,60000,.115),treem(2,13,.7,60000,.12),treem(3,9,1.,50000,.105),treem(7,12,.8,60000,.115)];BIG=treem(11,10.5,1.05,210000,.075)
def tr(m,x,y,s,a):
    for q in m:inst(q,(x,y,float(gz(x,y))-.05),np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]]),s)
tr(BIG,-6.4,5.5,1.,1.2)
for i in range(130):
    y=17+48*r.random();x=(r.random()-.5)*2*(y+6)*.9;gap=.23*(y+6)*(1-.55*ss(30,62,y))
    if abs(x-.10*(y+6))<gap:continue
    tr(TR[r.integers(4)],x,y,.75+.55*r.random(),r.random()*6.28)
for i in range(60):y=16+44*r.random();x=(r.random()-.5)*2*(y+6)*.9;tr(TR[2],x,y,.18+.16*r.random(),r.random()*6.28) if abs(x-.10*(y+6))>.17*(y+6) else None
# ── Light ──
WORLD['D']=((.50,.55,.80),.95);light('D','SUN',(0,0,9),7.,(1,.56,.25),(80.5,0,173.5),angle=.05)   # the last sun, from behind the wood
WORLD['N']=((.18,.30,.62),.32);light('N','SUN',(0,0,9),1.25,(.62,.78,1),(58,0,150),angle=.02)
WORLD['A']=((1,1,1),1.)
c.max_bounces=5;c.diffuse_bounces=2;c.transmission_bounces=4;S.render.film_transparent=True
def sway(name):
    m=mat('sway',lambda n,b:None);t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission');at=t.nodes.new('ShaderNodeAttribute');at.attribute_name='tip';t.links.new(at.outputs['Fac'],e.inputs['Strength']);t.links.new(e.outputs[0],o.inputs[0]);S.view_layers[0].material_override=m;c.use_denoising=False;lc.render('OFF',name,8);S.view_layers[0].material_override=None;c.use_denoising=True
if __name__=='__main__':
    k=sys.argv[1]
    if k=='prev':W,H,spp=map(int,sys.argv[2:5]);ps=sys.argv[5];w,mid=8.4,1.85
    else:W,H=(2560,1440) if k=='wide' else (1200,2192);spp=20;ps='DNATZ';w,mid=(8.4,1.85) if k=='wide' else (4.6,2.5)
    ps=sys.argv[2] if k!='prev' and len(sys.argv)>2 else ps;camera(W,H,w,mid);cam.clip_end=500;print('built',flush=True)
    for p in ps:
        if p=='T':sway(f'meadow_{k}_T')
        else:lc.render(p,f'meadow_{k}_{p}',spp if k=='prev' else 14 if p=='D' else 10)
