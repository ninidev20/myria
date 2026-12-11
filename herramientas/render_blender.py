# Renderiza el mundo de muestra de Myria con Blender (bpy) en Cycles, con fondo transparente.
# Uso: python herramientas/render_blender.py mundo.json carpeta_salida [muestras] [tomas separadas por coma]
import json, math, sys
import bpy
from mathutils import Vector

src, out = sys.argv[1], sys.argv[2]
datos = json.load(open(src))


def hex_rgb(h):
    n = int(h[1:], 16)
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
    # sRGB a lineal
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def b(x, y, z):  # y-arriba (three) a z-arriba (Blender)
    return (x, -z, y)


bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene

# Malla de vóxeles con color por vértice
p, col = datos['posiciones'], datos['colores']
verts = [b(p[i], p[i + 1], p[i + 2]) for i in range(0, len(p), 3)]
caras = [(i, i + 1, i + 2) for i in range(0, len(verts), 3)]
me = bpy.data.meshes.new('mundo')
me.from_pydata(verts, [], caras)
me.update()
attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
for li, loop in enumerate(me.loops):
    vi = loop.vertex_index
    c = col[vi * 3: vi * 3 + 3]
    attr.data[li].color = hex_rgb('#%02x%02x%02x' % tuple(int(round(x * 255)) for x in c))
ob = bpy.data.objects.new('mundo', me)
esc.collection.objects.link(ob)

mat = bpy.data.materials.new('voxel')
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes['Principled BSDF']
bsdf.inputs['Roughness'].default_value = 0.75
ca = nt.nodes.new('ShaderNodeVertexColor')
ca.layer_name = 'Col'
nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
me.materials.append(mat)

materiales = {}


def material(idx):
    if idx in materiales:
        return materiales[idx]
    m = bpy.data.materials.new(f'c{idx}')
    m.use_nodes = True
    pb = m.node_tree.nodes['Principled BSDF']
    pb.inputs['Base Color'].default_value = hex_rgb(datos['paleta'][idx])
    pb.inputs['Roughness'].default_value = 0.45 if idx in (8, 9) else 0.8
    materiales[idx] = m
    return m


for pr in datos['props']:
    t = pr['tipo']
    if t == 'esfera':
        bpy.ops.mesh.primitive_uv_sphere_add(radius=pr['r'], location=b(pr['x'], pr['y'], pr['z']), segments=32, ring_count=16)
        bpy.ops.object.shade_smooth()
    elif t == 'cilindro':
        bpy.ops.mesh.primitive_cylinder_add(radius=pr['r'], depth=pr['h'], location=b(pr['x'], pr['y'] + pr['h'] / 2, pr['z']), vertices=32)
        bpy.ops.object.shade_smooth()
    elif t == 'rampa':
        x, y, z = pr['x'], pr['y'], pr['z']
        vs = [b(x, y - 1, z), b(x + 3, y - 1, z), b(x + 3, y - 1, z + 1), b(x, y - 1, z + 1), b(x + 3, y + 0.5, z), b(x + 3, y + 0.5, z + 1)]
        fs = [(0, 1, 2, 3), (1, 4, 5, 2), (0, 3, 5, 4), (0, 4, 1), (3, 2, 5)]
        rm = bpy.data.meshes.new('rampa')
        rm.from_pydata(vs, [], fs)
        rm.update()
        o = bpy.data.objects.new('rampa', rm)
        esc.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
    o = bpy.context.view_layer.objects.active
    o.data.materials.append(material(pr['color']))

# Luz: sol cálido y un relleno violeta desde el cielo
sol = bpy.data.lights.new('sol', 'SUN')
sol.energy = 3.2
sol.color = (1.0, 0.9, 0.8)
sol.angle = math.radians(6)
so = bpy.data.objects.new('sol', sol)
so.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
esc.collection.objects.link(so)

mundo = bpy.data.worlds.new('cielo')
mundo.use_nodes = True
bg = mundo.node_tree.nodes['Background']
bg.inputs['Color'].default_value = hex_rgb('#3a3280')
bg.inputs['Strength'].default_value = 0.9
esc.world = mundo

esc.render.engine = 'CYCLES'
esc.cycles.device = 'CPU'
esc.cycles.samples = int(sys.argv[3]) if len(sys.argv) > 3 else 96
esc.cycles.use_denoising = True
esc.render.film_transparent = True
esc.view_settings.view_transform = 'AgX'
esc.view_settings.look = 'AgX - Medium High Contrast'
esc.render.image_settings.file_format = 'PNG'
import os
esc.render.resolution_percentage = int(os.environ.get('PCT', '100'))
esc.render.image_settings.color_mode = 'RGBA'

cam_data = bpy.data.cameras.new('cam')
cam = bpy.data.objects.new('cam', cam_data)
esc.collection.objects.link(cam)
esc.camera = cam
objetivo = bpy.data.objects.new('objetivo', None)
esc.collection.objects.link(objetivo)

tomas = {
    # nombre: (objetivo y-arriba, distancia, azimut, elevación, lente, ancho, alto)
    'hero': ((-2, 3, -4), 88, 15, 30, 50, 1300, 1000),
    'carreras': ((11.5, 0.5, 4.5), 30, 20, 38, 45, 1200, 800),
    'aventura': ((-13, 3, -2), 31, 40, 24, 45, 1200, 800),
    'ciudad': ((-1.5, 9, -13.5), 32, 25, 20, 45, 1200, 800),
}
solo = sys.argv[4].split(',') if len(sys.argv) > 4 else list(tomas)
for nombre in solo:
    (tx, ty, tz), dist, az, el, lente, w, h = tomas[nombre]
    objetivo.location = b(tx, ty, tz)
    a, e = math.radians(az), math.radians(el)
    off = (dist * math.cos(e) * math.sin(a), dist * math.sin(e), dist * math.cos(e) * math.cos(a))
    cam.location = b(tx + off[0], ty + off[1], tz + off[2])
    cam.rotation_euler = (Vector(b(tx, ty, tz)) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = lente
    cam_data.sensor_fit = 'VERTICAL'
    cam_data.sensor_height = 22.5
    esc.render.resolution_x, esc.render.resolution_y = w, h
    esc.render.filepath = f'{out}/{nombre}.png'
    bpy.ops.render.render(write_still=True)
    print('listo', nombre)
