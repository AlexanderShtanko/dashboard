# Camera, render settings and passes shared by the scenes that come after the fireplace.
from base import *
import mathutils
LI={}
def light(gp,kind,loc,energy,col,rot=None,**kw):
    d=bpy.data.lights.new(gp,kind);d.energy=energy;d.color=col
    for k,v in kw.items():setattr(d,k,v)
    o=bpy.data.objects.new(gp,d);S.collection.objects.link(o);o.location=loc;o.visible_camera=False
    if rot:o.rotation_euler=[math.radians(a) for a in rot]
    LI.setdefault(gp,[]).append(o);return o
GLOW={} # material name -> (value node, strength): on only in its own pass
def m_glow(name,col,k,gp):
    def f(n,b):
        b.inputs['Base Color'].default_value=(*[c*.5+.1 for c in col],1);b.inputs['Roughness'].default_value=.25;b.inputs['Emission Color'].default_value=(*col,1);v=n.n('ShaderNodeValue');v.outputs[0].default_value=0;n.l(v.outputs[0],b.inputs['Emission Strength']);GLOW.setdefault(gp,[]).append((v,k))
    M[name]=mat(name,f);return M[name]
wd=bpy.data.worlds.new('w');S.world=wd;bg=[x for x in wd.node_tree.nodes if x.type=='BACKGROUND'][0]
WORLD={}
def setpass(p):
    for k,l in LI.items():
        for o in l:o.hide_render=k!=p
    c,e=WORLD.get(p,((0,0,0),0));bg.inputs[0].default_value=(*c,1);bg.inputs[1].default_value=e
    for k,l in GLOW.items():
        for v,s in l:v.outputs[0].default_value=s if k==p else 0
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);S.collection.objects.link(co);S.camera=co
CAMP=dict(y=-4.4,z=1.02)
def camera(W,H,width,zc,border=None):
    co.location=(0,CAMP['y'],CAMP['z']);co.rotation_euler=(math.pi/2,0,0);cam.sensor_fit='HORIZONTAL';cam.sensor_width=36;cam.lens=36*-CAMP['y']/width;cam.clip_end=5000
    cam.shift_y=(zc-CAMP['z'])/width;S.render.resolution_x=W;S.render.resolution_y=H;S.render.resolution_percentage=100
    S.render.use_border=S.render.use_crop_to_border=bool(border)
    if border:S.render.border_min_x,S.render.border_max_x,S.render.border_min_y,S.render.border_max_y=border[0],border[1],1-border[3],1-border[2]
S.render.engine='CYCLES';c=S.cycles;c.device='CPU';c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.max_bounces=5;c.diffuse_bounces=3;c.glossy_bounces=3;c.transmission_bounces=4;c.transparent_max_bounces=8;c.use_adaptive_sampling=True;c.adaptive_threshold=.03
c.caustics_reflective=False;c.caustics_refractive=False;c.sample_clamp_indirect=3
S.render.use_persistent_data=True;S.view_settings.view_transform='Standard';S.render.image_settings.file_format='OPEN_EXR';S.render.image_settings.color_depth='16'
def render(p,name,spp):
    setpass(p);c.samples=spp;S.render.filepath=f'out/{name}.exr';bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(S.render.filepath);im.colorspace_settings.name='Non-Color';a=np.empty(im.size[0]*im.size[1]*im.channels,np.float32);im.pixels.foreach_get(a);a=a.reshape(im.size[1],im.size[0],-1)[::-1,:,:3].copy();bpy.data.images.remove(im);np.save(f'out/{name}.npy',a);print('DONE',name,a.shape,flush=True);return a
def inst(ob_mesh,loc,mat3=None,scale=1.):
    o=bpy.data.objects.new('i',ob_mesh);S.collection.objects.link(o)
    m=mathutils.Matrix.Identity(4)
    if mat3 is not None:m=mathutils.Matrix([list(r) for r in np.asarray(mat3)]).to_4x4()
    o.matrix_world=mathutils.Matrix.Translation(loc)@m@mathutils.Matrix.Diagonal((scale,scale,scale,1));return o
def basis(d,up=(0,0,1),roll=0.):
    """Columns: the direction, a side, and up; for things that point along x."""
    x=np.array(d,float);x/=np.linalg.norm(x);u=np.array(up,float)
    if abs(x@u)>.97:u=np.array([1.,0,0])
    y=np.cross(u,x);y/=np.linalg.norm(y);z=np.cross(x,y);c_,s_=math.cos(roll),math.sin(roll);return np.stack([x,c_*y+s_*z,-s_*y+c_*z],1)
