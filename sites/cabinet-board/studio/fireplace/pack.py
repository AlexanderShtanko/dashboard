# Turns the rendered light and the simulated fire into the files the page loads. python pack.py images|film
import numpy as np,sys,subprocess,os
from PIL import Image
OUT=sys.argv[2] if len(sys.argv)>2 else os.path.join(os.path.dirname(os.path.abspath(__file__)),"../../dist/fireplace");os.makedirs(OUT,exist_ok=True)
enc=lambda x:(np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/2.2)*255+.5).astype(np.uint8)
def save(a,name,q):Image.fromarray(a).save(f'{OUT}/{name}.webp',quality=q,method=6);print(name,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB')
L=lambda n:np.load(f'out/{n}.npy').astype(np.float32)
if 'images' in sys.argv[1]:
    for k,q in(('wide',91),('tall',88)):
        if not os.path.exists(f'out/{k}_C.npy'):continue
        d,l,r,c=[L(f'{k}_{p}') for p in 'DLRC'];s=l+r+c;save(enc(d),k+'-day',q);save(enc(s),k+'-fire',q)
        y=lambda a:a@np.array([.35,.5,.15],np.float32)+1e-6;t=y(s);m=np.stack([y(l)/t,y(c)/t,np.zeros_like(t)],-1)
        im=Image.fromarray((np.clip(m,0,1)*255).astype(np.uint8));save(np.array(im.resize((im.width//2,im.height//2),4)),k+'-mix',88)
    save(enc(L('embers')),'embers',92)
if 'film' in sys.argv[1]:
    f=np.load('out/fire_final.npy').astype(np.float32);X=42;n=len(f)-X
    for i in range(X):t=i/X;t=t*t*(3-2*t);f[i]=f[n+i]*(1-t)+f[i]*t
    f=f[:n];e=np.sqrt(np.clip(f/.1,0,1));g=(e*255+.5).astype(np.uint8);print('film',g.shape,[round(float(x),3) for x in np.percentile(e.mean((1,2)),[0,25,50,75,100])])
    m=[np.array(Image.fromarray(x).resize((4,4),4),np.float32)/255 for x in g]
    def at(a,u,v):
        x=u*4-.5;y=v*4-.5;i,j=int(x),int(y);x-=i;y-=j;return (a[j,i]*(1-x)+a[j,i+1]*x)*(1-y)+(a[j+1,i]*(1-x)+a[j+1,i+1]*x)*y
    print('MEAN',np.mean([[at(a,.32,.62),at(a,.68,.62)] for a in m],0),np.min([[at(a,.32,.62),at(a,.68,.62)] for a in m],0),np.max([[at(a,.32,.62),at(a,.68,.62)] for a in m],0))
    best=int(np.argsort(e.mean((1,2)))[int(n*.62)]);save(g[best],'flames',90)
    cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','gray','-s','512x560','-r','30','-i','-','-pix_fmt','yuv420p','-c:v','libvpx-vp9','-b:v','0','-crf','31','-row-mt','1','-threads','4','-g','60','-cpu-used','2',OUT+'/flames.webm']
    subprocess.run(cmd,input=g.tobytes(),check=True);print('webm',os.path.getsize(OUT+'/flames.webm')//1024,'KB')
