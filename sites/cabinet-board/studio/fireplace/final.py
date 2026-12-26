# Final pictures. python final.py wide|tall|embers
import sys
from scene import *
k=sys.argv[1];c.max_bounces=c.diffuse_bounces=4;S.render.use_border=False
def go(p,W,H,w,z,spp,name):
    camera(W,H,w,z);render(p,f'out/{name}.exr',spp);np.save(f'out/{name}.npy',load(f'out/{name}.exr'));print('DONE',name,flush=True)
if k=='wide':
    for p in sys.argv[2] if len(sys.argv)>2 else 'DLRC':go(p,2560,1440,3.62,.735,40 if p=='D' else 18,'wide_'+p)
if k=='tall':
    for p in 'DLRC':go(p,1200,2192,2.3,.95,18,'tall_'+p)
if k=='embers':go('E',900,450,1.24,.29,110,'embers')
