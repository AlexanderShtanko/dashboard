# Shared by the scenes: materials made of noise, boxes, planes.
import bpy,numpy as np,math,sys,os
from geo import *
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
def plane(name,x0,x1,z0,z1,y,m):return add(name,np.array([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],float),np.array([[0,1,2,3]]),M[m],False)
