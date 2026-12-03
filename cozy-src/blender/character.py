"""Chibi character: big round head, small bean body, modular clothes.

Node contract with the game (src/game/character):
  Character            root at the floor
    Hips               pivot at the hip; LegL/LegR (empties) hang from it
    Chest              upper body pivot (lean / breathe)
      ArmL, ArmR       shoulder pivots; HandL/HandR sockets for props
      Head             neck pivot; EyeL/EyeR pivots (blink = scale Y)
Variants are sibling meshes picked by name prefix at runtime:
  Hair_<style>, Top_<style>, Bottom_<style>, Shoes_<style>_L/_R
Materials are recolored by name: Skin, Hair, Brow, EyeIris, Top, TopTrim,
Bottom, LegCover, Shoes, Sole, ...
"""
import sys, os, math
import bpy
import bmesh
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa

OUT = sys.argv[-1]
reset()

SKIN = mat('Skin', '#ffd9c2', 0.7)
HAIR = mat('Hair', '#6b4a3a', 0.65)
BROW = mat('Brow', '#5a3c2e', 0.7)
IRIS = mat('EyeIris', '#3b2a2a', 0.35)
SHINE = mat('EyeShine', '#ffffff', 0.2, emit=0.6)
MOUTH = mat('Mouth', '#b4555f', 0.6)
BLUSH = mat('Blush', '#ff9fae', 0.9)
TOP = mat('Top', '#9ad1c3', 0.85)
TRIM = mat('TopTrim', '#ffffff', 0.85)
BOTTOM = mat('Bottom', '#7088c4', 0.85)
LEG = mat('LegCover', '#7088c4', 0.85)
SHOES = mat('Shoes', '#ff9e9e', 0.7)
SOLE = mat('Sole', '#fff8f0', 0.8)

HIP_Z = 0.36
SHOULDER = (0.215, 0.0, 0.63)
NECK_Z = 0.72
HEAD_C = Vector((0, 0, 1.06))

root = empty('Character')
hips = empty('Hips', (0, 0, HIP_Z), root)
chest = empty('Chest', (0, 0, HIP_Z), hips)
head = empty('Head', (0, 0, NECK_Z), chest)

# ---------- head ----------
head_parts = [ball('skull', 0.38, HEAD_C, SKIN, scale=(1.06, 1.0, 0.95), seg=32, rings=16)]
for sx in (-1, 1):
    head_parts.append(ball('ear', 0.065, (sx * 0.395, 0.02, 1.02), SKIN, scale=(0.6, 1, 1), seg=12, rings=8))
head_mesh = join('HeadMesh', head_parts, (0, 0, NECK_Z))
parent_keep(head_mesh, head)

for sx, nm in ((-1, 'L'), (1, 'R')):
    x = sx * 0.14
    piv = empty('Eye' + nm, (x, -0.33, 1.0), head)
    eye = ball('eyeball', 1.0, (x, -0.335, 1.0), IRIS, scale=(0.052, 0.03, 0.072), seg=16, rings=10,
               rot=(0, 0, deg(sx * 18)))
    s1 = ball('shine', 0.019, (x + sx * -0.018, -0.36, 1.03), SHINE, seg=8, rings=6)
    s2 = ball('shine2', 0.009, (x + sx * 0.015, -0.362, 0.975), SHINE, seg=8, rings=6)
    e = join('EyeMesh' + nm, [eye, s1, s2], (x, -0.33, 1.0))
    parent_keep(e, piv)
    brow = ball('Brow' + nm, 1.0, (sx * 0.145, -0.33, 1.115), BROW, scale=(0.05, 0.016, 0.013), seg=10, rings=6,
                rot=(0, deg(sx * -8), deg(sx * 16)))
    parent_keep(brow, head)
    blush = ball('Blush' + nm, 1.0, (sx * 0.225, -0.295, 0.945), BLUSH, scale=(0.062, 0.012, 0.034), seg=12, rings=6,
                 rot=(0, 0, deg(sx * 36)))
    parent_keep(blush, head)

mouth = ball('Mouth', 1.0, (0, -0.352, 0.925), MOUTH, scale=(0.034, 0.012, 0.016), seg=12, rings=6)
parent_keep(mouth, head)


# ---------- hair ----------
def hair_cap(name):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=0.415, location=(0, 0.012, 1.075))
    o = bpy.context.active_object
    o.scale = (1.06, 1.0, 0.97)
    apply_all(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    n = Vector((0, -0.55, -0.83)).normalized()
    p0 = Vector((0, -0.3, 1.15))
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=p0 - o.location, plane_no=n, clear_outer=True)
    bm.to_mesh(o.data)
    bm.free()
    finish(o, name, HAIR)
    sol = o.modifiers.new('solid', 'SOLIDIFY')
    sol.thickness = 0.03
    sol.offset = -1
    return apply_all(o)


def bangs():
    parts = []
    for i, x in enumerate((-0.25, -0.13, 0.0, 0.13, 0.25)):
        z = 1.18 - abs(x) * 0.35
        y = -0.33 + abs(x) * 0.18
        parts.append(ball('bang', 1.0, (x, y + 0.012, z + 0.01), HAIR, scale=(0.095, 0.05, 0.1), seg=14, rings=8,
                          rot=(deg(-28), deg(-x * 80), 0)))
    return parts


def hair(name, extra):
    parts = [hair_cap(name + '_cap')] + bangs() + extra
    h = join(name, parts, (0, 0, NECK_Z))
    parent_keep(h, head)
    return h


hair('Hair_Short', [ball('tuft', 1.0, (0.05, -0.05, 1.47), HAIR, scale=(0.05, 0.03, 0.08), rot=(deg(-30), deg(25), 0))])
hair('Hair_Bob', [
    ball('sideL', 1.0, (-0.355, 0.02, 0.95), HAIR, scale=(0.1, 0.26, 0.22), rot=(deg(-8), 0, 0)),
    ball('sideR', 1.0, (0.355, 0.02, 0.95), HAIR, scale=(0.1, 0.26, 0.22), rot=(deg(-8), 0, 0)),
    ball('back', 1.0, (0, 0.16, 0.94), HAIR, scale=(0.38, 0.22, 0.25)),
])
hair('Hair_Bun', [
    ball('bun', 0.15, (0, 0.2, 1.47), HAIR, seg=20, rings=12),
    ball('sideL', 1.0, (-0.35, -0.06, 0.95), HAIR, scale=(0.06, 0.07, 0.17)),
    ball('sideR', 1.0, (0.35, -0.06, 0.95), HAIR, scale=(0.06, 0.07, 0.17)),
])
hair('Hair_Long', [
    ball('back', 1.0, (0, 0.2, 0.82), HAIR, scale=(0.4, 0.19, 0.42)),
    ball('sideL', 1.0, (-0.36, -0.02, 0.84), HAIR, scale=(0.1, 0.2, 0.36)),
    ball('sideR', 1.0, (0.36, -0.02, 0.84), HAIR, scale=(0.1, 0.2, 0.36)),
])

# ---------- tops (upper body) ----------
BODY_C = (0, 0, 0.52)


def top(name, parts):
    t = join(name, parts, (0, 0, HIP_Z))
    parent_keep(t, chest)


top('Top_TShirt', [
    ball('body', 1.0, BODY_C, TOP, scale=(0.245, 0.195, 0.235), seg=24, rings=14),
    torus('collar', 0.085, 0.018, (0, 0.0, 0.735), TRIM, maj_seg=20, min_seg=8),
])
top('Top_Shirt', [
    ball('body', 1.0, BODY_C, TOP, scale=(0.245, 0.195, 0.235), seg=24, rings=14),
    rbox('colL', (0.09, 0.02, 0.06), (-0.05, -0.12, 0.7), TRIM, 0.009, rot=(deg(-35), 0, deg(-25))),
    rbox('colR', (0.09, 0.02, 0.06), (0.05, -0.12, 0.7), TRIM, 0.009, rot=(deg(-35), 0, deg(25))),
    ball('b1', 0.014, (0, -0.193, 0.6), TRIM, seg=8, rings=6),
    ball('b2', 0.014, (0, -0.196, 0.52), TRIM, seg=8, rings=6),
    ball('b3', 0.014, (0, -0.19, 0.44), TRIM, seg=8, rings=6),
])
top('Top_Hoodie', [
    ball('body', 1.0, BODY_C, TOP, scale=(0.262, 0.21, 0.245), seg=24, rings=14),
    torus('hood', 0.15, 0.065, (0, 0.06, 0.72), TOP, rot=(deg(14), 0, 0), maj_seg=20, min_seg=10),
    rbox('pocket', (0.24, 0.04, 0.1), (0, -0.185, 0.42), TRIM, 0.018, rot=(deg(14), 0, 0)),
    cyl('strL', 0.009, 0.12, (-0.045, -0.15, 0.64), TRIM, verts=6, bevel=0.003),
    cyl('strR', 0.009, 0.12, (0.045, -0.15, 0.64), TRIM, verts=6, bevel=0.003),
])

# ---------- bottoms ----------
bp = ball('pants', 1.0, (0, 0, 0.36), BOTTOM, scale=(0.235, 0.188, 0.12), seg=24, rings=12)
parent_keep(join('Bottom_Pants', [bp], (0, 0, HIP_Z)), hips)
sk = cone('skirt', 0.31, 0.2, 0.2, (0, 0, 0.36), BOTTOM, verts=24, bevel=0.03)
parent_keep(join('Bottom_Skirt', [sk], (0, 0, HIP_Z)), hips)

# ---------- arms ----------
for sx, nm in ((-1, 'L'), (1, 'R')):
    sh = Vector((sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
    piv = empty('Arm' + nm, sh, chest)
    sleeve = ball('sleeve', 1.0, (sx * 0.255, 0, 0.555), TOP, scale=(0.078, 0.078, 0.105), seg=14, rings=8,
                  rot=(0, deg(sx * -12), 0))
    fore = ball('fore', 1.0, (sx * 0.27, 0, 0.47), SKIN, scale=(0.058, 0.058, 0.08), seg=12, rings=8)
    hand = ball('hand', 0.068, (sx * 0.276, 0, 0.405), SKIN, seg=14, rings=8)
    arm = join('ArmMesh' + nm, [sleeve, fore, hand], tuple(sh))
    parent_keep(arm, piv)
    empty('Hand' + nm, (sx * 0.276, 0, 0.38), piv)

# ---------- legs + shoes ----------
for sx, nm in ((-1, 'L'), (1, 'R')):
    hip = (sx * 0.105, 0, HIP_Z)
    piv = empty('Leg' + nm, hip, hips)
    leg = cyl('leg', 0.082, 0.3, (sx * 0.105, 0, 0.21), LEG, verts=16, bevel=0.04)
    parent_keep(join('LegMesh' + nm, [leg], hip), piv)
    sn = join('Shoes_Sneaker_' + nm, [
        rbox('shoe', (0.15, 0.22, 0.085), (sx * 0.105, -0.03, 0.06), SHOES, 0.04, 4),
        rbox('sole', (0.156, 0.226, 0.03), (sx * 0.105, -0.03, 0.017), SOLE, 0.012),
    ], hip)
    parent_keep(sn, piv)
    sd = join('Shoes_Sandal_' + nm, [
        ball('foot', 1.0, (sx * 0.105, -0.035, 0.05), SKIN, scale=(0.07, 0.105, 0.045), seg=14, rings=8),
        rbox('sole', (0.15, 0.23, 0.028), (sx * 0.105, -0.03, 0.014), SOLE, 0.012),
        rbox('strap', (0.155, 0.045, 0.05), (sx * 0.105, -0.06, 0.05), SHOES, 0.02),
    ], hip)
    parent_keep(sd, piv)

export_glb(OUT)
