# The northern lights: sheets of light standing on the magnetic field a hundred kilometres up, folding and rippling.
# python aurora_film.py test|film
# Along one column of the picture every ray crosses the same line on the ground, so the sum over the depth of the sky
# is a matrix product: light at (distance) times the glow of the air at the height the ray has there.
import numpy as np,sys,math,subprocess
from numba import njit,prange,set_num_threads
from PIL import Image
W,H=1120,800;X0,X1,Y0,Y1=-.84,.84,.0,1.2       # what the film covers, tangents from the horizon
u=X0+(X1-X0)*(np.arange(W)+.5)/W;v=Y1-(Y1-Y0)*(np.arange(H)+.5)/H
D=np.geomspace(75,1500,760);dD=np.gradient(D)
G=np.random.default_rng(4).integers(0,1<<30,4096)
@njit(fastmath=True)
def h3(i,j,k,s):
    n=(i*374761393+j*668265263+k*2147483647+s*1274126177)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffff)/65535.
@njit(fastmath=True)
def vn(x,y,z,s):
    i=math.floor(x);j=math.floor(y);k=math.floor(z);x-=i;y-=j;z-=k;x=x*x*x*(x*(x*6-15)+10);y=y*y*y*(y*(y*6-15)+10);z=z*z*(3-2*z);i=int(i);j=int(j);k=int(k)
    a=h3(i,j,k,s)*(1-x)+h3(i+1,j,k,s)*x;b=h3(i,j+1,k,s)*(1-x)+h3(i+1,j+1,k,s)*x;c=h3(i,j,k+1,s)*(1-x)+h3(i+1,j,k+1,s)*x;d=h3(i,j+1,k+1,s)*(1-x)+h3(i+1,j+1,k+1,s)*x
    return (a*(1-y)+b*y)*(1-z)+(c*(1-y)+d*y)*z
ARCS=np.array([[165.,1.,1.6,.0],[245.,.75,2.2,3.1],[430.,.6,5.,7.7],[760.,.45,9.,1.3]]) # distance km, strength, thickness, seed
@njit(parallel=True,fastmath=True)
def field(u,D,t,F,E):
    for a in prange(len(u)):
        for b in range(len(D)):
            y=D[b];x=u[a]*y
            # Big slow folds, then curls: the sheet is bent by moving noise until it overlaps itself.
            wy=(vn(x/210+3,y/330,t*.045,1)-.5)*250+(vn(x/75,y/120+5,t*.09,2)-.5)*105+(vn(x/27,y/46,t*.17,3)-.5)*30+(vn(x/9,y/17,t*.34,7)-.5)*6
            wx=(vn(x/95+9,y/110,t*.07,4)-.5)*110+(vn(x/30,y/40+2,t*.15,5)-.5)*34
            f=0.;e=0.
            for q in range(4):
                Y,I,w,s=ARCS[q];d=(y+wy-Y+x*.05)/w
                if d>-9 and d<14:
                    L=x+wx
                    ray=vn(L/11.,s,t*.3,14)*.35+vn(L/4.2,s,t*.45,11)*.40+vn(L/1.9,s,t*.7,12)*.25;ray=max(0.,ray*1.9-.45);ray=ray*ray*1.5
                    band=vn(L/85+s,s,t*.10,13);band=max(0.,min(1.,(band-.22)*1.9));band=band*band*(3-2*band)
                    sh=math.exp(-d*d*.5)+(.16*math.exp(-d/5.) if d>0 else .16*math.exp(-d*d*.5))
                    g=I*band*sh*(.42+.75*ray);f+=g;e+=g*(.4+.9*ray)
            F[a,b]=f+.0035*vn(x/160,y/200,t*.05,21);E[a,b]=e
def prof(lo,mid,hi):# a sharp lower edge, a long fade upwards (km)
    z=np.outer(v,D);r=np.maximum(z-lo,0)/(mid-lo);return np.where(z>lo,r*np.exp(1-r)*(z<mid)+(z>=mid)*np.exp(-(z-mid)/hi),0)
path=(dD*1.0)
Pg=(prof(97,108,24)*path).T;Pr=(prof(150,225,75)*path).T;Pv=(prof(90,97,7)*path).T
C=np.array([[.13,1.,.36],[1.,.12,.22],[.80,.30,.95]],np.float32)*np.array([[1.],[.075],[.42]])
def frame(t):
    F=np.empty((W,len(D)),np.float32);E=np.empty_like(F);field(u,D,t,F,E)
    g=F@Pg;r=F@Pr;p=(E*E*.9)@Pv
    return np.stack([g,r,p],-1).transpose(1,0,2)@C/26.
enc=lambda x:(np.sqrt(np.clip(x/3.,0,1))*255)
if sys.argv[1]=='test':
    import time;frame(0.);t0=time.time();fs=[frame(t) for t in (0,3,9,20)];print((time.time()-t0)/4,[round(float(f.max()),2) for f in fs],[round(float(f.mean()),3) for f in fs])
    tone=lambda x:np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2)
    Image.fromarray((np.vstack([np.hstack(fs[:2]),np.hstack(fs[2:])])[::2,::2].clip(0).__mul__(1.).__add__(np.array([.002,.005,.012]))**1).__class__ and (tone(np.vstack([np.hstack(fs[:2]),np.hstack(fs[2:])])[::2,::2]+np.array([.002,.005,.012]))*255).astype(np.uint8)).save('out/aur.jpg',quality=92)
else:
    n=600;m=90;dt=1/20;buf=[]
    rng=np.random.default_rng(1);dith=[rng.random((H,W,3)) for _ in range(8)]
    cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','ultrafast','-qp','4','-pix_fmt','yuv444p','out/aurora_raw.mkv']
    ff=subprocess.Popen(cmd,stdin=subprocess.PIPE);head=[frame(i*dt) for i in range(m)]
    for i in range(m,n):
        f=frame(i*dt)
        if i>=n-m:k=(i-(n-m)+.5)/m;k=k*k*(3-2*k);f=f*(1-k)+head[i-(n-m)]*k
        ff.stdin.write((enc(f)+dith[i%8]).clip(0,255).astype(np.uint8).tobytes())
        if i%60==0:print(i,flush=True)
    ff.stdin.close();ff.wait()
