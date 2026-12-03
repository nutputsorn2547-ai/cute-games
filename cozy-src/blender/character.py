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

ACC = mat('Acc', '#ff8fa3', 0.6)         # accessory colour (recolorable)
LENS = mat('Lens', '#dff3ff', 0.1)
LASH = mat('Lash', '#2e2226', 0.6)
ACCW = mat('AccTrim', '#fffaf5', 0.8)

# Eye shapes: Eye_<style>_L/R under the EyeL/EyeR pivots (blink scales the pivot)
for sx, nm in ((-1, 'L'), (1, 'R')):
    x = sx * 0.14
    piv = empty('Eye' + nm, (x, -0.33, 1.0), head)

    def eye_join(style, parts):
        e = join(f'Eye_{style}_{nm}', parts, (x, -0.33, 1.0))
        parent_keep(e, piv)

    eye_join('Round', [
        ball('eyeball', 1.0, (x, -0.335, 1.0), IRIS, scale=(0.052, 0.03, 0.072), seg=16, rings=10, rot=(0, 0, deg(sx * 18))),
        ball('shine', 0.019, (x + sx * -0.018, -0.36, 1.03), SHINE, seg=8, rings=6),
        ball('shine2', 0.009, (x + sx * 0.015, -0.362, 0.975), SHINE, seg=8, rings=6)])
    eye_join('Sparkle', [
        ball('eyeball', 1.0, (x, -0.335, 0.995), IRIS, scale=(0.062, 0.03, 0.085), seg=16, rings=10),
        ball('shine', 0.026, (x + sx * -0.02, -0.362, 1.03), SHINE, seg=8, rings=6),
        ball('shine2', 0.012, (x + sx * 0.02, -0.364, 0.965), SHINE, seg=8, rings=6),
        ball('shine3', 0.007, (x + sx * -0.025, -0.364, 0.975), SHINE, seg=6, rings=4)])
    # happy closed eyes ^ ^ (two short capsules)
    eye_join('Happy', [
        ball('a', 1.0, (x - 0.024, -0.345, 1.0), IRIS, scale=(0.034, 0.014, 0.011), seg=10, rings=6, rot=(0, deg(-35), 0)),
        ball('b', 1.0, (x + 0.024, -0.345, 1.0), IRIS, scale=(0.034, 0.014, 0.011), seg=10, rings=6, rot=(0, deg(35), 0))])
    # sleepy: iris + skin lid over the top half
    eye_join('Sleepy', [
        ball('eyeball', 1.0, (x, -0.335, 0.99), IRIS, scale=(0.052, 0.03, 0.06), seg=16, rings=10),
        ball('lid', 1.0, (x, -0.338, 1.02), SKIN, scale=(0.064, 0.034, 0.042), seg=16, rings=10),
        rbox('lidline', (0.11, 0.012, 0.01), (x, -0.37, 0.993), LASH, 0.004),
        ball('shine', 0.012, (x + sx * -0.015, -0.364, 0.975), SHINE, seg=8, rings=6)])
    eye_join('Cool', [
        ball('eyeball', 1.0, (x, -0.335, 0.995), IRIS, scale=(0.06, 0.03, 0.045), seg=16, rings=10, rot=(0, deg(sx * -8), 0)),
        ball('shine', 0.014, (x + sx * -0.02, -0.362, 1.01), SHINE, seg=8, rings=6)])
    # eyelashes (shown for the "female" style)
    lash = join('Lash_' + nm, [
        rbox('l1', (0.035, 0.012, 0.012), (x + sx * 0.055, -0.345, 1.055), LASH, 0.005, rot=(0, deg(sx * -30), 0)),
        rbox('l2', (0.03, 0.012, 0.011), (x + sx * 0.062, -0.34, 1.03), LASH, 0.005, rot=(0, deg(sx * -10), 0))],
        (x, -0.33, 1.0))
    parent_keep(lash, piv)

    # brows: Brow_<style>_L/R
    def brow(style, parts):
        b = join(f'Brow_{style}_{nm}', parts, (sx * 0.145, -0.33, 1.115))
        parent_keep(b, head)

    brow('Soft', [ball('b', 1.0, (sx * 0.145, -0.33, 1.115), BROW, scale=(0.05, 0.016, 0.013), seg=10, rings=6,
                       rot=(0, deg(sx * -8), deg(sx * 16)))])
    brow('Straight', [rbox('b', (0.1, 0.02, 0.022), (sx * 0.145, -0.33, 1.12), BROW, 0.009)])
    brow('Thick', [ball('b', 1.0, (sx * 0.145, -0.33, 1.12), BROW, scale=(0.058, 0.018, 0.022), seg=10, rings=6,
                        rot=(0, deg(sx * 6), deg(sx * 16)))])
    brow('Worried', [ball('b', 1.0, (sx * 0.145, -0.33, 1.115), BROW, scale=(0.05, 0.016, 0.012), seg=10, rings=6,
                          rot=(0, deg(sx * 22), deg(sx * 16)))])

    blush = ball('Blush' + nm, 1.0, (sx * 0.225, -0.295, 0.945), BLUSH, scale=(0.062, 0.012, 0.034), seg=12, rings=6,
                 rot=(0, 0, deg(sx * 36)))
    parent_keep(blush, head)

# mouths: Mouth pivot (yawn scales it) with Mouth_<style> children
mouth = empty('Mouth', (0, -0.352, 0.925), head)
for style, parts in (
    ('Smile', [ball('m', 1.0, (0, -0.352, 0.925), MOUTH, scale=(0.034, 0.012, 0.016), seg=12, rings=6)]),
    ('Grin', [ball('m', 1.0, (0, -0.35, 0.928), MOUTH, scale=(0.05, 0.012, 0.012), seg=12, rings=6),
              rbox('teeth', (0.05, 0.008, 0.008), (0, -0.36, 0.933), SHINE, 0.003)]),
    ('Open', [ball('m', 1.0, (0, -0.35, 0.922), MOUTH, scale=(0.032, 0.014, 0.026), seg=12, rings=8),
              ball('tongue', 1.0, (0, -0.356, 0.908), BLUSH, scale=(0.018, 0.01, 0.01), seg=8, rings=6)]),
    ('Cat', [ball('a', 1.0, (-0.018, -0.352, 0.927), MOUTH, scale=(0.02, 0.01, 0.008), seg=8, rings=6, rot=(0, deg(-30), 0)),
             ball('b', 1.0, (0.018, -0.352, 0.927), MOUTH, scale=(0.02, 0.01, 0.008), seg=8, rings=6, rot=(0, deg(30), 0))]),
    ('Flat', [rbox('m', (0.05, 0.012, 0.01), (0, -0.354, 0.927), MOUTH, 0.004)]),
):
    mo = join('Mouth_' + style, parts, (0, -0.352, 0.925))
    parent_keep(mo, mouth)

# accessories: Acc_<style> under the head
def acc(name, parts):
    a = join('Acc_' + name, parts, (0, 0, NECK_Z))
    parent_keep(a, head)


acc('Glasses', [torus('lensL', 0.072, 0.012, (-0.14, -0.375, 1.0), ACC, rot=(deg(90), 0, 0), maj_seg=20, min_seg=6),
                torus('lensR', 0.072, 0.012, (0.14, -0.375, 1.0), ACC, rot=(deg(90), 0, 0), maj_seg=20, min_seg=6),
                cyl('glassL', 0.066, 0.004, (-0.14, -0.375, 1.0), LENS, verts=16, bevel=0, rot=(deg(90), 0, 0)),
                cyl('glassR', 0.066, 0.004, (0.14, -0.375, 1.0), LENS, verts=16, bevel=0, rot=(deg(90), 0, 0)),
                rbox('bridge', (0.08, 0.015, 0.015), (0, -0.38, 1.01), ACC, 0.006)])
acc('Bow', [ball('c', 0.04, (0.2, -0.12, 1.43), ACC, seg=10, rings=6),
            ball('l', 1.0, (0.13, -0.12, 1.45), ACC, scale=(0.08, 0.035, 0.06), seg=12, rings=8, rot=(0, deg(20), 0)),
            ball('r', 1.0, (0.27, -0.12, 1.41), ACC, scale=(0.08, 0.035, 0.06), seg=12, rings=8, rot=(0, deg(20), 0))])
acc('Beanie', [ball('cap', 0.44, (0, 0.01, 1.12), ACC, scale=(1.07, 1.02, 0.86), seg=28, rings=14),
               torus('rim', 0.4, 0.05, (0, 0.0, 1.18), ACC, rot=(deg(-12), 0, 0), maj_seg=28, min_seg=8),
               ball('pom', 0.08, (0, 0.04, 1.52), ACCW, seg=12, rings=8)])
acc('Headphones', [torus('band', 0.44, 0.022, (0, 0.02, 1.08), ACC, rot=(0, deg(90), 0), maj_seg=28, min_seg=8),
                   cyl('cupL', 0.09, 0.07, (-0.44, 0.0, 1.02), ACC, verts=20, bevel=0.025, rot=(0, deg(90), 0)),
                   cyl('cupR', 0.09, 0.07, (0.44, 0.0, 1.02), ACC, verts=20, bevel=0.025, rot=(0, deg(90), 0)),
                   cyl('padL', 0.07, 0.03, (-0.405, 0.0, 1.02), ACCW, verts=16, bevel=0.01, rot=(0, deg(90), 0)),
                   cyl('padR', 0.07, 0.03, (0.405, 0.0, 1.02), ACCW, verts=16, bevel=0.01, rot=(0, deg(90), 0))])
import math as _m
acc('Flower', [ball('c', 0.03, (-0.3, -0.2, 1.3), mat('FlowerCore', '#ffe08a', 0.6), seg=10, rings=6)] +
    [ball('p', 1.0, (-0.3 + _m.cos(a) * 0.045, -0.205, 1.3 + _m.sin(a) * 0.045), ACC, scale=(0.032, 0.015, 0.032),
          seg=10, rings=6) for a in [i / 5 * _m.tau for i in range(5)]])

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

hair('Hair_Twin', [
    ball('tieL', 0.05, (-0.36, 0.08, 1.2), ACC, seg=10, rings=6),
    ball('tieR', 0.05, (0.36, 0.08, 1.2), ACC, seg=10, rings=6),
    ball('tailL', 1.0, (-0.45, 0.12, 0.98), HAIR, scale=(0.1, 0.1, 0.26), rot=(0, deg(-14), 0)),
    ball('tailR', 1.0, (0.45, 0.12, 0.98), HAIR, scale=(0.1, 0.1, 0.26), rot=(0, deg(14), 0)),
])
hair('Hair_Spiky', [
    ball('s1', 1.0, (0.0, 0.0, 1.5), HAIR, scale=(0.07, 0.06, 0.12), rot=(deg(-20), 0, 0)),
    ball('s2', 1.0, (-0.17, 0.02, 1.46), HAIR, scale=(0.07, 0.06, 0.11), rot=(deg(-10), deg(-30), 0)),
    ball('s3', 1.0, (0.17, 0.02, 1.46), HAIR, scale=(0.07, 0.06, 0.11), rot=(deg(-10), deg(30), 0)),
    ball('s4', 1.0, (0.0, 0.2, 1.42), HAIR, scale=(0.08, 0.07, 0.11), rot=(deg(30), 0, 0)),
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

top('Top_Sweater', [
    ball('body', 1.0, BODY_C, TOP, scale=(0.255, 0.205, 0.24), seg=24, rings=14),
    cyl('neck', 0.1, 0.08, (0, 0.0, 0.735), TOP, verts=20, bevel=0.03),
    torus('rib', 0.235, 0.022, (0, 0, 0.32), TRIM, maj_seg=24, min_seg=8),
    ball('heart', 1.0, (0.0, -0.2, 0.55), TRIM, scale=(0.045, 0.012, 0.04), seg=10, rings=6),
])

# ---------- bottoms ----------
bp = ball('pants', 1.0, (0, 0, 0.36), BOTTOM, scale=(0.235, 0.188, 0.12), seg=24, rings=12)
parent_keep(join('Bottom_Pants', [bp], (0, 0, HIP_Z)), hips)
sk = cone('skirt', 0.31, 0.2, 0.2, (0, 0, 0.36), BOTTOM, verts=24, bevel=0.03)
parent_keep(join('Bottom_Skirt', [sk], (0, 0, HIP_Z)), hips)
sh_ = ball('shorts', 1.0, (0, 0, 0.35), BOTTOM, scale=(0.24, 0.19, 0.13), seg=24, rings=12)
parent_keep(join('Bottom_Shorts', [sh_], (0, 0, HIP_Z)), hips)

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
    bt = join('Shoes_Boots_' + nm, [
        rbox('boot', (0.16, 0.23, 0.1), (sx * 0.105, -0.03, 0.065), SHOES, 0.045, 4),
        cyl('shaft', 0.09, 0.16, (sx * 0.105, 0.0, 0.17), SHOES, verts=16, bevel=0.03),
        torus('cuff', 0.09, 0.02, (sx * 0.105, 0.0, 0.25), TRIM, maj_seg=16, min_seg=6),
        rbox('sole', (0.166, 0.236, 0.03), (sx * 0.105, -0.03, 0.017), SOLE, 0.012),
    ], hip)
    parent_keep(bt, piv)

export_glb(OUT)
