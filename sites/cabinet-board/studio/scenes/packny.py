# python packny.py <folder>
import numpy as np,sys,os,json
from PIL import Image
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
def save(a,name,q):Image.fromarray(a).save(f'{OUT}/{name}.webp',quality=q,method=6);print(name,a.shape,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
enc=lambda x:(np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/2.2)*255+.5).astype(np.uint8)
for k in('wide','tall'):
    D,A,B,K,S=[np.load(f'out/ny{k}_{p}.npy') for p in 'DABKS'];G=A+B+K+S
    save(enc(D),k+'-day',86);save(enc(G),k+'-glow',87)
    y=lambda a:a@np.array([.35,.5,.15],np.float32)+1e-6;t=y(G)+3e-6;m=np.stack([y(A)/t,y(B)/t,y(K)/t],-1);im=Image.fromarray((np.clip(m,0,1)*255).astype(np.uint8));save(np.array(im.resize((im.width//2,im.height//2),4)),k+'-mix',86)
    if k=='wide':
        # Outside the window none of the room's light arrives: that is how the open air is told from the frame.
        H,W=t.shape;(x0,z0),(x1,z1)=json.load(open('out/ny.json'))['glass'];X=lambda v:int(round((v+2.45)/4.9*W));Z=lambda v:int(round((.985+4.9*9/32-v)/2.75625*H))
        q=(G.sum(-1)/(D.sum(-1)+1e-4))[Z(z1):Z(z0),X(x0):X(x1)];o=1-np.clip((q-.010)/.02,0,1);save(np.stack([(o*255).astype(np.uint8)]*3,-1),'glass',88)
