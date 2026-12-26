# The second half of stills.cjs: screenshots → WebP stills and 144×80 previews, and the two page colours of the scene.
import os,sys
from PIL import Image
key,out,dist=sys.argv[1:4]
CROP={'newyear':(.5,.45,.62),'snow':(.56,.62,.62),'rain':(.5,.5,.8),'aquarium':(.5,.5,.8),'aurora':(.55,.35,.8),'stars':(.62,.42,.8),'fireflies':(.5,.62,.8),'clouds':(.5,.5,.8)}
for theme,name in(('light','day'),('dark','night')):
    for shape in('wide','tall'):
        source=f'{out}/still-{key}-{shape}-{theme}.png'
        if not os.path.exists(source):continue
        im=Image.open(source).convert('RGB');im.save(f'{dist}/{shape}-still-{name}.webp',quality=74,method=6)
        if shape=='wide':
            w,h=im.size;x,y,k=CROP[key];ch=int(h*k);cw=int(ch*1.8)
            if cw>w:cw=w;ch=int(w/1.8)
            left=min(max(int(x*w-cw/2),0),w-cw);top=min(max(int(y*h-ch/2),0),h-ch)
            im.crop((left,top,left+cw,top+ch)).resize((144,80),Image.LANCZOS).save(f'{dist}/swatch-{name}.webp',quality=84,method=6)
            hexa=lambda box:'#%02x%02x%02x'%im.crop(box).resize((1,1),Image.BOX).getpixel((0,0))
            print(key,name,'page',hexa((0,0,w,h)),'top',hexa((0,0,w,h//8)),im.size)
