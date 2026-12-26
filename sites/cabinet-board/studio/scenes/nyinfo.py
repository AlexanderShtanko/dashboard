# What the page needs to know besides the light: where every bulb is on both pictures, and where the open air shows through the window.
import sys;sys.argv=['newyear.py','none']
exec(open('newyear.py').read())
import json;from PIL import Image
info={}
for k,a in(('wide',(2560,1440,4.9,.985)),):
    camera(*a);bpy.context.view_layer.update()
    info[k]=dict(bulbs=visible(),chain=[project(p) for p in CH],star=project(STAR),candles=[project(p) for p in CND],glass=[project((GX-GW/2,FY,GZ-GH/2)),project((GX+GW/2,FY,GZ+GH/2))])
    if k=='wide':
        (x0,z0),(x1,z1)=info[k]['glass'];n=144;m=n*(z1-z0)/(x1-x0);m=int(m);A=np.zeros((m,n),np.uint8);dg=bpy.context.evaluated_depsgraph_get()
        o=mathutils.Vector((0,CAMP['y'],CAMP['z']))
        for j in range(m):
            for i in range(n):
                p=mathutils.Vector((x0+(x1-x0)*(i+.5)/n,0,z1+(z0-z1)*(j+.5)/m));d=(p-o).normalized();s=o.copy();far=True
                for _ in range(6):
                    hit,loc,nn,ix,ob,_m=S.ray_cast(dg,s,d)
                    if not hit or loc.y>FY+.25:break
                    if ob.name.startswith('glass') or 'glass' in ''.join(q.name for q in ob.data.materials if q):s=loc+d*.002;continue
                    far=False;break
                A[j,i]=255*far
        Image.fromarray(A).save('out/ny_glass.png');print('open',A.mean()/255,A.shape)
json.dump(info,open('out/nyinfo.json','w'))
