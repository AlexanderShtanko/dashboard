from scene import *
# Depth of what the camera sees in the fire's rectangle, as world y, and nothing else.
RX0,RX1,RZ0,RZ1=-.46,.46,FB,FB+1.0
camera(1024,int(1024/.92*1.0),RX1-RX0,(RZ0+RZ1)/2)
m=bpy.data.materials.new('pos');t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');e=t.nodes.new('ShaderNodeEmission');gg=t.nodes.new('ShaderNodeNewGeometry');sp=t.nodes.new('ShaderNodeSeparateXYZ')
t.links.new(gg.outputs['Position'],sp.inputs[0]);t.links.new(sp.outputs[1],e.inputs[1]);t.links.new(e.outputs[0],o.inputs[0])
S.view_layers[0].material_override=m;c.samples=1;c.use_denoising=False;c.max_bounces=0;c.pixel_filter_type='BOX'
for l in LI.values():
    for q in l:q.hide_render=True
bg.inputs[1].default_value=0;S.render.image_settings.color_depth='32';S.render.filepath='out/pos.exr';bpy.ops.render.render(write_still=True)
y=load('out/pos.exr')[...,0];print('Y',y.shape,y.min(),y.max(),np.median(y));np.save('out/ymap.npy',y.astype(np.float32))
from PIL import Image;Image.fromarray((np.clip((y-.1)/.6,0,1)*255).astype(np.uint8)).resize((512,556)).save('out/ymap.png')
