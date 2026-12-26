# Fir twigs with needles and a tree made of them.
from rig import *
def m_needle(n,b):
    o=n.n('ShaderNodeObjectInfo');cc=n.ramp(o.outputs['Random'],[(0,(.018,.060,.026)),(.5,(.030,.095,.036)),(1,(.055,.125,.045))]);t=n.attr('tip').outputs['Fac'];cc=n.mul(cc,n.ramp(t,[(0,(.75,.7,.6)),(1,(1.35,1.4,1.15))]))
    n.l(cc,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.42;b.inputs['Specular IOR Level'].default_value=.45
M['needle']=mat('needle',m_needle);M['twigbark']=mat('twigbark',simple((.10,.060,.032),.9))
def m_snow(n,b):
    v=n.co(rand=False);b.inputs['Base Color'].default_value=(.86,.89,.93,1);b.inputs['Roughness'].default_value=.6;b.inputs['Subsurface Weight'].default_value=.0;n.bump(b,n.math('ADD',n.noise(v,25,6,.6),n.math('MULTIPLY',n.noise(v,300,3,.7),.3)),.01)
M['snow']=mat('snow',m_snow)
def twig(seed,L=.13,n=150,nl=.019,snow=0.):
    r=np.random.default_rng(seed);V=[];F=[];T=[]
    for i in range(n):
        t=(i+.5)/n;a=r.random()*6.283;l=nl*(.75+.4*r.random())*(1-.45*max(0,t-.8)/.2);lean=.55+.35*r.random()
        # Fir needles lie mostly to the sides and up.
        rad=np.array([0,math.cos(a),.75*math.sin(a)+.22]);rad/=np.linalg.norm(rad);d=np.array([lean,0,0])+rad;d/=np.linalg.norm(d);p=np.array([t*L,0,-.05*L*t*t*0]);w=np.cross(d,[.3,.5,.8]);w/=np.linalg.norm(w);w*=.00075
        k=len(V);V+=[p-w,p+w,p+d*l*.7+w*.9,p+d*l+[0,0,0],p+d*l*.7-w*.9];F+=[[k,k+1,k+2,k+4],[k+4,k+2,k+3,k+3]];T+=[0,0,.8,1,.8]
    v=np.array(V);f=np.array(F)
    me=bpy.data.meshes.new('twig');tri=f[1::2,:3];qu=f[0::2]
    me.from_pydata(v.tolist(),[],qu.tolist()+tri.tolist());at=me.attributes.new('tip','FLOAT','POINT');at.data.foreach_set('value',np.array(T,np.float32));me.materials.append(M['needle']);me.materials.append(M['twigbark'])
    st,sf=tube([(0,0,0),(L*.5,0,0),(L*.97,0,0)],[.0016,.0012,.0006],5)
    bm=bpy.data.meshes.new('stem');bm.from_pydata(st.tolist(),[],sf.tolist());bm.materials.append(M['needle']);bm.materials.append(M['twigbark']);bm.polygons.foreach_set('material_index',np.ones(len(sf),np.int32))
    import bmesh;B=bmesh.new();B.from_mesh(me);B.from_mesh(bm)
    B.to_mesh(me);B.free();return me
TW=[twig(i) for i in range(5)]
def tree(x,y,z0,H,R,seed=1,levels=34,dens=1.,tw=TW,trunk='twigbark',tw_scale=1.):
    """A fir with its foot at (x,y,z0): whorls of boughs, side shoots, needles. Returns points on the outside for ornaments."""
    r=np.random.default_rng(seed);out=[];cnt=0
    v,f=tube([(0,0,0),(0,0,H*.5),(0,0,H*.98)],[H*.018,H*.010,H*.002],14);add('trunk',v,f,M[trunk],loc=(x,y,z0))
    s=tw_scale
    for l in range(levels):
        t=(l+.5)/levels;h=H*(.10+.88*t**.92);rad=R*(1-t)**.86*(.90+.16*r.random())+.035*s;n=int(max(4,round((11-6*t)*dens)));a0=r.random()*6.283
        for b in range(n):
            a=a0+6.283*(b+.6*r.random()-.3)/n;L=rad*(.82+.26*r.random());dr=np.array([math.cos(a),math.sin(a),0]);droop=.30-.75*t+.1*r.random()
            p0=np.array([0,0,h]);P=bez([p0,p0+dr*L*.4+[0,0,-droop*L*.25],p0+dr*L*.75+[0,0,-droop*L*.62],p0+dr*L+[0,0,-droop*L*.62+.07*L]],12)
            v,f=tube(P+[x,y,z0],np.linspace(.0048,.0012,12)*max(.6,L/.5)*s,6);add('bough',v,f,M['twigbark'])
            side=np.array([-dr[1],dr[0],0]);k=int(max(3,L/(.030*s)));out.append((P[-1]+[x,y,z0],dr,L))
            for q in range(k):
                u=.16+.84*(q+.5)/k;i=u*11;j=int(min(10,i));p=P[j]*(1-(i-j))+P[j+1]*(i-j);d=P[min(11,j+1)]-P[max(0,j-1)];d/=np.linalg.norm(d)
                sl=(.34*L*(1-u)**.75+.035*s)*(.75+.5*r.random());sg=1 if q%2 else -1
                dd=d*.72+side*sg*.75+np.array([0,0,.05+.18*r.random()]);dd/=np.linalg.norm(dd);m=max(1,int(round(sl/(.075*s))))
                for e in range(m):
                    pp=p+dd*sl*e/m+[0,0,-.12*sl*(e/m)**2];inst(tw[r.integers(len(tw))],pp+[x,y,z0],basis(dd+r.normal(size=3)*.10,roll=(r.random()-.5)*.7),s*(.85+.35*r.random()));cnt+=1
            inst(tw[r.integers(len(tw))],P[-1]+[x,y,z0]-d*.05*s,basis(d,roll=0),s*1.05);inst(tw[r.integers(len(tw))],P[8]+[x,y,z0],basis(d,roll=0),s*1.05);cnt+=2
    for e in range(5):inst(tw[e%len(tw)],(x,y,z0+H*(.90+.022*e)),basis((r.normal()*.1,r.normal()*.1,1)),s)
    return out,cnt
