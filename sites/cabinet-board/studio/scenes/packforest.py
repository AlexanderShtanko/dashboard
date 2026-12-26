# python packforest.py <prev|final> <dist folder>
import numpy as np,sys,os
from PIL import Image
from scipy.ndimage import distance_transform_edt
src,OUT=sys.argv[1:3];os.makedirs(OUT,exist_ok=True);FOG=60
def save(a,name,q):Image.fromarray(a).save(f'{OUT}/{name}.webp',quality=q,method=6);print(name,a.shape,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
enc=lambda x,g:(np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/g)*255+.5).astype(np.uint8)
for s in ('wide','tall'):
    n='prev' if src=='prev' else s
    if not os.path.exists(f'out/forest_{n}_Z.npy'):continue
    D,N,W,Z=[np.load(f'out/forest_{n}_{p}.npy') for p in 'DNWZ'];a=np.clip(D[...,3],0,1);un=1/np.maximum(a,.02)
    f=np.exp(-Z[...,0]*1e3*un/FOG);bad=a<.5;ix=distance_transform_edt(bad,return_distances=False,return_indices=True)
    fill=lambda x:np.where(bad[...,None],(x*un[...,None])[ix[0],ix[1]],x*un[...,None])
    d,m,g=[fill(x[...,:3]) for x in (D,N,W)];m=m.mean(-1);g=g.mean(-1)
    save(enc(d,2.2),s+'-day',84);t=enc(np.stack([m,g,g*0],-1),2.);t[...,2]=f[ix[0],ix[1]]*255;save(t,s+'-light',88)
    k=(a*255+.5).astype(np.uint8);save(np.stack([k]*3,-1),s+'-mask',90)
