# Fair-weather cumulus as a volume of droplets: sunlight is followed into the cloud, scattered, and followed out to the lens.
# python clouds.py test|final     Eight moments of the same sky, a few seconds of time-lapse apart.
import numpy as np,sys,math,time
from numba import njit,prange
from PIL import Image
@njit(fastmath=True,inline='always')
def gr(i,j,k,x,y,z):
    n=(i*374761393+j*668265263+k*1440662683)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;h=(n^(n>>16))&15
    u=x if h<8 else y;v=y if h<4 else (x if h==12 or h==14 else z);return (u if h&1==0 else -u)+(v if h&2==0 else -v)
@njit(fastmath=True)
def pn(x,y,z):
    i=math.floor(x);j=math.floor(y);k=math.floor(z);x-=i;y-=j;z-=k;i=int(i);j=int(j);k=int(k)
    u=x*x*x*(x*(x*6-15)+10);v=y*y*y*(y*(y*6-15)+10);w=z*z*z*(z*(z*6-15)+10)
    a=gr(i,j,k,x,y,z);a+=u*(gr(i+1,j,k,x-1,y,z)-a);b=gr(i,j+1,k,x,y-1,z);b+=u*(gr(i+1,j+1,k,x-1,y-1,z)-b);a+=v*(b-a)
    c=gr(i,j,k+1,x,y,z-1);c+=u*(gr(i+1,j,k+1,x-1,y,z-1)-c);d=gr(i,j+1,k+1,x,y-1,z-1);d+=u*(gr(i+1,j+1,k+1,x-1,y-1,z-1)-d);c+=v*(d-c);return a+w*(c-a)
BASE=1250.;TOP=3300.
@njit(fastmath=True)
def cover(x,y,t):# how tall the cloud above this spot of ground is, 0…1
    c=pn(x/4300+7.3,y/4300+1.7,t*.05)*.62+pn(x/1900+3.1,y/1900+9.2,t*.09)*.42+pn(x/820,y/820+4.4,t*.15)*.20
    return c*1.25-.085
@njit(fastmath=True)
def dens(x,y,z,t,octv):
    c=cover(x,y,t)
    if c<=0.:return 0.
    if c>.62:c=.62
    H=350.+2700.*c;h=(z-BASE)/H
    if h<-.03 or h>1.45:return 0.
    s=c*3.1*(1.-h**1.8 if h>0 else 1.+h*20.)-.30-1.3*max(0.,1.-c/.15)**2 # bulging towers with flat feet, thinning out at the edge
    if s<-.95:return 0.
    a=.52;f=1/520.;zz=z-t*42.;w=0.                             # the air in a cloud boils upwards
    px=x*.8+y*.6+311.;py=y*.8-x*.6+977.;pz=zz
    for o in range(octv):
        w+=a*(abs(pn(px*f+o*7.7,py*f+t*.02,pz*f))*2.3-.52);a*=.52;f*=2.13;qx=px*.36+py*.48-pz*.8;qy=px*-.8+py*.6;pz=px*.48+py*.64+pz*.6;px=qx;py=qy
    s+=w*(.55+.75*min(1.,max(0.,h)*1.6))
    if s<=0.:return 0.
    return min(1.,s*2.1)*(.55+.45*min(1.,max(0.,h)*3))
SUN=np.array([.62,.28,.735]);SUN/=np.linalg.norm(SUN)
@njit(parallel=True,fastmath=True)
def render(W,H,x0,x1,y0,y1,t,wind,S,A,T,D,steps,sun):
    sg=.030 # extinction, 1/m
    for j in prange(H):
        for i in range(W):
            ax=x0+(x1-x0)*(i+.5)/W;ay=y1-(y1-y0)*(j+.5)/H;n=math.sqrt(ax*ax+1+ay*ay);dx=ax/n;dy=1/n;dz=ay/n
            ta=BASE*.985/dz;tb=min(TOP/dz,30000.)
            if ta>=tb:T[j,i]=1.;D[j,i]=30000;continue
            ds=(tb-ta)/steps;ds=min(ds,150.+ta*.010);jit=52.9829189*((.06711056*i+.00583715*j)%1.);jit-=math.floor(jit)
            q=ta+ds*jit;tr=1.;s=0.;a=0.;dd=0.;ww=0.;mu=dx*sun[0]+dy*sun[1]+dz*sun[2];empty=0;fine=ds*.17
            octv=6 if ta<9000 else 5
            while q<tb and tr>.012:
                x=dx*q-wind*t;y=dy*q;z=dz*q
                r=dens(x,y,z,t,octv)
                if r<=0.:
                    empty+=1;q+=ds if empty>6 else fine
                    continue
                if empty>6:q-=ds*.8;empty=0;continue
                empty=0
                tau=0.;l=0.;st=22.
                for m in range(7):
                    l+=st*.5;tau+=dens(x+sun[0]*l,y+sun[1]*l,z+sun[2]*l,t,octv-1 if m<3 else 3)*st*sg;l+=st*.5;st*=1.75
                e=r*sg*fine;at=math.exp(-e);L=0.;aa=1.;bb=1.;g=.80
                for o in range(4):
                    ph=.72*(1-g*g)/(1+g*g-2*g*mu)**1.5+.28*(1-.0625)/(1+.0625+.5*mu)**1.5
                    L+=aa*ph*math.exp(-tau*bb);aa*=.56;bb*=.36;g*=.5
                hh=min(1.,max(0.,(z-BASE)/1100.));amb=(.42+.58*hh)*(1.-.55*min(1.,r))
                k=tr*(1-at);s+=k*L;a+=k*amb;dd+=k*q;ww+=k;tr*=at;q+=fine
            S[j,i]=s;A[j,i]=a;T[j,i]=tr;D[j,i]=dd/ww if ww>1e-4 else ta
def frame(W,H,rect,t,steps=90,wind=26.):
    S,A,T,D=[np.zeros((H,W),np.float32) for _ in range(4)];render(W,H,rect[0],rect[0]+rect[2],rect[1],rect[1]+rect[3],t,wind,S,A,T,D,steps,SUN);return S,A,T,D
RECT=(-.86,.02,1.72,1.40)
if __name__=='__main__':
    # The wind moves on 8 seconds from one moment to the next, the clouds themselves change slower than that.
    AIR=lambda i:36.+i*1.3;WIND=lambda i:26.*(float(START)+i*8.)/AIR(i)
    START=sys.argv[2] if len(sys.argv)>2 else -60
    if sys.argv[1]=='final':
        W=2048;H=int(W*RECT[3]/RECT[2])
        for i in range(8):
            t0=time.time();a=frame(W,H,RECT,AIR(i),110,WIND(i));np.save(f'out/cloud{i}.npy',np.stack(a).astype(np.float32));print('DONE cloud',i,time.time()-t0,flush=True)
    if sys.argv[1]=='sheet':
        rows=[]
        for i in(0,1,4,7):
            S,A,T,D=frame(400,325,RECT,AIR(i),70,WIND(i));x=(S*1.+A*.4)[...,None]*np.array([1.,.97,.93])+T[...,None]*np.array([.12,.27,.6]);rows.append((np.clip(x/(1+x)*1.5,0,1)**(1/2.2)*255).astype(np.uint8))
        Image.fromarray(np.vstack([np.hstack(rows[:2]),np.hstack(rows[2:])])).save(f'out/cs{START}.jpg',quality=90)
    if sys.argv[1]=='test':
        r=(-.7,.02,1.4,.7875);frame(16,9,r,0.);t0=time.time();S,A,T,D=frame(800,450,r,float(sys.argv[2]) if len(sys.argv)>2 else 0.);print('s',time.time()-t0,[round(float(np.percentile(x,97)),2) for x in(S,A)],(1-T).mean())
        y=(r[1]+r[3]*(1-(np.arange(450)+.5)/450))[:,None,None];sky=np.array([.115,.27,.66])*(1-np.exp(-y*2.4)*.0)*.9+np.array([.50,.56,.50])*np.exp(-y*4.6);S,A,T,D=[x[...,None] for x in(S,A,T,D)]
        f=np.exp(-D/26000);c=(S*np.array([1.,.95,.86])*1.25+A*np.array([.36,.48,.70])*.95);x=(c*f+(1-f)*(1-T)*np.array([.60,.72,.86]))+T*sky
        tone=lambda x:(np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2)*255).astype(np.uint8);Image.fromarray(tone(x*.8)).save('out/cl.jpg',quality=93)
