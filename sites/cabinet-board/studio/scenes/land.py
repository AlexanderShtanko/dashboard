# Mountains across a lake: carved by water like real ones, with fir forest on the lower slopes. For the starry sky and the aurora.
# python land.py <aurora|stars> prev|wide|tall
import sys
from rig import *
from numba import njit
KIND=sys.argv[1];SNOWY=KIND=='aurora';SEED={'aurora':11,'stars':5}[KIND]
CAMP.update(y=-1.,z=2.)
@njit(cache=True)
def erode(h,T,up,dx,steps,dt,K,m,tal):
    n=h.shape[0];N=n*n;hh=h.ravel();u=up.ravel();rec=np.empty(N,np.int64);dist=np.empty(N);A=np.empty(N);cnt=np.empty(N+1,np.int64);don=np.empty(N,np.int64);st=np.empty(N,np.int64)
    for s in range(steps):
        for i in range(n):
            for j in range(n):
                k=i*n+j;rec[k]=k;dist[k]=dx;b=0.
                if i==0 or j==0 or i==n-1 or j==n-1 or u[k]<=0:continue
                for a in(-1,0,1):
                    for c in(-1,0,1):
                        if a==0 and c==0:continue
                        q=k+a*n+c;L=dx*math.sqrt(a*a+c*c);sl=(hh[k]-hh[q])/L*(.55+.9*np.random.random())
                        if sl>b:b=sl;rec[k]=q;dist[k]=L
        cnt[:]=0
        for k in range(N):
            if rec[k]!=k:cnt[rec[k]]+=1
        t=0;ofs=np.empty(N+1,np.int64);ofs[0]=0
        for k in range(N):ofs[k+1]=ofs[k]+cnt[k]
        cnt[:]=0
        for k in range(N):
            if rec[k]!=k:q=rec[k];don[ofs[q]+cnt[q]]=k;cnt[q]+=1
        for k in range(N):
            if rec[k]==k:st[t]=k;t+=1
        i=0
        while i<t:
            k=st[i];i+=1
            for q in range(ofs[k],ofs[k+1]):st[t]=don[q];t+=1
        A[:]=dx*dx
        for i in range(t-1,-1,-1):
            k=st[i]
            if rec[k]!=k:A[rec[k]]+=A[k]
        for i in range(t):
            k=st[i]
            if u[k]<=0:continue
            hh[k]+=u[k]*dt
            if rec[k]!=k:
                f=K*A[k]**m*dt/dist[k];hh[k]=(hh[k]+f*hh[rec[k]])/(1+f)
                lim=hh[rec[k]]+tal*T[k]*dist[k]
                if hh[k]>lim:hh[k]=lim
    return hh.reshape(n,n)
def height():
    f=f'out/land_{KIND}.npy'
    if os.path.exists(f):return np.load(f)
    n=640;S0=12000.;g=np.linspace(0,1,n);X,Y=np.meshgrid(g,g);p=np.stack([X*5+SEED,Y*5,np.zeros_like(X)],-1).reshape(-1,3)
    b=fbm(p,6).reshape(n,n);w=fbm(p*.6+9,4).reshape(n,n);b=(b-b.min())/(b.max()-b.min())
    y=Y*S0;x=(X-.5)*S0
    shore=1500+420*w/np.abs(w).max()*2-np.abs(x)*(.13 if SNOWY else .05)
    up=ss(0,2600,y-shore)*(.22+1.75*np.clip(b,0,1)**1.7)*(1-.55*np.exp(-((x-(600 if SNOWY else -900))/1100)**2)*ss(9000,4000,y)) # a valley opens the view
    h=np.where(y<shore,-8.,4+.045*(y-shore)+b*9);T=(.62+.85*np.clip(.5+1.1*fbm(p*3.1+4,5,.6),0,1));h=erode(h.astype(np.float64),T,np.where(y<shore,0,up*11),S0/n,240,1.,.045,.47,1.0);print('top',np.percentile(h,[50,90,99.7]));h*=np.clip((2250 if SNOWY else 1900)/np.percentile(h,99.7),.4,1.25);h=np.where(y<shore,-12.,h);np.save(f,h);return h
H=height();nn=H.shape[0]
from scipy.ndimage import map_coordinates,gaussian_filter
Hs=gaussian_filter(H,.7)
def hat(x,y):
    q=lambda a:np.asarray(a,float)
    z=map_coordinates(Hs,[q(y)/12000*(nn-1),(q(x)/12000+.5)*(nn-1)],order=1,mode='nearest')
    p=np.stack([q(x),q(y),np.zeros_like(q(x))],-1).reshape(-1,3);sh=np.shape(z);k=ss(20,500,z)
    return z+k*(ridged(p/230,5).reshape(sh)*46-20+fbm(p/40,4,.6).reshape(sh)*13)
# A sheet that is fine near the lens and coarse far away: about one cell per pixel everywhere.
na,nr=(1500,900) if 'prev' in sys.argv else (2600,1500)
a=np.linspace(-.80,.80,na);d=np.geomspace(700,11800,nr);AA,DD=np.meshgrid(a,d);X=AA*DD;Y=DD;ok=np.abs(X)<5990;Z=hat(np.clip(X,-5990,5990),Y);Z=np.where(ok,Z,-20)
idx=np.arange(na*nr).reshape(nr,na);F=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4);keep=(Z.ravel()[F]>-6).any(1);F=F[keep]
def m_land(n,b):
    v=n.co(rand=False);ge=n.n('ShaderNodeNewGeometry');sx=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Normal'],sx.inputs[0]);px=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Position'],px.inputs[0])
    big=n.noise(v,.004,8,.62);fine=n.noise(v,.075,8,.72)
    rock=n.ramp(n.math('ADD',n.math('MULTIPLY',big,.6),n.math('MULTIPLY',fine,.4)),[(.3,(.045,.043,.045)),(.5,(.11,.10,.098)),(.7,(.19,.175,.16))])
    k=n.math('ADD',sx.outputs[2],n.math('MULTIPLY',n.math('SUBTRACT',fine,.5),.42))
    if SNOWY:sn=n.ramp(k,[(.64,(0,0,0)),(.72,(1,1,1))])
    else:
        hi=n.math('MULTIPLY',n.math('SUBTRACT',px.outputs[2],820),.0016,True);kk=n.math('ADD',k,n.math('SUBTRACT',hi,.62));sn=n.ramp(kk,[(.60,(0,0,0)),(.70,(1,1,1))])
        gr=n.ramp(n.math('SUBTRACT',k,n.math('MULTIPLY',px.outputs[2],.0003)),[(.50,(0,0,0)),(.62,(1,1,1))]);mm=n.n('ShaderNodeMix',data_type='RGBA');n.l(gr,mm.inputs[0]);n.l(rock,mm.inputs[6]);n.l(n.ramp(big,[(.3,(.030,.042,.016)),(.7,(.075,.080,.028))]),mm.inputs[7]);rock=mm.outputs[2]
    m=n.n('ShaderNodeMix',data_type='RGBA');n.l(sn,m.inputs[0]);n.l(rock,m.inputs[6]);m.inputs[7].default_value=(.84,.87,.92,1);n.l(m.outputs[2],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.85;b.inputs['Specular IOR Level'].default_value=.15
    n.bump(b,n.math('ADD',n.noise(v,.05,9,.7),n.math('MULTIPLY',fine,.6)),9,1)
M['land']=mat('land',m_land)
me=bpy.data.meshes.new('land');me.vertices.add(na*nr);me.vertices.foreach_set('co',np.stack([X,Y,Z],-1).astype(np.float32).ravel());me.loops.add(len(F)*4);me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel());me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,len(F)*4,4,dtype=np.int32));me.update(calc_edges=True);me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));me.materials.append(M['land']);S.collection.objects.link(bpy.data.objects.new('land',me))
# ── Forest ──
def m_fir(n,b):
    ge=n.n('ShaderNodeNewGeometry');sx=n.n('ShaderNodeSeparateXYZ');n.l(ge.outputs['Normal'],sx.inputs[0]);v=n.co();o=n.n('ShaderNodeObjectInfo')
    g=n.ramp(o.outputs['Random'],[(0,(.012,.026,.014)),(1,(.030,.050,.022))])
    if SNOWY:k=n.math('ADD',n.math('MULTIPLY',sx.outputs[2],.75),n.math('MULTIPLY',n.noise(v,4.,5,.7),.4));n.l(n.ramp(k,[(.60,(.016,.028,.022)),(.78,(.78,.82,.88))]),b.inputs['Base Color'])
    else:n.l(g,b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.9;b.inputs['Specular IOR Level'].default_value=.1
M['fir']=mat('fir',m_fir)
def firmesh(s):
    rr=np.random.default_rng(s);V=[];F=[];k=0;m=22
    for l in range(m):
        t=l/m;z=.04+.94*t;R=.17*(1-t)**.8+.010;n=9 if t<.7 else 6;a0=rr.random()*6.28
        for q in range(n):
            a=a0+6.283*(q+.7*rr.random())/n;L=R*(.6+.6*rr.random());w=L*.30+.010;dd=np.array([math.cos(a),math.sin(a),0]);e=np.array([-dd[1],dd[0],0]);dr=.018+.024*rr.random();P0=np.array([0,0,z+.02])
            for u,ww in((0,.25),(.4,1.),(1.,.1)):
                c0=P0+dd*L*u-np.array([0,0,dr*u*u*2.2]);V+=[c0-e*w*ww-[0,0,.012*rr.random()],c0+[0,0,.012],c0+e*w*ww-[0,0,.012*rr.random()]]
            for i in range(2):o=k+3*i;F+=[[o,o+3,o+4,o+1],[o+1,o+4,o+5,o+2]]
            k+=9
    q=bpy.data.meshes.new('fir');q.from_pydata(np.array(V).tolist(),[],F);q.materials.append(M['fir']);q.polygons.foreach_set('use_smooth',np.ones(len(F),bool));return q
FM=[firmesh(i) for i in range(6)];r=np.random.default_rng(3)
nt=22000 if 'prev' in sys.argv else 45000
q=int(nt*2.6);aa=(r.random(q)-.5)*1.5;dd=1050*(6000/1050)**(r.random(q)**.9);xx=aa*dd;zz=hat(np.clip(xx,-5990,5990),dd);ex=hat(np.clip(xx+12,-5990,5990),dd)-zz;ey=hat(np.clip(xx,-5990,5990),dd+12)-zz;sl=np.hypot(ex,ey)/12
pn=fbm(np.stack([xx/260,dd/260,0*dd],-1),4);dens=ss(640,240,zz+pn*420)*ss(1.05,.55,sl);good=np.where((zz>1.)&(zz<700)&(r.random(q)<dens)&(np.abs(xx)<5600))[0][:nt]
for i in good:
    o=bpy.data.objects.new('f',FM[i%6]);S.collection.objects.link(o);s=(13+15*r.random())*(1-.45*ss(200,600,zz[i]));o.location=(xx[i],dd[i],zz[i]-.5);o.scale=(s*1.05,s*1.05,s);o.rotation_euler=(0,0,r.random()*6.28)
print('firs',len(good),flush=True)
# ── Air: distance turns everything into the colour of the sky. A thin volume would be slow, so the haze is added from depth. ──
S.render.film_transparent=True;vl=S.view_layers[0];vl.use_pass_z=True
# ── Light ──
if SNOWY:
    light('D','SUN',(0,0,9),2.6,(1,.80,.60),(76,0,64),angle=.012);WORLD['D']=((.42,.60,1),.55)   # low winter sun from the left
    light('M','SUN',(0,0,9),1.0,(1,1,1),(52,0,-58),angle=.009);WORLD['M']=((1,1,1),.05)
    light('G','SUN',(0,0,9),1.0,(1,1,1),(48,0,8),angle=1.2);WORLD['G']=((1,1,1),.10)            # the aurora: a wide soft light from high above, towards us
else:
    light('D','SUN',(0,0,9),2.4,(1,.62,.38),(80,0,118),angle=.012);WORLD['D']=((.50,.62,1),.55)  # sunrise from the left, behind the ridge
    light('M','SUN',(0,0,9),1.0,(1,1,1),(50,0,-62),angle=.009);WORLD['M']=((1,1,1),.06)
    light('G','SUN',(0,0,9),1.0,(1,1,1),(20,0,0),angle=2.);WORLD['G']=((1,1,1),.35)              # starlight
def depth_render(p,name,spp):
    setpass(p);c.samples=spp;c.max_bounces=2;c.diffuse_bounces=2
    S.render.image_settings.color_mode='RGBA';S.render.filepath=f'out/{name}.exr';bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(S.render.filepath);im.alpha_mode='CHANNEL_PACKED';im.colorspace_settings.name='Non-Color';a=np.empty(im.size[0]*im.size[1]*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(im.size[1],im.size[0],4)[::-1].copy();bpy.data.images.remove(im);np.save(f'out/{name}.npy',a);print('DONE',name,a.shape,flush=True)
def fog():
    # Distance along each pixel, by a second render with a material that shows it.
    m=mat('dist',lambda n,b:None);t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission');cd=t.nodes.new('ShaderNodeCameraData');k=t.nodes.new('ShaderNodeMath');k.operation='MULTIPLY';k.inputs[1].default_value=1e-4;t.links.new(cd.outputs['View Distance'],k.inputs[0]);t.links.new(k.outputs[0],e.inputs['Strength']);t.links.new(e.outputs[0],o.inputs[0]);S.view_layers[0].material_override=m;return m
WIDE=(1.40,.215);TALL=(.76,.42) # width of the view and height of its middle above the horizon, in units of distance
k=sys.argv[2];W,Hh,spp={'prev':(960,540,8),'wide':(2560,1440,18),'tall':(1200,2192,18)}[k];w,mid=TALL if k=='tall' else WIDE
if __name__=='__main__':
    camera(W,Hh,w,2+mid);cam.clip_end=20000
    for p in 'DMG':depth_render(p,f'land_{KIND}_{k}_{p}',spp)
    fog();c.use_denoising=False;depth_render('X',f'land_{KIND}_{k}_Z',4)
