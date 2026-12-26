# The floor of the tall picture reaches behind the screen that shapes the sun's patch: it is drawn once more without it.
import sys
from scene import *
c.max_bounces=c.diffuse_bounces=4;ROW=1616
for o in list(bpy.data.objects):
    if o.name.startswith('gobo'):bpy.data.objects.remove(o)
for k in 'LR':
    far=[o for o in LI[k] if o.location.y<-3];LI[k]=[o for o in LI[k] if o not in far]
    for o in far:o.hide_render=True
    for o in LI[k]:
        if o.data.type=='AREA':o.location.z=.85
for o in list(LI['D']):
    if o.data.type=='SUN':LI['D'].remove(o);o.hide_render=True
for p in sys.argv[1]:
    a=np.load(f'out/tall_{p}.npy');camera(1200,2192,2.3,.95);S.render.use_border=S.render.use_crop_to_border=True;S.render.border_min_x=0;S.render.border_max_x=1;S.render.border_min_y=0;S.render.border_max_y=1-(ROW-8)/2192
    render(p,f'out/floor.exr',16);b=load('out/floor.exr')[8:];n=min(len(b),2192-ROW)
    # Same brightness as before where the old floor was right, plank by plank colour from the new one.
    g=np.array([a[ROW+14:ROW+190,:,i].mean()/b[14:190,:,i].mean() for i in range(3)]);print('FLOOR',p,b.shape,g.round(2),flush=True)
    t=np.clip(np.arange(n)/8,0,1)[:,None,None];a[ROW:ROW+n]=a[ROW:ROW+n]*(1-t)+b[:n]*g*t;np.save(f'out/tall_{p}.npy',a)
