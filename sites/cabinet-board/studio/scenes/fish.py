# Freshwater fish for the aquarium, modelled from their outlines: a body, scales, an eye, fins with rays. Side view, nose to the left… right.
# python fish.py [prev]  → out/fish_<name>.npy (RGBA, premultiplied) and out/fish_sheet.jpg
import sys
from rig import *
from scipy.interpolate import PchipInterpolator as PI
CAMP.update(y=-5.,z=0.)
def m_body(n,b):
    v=n.attr('col');n.l(v.outputs['Color'],b.inputs['Base Color']);g=n.attr('gloss').outputs['Fac'];b.inputs['Roughness'].default_value=.30;n.l(n.math('MULTIPLY',g,.75),b.inputs['Metallic']);b.inputs['Specular IOR Level'].default_value=.6;b.inputs['Coat Weight'].default_value=.55;b.inputs['Coat Roughness'].default_value=.12
    n.bump(b,n.attr('scale').outputs['Fac'],.0022)
M['body']=mat('body',m_body)
def m_fin(n,b):
    v=n.attr('col');a=n.attr('alpha').outputs['Fac'];n.l(v.outputs['Color'],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.35;tl=n.n('ShaderNodeBsdfTranslucent');n.l(v.outputs['Color'],tl.inputs[0]);mx=n.n('ShaderNodeMixShader');mx.inputs[0].default_value=.45;tp=n.n('ShaderNodeBsdfTransparent');m2=n.n('ShaderNodeMixShader');out=[x for x in n.t.nodes if x.type=='OUTPUT_MATERIAL'][0]
    n.l(b.outputs[0],mx.inputs[1]);n.l(tl.outputs[0],mx.inputs[2]);n.l(a,m2.inputs[0]);n.l(tp.outputs[0],m2.inputs[1]);n.l(mx.outputs[0],m2.inputs[2]);n.l(m2.outputs[0],out.inputs[0])
M['fin']=mat('fin',m_fin)
def m_eye(n,b):b.inputs['Base Color'].default_value=(.004,.004,.005,1);b.inputs['Roughness'].default_value=.04;b.inputs['Coat Weight'].default_value=1;b.inputs['Coat Roughness'].default_value=.02
M['eye']=mat('eye',m_eye)
OBJ=[]
def grid(V,F,col,m,extra):
    me=bpy.data.meshes.new('g');me.vertices.add(len(V));me.vertices.foreach_set('co',V.astype(np.float32).ravel());me.loops.add(len(F)*4);me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel());me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,len(F)*4,4,dtype=np.int32));me.update(calc_edges=True);me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    a=me.attributes.new('col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.concatenate([np.clip(col,0,1),np.ones((len(V),1))],1).astype(np.float32).ravel())
    for k,x in extra.items():a=me.attributes.new(k,'FLOAT','POINT');a.data.foreach_set('value',x.astype(np.float32).ravel())
    me.materials.append(M[m]);o=bpy.data.objects.new('g',me);S.collection.objects.link(o);OBJ.append(o);return o
def quads(a,b):i=np.arange(a*b).reshape(a,b);return np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4)
class Fish:
    def __init__(f,L,top,bot,wid,paint,scales=(46,.8),eye=(.09,.35,.030),mouth=.0):
        # s: 0 nose … 1 root of the tail; x runs from +L/2 (nose) to the tail
        blunt=lambda P,k:[(0,P[0][1]+(P[1][1]-P[0][1])*.10),(.010,P[0][1]+(P[1][1]-P[0][1])*k)]+P[1:]
        top,bot,wid=blunt(top,f.blunt),blunt(bot,f.blunt),blunt(wid,.55);f.L=L;f.top=PI(*zip(*top));f.bot=PI(*zip(*bot));f.wid=PI(*zip(*wid));na,nb=520,260;s=np.linspace(0,1,na)**1.15;ph=np.linspace(0,2*np.pi,nb);Sg,P=np.meshgrid(s,ph,indexing='ij')
        T=f.top(Sg);B=f.bot(Sg);Wd=f.wid(Sg);mid=(T+B)/2;hh=(T-B)/2;cz=np.cos(P);sy=np.sin(P);z=mid+hh*np.sign(cz)*np.abs(cz)**.92;y=-Wd*np.sign(sy)*np.abs(sy)**1.12;x=L*(.5-Sg)
        v=np.clip((z-B)/(T-B+1e-6),0,1);f.s=Sg;f.v=v;n,k=scales
        # Scales: overlapping scallops in staggered rows.
        a=Sg*n;b=(v-.5)*n*float((f.top(.45)-f.bot(.45))/L)*1.25;row=np.floor(b);aa=a+.5*(row%2);fa=aa-np.floor(aa);fb=b-row-.5;dd=np.sqrt((1-fa)**2*.9+fb**2*1.6);sc=np.clip(1-dd,0,1)*ss(.17,.24,Sg)
        col,gl=paint(Sg,v,np.stack([Sg*9,v*9*.5,0*v],-1));rs=np.sin(np.floor(aa)*127.1+row*311.7)*43758.5453;rs=rs-np.floor(rs);on=ss(.19,.27,Sg)
        col=col*(1+on*(.34*(rs-.5)+.20*(sc-.45)))[...,None]*(1-.30*ss(.70,1.,v)-.16*ss(.24,.0,v))[...,None];gl=np.clip(gl*(.75+.5*rs*on+.25*(1-on)),0,1);col=col*(1-(k*.30*(1-ss(.0,.35,sc))*ss(.17,.24,Sg)*ss(.02,.12,v))[...,None])
        # Gill cover and mouth.
        gx=.215+.035*np.sin((v-.1)*3.2);g=np.exp(-((Sg-gx)/.0045)**2)*ss(.12,.25,v)*ss(.86,.7,v);col=col*(1-.55*g[...,None]);m=np.exp(-((v-.42-(Sg)*mouth)/.035)**2)*ss(.045,.02,Sg);col=col*(1-.6*m[...,None])
        grid(np.stack([x,y,z],-1).reshape(-1,3),quads(na,nb),col.reshape(-1,3),'body',dict(gloss=gl,scale=sc-g*1.5))
        es,ev,er=eye;ez=float(f.bot(es)+(f.top(es)-f.bot(es))*ev);h=2*abs(ev-.5);ey=-float(f.wid(es))*math.sqrt(max(0,1-h**2))*.96;ex=L*(.5-es)
        for rad,off,m,cc in((er*1.0,.0,'body',f_iris),(er*.60,er*.52,'eye',None)):
            u,w=np.meshgrid(np.linspace(0,np.pi,40),np.linspace(0,2*np.pi,60),indexing='ij');Y=-np.cos(u)*rad*(.52 if m=='body' else .5);X=np.sin(u)*np.cos(w)*rad;Z=np.sin(u)*np.sin(w)*rad;V=np.stack([ex+X,ey-off*.80+Y,ez+Z],-1).reshape(-1,3);c0=np.ones((V.shape[0],3))*f.iris if m=='body' else np.zeros((V.shape[0],3));grid(V,quads(40,60),c0,m,dict(gloss=np.ones(len(V))*.8,scale=np.zeros(len(V))))
    iris=np.array([.55,.50,.38]);blunt=.44
    def at(f,s,side):return np.array([f.L*(.5-s),0,float(f.top(s) if side>0 else f.bot(s))])
    def edge(f,s0,s1,side,inset=.02,n=28):
        """The outline of the body between s0 and s1, a little inside it: a fin rooted here grows out of the back without a gap."""
        s=np.linspace(s0,s1,n);return [np.array([f.L*(.5-a),0,float(f.top(a) if side>0 else f.bot(a))-side*inset]) for a in s]
    def fin(f,base,dirs,lens,col,al=(.75,.35),rays=22,curl=.02,tip=1.,y=0.,yy=0.,rag=0.,seed=0):
        """base: points along the root; dirs: angles there, degrees; lens: lengths; col(u,t) → colour; al: how solid, root and edge"""
        q=np.random.default_rng(seed);n,m=rays*8,48;t=np.linspace(0,1,n);k=np.linspace(0,1,len(base));B=np.stack([np.interp(t,k,[b[i] for b in base]) for i in range(3)],-1);kd=np.linspace(0,1,len(dirs));kl=np.linspace(0,1,len(lens))
        A=np.radians(PI(kd,dirs)(t));Ln=PI(kl,lens)(t);ray=.5+.5*np.cos(t*rays*2*np.pi);Ln=Ln*(1-rag*(1-ray)**2*(.6+.4*q.random(n)))
        U,R=np.meshgrid(t,np.linspace(0,1,m),indexing='ij');bend=curl*np.sin(U*7+R*3+seed)*R;X=B[:,None,0]+np.cos(A)[:,None]*Ln[:,None]*R;Z=B[:,None,2]+np.sin(A)[:,None]*Ln[:,None]*R-tip*.10*Ln[:,None]*R**2*np.abs(np.cos(A))[:,None];Y=B[:,None,1]+y+bend+yy*R
        cc=col(U,R);rr=ray[:,None]**3*np.ones_like(R);seg=.5+.5*np.sign(np.sin(R*60));a0=(al[0]*(1-R)+al[1]*R);alpha=np.clip(a0*(.62+.75*rr),0,1)*ss(1.,.965,R);cc=cc*(.80+.42*rr-.10*seg*rr)[...,None];grid(np.stack([X,Y,Z],-1).reshape(-1,3),quads(n,m),cc.reshape(-1,3),'fin',dict(alpha=alpha))
f_iris=None
C=lambda *a:np.array(a,float)
def nz(p,k,s=0):return fbm((p*k+s).reshape(-1,3),5).reshape(p.shape[:-1])
def mixc(a,b,t):return a*(1-t[...,None])+b*t[...,None]
def flatc(c):return lambda u,t:np.ones(u.shape+(3,))*C(*c)
def tetra():
    Fish.iris=C(.45,.62,.66);Fish.blunt=.52
    def p(s,v,q):
        c=mixc(C(.42,.44,.38),C(.10,.13,.09),ss(.55,.95,v));c=mixc(c,C(.78,.80,.78),ss(.42,.18,v)*ss(.75,.35,s));red=ss(.50,.42,v)*ss(.02,.10,v)*ss(.30,.40,s);c=mixc(c,C(.86,.035,.03),red);st=.60-.05*s;bl=np.exp(-((v-st)/.085)**4)*ss(.05,.09,s)*ss(1.0,.93,s);c=mixc(c,C(.02,.55,.95)*(1+.5*nz(q,3))[...,None],bl);return c,.25+.6*bl+.3*ss(.4,.2,v)
    f=Fish(1.,[(0,.0),(.06,.055),(.2,.115),(.42,.150),(.7,.105),(.9,.052),(1,.050)],[(0,-.012),(.06,-.045),(.2,-.105),(.42,-.135),(.7,-.085),(.9,-.043),(1,-.045)],[(0,.004),(.06,.032),(.2,.066),(.4,.075),(.7,.045),(1,.012)],p,(40,.8),(.085,.60,.036))
    w=flatc((.62,.70,.68));f.fin([f.at(.46,1),f.at(.58,1)],[118,150],[.17,.07],w,(.42,.14),10);f.fin([f.at(.62,-1),f.at(.84,-1)],[-122,-155],[.13,.05],flatc((.72,.35,.32)),(.4,.14),16);f.fin([f.at(.42,-1),f.at(.46,-1)],[-118,-140],[.10,.05],w,(.4,.15),6,y=-.02)
    b=f.at(.985,1);d=f.at(.985,-1);f.fin([d,(d+b)/2,b],[-146,-180,-214],[.24,.11,.24],lambda u,t:mixc(C(.70,.45,.42),C(.62,.70,.70),ss(.1,.5,t)),(.6,.15),18);f.fin([f.at(.90,1),f.at(.93,1)],[135,150],[.035,.02],w,(.5,.2),4)
    f.fin([C(.265,-.066,-.035),C(.255,-.066,-.065)],[-165,-150],[.11,.05],w,(.35,.10),8,yy=-.05)
    return 1.36
def angel():
    def p(s,v,q):
        n=nz(q,1.4);n2=nz(q,4.,3);c=mixc(C(.66,.66,.60),C(.30,.27,.17),ss(.55,1.02,v+.06*n));c=mixc(c,C(.80,.52,.16),ss(.66,.92,v)*ss(.42,.12,s)*.75);c=mixc(c,C(.76,.74,.68),ss(.40,.12,v)*.7)
        for x,w,k in((.115,.016,.85),(.40,.030,.95),(.68,.046,1.),(.955,.020,.9),(.26,.014,.16),(.54,.018,.22),(.83,.016,.25)):c=mixc(c,C(.022,.021,.020),np.exp(-np.abs((s-x-.06*(v-.5)*(1 if x>.3 else -1)+.013*n+.004*n2)/w)**2.6)*k)
        return c*(1+.10*n+.06*n2)[...,None],.42+.2*n
    Fish.iris=C(.62,.14,.05);Fish.blunt=.52
    f=Fish(1.,[(0,.0),(.045,.070),(.11,.155),(.2,.255),(.42,.385),(.65,.335),(.88,.120),(1,.095)],[(0,-.02),(.045,-.065),(.11,-.135),(.2,-.225),(.42,-.36),(.65,-.32),(.88,-.120),(1,-.095)],[(0,.010),(.08,.044),(.25,.086),(.45,.088),(.7,.050),(1,.012)],p,(58,.8),(.125,.60,.040));
    def fc(u,t):n=np.sin(u*26+t*7);return mixc(C(.50,.48,.42),C(.05,.05,.052),ss(.25,.75,.5+.5*n)*.45)
    def band(u,t):return mixc(fc(u,t),C(.025,.025,.028),np.exp(-((u-.42-.05*t)/.17)**4)*.92)
    f.fin(f.edge(.30,.93,1),[104,112,120,132,150,168],[.10,.62,.98,.56,.26,.08],band,(.97,.42),34,.03,.3,seed=1);f.fin(f.edge(.38,.93,-1),[-102,-110,-119,-132,-150,-168],[.14,.66,.98,.54,.25,.08],band,(.97,.42),34,.03,.3,seed=2)
    b=f.at(.985,1);d=f.at(.985,-1);f.fin([d,(d+b)/2,b],[-156,-180,-204],[.50,.36,.52],fc,(.8,.22),20,.03,seed=3)
    for y in(-.03,-.05):f.fin([f.at(.30,-1)+[0,y,0.03],f.at(.325,-1)+[0,y,0.03]],[-97,-103],[.92,.70],flatc((.62,.62,.58)),(.95,.6),2,.03,.9)
    f.fin([C(.21,-.084,.0),C(.20,-.084,-.07)],[-172,-150],[.22,.10],flatc((.60,.60,.56)),(.26,.06),12,yy=-.09)
    return 1.75,2.75
def discus():
    def p(s,v,q):
        n=nz(q,1.1);n2=nz(q,4.,7);w=np.sin(v*74+n*5.2+5.*np.sin(s*3.6)+1.6*np.sin(s*15.+v*6));lab=ss(.05,.95,w)*(.35+.65*ss(.05,.5,np.abs(v-.5)*1.4+ss(.42,.12,s)*.6));c=mixc(C(.62,.20,.045),C(.42,.11,.03),ss(.4,.9,v));c=mixc(c,C(.72,.36,.10),ss(.34,.10,s)*.6)
        for k in range(8):c=mixc(c,C(.10,.035,.02),np.exp(-((s-.135-.118*k-.03*(v-.5)+.008*n)/.018)**2)*(.62 if k in(0,) else .30))
        c=mixc(c,C(.07,.50,.60),lab*.88);return c*(1+.10*n2)[...,None],.28+.40*lab
    Fish.iris=C(.72,.10,.03);Fish.blunt=.60
    f=Fish(1.,[(0,.0),(.03,.085),(.09,.200),(.2,.315),(.45,.420),(.7,.350),(.90,.130),(1,.088)],[(0,-.02),(.03,-.075),(.09,-.170),(.2,-.285),(.45,-.400),(.7,-.335),(.90,-.128),(1,-.088)],[(0,.012),(.08,.050),(.25,.092),(.45,.098),(.7,.060),(1,.013)],p,(76,.45),(.135,.60,.040))
    def fc(u,t):return mixc(mixc(C(.58,.17,.04),C(.08,.48,.58),ss(.1,.8,np.sin(t*30+u*34+1.5*np.sin(u*11)))*ss(1.,.55,t)),C(.62,.07,.03),ss(.72,.95,t))
    f.fin(f.edge(.17,.95,1),[112,118,126,138,152,168],[.05,.11,.16,.21,.19,.10],fc,(1.,.75),46,.012,.3);f.fin(f.edge(.32,.95,-1),[-114,-120,-128,-140,-153,-168],[.05,.11,.16,.20,.19,.10],fc,(1.,.75),40,.012,.3,seed=4)
    b=f.at(.985,1);d=f.at(.985,-1);f.fin([d,(d+b)/2,b],[-158,-180,-202],[.24,.21,.24],lambda u,t:mixc(C(.55,.20,.07),C(.40,.55,.55),ss(.1,.5,t)),(.9,.28),18);f.fin([f.at(.30,-1)+[0,-.03,.03],f.at(.36,-1)+[0,-.03,.03]],[-104,-120],[.36,.14],fc,(.95,.7),6);f.fin([C(.20,-.095,.01),C(.19,-.095,-.07)],[-172,-150],[.20,.10],flatc((.62,.42,.24)),(.28,.06),12,yy=-.09)
    return 1.42,1.5
def betta():
    Fish.iris=C(.40,.42,.36);Fish.blunt=.5
    def p(s,v,q):
        n=nz(q,3.);c=mixc(C(.035,.06,.42),C(.02,.30,.72),ss(.35,.75,v+n*.5));c=mixc(c,C(.05,.035,.09),ss(.20,.08,s)*.8);return c*(1+.35*n)[...,None],.55+.3*n
    f=Fish(1.,[(0,.0),(.06,.045),(.2,.095),(.45,.115),(.75,.100),(1,.080)],[(0,-.015),(.06,-.045),(.2,-.10),(.45,-.115),(.75,-.095),(1,-.075)],[(0,.005),(.08,.04),(.25,.068),(.45,.066),(.75,.040),(1,.014)],p,(44,1.),(.10,.62,.027))
    def fc(u,t):return mixc(mixc(C(.03,.10,.62),C(.02,.42,.78),ss(.1,.6,t)*(.5+.5*np.sin(u*50))),C(.62,.03,.12),ss(.48,.95,t))
    f.fin(f.edge(.42,.80,1),[104,122,146],[.36,.60,.44],fc,(1.,.62),18,.045,.9,rag=.10,seed=5);f.fin(f.edge(.34,.98,-1),[-100,-112,-136],[.24,.46,.60],fc,(1.,.62),32,.045,.5,rag=.10,seed=6)
    b=f.at(.985,1);d=f.at(.985,-1);f.fin([d,(d+b)/2,b],[-122,-176,-238],[.66,.86,.66],fc,(1.,.55),34,.055,.9,rag=.12,seed=7);f.fin([f.at(.24,-1)+[0,-.02,.01],f.at(.27,-1)+[0,-.02,.01]],[-112,-124],[.44,.20],lambda u,t:mixc(C(.60,.03,.10),C(.75,.70,.70),ss(.8,1.,t)),(1.,.7),4,.02,.6);f.fin([C(.24,-.068,-.02),C(.23,-.068,-.06)],[-170,-150],[.17,.08],flatc((.25,.45,.70)),(.32,.08),10,yy=-.07)
    return 2.1,1.75
def ram():
    Fish.iris=C(.70,.12,.05);Fish.blunt=.54
    def p(s,v,q):
        n=nz(q,3.);c=mixc(C(.66,.46,.10),C(.26,.36,.50),ss(.35,.95,s+.12*n));c=mixc(c,C(.30,.26,.14),ss(.62,1.,v)*.7);c=mixc(c,C(.92,.42,.10),ss(.28,.08,s));c=mixc(c,C(.80,.24,.26),np.exp(-(((s-.48)/.13)**2+((v-.22)/.16)**2)))
        sp=ss(.25,.6,np.sin(s*150)*np.sin(v*44+np.sin(s*20)));c=mixc(c,C(.18,.62,.95),sp*ss(.3,.5,s)*.75);c=mixc(c,C(.015,.015,.02),np.exp(-np.abs((s-.105-.03*(v-.5))/.014)**4)*.95);c=mixc(c,C(.02,.02,.03),np.exp(-(((s-.46)/.055)**2+((v-.60)/.12)**2)**2)*.9);return c*(1+.12*n)[...,None],.25+.4*sp
    f=Fish(1.,[(0,.0),(.05,.06),(.18,.165),(.4,.205),(.7,.15),(.92,.082),(1,.080)],[(0,-.015),(.05,-.055),(.18,-.145),(.4,-.185),(.7,-.135),(.92,-.075),(1,-.075)],[(0,.006),(.08,.045),(.25,.082),(.45,.080),(.75,.045),(1,.013)],p,(38,1.),(.105,.62,.036))
    def fc(u,t):return mixc(mixc(C(.90,.62,.16),C(.25,.62,.92),ss(.2,.7,np.sin(t*30+u*42))*.8),C(.92,.22,.10),ss(.80,.95,t))
    f.fin(f.edge(.22,.93,1),[104,112,126,140,164],[.16,.25,.17,.18,.14],fc,(.9,.55),26,.015,.4);f.fin(f.edge(.56,.94,-1),[-116,-130,-146,-164],[.08,.15,.18,.12],fc,(.9,.55),16,.015,.4,seed=8);b=f.at(.985,1);d=f.at(.985,-1);f.fin([d,(d+b)/2,b],[-158,-180,-202],[.30,.25,.30],fc,(.85,.40),20);f.fin([f.at(.30,-1)+[0,-.03,.02],f.at(.36,-1)+[0,-.03,.02]],[-112,-130],[.26,.10],fc,(.9,.6),6);f.fin([C(.24,-.08,-.01),C(.23,-.08,-.07)],[-172,-150],[.17,.08],flatc((.85,.65,.40)),(.35,.08),12,yy=-.08)
    return 1.48,1.1
KIND=dict(tetra=tetra,angel=angel,discus=discus,betta=betta,ram=ram)
light('T','AREA',(.3,-1.3,2.6),74,(1,1,1),(24,0,0),shape='RECTANGLE',size=2.4,size_y=1.6);light('T','AREA',(-.6,-3.,.2),6.5,(.92,.97,1),(90,0,-10),shape='RECTANGLE',size=2,size_y=2);WORLD['T']=((.55,.75,.85),.34)
S.render.film_transparent=True;c.transparent_max_bounces=24;c.max_bounces=6;import land_common as lc
if __name__=='__main__':
    from PIL import Image
    pv='prev' in sys.argv;sheet=[]
    only=[a for a in sys.argv[1:] if a in KIND] or list(KIND)
    for name in only:
        for o in OBJ:bpy.data.objects.remove(o)
        OBJ.clear();w=KIND[name]();w,h=w if isinstance(w,tuple) else (w,w*.5)
        if name=='tetra':h=.46
        W=int((360 if pv else 900)*(w/1.6 if name!='tetra' else .8));H=int(W*h/w);cx={'tetra':-.12,'angel':-.22,'discus':-.10,'betta':-.30,'ram':-.12}[name];cz={'betta':-.05}.get(name,0.)
        for o in OBJ:o.location=(-cx,0,-cz)
        camera(W,H,w,0.);a=lc.render('T','fish_'+name,10 if pv else 40);a=np.load(f'out/fish_{name}.npy');bgc=np.array([.05,.16,.17]);x=a[...,:3]+bgc*(1-a[...,3:]);sheet.append((np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2)*255).astype(np.uint8));print(name,W,H,w,h,cx,cz,flush=True)
    WW=max(s.shape[1] for s in sheet);Image.fromarray(np.vstack([np.pad(s,((0,6),(0,WW-s.shape[1]),(0,0))) for s in sheet])).save('out/fish_sheet.jpg',quality=93)
