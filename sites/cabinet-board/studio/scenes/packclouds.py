# python packclouds.py <folder>
import numpy as np,sys,os
from PIL import Image
from scipy.ndimage import gaussian_filter
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
for i in range(8):
    f=f'out/cloud{i}.npy'
    if not os.path.exists(f):f='out/cloud0.npy'
    S,A,T,D=np.load(f);S,A,T=[gaussian_filter(x,.55) for x in(S,A,T)]
    e=lambda x:np.sqrt(np.clip(x/(1+x),0,1));im=(np.stack([e(S),e(A),1-T],-1)*255+.5).astype(np.uint8)
    n=f'{OUT}/sky{i}.webp';Image.fromarray(im).save(n,quality=82,method=6,use_sharp_yuv=True);print(n[-9:],im.shape,os.path.getsize(n)//1024,'KB')
