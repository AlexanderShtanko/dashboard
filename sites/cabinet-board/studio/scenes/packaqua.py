# python packaqua.py <prev|final> <folder>      the tank; and the fish, on one sheet
import numpy as np,sys,os,json
from PIL import Image
from scipy.ndimage import distance_transform_edt,gaussian_filter,maximum_filter
src,OUT=sys.argv[1:3];os.makedirs(OUT,exist_ok=True);FOG=3.
def save(a,name,q,**k):Image.fromarray(a).save(f'{OUT}/{name}.webp',quality=q,method=6,**k);print(name,a.shape,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
enc=lambda x,g:(np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/g)*255+.5).astype(np.uint8);gray=lambda k:np.stack([(np.clip(k,0,1)*255+.5).astype(np.uint8)]*3,-1)
for s in ('wide','tall'):
    n='prev' if src=='prev' else s
    if not os.path.exists(f'out/aqua_{n}_Z.npy'):continue
    T,F,Wv,U,Z=[np.load(f'out/aqua_{n}_{p}.npy') for p in 'TFWUZ'];a=np.clip(T[...,3],0,1);un=1/np.maximum(a,.02);f=np.exp(-Z[...,0]*1e3*un/FOG);bad=a<.5;ix=distance_transform_edt(bad,return_distances=False,return_indices=True)
    fill=lambda x:np.where(bad[...,None],(x*un[...,None])[ix[0],ix[1]],x*un[...,None]);t,g=[fill(x[...,:3]) for x in (T,F)];save(enc(t,2.2),s+'-lamps',84)
    m=enc(np.stack([g.mean(-1),g.mean(-1)*0,g.mean(-1)*0],-1),2.);up=gaussian_filter(np.clip(U[...,0],0,1),.8);m[...,1]=up*255;save(m,s+'-water',84);save(gray(f[ix[0],ix[1]]),s+'-depth',90);save(gray(a),s+'-mask',84)
    w=gaussian_filter(maximum_filter(Wv[...,0],3),1.5);im=Image.fromarray(gray(w));save(np.array(im.resize((im.width//2,im.height//2),4)),s+'-sway',75)
# The fish: (width, height) of each picture in body lengths, packed in rows.
INFO=dict(discus=(1.42,1.5),angel=(1.75,2.75),betta=(2.1,1.75),ram=(1.48,1.1),tetra=(1.36,.46));SC=dict(discus=330,angel=300,betta=270,ram=330,tetra=300)
SH=np.zeros((1024,1536,4));cells={};x=y=0
pos=dict(angel=(0,0),discus=(540,0),betta=(540,520),ram=(1024,0),tetra=(1024,390))
def put(name,im,X,Y):h,w=im.shape[:2];SH[Y:Y+h,X:X+w]=im;cells[name]=[round((X+.5)/1536,5),round((Y+.5)/1024,5),round((X+w-.5)/1536,5),round((Y+h-.5)/1024,5)]
for name,(w,h) in INFO.items():
    a=np.load(f'out/fish_{name}.npy');W=int(w*SC[name]);H=int(h*SC[name]);a=np.stack([np.asarray(Image.fromarray(a[...,i]).resize((W,H),Image.LANCZOS)) for i in range(4)],-1);al=np.clip(a[...,3],0,1);bad=al<.04;ix=distance_transform_edt(bad,return_distances=False,return_indices=True);col=(np.maximum(a[...,:3],0)/np.maximum(al,.04)[...,None])[ix[0],ix[1]]
    put(name,np.concatenate([(col/(1+col))**(1/2.2),np.where(bad,0,al)[...,None]],-1),*pos[name]);print(name,W,H)
# A bubble: bright rim, a glint, a faint light at the bottom.
n=96;g=(np.arange(n)+.5)/n*2-1;X,Y=np.meshgrid(g,g);d=np.hypot(X,Y)/.94;rim=np.clip(d,0,1)**7;gl=np.exp(-((X+.35)**2+(Y+.42)**2)/.018)+.45*np.exp(-((X-.30)**2+(Y-.45)**2)/.06);al=np.clip((rim*.62+gl+.05)*(d<1),0,1);c=np.clip(.45+.5*gl+.3*rim*(.5-.5*Y),0,1)
put('bubble',np.stack([c,c,c,al],-1),1240,620)
save((SH*255+.5).clip(0,255).astype(np.uint8),'fish',86,exact=True,alpha_quality=90);json.dump(cells,open('out/fish_cells.json','w'));print(json.dumps(cells))
