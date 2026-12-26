# python packmeadow.py <prev|final> <folder>
import numpy as np,sys,os
from PIL import Image
from scipy.ndimage import distance_transform_edt,gaussian_filter,maximum_filter
src,OUT=sys.argv[1:3];os.makedirs(OUT,exist_ok=True);FOG=40
def save(a,name,q):Image.fromarray(a).save(f'{OUT}/{name}.webp',quality=q,method=6);print(name,a.shape,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
enc=lambda x,g:(np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/g)*255+.5).astype(np.uint8);gray=lambda k:np.stack([(np.clip(k,0,1)*255+.5).astype(np.uint8)]*3,-1)
for s in ('wide','tall'):
    n='prev' if src=='prev' else s
    if not os.path.exists(f'out/meadow_{n}_Z.npy'):continue
    D,N,A,T,Z=[np.load(f'out/meadow_{n}_{p}.npy') for p in 'DNATZ'];a=np.clip(D[...,3],0,1);un=1/np.maximum(a,.02);f=np.exp(-Z[...,0]*1e3*un/FOG);bad=a<.5;ix=distance_transform_edt(bad,return_distances=False,return_indices=True)
    fill=lambda x:np.where(bad[...,None],(x*un[...,None])[ix[0],ix[1]],x*un[...,None]);d,m,g=[fill(x[...,:3]) for x in (D,N,A)];m=m.mean(-1);g=g.mean(-1)
    save(enc(d,2.2),s+'-day',80);t=enc(np.stack([m*2,g*2,g*0],-1),2.);t[...,2]=f[ix[0],ix[1]]*255;save(t,s+'-light',82);save(gray(a),s+'-mask',84)
    w=gaussian_filter(maximum_filter(T[...,0],3),1.5);im=Image.fromarray(gray(w));save(np.array(im.resize((im.width//2,im.height//2),4)),s+'-sway',75)
