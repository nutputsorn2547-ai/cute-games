"""Pets. One object per species (pet_dog, pet_cat, pet_turtle, pet_snake, pet_bird),
origin on the floor under the body, facing -Y (three.js +Z). Moving parts are child
objects with fixed names the game animates procedurally:
  Head, Tail, LegFL/LegFR/LegBL/LegBR (pivot at the hip), WingL/WingR (bird),
  Seg1..Seg5 (snake body, each pivots where it joins the previous one).
"""
import sys, os
import bpy
sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa

OUT = sys.argv[-1]
reset()

DARK = mat('PetEye', '#3b3238', 0.4)
NOSE = mat('PetNose', '#5b4a50', 0.5)
PINK = mat('PetPink', '#ffb0bd', 0.8)
WHITE = mat('PetWhite', '#fffaf2', 0.95)


def eyes(p, x, y, z, r=0.022):
    p.append(ball('eyeL', r, (-x, y, z), DARK, seg=10, rings=6))
    p.append(ball('eyeR', r, (x, y, z), DARK, seg=10, rings=6))
    p.append(ball('glintL', r * 0.35, (-x + r * 0.3, y - r * 0.8, z + r * 0.35), WHITE, seg=6, rings=4))
    p.append(ball('glintR', r * 0.35, (x + r * 0.3, y - r * 0.8, z + r * 0.35), WHITE, seg=6, rings=4))


def legs(body, fur, pads, xs, yf, yb, top, h, r):
    for name, x, y in (('LegFL', -xs, yf), ('LegFR', xs, yf), ('LegBL', -xs, yb), ('LegBR', xs, yb)):
        leg = join(name, [cyl('l', r, h, (x, y, top - h / 2), fur, verts=12, bevel=r * 0.6),
                          ball('paw', 1.0, (x, y - r * 0.3, top - h + r * 0.5), pads, scale=(r * 1.15, r * 1.35, r * 0.8), seg=10, rings=6)],
                   (x, y, top))
        parent_keep(leg, body)


def dog():
    FUR = mat('DogFur', '#e8a86a', 0.95)
    CREAM = mat('DogCream', '#fff1dc', 0.95)
    body = join('pet_dog', [ball('torso', 1.0, (0, 0.02, 0.2), FUR, scale=(0.12, 0.17, 0.11), seg=20, rings=12),
                            ball('belly', 1.0, (0, -0.02, 0.17), CREAM, scale=(0.09, 0.13, 0.08), seg=16, rings=10)], (0, 0, 0))
    hp = []
    hp += [ball('skull', 0.11, (0, -0.2, 0.36), FUR, seg=20, rings=12),
           ball('muzzle', 1.0, (0, -0.3, 0.33), CREAM, scale=(0.06, 0.05, 0.045), seg=14, rings=8),
           ball('nose', 0.018, (0, -0.35, 0.35), NOSE, seg=8, rings=6),
           cone('earL', 0.04, 0.005, 0.08, (-0.065, -0.18, 0.46), FUR, verts=10, rot=(deg(-10), deg(-15), 0), bevel=0.01),
           cone('earR', 0.04, 0.005, 0.08, (0.065, -0.18, 0.46), FUR, verts=10, rot=(deg(-10), deg(15), 0), bevel=0.01),
           ball('tongue', 1.0, (0, -0.33, 0.3), PINK, scale=(0.02, 0.015, 0.01), seg=8, rings=6)]
    eyes(hp, 0.045, -0.29, 0.39)
    head = join('Head', hp, (0, -0.15, 0.3))
    parent_keep(head, body)
    tail = join('Tail', [ball('t', 1.0, (0, 0.24, 0.3), FUR, scale=(0.035, 0.035, 0.08), seg=10, rings=6, rot=(deg(-35), 0, 0)),
                         ball('tip', 0.03, (0, 0.27, 0.37), CREAM, seg=8, rings=6)], (0, 0.18, 0.25))
    parent_keep(tail, body)
    legs(body, FUR, CREAM, 0.065, -0.09, 0.12, 0.15, 0.13, 0.035)
    return body


def cat():
    FUR = mat('CatFur', '#9aa0ad', 0.95)
    STRIPE = mat('CatStripe', '#6f7482', 0.95)
    CREAM = mat('CatCream', '#f7f2ea', 0.95)
    body = join('pet_cat', [ball('torso', 1.0, (0, 0.02, 0.18), FUR, scale=(0.1, 0.16, 0.095), seg=20, rings=12),
                            ball('chest', 1.0, (0, -0.08, 0.17), CREAM, scale=(0.07, 0.07, 0.07), seg=14, rings=8)]
                + [ball('stripe', 1.0, (0, -0.02 + i * 0.06, 0.262), STRIPE, scale=(0.06, 0.018, 0.012), seg=12, rings=6) for i in range(3)], (0, 0, 0))
    hp = [ball('skull', 1.0, (0, -0.18, 0.32), FUR, scale=(0.11, 0.095, 0.09), seg=20, rings=12),
          ball('muzzle', 1.0, (0, -0.26, 0.3), CREAM, scale=(0.045, 0.03, 0.03), seg=12, rings=8),
          ball('nose', 0.012, (0, -0.285, 0.315), PINK, seg=8, rings=6),
          cone('earL', 0.04, 0.004, 0.07, (-0.06, -0.17, 0.41), FUR, verts=4, rot=(0, deg(-12), deg(45)), bevel=0.008),
          cone('earR', 0.04, 0.004, 0.07, (0.06, -0.17, 0.41), FUR, verts=4, rot=(0, deg(12), deg(45)), bevel=0.008),
          cone('inL', 0.022, 0.002, 0.045, (-0.06, -0.18, 0.405), PINK, verts=4, rot=(0, deg(-12), deg(45)), bevel=0.004),
          cone('inR', 0.022, 0.002, 0.045, (0.06, -0.18, 0.405), PINK, verts=4, rot=(0, deg(12), deg(45)), bevel=0.004)]
    eyes(hp, 0.045, -0.255, 0.34, 0.02)
    for s in (-1, 1):
        for k in (0, 1):
            hp.append(cyl('whisker', 0.003, 0.09, (s * 0.07, -0.27, 0.3 - k * 0.015), CREAM, verts=4, rot=(0, deg(90), deg(s * (8 + k * 8))), bevel=0.001))
    head = join('Head', hp, (0, -0.13, 0.27))
    parent_keep(head, body)
    tail = join('Tail', [cyl('t1', 0.022, 0.16, (0, 0.24, 0.24), FUR, verts=10, rot=(deg(-55), 0, 0), bevel=0.012),
                         cyl('t2', 0.02, 0.14, (0, 0.3, 0.35), FUR, verts=10, rot=(deg(-15), 0, 0), bevel=0.012),
                         ball('tip', 0.024, (0, 0.31, 0.42), STRIPE, seg=8, rings=6)], (0, 0.17, 0.2))
    parent_keep(tail, body)
    legs(body, FUR, CREAM, 0.055, -0.08, 0.11, 0.14, 0.12, 0.03)
    return body


def turtle():
    SHELL = mat('Shell', '#7fb77e', 0.7)
    SHELL2 = mat('Shell2', '#b6dba0', 0.7)
    SKIN = mat('TurtleSkin', '#c7d99a', 0.85)
    body = join('pet_turtle', [ball('shell', 1.0, (0, 0, 0.09), SHELL, scale=(0.13, 0.16, 0.075), seg=20, rings=10),
                               cyl('rim', 0.135, 0.025, (0, 0, 0.055), SHELL2, verts=24, bevel=0.01, scale=(1, 1.2, 1))]
                + [ball('plate', 1.0, (x, y, 0.15), SHELL2, scale=(0.04, 0.045, 0.02), seg=10, rings=6)
                   for x, y in ((0, 0), (-0.06, 0.05), (0.06, 0.05), (-0.06, -0.05), (0.06, -0.05))], (0, 0, 0))
    hp = [ball('h', 1.0, (0, -0.22, 0.08), SKIN, scale=(0.05, 0.06, 0.045), seg=14, rings=8),
          ball('smile', 1.0, (0, -0.275, 0.065), mat('TurtleMouth', '#8e9e6a', 0.8), scale=(0.02, 0.005, 0.004), seg=8, rings=4)]
    eyes(hp, 0.028, -0.26, 0.095, 0.012)
    head = join('Head', hp, (0, -0.16, 0.07))
    parent_keep(head, body)
    tail = join('Tail', [cone('t', 0.02, 0.003, 0.06, (0, 0.2, 0.05), SKIN, verts=8, rot=(deg(-80), 0, 0), bevel=0.005)], (0, 0.17, 0.05))
    parent_keep(tail, body)
    for name, x, y in (('LegFL', -0.1, -0.1), ('LegFR', 0.1, -0.1), ('LegBL', -0.1, 0.1), ('LegBR', 0.1, 0.1)):
        leg = join(name, [ball('l', 1.0, (x * 1.15, y * 1.1, 0.03), SKIN, scale=(0.04, 0.035, 0.03), seg=10, rings=6)], (x, y, 0.05))
        parent_keep(leg, body)
    return body


def snake():
    SKIN = mat('SnakeSkin', '#9ed6a8', 0.6)
    BELLY = mat('SnakeBelly', '#f6f0c8', 0.7)
    SPOT = mat('SnakeSpot', '#6fb07c', 0.6)
    # head at the front (-Y); body segments chain backwards (+Y), each a child of the previous
    hp = [ball('h', 1.0, (0, -0.06, 0.05), SKIN, scale=(0.055, 0.07, 0.04), seg=16, rings=10),
          ball('jaw', 1.0, (0, -0.07, 0.03), BELLY, scale=(0.045, 0.055, 0.02), seg=12, rings=6),
          ball('tongue', 1.0, (0, -0.14, 0.03), PINK, scale=(0.006, 0.025, 0.003), seg=6, rings=4)]
    eyes(hp, 0.03, -0.1, 0.07, 0.012)
    body = join('pet_snake', [ball('neck', 1.0, (0, 0.02, 0.035), SKIN, scale=(0.04, 0.06, 0.033), seg=14, rings=8)], (0, 0, 0))
    head = join('Head', hp, (0, -0.02, 0.04))
    parent_keep(head, body)
    prev = body
    for i in range(1, 6):
        y0 = 0.06 + (i - 1) * 0.09
        r = 0.038 - i * 0.004
        parts = [ball('s', 1.0, (0, y0 + 0.045, r), SKIN, scale=(r, 0.06, r * 0.85), seg=14, rings=8),
                 ball('spot', 1.0, (0, y0 + 0.045, r * 1.75), SPOT, scale=(r * 0.5, 0.025, r * 0.15), seg=8, rings=4)]
        if i == 5:
            parts.append(cone('tip', r * 0.8, 0.002, 0.08, (0, y0 + 0.13, r * 0.8), SKIN, verts=10, rot=(deg(-90), 0, 0), bevel=0.003))
        seg = join(f'Seg{i}', parts, (0, y0, r))
        parent_keep(seg, prev)
        prev = seg
    return body


def bird():
    FEATHER = mat('Feather', '#ffe08a', 0.8)
    WING = mat('Wing', '#f7c45e', 0.8)
    BEAK = mat('Beak', '#ff9f5a', 0.5)
    CHEEK = mat('BirdCheek', '#ff9a8a', 0.8)
    body = join('pet_bird', [ball('b', 1.0, (0, 0.0, 0.07), FEATHER, scale=(0.05, 0.06, 0.055), seg=16, rings=10),
                             ball('belly', 1.0, (0, -0.025, 0.06), WHITE, scale=(0.035, 0.035, 0.04), seg=12, rings=8),
                             cone('tail', 0.03, 0.005, 0.07, (0, 0.07, 0.07), WING, verts=8, rot=(deg(-70), 0, 0), bevel=0.005),
                             cyl('footL', 0.004, 0.03, (-0.015, 0, 0.015), BEAK, verts=5, bevel=0.001),
                             cyl('footR', 0.004, 0.03, (0.015, 0, 0.015), BEAK, verts=5, bevel=0.001)], (0, 0, 0))
    hp = [ball('h', 0.042, (0, -0.03, 0.14), FEATHER, seg=16, rings=10),
          cone('beak', 0.014, 0.002, 0.03, (0, -0.075, 0.135), BEAK, verts=8, rot=(deg(90), 0, 0), bevel=0.003),
          ball('cheekL', 1.0, (-0.03, -0.055, 0.125), CHEEK, scale=(0.01, 0.005, 0.008), seg=8, rings=4),
          ball('cheekR', 1.0, (0.03, -0.055, 0.125), CHEEK, scale=(0.01, 0.005, 0.008), seg=8, rings=4),
          cone('crest', 0.012, 0.002, 0.03, (0, -0.02, 0.19), WING, verts=6, rot=(deg(-20), 0, 0), bevel=0.003)]
    eyes(hp, 0.02, -0.06, 0.15, 0.008)
    head = join('Head', hp, (0, -0.02, 0.11))
    parent_keep(head, body)
    for name, s in (('WingL', -1), ('WingR', 1)):
        w = join(name, [ball('w', 1.0, (s * 0.05, 0.01, 0.075), WING, scale=(0.012, 0.045, 0.035), seg=10, rings=6)], (s * 0.045, 0.0, 0.09))
        parent_keep(w, body)
    return body


for fn in (dog, cat, turtle, snake, bird):
    fn()
export_glb(OUT)
