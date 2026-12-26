# Renders with alpha, and a pass 'Z' with the distance (in tenths of a kilometre… metres/1000) instead of light.
from rig import *
def render(p,name,spp):
    c.samples=spp;S.render.film_transparent=True
    if p=='Z':
        m=mat('dist',lambda n,b:None);t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission');cd=t.nodes.new('ShaderNodeCameraData');k=t.nodes.new('ShaderNodeMath');k.operation='MULTIPLY';k.inputs[1].default_value=1e-3;t.links.new(cd.outputs['View Distance'],k.inputs[0]);t.links.new(k.outputs[0],e.inputs['Strength']);t.links.new(e.outputs[0],o.inputs[0]);S.view_layers[0].material_override=m;c.use_denoising=False;c.samples=6
        for l in LI.values():
            for q in l:q.hide_render=True
        bg.inputs[1].default_value=0
    else:setpass(p)
    S.render.image_settings.color_mode='RGBA';S.render.filepath=f'out/{name}.exr';bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(S.render.filepath);im.alpha_mode='CHANNEL_PACKED';im.colorspace_settings.name='Non-Color';a=np.empty(im.size[0]*im.size[1]*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(im.size[1],im.size[0],4)[::-1].copy();bpy.data.images.remove(im);np.save(f'out/{name}.npy',a);print('DONE',name,a.shape,flush=True)
    if p=='Z':S.view_layers[0].material_override=None;c.use_denoising=True
