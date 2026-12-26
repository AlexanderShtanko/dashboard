# Mesh building blocks: noise, rounded blocks, logs, lathes. Everything returns numpy verts/faces.
import numpy as np, bpy, math
from numba import njit, prange
rng=np.random.default_rng(5)
P=np.random.default_rng(3).permutation(256).astype(np.int64);P=np.concatenate([P,P,P])
G=np.random.default_rng(4).normal(size=(256,3));G/=np.linalg.norm(G,axis=1)[:,None]
@njit(parallel=True,cache=True)
def _perlin(p,P,G):
    n=len(p);o=np.empty(n)
    for k in prange(n):
        x,y,z=p[k];xi=math.floor(x);yi=math.floor(y);zi=math.floor(z);fx=x-xi;fy=y-yi;fz=z-zi
        X=int(xi)&255;Y=int(yi)&255;Z=int(zi)&255
        u=fx*fx*fx*(fx*(fx*6-15)+10);v=fy*fy*fy*(fy*(fy*6-15)+10);w=fz*fz*fz*(fz*(fz*6-15)+10)
        s=0.
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    g=G[P[P[P[X+a]+Y+b]+Z+c]]
                    d=g[0]*(fx-a)+g[1]*(fy-b)+g[2]*(fz-c)
                    s+=d*(u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)
        o[k]=s*1.5
    return o
def perlin(p):return _perlin(np.ascontiguousarray(p,dtype=np.float64),P,G)
def fbm(p,oct=5,gain=.5):
    s=0;a=1.;t=0
    for i in range(oct):s=s+a*perlin(p*2.03**i+17.3*i);t+=a;a*=gain
    return s/t
def ridged(p,oct=4,gain=.5):
    s=0;a=1.;t=0
    for i in range(oct):s=s+a*(1-np.abs(perlin(p*2.03**i+9.1*i))*2);t+=a;a*=gain
    return s/t
@njit(parallel=True,cache=True)
def _worley(p,P):
    n=len(p);o=np.empty((n,3))
    for k in prange(n):
        x,y,z=p[k];xi=math.floor(x);yi=math.floor(y);zi=math.floor(z);d1=9.;d2=9.;cid=0
        for a in range(-1,2):
            for b in range(-1,2):
                for c in range(-1,2):
                    h=P[P[P[(int(xi)+a)&255]+((int(yi)+b)&255)]+((int(zi)+c)&255)]
                    cx=xi+a+P[h+1]/255.;cy=yi+b+P[h+37]/255.;cz=zi+c+P[h+91]/255.
                    d=math.sqrt((x-cx)**2+(y-cy)**2+(z-cz)**2)
                    if d<d1:d2=d1;d1=d;cid=h
                    elif d<d2:d2=d
        o[k,0]=d1;o[k,1]=d2;o[k,2]=cid/255.
    return o
def worley(p):return _worley(np.ascontiguousarray(p,dtype=np.float64),P)
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def vnormals(v,f):
    q=v[f];n=np.cross(q[:,2]-q[:,0],q[:,3]-q[:,1]);o=np.zeros_like(v)
    for i in range(4):np.add.at(o,f[:,i],n)
    return o/(np.linalg.norm(o,axis=1)[:,None]+1e-12)
def weld(v,f):
    k=np.round(v*1e6).astype(np.int64);_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True)
    return v[i],inv.reshape(-1)[f]
def rbox(size,r,res):
    """Rounded box centred at 0 as a welded quad grid, about `res` metres per cell."""
    s=np.array(size,float)/2;r=min(r,s.min()*.98);V=[];F=[];n0=0
    def axis(h):
        n=max(2,int(round(2*(h-r)/res)));k=3
        c=np.linspace(-(h-r),h-r,n+1);e=np.tan(np.linspace(0,np.pi/4,k+1))[1:]*1.
        return np.concatenate([-(h-r)-e[::-1]*r,c,(h-r)+e*r])
    ax=[axis(h) for h in s]
    for d in range(3):
        a,b=[i for i in range(3) if i!=d];A,B=np.meshgrid(ax[a],ax[b],indexing='ij')
        for sg in(-1,1):
            p=np.empty(A.shape+(3,));p[...,a]=A;p[...,b]=B;p[...,d]=sg*s[d]
            q=p.reshape(-1,3);n,m=A.shape;I=np.arange(n*m).reshape(n,m)
            f=np.stack([I[:-1,:-1],I[1:,:-1],I[1:,1:],I[:-1,1:]],-1).reshape(-1,4)
            if (sg>0)!=(d!=1):f=f[:,::-1]
            V.append(q);F.append(f+n0);n0+=n*m
    v=np.concatenate(V);f=np.concatenate(F)
    inner=np.clip(v,-(s-r),s-r);d=v-inner;l=np.linalg.norm(d,axis=1)[:,None];v=inner+d/np.maximum(l,1e-9)*r
    return weld(v,f)
def rough(v,f,amp,freq,seed=0.,chip=0.,oct=5):
    n=vnormals(v,f);d=amp*fbm(v*freq+seed*7.7,oct)
    if chip:
        c=fbm(v*freq*.6+seed*3.1+50,3);d-=chip*ss(.18,.5,c)
    return v+n*d[:,None]
def lathe(prof,n=64):
    prof=np.array(prof,float);t=np.linspace(0,2*np.pi,n,endpoint=False);m=len(prof)
    v=np.stack([prof[:,None,0]*np.cos(t),prof[:,None,0]*np.sin(t),np.repeat(prof[:,1:2],n,1)],-1).reshape(-1,3)
    I=np.arange(m*n).reshape(m,n);J=np.roll(I,-1,1)
    return v,np.stack([I[:-1],J[:-1],J[1:],I[1:]],-1).reshape(-1,4)
def tube(path,r,n=12):
    path=np.array(path,float);r=np.broadcast_to(r,len(path));t=np.gradient(path,axis=0);t/=np.linalg.norm(t,axis=1)[:,None]
    up=np.array([0,0,1.]) if abs(t[0][2])<.9 else np.array([1.,0,0]);V=[]
    a=np.cross(t[0],up);a/=np.linalg.norm(a)
    th=np.linspace(0,2*np.pi,n,endpoint=False)
    for p,d,q in zip(path,t,r):
        a=a-d*(a@d);a/=np.linalg.norm(a);b=np.cross(d,a);V.append(p+q*(np.cos(th)[:,None]*a+np.sin(th)[:,None]*b))
    I=np.arange(len(path)*n).reshape(-1,n);J=np.roll(I,-1,1)
    return np.concatenate(V),np.stack([I[:-1],J[:-1],J[1:],I[1:]],-1).reshape(-1,4)
def bez(pts,n=30):
    from math import comb
    p=np.array(pts,float);k=len(p)-1;t=np.linspace(0,1,n)[:,None];return sum(comb(k,i)*t**i*(1-t)**(k-i)*p[i] for i in range(k+1))
def add(name,v,f,mat,smooth=True,attrs=None,loc=None):
    me=bpy.data.meshes.new(name);f=np.asarray(f)
    me.vertices.add(len(v));me.vertices.foreach_set('co',np.asarray(v,np.float32).ravel())
    me.loops.add(f.size);me.loops.foreach_set('vertex_index',f.ravel().astype(np.int32))
    me.polygons.add(len(f));me.polygons.foreach_set('loop_start',np.arange(0,f.size,f.shape[1],dtype=np.int32))
    me.update(calc_edges=True);me.validate()
    me.polygons.foreach_set('use_smooth',np.full(len(f),smooth))
    for k,a in (attrs or {}).items():
        if a.ndim==2:
            at=me.attributes.new(k,'FLOAT_COLOR','POINT');at.data.foreach_set('color',np.concatenate([a,np.ones((len(a),1))],1).astype(np.float32).ravel())
        else:
            at=me.attributes.new(k,'FLOAT','POINT');at.data.foreach_set('value',a.astype(np.float32))
    me.materials.append(mat);o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
    if loc is not None:o.location=loc
    return o
def frame(p0,p1,twist=0):
    p0=np.array(p0,float);p1=np.array(p1,float);x=p1-p0;L=np.linalg.norm(x);x/=L
    z=np.array([0,0,1.]) if abs(x[2])<.9 else np.array([0,1.,0]);y=np.cross(z,x);y/=np.linalg.norm(y);z=np.cross(x,y)
    c,s=np.cos(twist),np.sin(twist);return p0,x,c*y+s*z,-s*y+c*z,L
def make_log(p0,p1,r,seed,split=None,char=None,twist=0.,nu=300,ds=.0022,bend=.012,barkcol=(.115,.072,.045)):
    """A log between two points. split: flat faces of split wood, the rest is bark. char(world)->0..1 burnt."""
    o,X,Y,Z,L=frame(p0,p1,twist);ns=int(L/ds);u=np.linspace(0,2*np.pi,nu,endpoint=False);s=np.linspace(0,1,ns)
    U,S=np.meshgrid(u,s);cu,su=np.cos(U),np.sin(U);q=np.stack([cu*r*1.,su*r*1.,S*L],-1).reshape(-1,3)
    base=1+.09*perlin(np.stack([cu.ravel()*.9+seed,su.ravel()*.9,S.ravel()*L*5+seed*3],-1))
    bark=np.ones(q.shape[0])
    if split:
        # split=[(angle, distance/r)…]: flat faces cut from the round trunk.
        circ=np.ones(q.shape[0]);cut=np.full(q.shape[0],9.)
        for ph,dd in split:
            c=np.cos(U.ravel()-ph);cut=np.minimum(cut,np.where(c>.05,dd/np.maximum(c,.05),9.))
        bark=ss(-.03,.03,cut-circ);k=14.;base=base*(-np.log(np.exp(-k*circ)+np.exp(-k*np.minimum(cut,3)))/k)
    fib=np.stack([cu.ravel()*r*46+seed,su.ravel()*r*46,S.ravel()*L*5.],-1)
    rd=ridged(np.stack([cu.ravel()*r*62+seed*2,su.ravel()*r*62,S.ravel()*L*13+.8*fbm(fib*.6,3)],-1),4,.55)
    plate=fbm(np.stack([cu.ravel()*r*30+seed,su.ravel()*r*30,S.ravel()*L*22],-1),4)
    fur=ss(.35,.85,rd);barkd=.0055*(1-fur)+.0022*plate-.0045*ss(.8,1.,rd)*1.2
    woodd=.0016*fbm(np.stack([cu.ravel()*r*170,su.ravel()*r*170,S.ravel()*L*6.],-1)+seed,4)+.003*fbm(np.stack([cu.ravel()*r*30,su.ravel()*r*30,S.ravel()*L*7.],-1)+seed,3)
    dep=bark*barkd+(1-bark)*woodd
    cen=np.stack([bend*np.sin(np.pi*S.ravel()+seed)*np.sin(seed*5),bend*np.sin(np.pi*S.ravel())*np.cos(seed*5)],-1)
    R=r*base
    def world(R,U,S,cen):return o+X*(S*L)[:,None]+Y*(cen[:,0]+R*np.cos(U))[:,None]+Z*(cen[:,1]+R*np.sin(U))[:,None]
    Uf,Sf=U.ravel(),S.ravel();W=world(R+dep,Uf,Sf,cen)
    bc=np.array(barkcol);n1=fbm(W*28+seed,4)[:,None];col=bc*(.55+1.1*(1-fur))[:,None]*(1+.7*n1)+np.array([.10,.10,.085])*ss(.15,.6,plate)[:,None]*.35
    g=fbm(np.stack([cu.ravel()*r*240,su.ravel()*r*240,S.ravel()*L*7.],-1)+seed,4)[:,None]
    wood=np.array([.50,.31,.16])*(1+.55*g)*(1+.3*n1)
    col=col*bark[:,None]+wood*(1-bark)[:,None]
    # End caps: rings, radial cracks, saw marks.
    nr=46;caps=[];I=np.arange(ns*nu).reshape(ns,nu);J=np.roll(I,-1,1)
    F=[np.stack([I[:-1],J[:-1],J[1:],I[1:]],-1).reshape(-1,4)];V=[W];C=[col];n0=ns*nu;Bk=[np.zeros(ns*nu)]
    for end in(0,1):
        e=0 if end==0 else ns-1;Re=(R+dep).reshape(ns,nu)[e];ce=cen.reshape(ns,nu,2)[e]
        k=np.linspace(1,0.02,nr)[1:,None];rr=k*Re;UU=np.broadcast_to(u,rr.shape);rad=rr/r
        co=np.stack([np.cos(UU)*rad*2.2+seed,np.sin(UU)*rad*2.2,np.full(rr.shape,seed*1.3+end)],-1).reshape(-1,3)
        wob=fbm(co,3).reshape(rr.shape);ring=.5+.5*np.sin((rad+.05*wob)*r*1500+0)
        ck=ridged(np.stack([np.cos(UU)*2.6+seed,np.sin(UU)*2.6,rad*.5+end*4],-1).reshape(-1,3),2).reshape(rr.shape)
        crack=ss(.90,.985,ck)*ss(.12,.4,rad)
        saw=perlin(np.stack([(np.cos(UU)*rr*300),(np.sin(UU)*rr*30),np.full(rr.shape,seed)],-1).reshape(-1,3)).reshape(rr.shape)
        dz=(-.006*crack+.0008*ring+.0006*saw)*(-1 if end==0 else 1)
        Sx=np.broadcast_to(s[e],rr.shape)+dz/L
        V.append(world(rr.ravel(),UU.ravel(),Sx.ravel(),np.broadcast_to(ce,rr.shape+(2,)).reshape(-1,2)))
        heart=ss(.75,.35,rad);cc=(np.array([.56,.37,.20])*(1-heart[...,None])+np.array([.40,.22,.105])*heart[...,None])*(1-.30*ring[...,None])*(1-.85*crack[...,None])*(1+.25*wob[...,None]+.12*saw[...,None])
        cc=np.where((rad>.93*Re/r)[...,None],np.array(barkcol)*.8,cc)
        C.append(cc.reshape(-1,3));Bk.append(np.ones(rr.size))
        g2=np.concatenate([I[e][None],n0+np.arange((nr-1)*nu).reshape(nr-1,nu)]);h2=np.roll(g2,-1,1)
        q=np.stack([g2[:-1],h2[:-1],h2[1:],g2[1:]],-1).reshape(-1,4);F.append(q[:,::-1] if end==0 else q);n0+=(nr-1)*nu
    V=np.concatenate(V);F=np.concatenate(F);C=np.clip(np.concatenate(C),.004,.9);em=np.zeros(len(V));ro=np.full(len(V),.88)
    if char is not None:
        c=np.clip(char(V)+.55*fbm(V*17+seed,4),0,1);c=ss(.25,.6,c)
        ax=((V-o)@X);loc=np.stack([(V-o)@Y,(V-o)@Z],-1)
        wq=np.stack([ax*44,loc[:,0]*84,loc[:,1]*84],-1)+.35*np.stack([fbm(V*60+i*9,2) for i in range(3)],-1)
        w=worley(wq);gap=w[:,1]-w[:,0];crk=1-ss(.02,.22,gap)
        nrm=vnormals(V,F);V=V+nrm*(c*(.0045*(1-crk)-.0055*crk+.0018*fbm(V*120,3)))[:,None]
        ash=ss(.10,.6,fbm(V*22+seed*2+40,4)+.30*(nrm[:,2]))*c
        black=np.array([.012,.011,.0105])*(1+1.2*w[:,2:3]);C=C*(1-c[:,None])+black*c[:,None]
        C=C*(1-.42*ash[:,None]*(1-crk[:,None]))+np.array([.21,.195,.18])*.42*ash[:,None]*(1-crk[:,None])
        hot=np.clip(char(V)-.55,0,1)*2.2
        em=hot*(crk*1.0+.22*ss(.0,.5,fbm(V*30+9,3))*ss(.1,-.7,nrm[:,2]))*ss(-.25,.35,fbm(V*13+seed*5,3))
        ro=np.where(c>.5,.8,ro)
    return V,F,dict(col=C,emit=em)
