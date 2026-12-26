# Two views through the window: sharp for the drops, and out of focus for the glass between them. python packcity.py <folder>
import numpy as np,sys,os
from PIL import Image
from scipy.signal import fftconvolve
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
def save(x,name,q):
    x=np.maximum(x,0);Image.fromarray(((x/(1+x))**(1/2.2)*255+.5).clip(0,255).astype(np.uint8)).save(f'{OUT}/{name}.webp',quality=q,method=6);print(name,x.shape,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
def disc(R,ss=8):# the iris: nearly round, with a slightly brighter rim like a real lens
    n=int(R+2)*2+1;g=(np.arange(n*ss)+.5)/ss-n/2;x,y=np.meshgrid(g,g);d=np.hypot(x,y);a=np.arctan2(y,x);rim=R*(1-.022*(1-np.cos(8*a)));k=(d<rim)*(.82+.32*(d/R)**3);k=k.reshape(n,ss,n,ss).mean((1,3));return k/k.sum()
for t in('day','night'):
    x=np.load(f'out/city_{t}.npy');W=x.shape[1]
    save(np.stack([np.asarray(Image.fromarray(x[...,i]).resize((1024,576),Image.BOX)) for i in range(3)],-1),t+'-sharp',82)
    R=W*(.021 if t=='night' else .015);k=disc(R);p=int(R)+2;y=np.pad(np.minimum(x,60),((p,p),(p,p),(0,0)),'edge');b=np.stack([fftconvolve(y[...,i],k,'same') for i in range(3)],-1)[p:-p,p:-p]
    b=np.stack([np.asarray(Image.fromarray(b[...,i].astype(np.float32)).resize((1280,720),Image.LANCZOS)) for i in range(3)],-1);save(b,t+'-soft',86)
    if t=='night':Image.fromarray(((np.clip((b*(2.51*b+.03))/(b*(2.43*b+.59)+.14),0,1))**(1/2.2)*255).astype(np.uint8)).save('out/bokeh.jpg')
