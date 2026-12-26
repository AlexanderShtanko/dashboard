# python packland.py <aurora|stars> <prev|final> <dist folder>
import numpy as np,sys,os
from PIL import Image
from scipy.ndimage import binary_dilation
K,src,OUT=sys.argv[1:4];os.makedirs(OUT,exist_ok=True);FOG={'aurora':15000,'stars':9000}[K]
def save(a,name,q):Image.fromarray(a).save(f'{OUT}/{name}.webp',quality=q,method=6);print(name,a.shape,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
enc=lambda x,g:(np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/g)*255+.5).astype(np.uint8)
for s in ('wide','tall'):
    n='prev' if src=='prev' else s
    if not os.path.exists(f'out/land_{K}_{n}_Z.npy'):continue
    D,M,G,Z=[np.load(f'out/land_{K}_{n}_{p}.npy') for p in 'DMGZ'];a=np.clip(D[...,3],0,1);un=1/np.maximum(a,.02)
    z=Z[...,0]*1e4*un;far=binary_dilation((z>11500)&(a>.02),iterations=7)&((z>11500)|(a<.97));a=np.where(far,0,a);f=np.exp(-z/FOG);mask=a
    # Colours are carried past the edge of the land, so that no dark rim shows against the sky.
    from scipy.ndimage import distance_transform_edt
    bad=a<.5;ix=distance_transform_edt(bad,return_distances=False,return_indices=True)
    fill=lambda x:np.where(bad[...,None],(x*un[...,None])[ix[0],ix[1]],x*un[...,None])
    d,m,g=[fill(x[...,:3]) for x in (D,M,G)]
    save(enc(d,2.2),s+'-day',86);m=m.mean(-1);g=g.mean(-1);t=enc(np.stack([g,m,g*0],-1),2.);t[...,2]=f[ix[0],ix[1]]*255;save(t,s+'-light',88)
    k=(mask*255+.5).astype(np.uint8);save(np.stack([k]*3,-1),s+'-mask',90)

# The Milky Way itself.
if K=='stars' and os.path.exists('out/sky.npy'):save(enc(np.load('out/sky.npy')[...,:3],2.2),'sky',80)
