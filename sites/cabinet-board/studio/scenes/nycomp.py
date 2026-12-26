import numpy as np,sys
from PIL import Image
P={p:np.load(f'out/{sys.argv[1]}_{p}.npy') for p in 'DABKS'}
def tone(x):return np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)
enc=lambda x:(np.clip(x,0,1)**(1/2.2)*255).astype(np.uint8)
gl=P['A']+P['B']+P['K']+P['S'];T=np.array([.40,.62,1.25])
Image.fromarray(np.vstack([enc(tone(P['D']*1.35+gl*.4)),enc(tone(P['D']*.05*T+gl))])).save('out/ny.jpg',quality=92)
for p in P:print(p,P[p].mean((0,1)).round(3))
