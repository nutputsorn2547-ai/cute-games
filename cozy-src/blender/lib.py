"""Shared helpers for the Cozy Life Blender build scripts.

Everything is built from primitives with bevels + smooth shading so the
result reads as soft, rounded "dollhouse" shapes while staying light enough
for phones. Coordinates are Blender's (Z up, front of a model = -Y); the glTF
exporter converts to three.js (Y up, front = +Z).
"""
import math
import bpy
from mathutils import Vector

MATS: dict = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h: str):
    h = h.lstrip('#')
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


def mat(name: str, color: str, rough: float = 0.8, emit: float = 0.0, metal: float = 0.0):
    """Matte material. The name is the contract with the game: runtime code
    recolors materials by name (Skin, Hair, Top, ...)."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    rgb = hex_rgb(color)
    bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit > 0:
        bsdf.inputs['Emission Color'].default_value = (*rgb, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emit
    MATS[name] = m
    return m


def _activate(o):
    for s in bpy.context.selected_objects:
        s.select_set(False)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)


def finish(o, name, material, bevel=0.0, seg=3, smooth=True, harden=True):
    o.name = name
    o.data.name = name
    if material is not None:
        o.data.materials.clear()
        o.data.materials.append(material)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    if bevel > 0:
        md = o.modifiers.new('bevel', 'BEVEL')
        md.width = bevel
        md.segments = seg
        md.limit_method = 'NONE'
        md.harden_normals = harden
    return o


def apply_all(o):
    _activate(o)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if o.modifiers:
        bpy.ops.object.convert(target='MESH')
    return o


def rbox(name, size, loc, material, bevel=0.04, seg=3, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    bevel = min(bevel, min(size) * 0.49)
    finish(o, name, material, bevel, seg)
    return apply_all(o)


def ball(name, radius, loc, material, scale=(1, 1, 1), seg=20, rings=12, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    finish(o, name, material)
    return apply_all(o)


def cyl(name, radius, depth, loc, material, verts=20, bevel=0.02, seg=3, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    finish(o, name, material, min(bevel, depth * 0.45, radius * 0.45), seg)
    return apply_all(o)


def cone(name, r1, r2, depth, loc, material, verts=20, bevel=0.02, seg=3, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    finish(o, name, material, min(bevel, depth * 0.45), seg)
    return apply_all(o)


def torus(name, major, minor, loc, material, rot=(0, 0, 0), maj_seg=20, min_seg=10):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot,
                                     major_segments=maj_seg, minor_segments=min_seg)
    o = bpy.context.active_object
    finish(o, name, material)
    return apply_all(o)


def join(name, objs, origin=(0, 0, 0)):
    """Join meshes into one object (one draw call per material) with its
    origin at `origin` (the pivot used by the game)."""
    objs = [o for o in objs if o is not None]
    for s in bpy.context.selected_objects:
        s.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    set_origin(o, origin)
    o.name = name
    o.data.name = name
    return o


def set_origin(o, origin):
    origin = Vector(origin)
    delta = o.location - origin
    o.data.transform(__import__('mathutils').Matrix.Translation(delta))
    o.location = origin


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.1
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    bpy.context.view_layer.update()
    if parent is not None:
        parent_keep(e, parent)
    return e


def parent_keep(child, parent):
    """Parent while keeping the child's world position."""
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_world = mw


def boolean_cut(target, cutter):
    md = target.modifiers.new('cut', 'BOOLEAN')
    md.operation = 'DIFFERENCE'
    md.object = cutter
    md.solver = 'EXACT'
    _activate(target)
    bpy.ops.object.convert(target='MESH')
    bpy.data.objects.remove(cutter, do_unlink=True)
    return target


def export_glb(path):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials='EXPORT',
        export_extras=True,
        export_animations=False,
    )
    print('exported', path)


def deg(d):
    return math.radians(d)
