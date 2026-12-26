# Fire: air flow with buoyancy around the real logs. One conserved scalar Z (share of wood gas) is carried by the
# flow and thinned by the air; the flame lives where it meets enough oxygen. The glow is summed along the camera rays.
import numpy as np,sys,time,math,os
PR=dict(rate=6.,mix=1.5,bias=.35,gz=13.,vor=2.6,dif=4.);PR.update({k:float(v) for k,v in (a.split('=') for a in os.environ.get('FP','').split(',') if a)})
from numba import njit,prange
from scipy.fft import dctn,idctn
from layout import *
H=float(sys.argv[1]);SEC=float(sys.argv[2]);OUT=sys.argv[3];WARM=float(sys.argv[4]) if len(sys.argv)>4 else 2.
X0,X1,Y0,Y1,Z0,Z1=-.50,.50,.10,.66,FB,FB+1.06
nx,ny,nz=[int(round((b-a)/H)) for a,b in((X0,X1),(Y0,Y1),(Z0,Z1))]
x=X0+(np.arange(nx)+.5)*H;y=Y0+(np.arange(ny)+.5)*H;z=Z0+(np.arange(nz)+.5)*H
X,Y,Z=np.meshgrid(x,y,z,indexing='ij')
sd=np.full(X.shape,9.);
for l in LOGS:
    a,b=np.array(l['p0']),np.array(l['p1']);d=b-a;t=np.clip(((X-a[0])*d[0]+(Y-a[1])*d[1]+(Z-a[2])*d[2])/(d@d),0,1)
    sd=np.minimum(sd,np.sqrt((X-a[0]-t*d[0])**2+(Y-a[1]-t*d[1])**2+(Z-a[2]-t*d[2])**2)-l['r'])
bed=Z-(FB+.055*np.exp(-(X/.30)**4-((Y-.385)/.15)**2))
solid=(sd<0)|(bed<0)|(Y>.645)
near=(np.exp(-((sd-.0085)/.0135)**2)*(sd>-H))
hot=np.exp(-(np.abs(X)/.27)**4)
src=near*hot*(Z<.50)*np.where(Z>.2,1.,.7)+.8*np.exp(-(bed/.021)**2)*(bed>0)*np.exp(-(X/.20)**4-((Y-.37)/.10)**2)
from scipy.ndimage import gaussian_filter
src*=1-.55*((Y<.262)&(Z<.27)) # the face towards the room stays dark: flames come up behind it
src=gaussian_filter(src,.0095/H)
src=np.clip(src*~solid,0,1).astype(np.float32);air=(~solid).astype(np.float32)
@njit(parallel=True,fastmath=True,cache=True)
def samp(f,px,py,pz,o):
    nx,ny,nz=f.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                a=min(max(px[i,j,k],0),nx-1.001);b=min(max(py[i,j,k],0),ny-1.001);c=min(max(pz[i,j,k],0),nz-1.001)
                I=int(a);J=int(b);K=int(c);a-=I;b-=J;c-=K
                o[i,j,k]=((f[I,J,K]*(1-c)+f[I,J,K+1]*c)*(1-b)+(f[I,J+1,K]*(1-c)+f[I,J+1,K+1]*c)*b)*(1-a)+((f[I+1,J,K]*(1-c)+f[I+1,J,K+1]*c)*(1-b)+(f[I+1,J+1,K]*(1-c)+f[I+1,J+1,K+1]*c)*b)*a
@njit(parallel=True,fastmath=True,cache=True)
def back(u,v,w,s,px,py,pz):
    nx,ny,nz=u.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):px[i,j,k]=i-s*u[i,j,k];py[i,j,k]=j-s*v[i,j,k];pz[i,j,k]=k-s*w[i,j,k]
@njit(parallel=True,fastmath=True,cache=True)
def mac(f,f1,f2,px,py,pz,o):
    nx,ny,nz=f.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                a=min(max(px[i,j,k],0),nx-1.001);b=min(max(py[i,j,k],0),ny-1.001);c=min(max(pz[i,j,k],0),nz-1.001);I=int(a);J=int(b);K=int(c)
                lo=1e9;hi=-1e9
                for p in range(2):
                    for q in range(2):
                        for r in range(2):
                            g=f[I+p,J+q,K+r];lo=min(lo,g);hi=max(hi,g)
                o[i,j,k]=min(max(f1[i,j,k]+.5*(f[i,j,k]-f2[i,j,k]),lo),hi)
S=(nx,ny,nz);new=lambda:np.zeros(S,np.float32)
px,py,pz,qx,qy,qz,t1,t2=[new() for _ in range(8)]
J=dict(parallel=True,fastmath=True,cache=True)
# Staggered grid: u[i], v[j], w[k] sit on the low faces of the cells; vf is the open front, wt the open top.
@njit(**J)
def trace(u,v,w,wt,s,kind,px,py,pz):
    nx,ny,nz=u.shape
    for i in prange(nx):
        i1=min(i+1,nx-1);i0=max(i-1,0)
        for j in range(ny):
            j1=min(j+1,ny-1);j0=max(j-1,0)
            for k in range(nz):
                k1=min(k+1,nz-1);k0=max(k-1,0)
                if kind==0:a=u[i,j,k];b=.25*(v[i,j,k]+v[i0,j,k]+v[i,j1,k]+v[i0,j1,k]);c=.25*(w[i,j,k]+w[i0,j,k]+w[i,j,k1]+w[i0,j,k1])
                elif kind==1:a=.25*(u[i,j,k]+u[i1,j,k]+u[i,j0,k]+u[i1,j0,k]);b=v[i,j,k];c=.25*(w[i,j,k]+w[i,j0,k]+w[i,j,k1]+w[i,j0,k1])
                elif kind==2:a=.25*(u[i,j,k]+u[i1,j,k]+u[i,j,k0]+u[i1,j,k0]);b=.25*(v[i,j,k]+v[i,j1,k]+v[i,j,k0]+v[i,j1,k0]);c=w[i,j,k]
                else:a=.5*(u[i,j,k]+u[i1,j,k]);b=.5*(v[i,j,k]+v[i,j1,k]);c=.5*(w[i,j,k]+w[i,j,k1])
                px[i,j,k]=i-s*a;py[i,j,k]=j-s*b;pz[i,j,k]=k-s*c
def advect(u,v,w,wt,cs,s):
    o=[]
    for kind,fs in((0,[u]),(1,[v]),(2,[w]),(3,cs)):
        trace(u,v,w,wt,s,kind,px,py,pz);trace(u,v,w,wt,-s,kind,qx,qy,qz)
        for f in fs:samp(f,px,py,pz,t1);samp(t1,qx,qy,qz,t2);r=new();mac(f,t1,t2,px,py,pz,r);o.append(r)
    return o
from scipy.fft import dct,idct,dst
e2=lambda n:2-2*np.cos(np.pi*np.arange(n)/n)
e4=lambda n:2-2*np.cos(np.pi*(np.arange(n)+.5)/n)
lam=(e2(nx)[:,None,None]+e4(ny)[None,:,None]+e4(nz)[None,None,:]).astype(np.float32)
K=dict(norm='ortho',workers=4)
def fw(a):return dct(dst(dct(a,4,axis=2,**K),4,axis=1,**K),2,axis=0,**K)
def bw(a):return dct(dst(idct(a,2,axis=0,**K),4,axis=1,**K),4,axis=2,**K)
@njit(**J)
def div(u,v,w,wt,o):
    nx,ny,nz=u.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):o[i,j,k]=(u[i+1,j,k] if i<nx-1 else 0.)-u[i,j,k]+(v[i,j+1,k] if j<ny-1 else 0.)-v[i,j,k]+(w[i,j,k+1] if k<nz-1 else wt[i,j])-w[i,j,k]
@njit(**J)
def grad(p,u,v,w,wt,air):
    nx,ny,nz=u.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                u[i,j,k]=(u[i,j,k]-p[i,j,k]+p[i-1,j,k])*air[i,j,k]*air[i-1,j,k] if i else 0.
                v[i,j,k]=(v[i,j,k]-p[i,j,k]+p[i,j-1,k])*air[i,j,k]*air[i,j-1,k] if j else v[i,j,k]-2*p[i,j,k]
                w[i,j,k]=(w[i,j,k]-p[i,j,k]+p[i,j,k-1])*air[i,j,k]*air[i,j,k-1] if k else 0.
            wt[i,j]+=2*p[i,j,nz-1]
@njit(**J)
def confine(u,v,w,e,dt,m,cx,cy,cz):
    nx,ny,nz=u.shape
    for i in prange(1,nx-1):
        for j in range(1,ny-1):
            for k in range(1,nz-1):
                cx[i,j,k]=.25*(w[i,j+1,k]-w[i,j-1,k]+w[i,j+1,k+1]-w[i,j-1,k+1]-v[i,j,k+1]+v[i,j,k-1]-v[i,j+1,k+1]+v[i,j+1,k-1])
                cy[i,j,k]=.25*(u[i,j,k+1]-u[i,j,k-1]+u[i+1,j,k+1]-u[i+1,j,k-1]-w[i+1,j,k]+w[i-1,j,k]-w[i+1,j,k+1]+w[i-1,j,k+1])
                cz[i,j,k]=.25*(v[i+1,j,k]-v[i-1,j,k]+v[i+1,j+1,k]-v[i-1,j+1,k]-u[i,j+1,k]+u[i,j-1,k]-u[i+1,j+1,k]+u[i+1,j-1,k])
                m[i,j,k]=math.sqrt(cx[i,j,k]**2+cy[i,j,k]**2+cz[i,j,k]**2)
    for i in prange(2,nx-2):
        for j in range(2,ny-2):
            for k in range(2,nz-2):
                a=m[i+1,j,k]-m[i-1,j,k];b=m[i,j+1,k]-m[i,j-1,k];c=m[i,j,k+1]-m[i,j,k-1];l=math.sqrt(a*a+b*b+c*c)+1e-3;a/=l;b/=l;c/=l
                u[i,j,k]+=dt*e*(b*cz[i,j,k]-c*cy[i,j,k]);v[i,j,k]+=dt*e*(c*cx[i,j,k]-a*cz[i,j,k]);w[i,j,k]+=dt*e*(a*cy[i,j,k]-b*cx[i,j,k])
@njit(parallel=True,fastmath=True,cache=True)
def diffuse(f,k,o):
    nx,ny,nz=f.shape
    for i in prange(nx):
        for j in range(ny):
            for l in range(nz):
                o[i,j,l]=f[i,j,l]+k*(f[min(i+1,nx-1),j,l]+f[max(i-1,0),j,l]+f[i,min(j+1,ny-1),l]+f[i,max(j-1,0),l]+f[i,j,min(l+1,nz-1)]+f[i,j,max(l-1,0)]-6*f[i,j,l])
ZST=.13
@njit(parallel=True,fastmath=True,cache=True)
def react(q,age,w,src,air,sup,dt,gz,rate,mix):
    nx,ny,nz=q.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                s=q[i,j,k];T=s/ZST if s<ZST else max(0.,1-(s-ZST)/(1-ZST)*.55)
                a=age[i,j,k]
                w[i,j,k]+=dt*gz*T*math.exp(-a*.9);age[i,j,k]=a+dt
                f=src[i,j,k]*sup[i,j]*dt*rate
                if f>0:
                    f=min(f,1.);q[i,j,k]=s+(1-s)*f;age[i,j,k]=a*(1-f)
                q[i,j,k]*=air[i,j,k]*(1-dt*mix)
# Where a ray of the camera enters behind a log, its glow is hidden. Depth is sampled by the log distances themselves.
PXW,PXH=int(round((X1-X0)*640)),int(round((Z1-Z0)*640))
@njit(parallel=True,fastmath=True,cache=True)
def shoot(q,age,ymap,o,nx,ny,nz,H,X0,Y0,Z0,CY,CZ,rx0,rx1,rz0,rz1):
    h,w=o.shape;ns=int(ny*1.0)
    for r in prange(h):
        for c in range(w):
            tx=rx0+(rx1-rx0)*(c+.5)/w;tz=rz1-(rz1-rz0)*(r+.5)/h;s=0.
            for n in range(ns):
                Y=Y0+(n+.5)*H;t=(Y-CY)/(-CY);a=(tx*t-X0)/H-.5;b=n+0.;e=(CZ+(tz-CZ)*t-Z0)/H-.5
                if a<0 or e<0 or a>=nx-1.001 or e>=nz-1.001:continue
                I=int(a);K=int(e);J=n;fa=a-I;fe=e-K
                if Y>ymap[r,c]:break
                z=(q[I,J,K]*(1-fe)+q[I,J,K+1]*fe)*(1-fa)+(q[I+1,J,K]*(1-fe)+q[I+1,J,K+1]*fe)*fa
                if z<ZST*.62:continue
                g=(age[I,J,K]*(1-fe)+age[I,J,K+1]*fe)*(1-fa)+(age[I+1,J,K]*(1-fe)+age[I+1,J,K+1]*fe)*fa
                # Soot glows on the rich side of the flame front, fades deeper in the gas and as it cools.
                k=(z-ZST*.62)/(ZST*.9);k=min(k,1.);k=k*k*(3-2*k);rich=math.exp(-max(0.,z-.30)*3.0);soot=1-math.exp(-g*9.)
                s+=k*rich*(.10+.9*soot)*math.exp(-g*1.15)
            o[r,c]=s*H
if __name__=='__main__':
    RX0,RX1,RZ0,RZ1=-.46,.46,FB+.00,FB+1.0 # the picture's rectangle on the plane y=0
    W_,H_=512,560
    from PIL import Image
    YM=np.array(Image.fromarray(np.load('out/ymap.npy')).resize((W_*2,H_*2),0))[::2,::2]
    u,v,w,q,age=[new() for _ in range(5)];wt=np.zeros((nx,ny),np.float32);m,cx,cy,cz,tmp=[new() for _ in range(5)];sol=solid.astype(np.float32)
    dt=1/60;fr=[];n=int((WARM+SEC)*60);t0=time.time();rs=np.random.default_rng(2)
    ph=rs.random((9,3))*6.28
    XX,YY=X[:,:,0],Y[:,:,0]
    for it in range(n):
        T=it*dt;sup=np.zeros((nx,ny),np.float32)+np.float32(PR['bias'])
        for k in range(9):sup+=.19*np.sin(XX*(9+3*k)*np.cos(ph[k,2])+YY*(7+4*k)*np.sin(ph[k,2])+T*(.6+.55*k)*(1 if k%2 else -1)+ph[k,0])
        cw=src.sum(2);sup+=PR['bias']-(sup*cw).sum()/cw.sum() # tongues wander, the fire as a whole burns evenly
        sup=np.clip(sup,0,1.5).astype(np.float32)
        react(q,age,w,src,air,sup,dt,PR['gz'],PR['rate'],PR['mix'])
        w-=.10*dt*w;u+=(dt*(.35*np.sin(T*.9)+.25*np.sin(T*2.3+1))).__float__()*(q>.05)
        v-=np.float32(dt*.25)*(q>.05) # a little draught
        confine(u,v,w,PR['vor'],dt,m,cx,cy,cz)
        for _ in range(3):div(u,v,w,wt,tmp);p=bw(-fw(tmp)/lam).astype(np.float32);grad(p,u,v,w,wt,air)
        for a in(u,v,w):np.clip(a,-3.2,3.6,out=a)
        n4=max(3,int(.03/H));u[:,:n4]*=.93;v[:,:n4]*=.93;w[:,:n4]*=.93;v[:,0]*=.8;u[:,:,-n4:]*=.95;v[:,:,-n4:]*=.95
        wt[:]=np.clip(wt,0,3.5);w[:,:,-1]=np.maximum(w[:,:,-1],0)
        u,v,w,q,age=advect(u,v,w,wt,[q,age],dt/H)
        diffuse(q,min(.16,PR['dif']*1e-4*dt/H**2),tmp);q,tmp=tmp,q
        # air mixes in at the open sides
        if it%2==1 and it>=WARM*60:
            o=np.zeros((H_,W_),np.float64);shoot(q,age,YM,o,nx,ny,nz,H,X0,Y0,Z0,CAM['y'],CAM['z'],RX0,RX1,RZ0,RZ1);fr.append(o.astype(np.float16))
        if it%60==59 and fr:np.save(OUT.replace('.npy','_part.npy'),np.array(fr[-30:]))
        if it%60==59:print(it+1,n,round(time.time()-t0,1),'w',float(w.max()),float(np.abs(u).max()),'q',float(q.mean()),flush=True)
    np.save(OUT,np.array(fr))
