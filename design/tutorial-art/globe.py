"""The Earth with the strips a side-looking radar satellite covers, for the second chapter. The satellite is drawn far too
large. Needs a map of the Earth in the equirectangular projection as EARTH_MAP (NASA Blue Marble, public domain)."""
from kit import *

reset(1080, 640, samples=130, exposure=0.1)
world((0.02, 0.035, 0.07), 0.5)
sun(24, -140, 5.4, (1.0, 0.96, 0.9), 0.5)
R = 6.0
bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=80, radius=R); o = bpy.context.object
for p in o.data.polygons: p.use_smooth = True
m = mat('earth', rough=0.62, spec=0.35); t = m.node_tree
im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.environ['EARTH_MAP']); g = t.nodes.new('ShaderNodeGamma'); g.inputs[1].default_value = 0.82
t.links.new(im.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); o.data.materials.append(m)
o.rotation_euler = (math.radians(-6), 0, math.radians(222))
# air: a thin shell that glows at the rim
air = bpy.data.materials.new('air'); air.use_nodes = True; t = air.node_tree; t.nodes.remove(t.nodes['Principled BSDF'])
lw = t.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.20; em = t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (0.16, 0.46, 1.0, 1); em.inputs[1].default_value = 1.15
tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); cr = t.nodes.new('ShaderNodeValToRGB')
e = cr.color_ramp.elements; e[0].position = 0.30; e[0].color = (0, 0, 0, 1); e[1].position = 0.92; e[1].color = (0.85, 0.85, 0.85, 1)
t.links.new(lw.outputs['Facing'], cr.inputs[0]); t.links.new(cr.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['Material Output'].inputs[0])
bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=R * 1.022); s = bpy.context.object; s.data.materials.append(air); s.visible_shadow = False
for p in s.data.polygons: p.use_smooth = True
# strips: bands parallel to an inclined orbit, a little beside the ground track
axis = Vector((0.955, 0.06, 0.29)).normalized()
u = axis.cross(Vector((0, 0, 1))).normalized(); w = axis.cross(u)
def strip(off, a0, a1, strength, alpha):
    sm = bpy.data.materials.new('strip'); sm.use_nodes = True; t = sm.node_tree; t.nodes.remove(t.nodes['Principled BSDF'])
    em = t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (1.0, 0.44, 0.03, 1); em.inputs[1].default_value = strength
    tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = alpha
    t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['Material Output'].inputs[0])
    vs, fs, n = [], [], 120
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        for b in (off, off + 0.105):
            d = (u * math.cos(a) + w * math.sin(a)) * math.cos(b) + axis * math.sin(b)
            vs.append(tuple(d * R * 1.006))
    fs = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]
    q = mesh('strip', vs, fs, sm); q.visible_shadow = False
strip(-0.07, 0, 360, 0.9, 0.78); strip(-0.30, 0, 360, 0.8, 0.52); strip(-0.53, 0, 360, 0.75, 0.38)
camera((-2.0, -25, 9.5), (0.5, 0, 3.55), 62)
save(render('chapter-globe'), 'chapter-globe', quality=82, size=(720, 427))
