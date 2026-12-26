# The Milky Way as a long exposure shows it: clouds of unresolved stars, lanes of dust in front of them, pink hydrogen.
# python milky.py [scale]  → out/sky.npy, a plane tangent to the sky: x −1.05…1.05, y −0.42…1.52 (tangents, horizon at 0)
import numpy as np,sys
from geo import fbm,ridged,ss
from scipy.ndimage import gaussian_filter,zoom
from PIL import Image
k=float(sys.argv[1]) if len(sys.argv)>1 else 1.;W=int(2432*k);X0,X1,Y0,Y1=-1.05,1.05,-.42,1.52;H=int(W*(Y1-Y0)/(X1-X0))
x=X0+(X1-X0)*(np.arange(W)+.5)/W;y=Y1-(Y1-Y0)*(np.arange(H)+.5)/H;x,y=np.meshgrid(x,y)
d=np.stack([x,np.ones_like(x),y],-1);d/=np.linalg.norm(d,axis=-1,keepdims=True)
# The plane of the galaxy: its core stands low on the right, the band climbs to the upper left.
core=np.array([.34,1,.20]);core/=np.linalg.norm(core);far=np.array([-.62,1,1.15]);n=np.cross(core,far);n/=np.linalg.norm(n);e=np.cross(n,core)
b=np.arcsin(np.clip(d@n,-1,1));l=np.arctan2(d@e,d@core)
def N(s,o,seed,f=fbm,g=.5,st=1.):return f((d*[1,1,1]*s+np.outer(l.ravel()*0,np.ones(3)).reshape(d.shape)+seed).reshape(-1,3),o,g).reshape(b.shape)
warp=N(3.2,5,11.)*.055+N(9,4,31.)*.018;bb=b+warp
bul=np.exp(-(l/.38)**2)
w=.085+.075*bul
band=np.exp(-(np.abs(bb)/w)**1.35);wide=np.exp(-(np.abs(b)/(.30+.16*bul))**1.5)
clouds=np.clip(.75+1.5*N(5,7,3.,g=.58),.1,3)
glow=(band*(.75+1.9*bul)*clouds+wide*.11)
# Dust: filaments that branch off the middle of the band.
r1=N(4.2,8,51.,ridged,.55);r2=N(11,7,71.,ridged,.55);f1=N(6.5,8,91.,g=.6)
r1=(r1-r1.mean())/r1.std();r2=(r2-r2.mean())/r2.std();f1=f1/f1.std()
mid=np.exp(-((bb+.012+.02*np.sin(l*5))/(.040+.022*bul))**2);side=np.exp(-(bb/(.15+.07*bul))**2)
dust=mid*(1.75+.95*f1+.75*r1+.5*r2)+side*np.clip(.55*r1+.40*r2+.55*f1-.15,0,None)
dust=np.clip(dust,0,None)*1.05
ext=np.exp(-dust[...,None]*np.array([.62,.95,1.45]))    # dust reddens what it dims
col=np.array([1.,.83,.66])*(bul*.85+.15)[...,None]+np.array([.72,.84,1.05])*(1-bul)[...,None]*.85
sky=glow[...,None]*col*ext
# Hydrogen clouds along the band.
rng=np.random.default_rng(8)
for i in range(26):
    L=rng.normal()*.55;B=rng.normal()*.035;s=.006+.02*rng.random()**2;q=((l-L)**2+(bb-B)**2)/s**2;m=np.exp(-np.minimum(q,60)*np.clip(1+1.2*f1,.25,3.4))
    sky+=m[...,None]*np.array([.62,.13,.24])*(.35+.5*rng.random())*np.exp(-dust*.3)[...,None]
# The stars too faint to be told apart, and those that just can.
lam=(glow*np.exp(-dust*.9)*.95+.06);px=(W/2432)
grain=np.zeros((H,W,3))
for amp,dens,sg in((.10,.16,.55),(.30,.035,.62),(.95,.006,.7),(2.6,.0011,.8)):
    s=(rng.random((H,W))<dens*np.clip(lam,0,1.6)/px**2)*(rng.random((H,W))**2*1.6+.3)*amp;s=gaussian_filter(s,sg*max(px,.6))*3.
    t=rng.random((H,W));t=gaussian_filter(t,1.4);t=(t-t.mean())/t.std()
    grain+=s[...,None]*np.clip(np.stack([1+.28*t,1+.02*t,1-.30*t],-1),.3,2)
sky=sky*.80+grain*.55
np.save('out/sky.npy',sky.astype(np.float32));print(sky.shape,np.percentile(sky,[5,50,90,99,99.9]).round(3))
tone=lambda x:np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2)
v=sky*.32+np.array([.010,.014,.022]);Image.fromarray((tone(v)*255).astype(np.uint8)).resize((1000,int(1000*H/W)),1).save('out/sky.jpg',quality=93)
