import sys
from fir import *
r=np.random.default_rng(21)
CAMP.update(y=-5.2,z=1.12)
TX,TY,TH,TR=0.,-.15,2.02,.66
WY=.75
# ── Room ──
M['wall']=mat('wall',m_plaster((.56,.55,.47)));M['dark']=mat('dark',simple((.01,.01,.012),.9));M['pwhite']=mat('pwhite',m_paint((.72,.69,.62)))
def m_cloth(col,sc=420):
    def f(n,b):
        v=n.co();cc=n.ramp(n.noise(v,9,6),[(.3,tuple(x*.82 for x in col)),(.7,col)]);n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.95;b.inputs['Sheen Weight'].default_value=.3
        w=n.n('ShaderNodeTexWave',wave_type='BANDS',bands_direction='X');w.inputs['Scale'].default_value=sc;n.l(v,w.inputs['Vector']);w2=n.n('ShaderNodeTexWave',wave_type='BANDS',bands_direction='Z');w2.inputs['Scale'].default_value=sc;n.l(v,w2.inputs['Vector']);n.bump(b,n.math('ADD',w.outputs[1],w2.outputs[1]),.0008)
    return f
M['linen']=mat('linen',m_cloth((.70,.64,.53)));M['red']=mat('red',m_cloth((.42,.025,.022)))
# The window: opening in the wall, frame, panes, sill, curtains.
GX,GZ,GW,GH=-1.62,1.53,1.06,1.18 # centre and size of the glass
def wall(x0,x1,z0,z1):plane('wall',x0,x1,z0,z1,WY,'wall')
wall(-4,GX-GW/2-.05,-.1,3.2);wall(GX+GW/2+.05,4,-.1,3.2);wall(GX-GW/2-.05,GX+GW/2+.05,-.1,GZ-GH/2-.05);wall(GX-GW/2-.05,GX+GW/2+.05,GZ+GH/2+.05,3.2)
for sx in(-1,1):box('reveal',(GX+sx*(GW/2+.055),WY+.10,GZ),(.03,.22,GH+.14),'pwhite',.003,.05)
box('reveal',(GX,WY+.10,GZ+GH/2+.055),(GW+.14,.22,.03),'pwhite',.003,.05)
FY=WY+.10
for sx in(-1,1):box('frame',(GX+sx*(GW/2+.012),FY,GZ),(.055,.05,GH+.08),'pwhite',.006,.05);box('casing',(GX+sx*(GW/2+.10),WY-.012,GZ),(.09,.035,GH+.28),'pwhite',.008,.05)
for sz in(-1,1):box('frame',(GX,FY+.001,GZ+sz*(GH/2+.012)),(GW+.076,.044,.0545),'pwhite',.006,.05)
box('casing',(GX,WY-.014,GZ+GH/2+.10),(GW+.34,.045,.10),'pwhite',.008,.05);box('sill',(GX,WY-.05,GZ-GH/2-.055),(GW+.36,.20,.04),'pwhite',.012,.04)
box('mull',(GX,FY,GZ),(.040,.045,GH),'pwhite',.006,.05)
for sz in(-1,1):box('mull',(GX,FY,GZ+sz*GH/6),(GW,.036,.026),'pwhite',.006,.05)
# Snow gathered on the outer ledges of the panes.
for i in(0,1):
    for z in(GZ-GH/2,GZ-GH/6,GZ+GH/6):
        cx=GX+(i-.5)*GW/2;xs=np.linspace(-GW/4+.02,GW/4-.02,40);h=.030+.022*np.abs(xs/(GW/4))**2+.010*perlin(np.stack([xs*18+i*5+z*9,xs*0,xs*0],-1));y0=FY+.03
        A=np.stack([np.stack([cx+xs,np.full(40,y0+d),z+.014+h*k],-1) for d,k in((0,0),(0,.7),(.012,1),(.04,1),(.055,.6),(.055,0))]);I=np.arange(240).reshape(6,40);add('ledge',A.reshape(-1,3),np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4),M['snow'])
for sx in(-1,1): # curtains
    n=150;u=np.linspace(0,1,n);zz=np.linspace(.06,GZ+GH/2+.21,60);U,Z=np.meshgrid(u,zz);tt=(Z-zz[0])/(zz[-1]-zz[0]);wd_=.30+.03*np.cos(tt*3);X=GX+sx*(GW/2+.05+wd_*U*(1)+.02);Y=WY-.105+.030*np.sin(U*6.283*5.5+.6*np.sin(tt*3+sx))*(1-.25*tt)+.008*np.sin(U*31+tt*4)
    I=np.arange(n*60).reshape(60,n);add('curtain',np.stack([X,Y,Z],-1).reshape(-1,3),np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4),M['linen'])
v,f=tube([(GX-GW/2-.48,WY-.10,GZ+GH/2+.225),(GX+GW/2+.48,WY-.10,GZ+GH/2+.225)],.012,16);add('rod',v,f,M['brass'])
for sx in(-1,1):v,f=lathe([(0,-.03),(.02,-.02),(.028,0),(.02,.02),(0,.03)],32);add('knob',v,f,M['brass'],loc=(GX+sx*(GW/2+.50),WY-.10,GZ+GH/2+.225))
# Panelling, skirting, floor, a cornice
def panels(x0,x1):
    W=x1-x0;n=max(1,round(W/.62));w=W/n;X=(x0+x1)/2
    box('back',(X,WY-.002,.42),(W,.012,.84),'paint2',.002,.3);box('rail',(X,WY-.016,.845),(W,.05,.045),'paint2',.014,.2);box('skirt',(X,WY-.014,.075),(W,.035,.15),'paint2',.012,.2)
    for i in range(n):
        cx=x0+w*(i+.5)
        for dx,dz,a,b in((0,.27,w-.12,.03),(0,-.27,w-.12,.03),(-(w-.15)/2,0,.03,.54),((w-.15)/2,0,.03,.54)):box('mould',(cx+dx,WY-.012,.47+dz),(a,.026,b),'paint2',.009,.05)
M['paint2']=mat('paint2',m_paint((.60,.57,.49)));panels(-4,GX-.66+.0) if False else panels(-4,4)
w=.128
for i in range(-34,35):
    y=-5.2-r.random()*1.2
    while y<WY:
        L=.9+r.random()*1.1;o=box('plank',(i*w,y+L/2,-.012),(w-.0022,L-.002,.024),'floor',.0022,.2);o.rotation_euler=((r.random()-.5)*.0012,(r.random()-.5)*.006,0);y+=L
plane('under',-5,5,-3,-2.9,0,'dark');box('ceil',(0,-1.5,3.0),(9,5,.05),'pwhite',.004,.5)
# Outside: snowfield, snowy firs, a far wood in the mist.
def m_sky(n,b):b.inputs['Base Color'].default_value=(0,0,0,1);b.inputs['Emission Color'].default_value=(.80,.88,1,1);v=n.n('ShaderNodeValue');n.l(v.outputs[0],b.inputs['Emission Strength']);GLOW.setdefault('D',[]).append((v,.95))
M['sky']=mat('sky',m_sky);plane('sky',-30,20,-4,24,40,'sky')
gx=np.linspace(-26,10,140);gy=np.linspace(1.2,39,110);A,B=np.meshgrid(gx,gy);C=-.55+.35*fbm(np.stack([A*.16,B*.16,A*0],-1).reshape(-1,3),4).reshape(A.shape)+.028*(B-1.2);I=np.arange(A.size).reshape(A.shape);add('field',np.stack([A,B,C],-1).reshape(-1,3),np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4),M['snow'])
def m_firsnow(n,b):
    ge=n.n('ShaderNodeNewGeometry');x=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Normal'],x.inputs[0]);v=n.co(rand=False);k=n.math('ADD',n.math('MULTIPLY',n.noise(v,6,4),.9),n.math('MULTIPLY',x.outputs[2],.55));n.l(n.ramp(k,[(.50,(.030,.050,.040)),(.64,(.80,.84,.90))]),b.inputs['Base Color']);py=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Position'],py.inputs[0]);fg=n.math('MULTIPLY',n.math('SUBTRACT',py.outputs[1],5.),.022,True);vv=n.n('ShaderNodeValue');GLOW.setdefault('D',[]).append((vv,.80));b.inputs['Emission Color'].default_value=(.78,.86,1,1);n.l(n.math('MULTIPLY',fg,vv.outputs[0]),b.inputs['Emission Strength']);b.inputs['Roughness'].default_value=.9
M['firsnow']=mat('firsnow',m_firsnow)
def farfir(x,y,h,s):
    rr=np.random.default_rng(s);V=[];F=[];k=0;m=26
    for l in range(m):
        t=l/m;z=h*(.05+.93*t);R=h*.19*(1-t)**.85+.012*h;n=11 if t<.7 else 7;a0=rr.random()*6.28
        for q in range(n): # a bough: a drooping leaf-shaped plate with a ragged edge
            a=a0+6.283*(q+.7*rr.random())/n;L=R*(.7+.5*rr.random());w=L*.30+.012*h;d=np.array([math.cos(a),math.sin(a),0]);e=np.array([-d[1],d[0],0]);dr=h*(.018+.022*rr.random());P0=np.array([0,0,z+.02*h])
            for i,(u,ww) in enumerate(((0,.25),(.35,1.),(.7,.75),(1.,.1))):
                c0=P0+d*L*u-np.array([0,0,dr*u*u*2.2]);V+=[c0-e*w*ww*(.8+.4*rr.random())-[0,0,.012*h*rr.random()],c0+[0,0,.012*h],c0+e*w*ww*(.8+.4*rr.random())-[0,0,.012*h*rr.random()]]
            for i in range(3):o=k+3*i;F+=[[o,o+3,o+4,o+1],[o+1,o+4,o+5,o+2]]
            k+=12
    add('far',np.array(V)+[x,y,-.45+.028*y],np.array(F),M['firsnow'],True)
for i in range(120):
    y=13+25*r.random()**.7;farfir(GX*(1+y/5.2)+(r.random()-.5)*(1.4+y*.42)*1.15,y,2.4+2.6*r.random()+y*.035,i)
farfir(GX*2.6-1.0,8.5,3.2,77);farfir(GX*2.5+1.25,7.5,2.5,78);farfir(GX*2.9-1.9,10.5,3.9,79)
# ── The tree ──
print('tree',flush=True)
tips,cnt=tree(TX,TY,.13,TH,TR,3,levels=36,dens=1.18);print('twigs',cnt,flush=True)
v,f=lathe([(0,0),(.20,0),(.215,.02),(.20,.19),(.215,.21),(.20,.225),(.17,.215),(.16,.03),(0,.03)],64);add('pot',v,f,M['case'],loc=(TX,TY,0))
def surf(h):return TR*(1-h)**.86+.035 # radius of the tree at a share of its height
def ball(kind,p,s):
    v,f=lathe([(s*math.sin(a),-s*math.cos(a)) for a in np.linspace(.001,math.pi-.001,28)],40);add('ball',v,f,M[kind],loc=p);v,f=lathe([(0,.0),(s*.22,0),(s*.24,s*.20),(s*.16,s*.26),(0,s*.27)],20);add('cap',v,f,M['brass'],loc=(p[0],p[1],p[2]+s*.93))
def glass(col,ro,me=1.):
    def f(n,b):b.inputs['Base Color'].default_value=(*col,1);b.inputs['Metallic'].default_value=me;b.inputs['Roughness'].default_value=ro;b.inputs['Coat Weight'].default_value=.6;b.inputs['Coat Roughness'].default_value=.03
    return f
for k,cc,ro in(('bred',(.55,.018,.016),.08),('bgold',(.83,.50,.14),.10),('bsilver',(.78,.78,.80),.06),('bmatte',(.50,.022,.020),.42),('bgoldm',(.74,.45,.15),.45),('bgreen',(.02,.16,.08),.10)):M[k]=mat(k,glass(cc,ro))
def m_glit(n,b):
    v=n.co();cc=n.noise(v,900,1,.5);b.inputs['Base Color'].default_value=(.85,.62,.25,1);b.inputs['Metallic'].default_value=1;b.inputs['Roughness'].default_value=.28;n.bump(b,cc,.004)
M['bglit']=mat('bglit',m_glit)
bs=[]
for i in range(900):
    h=.03+.86*r.random()**1.15;a=-math.pi/2+(r.random()-.5)*3.5;R=surf(h)*(.90+.10*r.random());p=np.array([TX+math.cos(a)*R,TY+math.sin(a)*R,.13+TH*(.10+.88*h**.92)-.085-.12*R]);s=.022+.018*r.random()*(1-.35*h)
    if all(np.linalg.norm(p-q)>.135 for q,_ in bs):bs.append((p,s))
    if len(bs)>72:break
for i,(p,s) in enumerate(bs):ball(['bred','bgold','bmatte','bsilver','bgoldm','bglit','bred','bgreen'][i%8],p,s)
# The string of lights winds round the tree; the bulbs fall into three groups that breathe apart.
WARM=(1,.62,.28);m_glow('lA',WARM,75,'A');m_glow('lB',WARM,75,'B');M['wire']=mat('wire',simple((.012,.035,.018),.6))
COL=[('cR',(1,.05,.03)),('cG',(.06,1,.16)),('cB',(.06,.20,1)),('cP',(1,.10,.45)),('cY',(1,.42,.05))]
for k,cc in COL:m_glow(k,cc,95,'K')
BULB=[];turns=13;N_=430;pts=[]
for i in range(N_):
    t=(i+.5)/N_;h=1-(1-t)**.62*1.0;h=.02+.93*(1-(1-t)**.60);a=turns*6.283*t;R=surf(h)*(.93+.07*r.random())+.004;pts.append(np.array([TX+math.cos(a)*R,TY+math.sin(a)*R,.13+TH*(.10+.88*h**.92)-.03-.14*R+.012*r.normal()]))
pts=np.array(pts);v,f=tube(pts,.0013,5);add('wire',v,f,M['wire'])
bulbm={}
def bulb(k,p,d,s=1.):
    if k not in bulbm:
        v,f=lathe([(0,0),(.0030,.0008),(.0042,.004),(.0040,.008),(.0022,.0125),(0,.014)],12);o=add('b',v,f,M[k]);bulbm[k]=o.data;bpy.data.objects.remove(o)
    B_=basis(d);inst(bulbm[k],p,np.stack([B_[:,1],B_[:,2],B_[:,0]],1),s)
for i,p in enumerate(pts):
    d=np.array([p[0]-TX,p[1]-TY,.25]);k=['lA','lB',COL[(i//3)%5][0]][i%3];bulb(k,p,d);BULB.append((p,{'lA':0,'lB':1}.get(k,2),WARM if i%3<2 else COL[(i//3)%5][1]))
# The star
m_glow('star',(1,.66,.24),9,'S');o_=[];sR=.115
for q in range(10):
    a=math.pi/2+q*math.pi/5;R=sR if q%2==0 else sR*.42;o_.append((math.cos(a)*R,0,math.sin(a)*R))
sv=np.array(o_+[(0,-.030,0),(0,.030,0)]);sf=[[q,(q+1)%10,10] for q in range(10)]+[[(q+1)%10,q,11] for q in range(10)];me=bpy.data.meshes.new('star');me.from_pydata(sv.tolist(),[],sf);me.materials.append(M['star']);STAR=(TX,TY-.02,.13+TH+.075);inst(me,STAR)
v,f=tube([(TX,TY,.13+TH-.10),(TX,TY,.13+TH+.03)],.006);add('pin',v,f,M['brass'])
light('S','POINT',(TX,TY-.16,STAR[2]),1.6,(1,.62,.24),shadow_soft_size=.05)
# ── Gifts ──
def paper(c1,c2,kind):
    def f(n,b):
        v=n.co(rand=False)
        if kind=='plain':cc=n.ramp(n.noise(v,30,3),[(.3,c1),(.7,tuple(x*1.08 for x in c1))])
        elif kind=='stripe':
            w=n.n('ShaderNodeTexWave',wave_type='BANDS',bands_direction='DIAGONAL');w.inputs['Scale'].default_value=9;n.l(v,w.inputs['Vector']);cc=n.ramp(w.outputs[1],[(.48,c1),(.52,c2)])
        else:
            w=n.n('ShaderNodeTexVoronoi');w.inputs['Scale'].default_value=26;w.inputs['Randomness'].default_value=.25 if kind=='dot' else 1;n.l(v,w.inputs['Vector']);cc=n.ramp(w.outputs[0],[(.20,c2),(.24,c1)])
        n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.38;n.bump(b,n.noise(v,7,3),.004)
    return f
PAP=[((.42,.022,.020),(.75,.70,.60),'dot'),((.50,.36,.22),(0,0,0),'plain'),((.035,.12,.075),(.70,.50,.18),'star'),((.74,.70,.62),(.42,.022,.02),'stripe'),((.03,.055,.13),(.72,.70,.66),'star'),((.42,.022,.020),(0,0,0),'plain'),((.70,.66,.58),(.04,.13,.08),'dot')]
for i,q in enumerate(PAP):M[f'g{i}']=mat(f'g{i}',paper(*q))
def sat(col):
    def f(n,b):b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=.28;b.inputs['Sheen Weight'].default_value=.4;b.inputs['Metallic'].default_value=.25
    return f
for k,cc in(('sgold',(.72,.45,.14)),('sred',(.48,.02,.02)),('swhite',(.78,.75,.69)),('sgreen',(.03,.16,.08))):M[k]=mat(k,sat(cc))
def strip(P,W,m,wid,rot,loc):
    P=np.array(P,float);V=np.concatenate([P-np.array(W)*wid/2,P+np.array(W)*wid/2]);n=len(P);I=np.arange(n-1);o=add('rib',V,np.stack([I,I+1,I+1+n,I+n],-1),M[m],loc=loc);o.rotation_euler=(0,0,rot);return o
def gift(x,y,z,w,d,h,pm,rm,rot):
    o=box('gift',(x,y,z+h/2),(w,d,h),pm,.004,.02);o.rotation_euler=(0,0,rot);wid=min(.034,.16*min(w,d)+.008);e=.0012;loc=(x,y,z)
    a=w/2+e;b=d/2+e
    strip([(-a,0,0),(-a,0,h+e),(a,0,h+e),(a,0,0)],(0,1,0),rm,wid,rot,loc);strip([(0,-b,0),(0,-b,h+e),(0,b,h+e),(0,b,0)],(1,0,0),rm,wid,rot,loc)
    s=.030+.13*min(w,d);n=8
    for i in range(n): # the bow
        a=i*6.283/n+.3;c_,s_=math.cos(a),math.sin(a);t=np.linspace(0,1,22);R=s*(.95 if i%2 else 1.2)*np.sin(np.pi*t)**.9*(1.0);zz=h+.004+s*(.10+(.85 if i%2 else .50)*np.sin(np.pi*np.clip(t*1.15-.05,0,1))*(t**.7))
        P=np.stack([c_*R,s_*R,zz],-1);strip(P,(-s_*1.0,c_*1.0,0),rm,wid*.95,rot,loc)
    for sg in(-1,1):
        t=np.linspace(0,1,16);P=np.stack([sg*s*1.7*t,-s*1.1*t,h+.006+.02*np.sin(t*7)*t+.012*t],-1);strip(P,(.45*sg,.9,0),rm,wid*.8,rot,loc)
G_=[(-.62,-.62,0,.34,.28,.22,0,'sgold',.18),(-.66,-.60,.22,.22,.20,.12,1,'sred',-.25),(-.24,-.84,0,.26,.24,.17,3,'sred',-.12),(.12,-.90,0,.22,.20,.14,2,'sgold',.32),(.48,-.74,0,.36,.28,.20,4,'swhite',-.20),(.47,-.72,.20,.24,.20,.13,5,'sgold',.22),(.86,-.52,0,.24,.24,.28,6,'sgreen',.10),(-.98,-.38,0,.22,.22,.30,2,'sred',-.15),(.24,-.52,0,.24,.22,.24,1,'sgreen',.05),(-.36,-.46,0,.24,.22,.28,5,'swhite',-.05),(-.05,-1.10,0,.15,.13,.09,1,'sgold',.7)]
for x,y,z,w_,d,h,p,rm,ro in G_:gift(x,y,z,w_,d,h,f'g{p}',rm,ro)
# The rug
def m_rug(n,b):
    g_=n.n('ShaderNodeTexCoord');x=n.n('ShaderNodeSeparateXYZ');n.l(g_.outputs['Object'],x.inputs[0]);q=n.math('SQRT',n.math('ADD',n.math('MULTIPLY',x.outputs[0],x.outputs[0]),n.math('MULTIPLY',x.outputs[1],x.outputs[1])));A=(.30,.018,.017);C_=(.62,.52,.36);D_=(.035,.075,.055)
    cc=n.ramp(q,[(.0,A),(.60,A),(.605,C_),(.63,C_),(.635,D_),(.72,D_),(.725,C_),(.745,C_),(.75,A),(1,A)]);v=n.co(rand=False);cc=n.mul(cc,n.ramp(n.noise(v,60,5,.7),[(.3,g(.6)),(.7,g(1.15))]));n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=1;b.inputs['Sheen Weight'].default_value=.08;n.bump(b,n.noise(v,420,3,.8),.010)
M['rug']=mat('rug',m_rug);v,f=lathe([(0,.012),(.3,.013),(.6,.013),(.9,.013),(.99,.012),(1.0,.006),(1.0,0)],180);o=add('rug',v,f,M['rug'],loc=(0,-.55,0));o.scale=(1.42,.95,1)
# ── The sideboard on the right, the wreath above it ──
SX=1.62;SY=WY-.24
box('top',(SX,SY,.80),(1.10,.44,.035),'case',.008,.03)
box('body',(SX,SY+.01,.46),(1.02,.40,.62),'case',.006,.05)
for sx in(-1,1):
    box('door',(SX+sx*.25,SY-.20,.46),(.46,.022,.54),'case',.006,.04);box('inset',(SX+sx*.25,SY-.214,.46),(.34,.012,.42),'case',.010,.04)
    v,f=lathe([(0,0),(.012,0),(.016,.012),(.010,.022),(0,.024)],24);add('knob',np.stack([v[:,0],-v[:,2],v[:,1]],-1),f,M['brass'],loc=(SX+sx*.05,SY-.212,.50))
    for sy in(-1,1):box('leg',(SX+sx*.46,SY+sy*.15,.075),(.05,.05,.15),'case',.008,.03)
Z0=.8175
def lantern(x,y,z,s):
    for a,b in((-1,-1),(1,-1),(-1,1),(1,1)):box('post',(x+a*.062*s,y+b*.062*s,z+.13*s),(.010*s,.010*s,.24*s),'iron',.002,.03)
    for q,t in((.008,.15),(.25,.15)):box('plate',(x,y,z+q*s),(t*s,t*s,.014*s),'iron',.003,.03)
    v,f=lathe([(.10*s,.257*s),(.06*s,.30*s),(.022*s,.325*s),(.02*s,.34*s),(0,.345*s)],4);o=add('roof',v,f,M['iron'],False,loc=(x,y,z));o.rotation_euler=(0,0,math.pi/4)
    a=np.linspace(0,6.283,40);v,f=tube(np.stack([x+.028*s*np.cos(a),np.full(40,y),z+.368*s+.028*s*np.sin(a)],-1),.003*s,8);add('ring',v,f,M['iron'])
    v,f=lathe([(0,0),(.030*s,0),(.030*s,.085*s),(.027*s,.09*s),(0,.086*s)],40);add('candle',v,f,M['wax'],loc=(x,y,z+.015*s));light('S','POINT',(x,y,z+.125*s),1.5,(1,.52,.20),shadow_soft_size=.008);CND.append((x,y,z+.108*s))
CND=[];lantern(SX-.33,SY-.02,Z0,1.0);lantern(SX-.16,SY-.09,Z0,.68)
v,f=lathe([(0,0),(.040,0),(.05,.010),(.066,.07),(.060,.12),(.036,.165),(.030,.19),(.037,.20),(.033,.20),(.026,.185),(.026,.16)],80);add('vase',v,f,M['ceramic'],loc=(SX+.26,SY,Z0))
for i in range(9):
    a=(i-4)*.21+r.normal()*.06;d=np.array([math.sin(a),-.3+.5*r.random(),math.cos(a)]);p=np.array([SX+.26,SY,Z0+.17])
    for k in range(3):inst(TW[(i+k)%5],p+d*(.02+.085*k),basis(d+r.normal(size=3)*.06,roll=r.random()*6),1.0)
for i in range(16):
    a=(i%9-4)*.21;q=.03+.012*(i//2);p=np.array([SX+.26+math.sin(a)*q*1.4,SY-.03,Z0+.17+math.cos(a)*q*1.4]);ball('bmatte',p,.007)
WXc,WZc,WR=SX,1.55,.235
for i in range(330):
    a=r.random()*6.283;q=(r.random()-.5);R=WR+.028*np.clip(r.normal(),-1.6,1.6);d=np.array([-math.sin(a)+.55*q*math.cos(a)*2,-.35*r.random()-.05,math.cos(a)+.55*q*math.sin(a)*2]);inst(TW[i%5],(WXc+R*math.cos(a),WY-.035-.035*r.random(),WZc+R*math.sin(a)),basis(d,up=(0,-1,0),roll=r.random()*6),.95)
for i in range(44):
    a=r.random()*6.283;R=WR+.030*np.clip(r.normal(),-1.5,1.5);ball(['bmatte','bred','bmatte','bgoldm'][i%4],np.array([WXc+R*math.cos(a),WY-.085-.02*r.random(),WZc+R*math.sin(a)]),.009+.008*r.random())
for sg in(-1,1): # a velvet bow
    t=np.linspace(0,1,30);P=np.stack([sg*.115*np.sin(np.pi*t)**.8*(1),-.02*np.sin(np.pi*t),.045*np.sin(2*np.pi*t)],-1);strip(P,(0,.75,.66),'red',.05,0,(WXc,WY-.10,WZc-WR));P=np.stack([sg*(.02+.075*t),-.012*np.sin(t*5),-.20*t],-1);strip(P,(1,.15,.25*sg),'red',.045,0,(WXc,WY-.10,WZc-WR))
box('knot',(WXc,WY-.115,WZc-WR),(.04,.035,.045),'red',.014,.006)
# ── The garland under the ceiling: fir, bulbs ──
m_glow('lC',WARM,75,'S');CH=[];cx0,span=-2.6,1.30
for s in range(4):
    x0=cx0+s*span
    for i in range(110):
        u=(i+.5)/110;x=x0+u*span;z=2.40-.30*(1-(2*u-1)**2);y=WY-.10
        d=np.array([1,0,-.30*-4*(2*u-1)/span*-1*.5]);d=np.array([span,0,.30*4*(2*u-1)]);
        for k in(-1,1):inst(TW[(i+k)%5],(x,y-.02*r.random(),z+.012*r.normal()),basis(d*k+r.normal(size=3)*.35,roll=r.random()*6),.95)
        if i%6==3:p=np.array([x,y-.05-.02*r.random(),z-.015+.02*r.normal()]);bulb('lC',p,(0,-.5,-1),1.3);CH.append(p)
        if i%22==11:ball(['bred','bgold','bsilver'][(i//22+s)%3],np.array([x,y-.055,z-.055]),.026)
# ── Light ──
light('D','AREA',(GX,WY+.35,GZ+.1),75,(.80,.89,1),(90,0,180) if False else (-90,0,0),shape='RECTANGLE',size=1.1,size_y=1.5)
light('D','AREA',(-2.6,-4.2,2.6),85,(1,.96,.90),(58,0,-32),shape='RECTANGLE',size=3,size_y=2);light('D','AREA',(2.6,-4.8,2.4),36,(1,.94,.86),(62,0,28),shape='RECTANGLE',size=3,size_y=2)
light('D','SUN',(0,0,9),1.6,(.95,.97,1),(35,0,150),angle=.5)
WORLD['D']=((.9,.95,1),.10)
# Room bounce for the evening passes: what the unseen half of the room sends back.
for gp,e in(('A',5),('B',5),('K',2.2),('S',7)):light(gp,'AREA',(0,-4.6,1.9),e,(1,.62,.34) if gp!='K' else (1,.45,.40),(80,0,0),shape='RECTANGLE',size=5,size_y=2.4)
for gp,cc,e in(('A',WARM,2.6),('B',WARM,2.6),('K',(1,.30,.25),1.5)): # the bulbs' light as a few soft lamps: less noise than hundreds of sparks
    for h in(.1,.35,.6,.85):
        R=surf(h)+.10
        for a in(-150,-90,-30):aa=math.radians(a+(20 if gp=='B' else 0));light(gp,'POINT',(TX+math.cos(aa)*R,TY+math.sin(aa)*R,.13+TH*(.10+.88*h**.92)),e*(1-.5*h)*.55,cc,shadow_soft_size=.06)
for k in range(12):x=-2.4+k*.44;light('S','POINT',(x,WY-.24,2.02),.30,WARM,shadow_soft_size=.05)
for m in('lA','lB','lC','star',*[k for k,_ in COL]):M[m].cycles.emission_sampling='NONE'
def project(p):t=(p[1]-CAMP['y'])/(-CAMP['y']);return [round(float(p[0]/t),4),round(float(CAMP['z']+(p[2]-CAMP['z'])/t),4)]
def visible():
    dg=bpy.context.evaluated_depsgraph_get();o=mathutils.Vector((0,CAMP['y'],CAMP['z']));res=[]
    for p,gp,cc in BULB:
        d=mathutils.Vector(p)-o;L=d.length;hit,loc,*_=S.ray_cast(dg,o,d.normalized())
        if not hit or (loc-o).length>L-.02:res.append(project(p)+[gp,[round(x,2) for x in cc]])
    return res
if __name__=='__main__':
    import json
    k=sys.argv[1]
    if k=='prev':
        W,H,spp=map(int,sys.argv[2:5]);b=[float(x) for x in sys.argv[6].split(',')] if len(sys.argv)>6 else None;camera(W,H,4.9,.985,b)
        for p in sys.argv[5]:render(p,'ny_'+p,spp)
    if k=='wide':
        json.dump(dict(bulbs=visible(),chain=[project(p) for p in CH],star=project(STAR),candles=[project(p) for p in CND],glass=[project((GX-GW/2,FY,GZ-GH/2)),project((GX+GW/2,FY,GZ+GH/2))]),open('out/ny.json','w'))
        camera(2560,1440,4.9,.985)
        for p in sys.argv[2] if len(sys.argv)>2 else 'DABKS':render(p,'nywide_'+p,18 if p=='D' else 14)
    if k=='tall':
        camera(1200,2192,2.55,.95)
        for p in sys.argv[2] if len(sys.argv)>2 else 'DABKS':render(p,'nytall_'+p,14)
