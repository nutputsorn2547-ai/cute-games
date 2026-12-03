"""Furniture set. Each top-level object is one catalog model, origin at the
centre of its footprint on the floor, front facing -Y (three.js +Z).
Its name must match `model` in src/config/furniture.ts.
Child objects with fixed names are animated by the game:
  clock: ClockHour, ClockMinute (pivot at clock centre, rotate around Y in three.js)
  computer: material "Screen" glows while focusing
"""
import sys, os
import bpy
sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa

OUT = sys.argv[-1]
reset()

WOOD = mat('Wood', '#d9a877', 0.75)
WOOD_D = mat('WoodDark', '#b98256', 0.75)
WOOD_L = mat('WoodLight', '#ecc9a0', 0.75)
WHITE = mat('Cream', '#fff6ea', 0.85)
FABRIC = mat('Fabric', '#ffb5c0', 0.95)     # recolorable
FABRIC2 = mat('Fabric2', '#ffd6dc', 0.95)
PILLOW = mat('Pillow', '#fffdf8', 0.95)
METAL = mat('Metal', '#e8e1da', 0.5, metal=0.1)
DARK = mat('Plastic', '#5b5560', 0.6)
SCREEN = mat('Screen', '#9fd6ff', 0.3, emit=0.4)
LEAF = mat('Leaf', '#7cc48b', 0.8)
LEAF2 = mat('Leaf2', '#5aa86e', 0.8)
POT = mat('Pot', '#f2a983', 0.8)
SOIL = mat('Soil', '#7a5640', 1.0)
RUG = mat('Rug', '#f7d9a8', 1.0)            # recolorable
RUG2 = mat('Rug2', '#fbe9c8', 1.0)
BULB = mat('Bulb', '#fff1c4', 0.4, emit=2.0)
SHADE = mat('Shade', '#ffe2a8', 0.9)
BOOKS = [mat('Book1', '#f6a6a6'), mat('Book2', '#9fc9e8'), mat('Book3', '#b6dba0'), mat('Book4', '#f4d38b'),
         mat('Book5', '#c7b3e6')]
MUG = mat('Mug', '#ffffff', 0.5)
COCOA = mat('Cocoa', '#8a5a3c', 0.4)
SOFA = mat('Sofa', '#a8cfe0', 0.95)         # recolorable
SOFA2 = mat('Sofa2', '#c9e3ef', 0.95)


def bed():
    p = [rbox('base', (1.4, 1.95, 0.26), (0, 0, 0.19), WOOD, 0.05),
         rbox('head', (1.48, 0.14, 1.0), (0, 0.93, 0.5), WOOD, 0.07, 4),
         rbox('foot', (1.48, 0.12, 0.5), (0, -0.94, 0.25), WOOD, 0.05, 4),
         rbox('mattress', (1.32, 1.82, 0.2), (0, 0.0, 0.41), PILLOW, 0.08, 4),
         rbox('blanket', (1.38, 1.15, 0.09), (0, -0.33, 0.52), FABRIC, 0.04, 4),
         rbox('fold', (1.4, 0.2, 0.11), (0, 0.26, 0.535), FABRIC2, 0.05, 4),
         ball('pillow', 1.0, (0, 0.6, 0.57), PILLOW, scale=(0.48, 0.2, 0.08), seg=20, rings=10)]
    for x in (-0.62, 0.62):
        for y in (-0.88, 0.88):
            p.append(cyl('foot', 0.05, 0.08, (x, y, 0.04), WOOD_D, verts=12))
    return join('bed', p)


def desk():
    p = [rbox('top', (1.4, 0.7, 0.06), (0, 0, 0.72), WOOD_L, 0.025),
         rbox('sideL', (0.06, 0.64, 0.69), (-0.64, 0, 0.345), WOOD, 0.025),
         rbox('drawer', (0.42, 0.62, 0.34), (0.4, 0, 0.52), WOOD, 0.03),
         ball('knob', 0.025, (0.4, -0.315, 0.52), WOOD_D, seg=10, rings=6),
         rbox('sideR', (0.06, 0.64, 0.69), (0.64, 0, 0.345), WOOD, 0.025),
         rbox('back', (1.24, 0.03, 0.3), (0, 0.3, 0.5), WOOD, 0.012)]
    return join('desk', p)


def chair():
    p = [rbox('seat', (0.46, 0.46, 0.07), (0, 0, 0.4), WOOD, 0.03),
         rbox('cushion', (0.42, 0.42, 0.06), (0, -0.01, 0.46), FABRIC, 0.03, 4),
         rbox('back', (0.44, 0.07, 0.4), (0, 0.2, 0.68), WOOD, 0.035, 4),
         rbox('backc', (0.36, 0.04, 0.26), (0, 0.16, 0.7), FABRIC2, 0.02)]
    for x in (-0.19, 0.19):
        for y in (-0.19, 0.19):
            p.append(cyl('leg', 0.025, 0.37, (x, y, 0.185), WOOD_D, verts=10, bevel=0.01))
    return join('chair', p)


def computer():
    p = [rbox('base', (0.22, 0.15, 0.02), (0, 0.1, 0.01), METAL, 0.008),
         rbox('neck', (0.06, 0.04, 0.16), (0, 0.12, 0.09), METAL, 0.015),
         rbox('frame', (0.66, 0.05, 0.42), (0, 0.1, 0.36), METAL, 0.03, 4),
         rbox('screen', (0.6, 0.01, 0.36), (0, 0.072, 0.36), SCREEN, 0.004),
         rbox('keyboard', (0.44, 0.15, 0.025), (0, -0.14, 0.0125), METAL, 0.01),
         rbox('keys', (0.4, 0.11, 0.008), (0, -0.14, 0.027), WHITE, 0.003),
         ball('mouse', 1.0, (0.33, -0.13, 0.018), WHITE, scale=(0.035, 0.055, 0.022), seg=12, rings=8)]
    return join('computer', p)


def wardrobe():
    p = [rbox('body', (1.0, 0.55, 1.72), (0, 0, 0.92), WOOD, 0.05),
         rbox('crown', (1.06, 0.6, 0.07), (0, 0, 1.8), WOOD_D, 0.03),
         rbox('doorL', (0.46, 0.03, 1.5), (-0.24, -0.28, 0.95), WOOD_L, 0.02),
         rbox('doorR', (0.46, 0.03, 1.5), (0.24, -0.28, 0.95), WOOD_L, 0.02),
         ball('knobL', 0.03, (-0.05, -0.31, 0.95), WOOD_D, seg=10, rings=6),
         ball('knobR', 0.03, (0.05, -0.31, 0.95), WOOD_D, seg=10, rings=6)]
    for x in (-0.42, 0.42):
        for y in (-0.2, 0.2):
            p.append(cyl('foot', 0.04, 0.06, (x, y, 0.03), WOOD_D, verts=10))
    return join('wardrobe', p)


def bookshelf():
    p = [rbox('sideL', (0.05, 0.34, 1.1), (-0.43, 0, 0.55), WOOD, 0.02),
         rbox('sideR', (0.05, 0.34, 1.1), (0.43, 0, 0.55), WOOD, 0.02),
         rbox('back', (0.82, 0.02, 1.06), (0, 0.16, 0.55), WOOD_L, 0.008)]
    for z in (0.03, 0.38, 0.73, 1.08):
        p.append(rbox('shelf', (0.9, 0.34, 0.05), (0, 0, z), WOOD, 0.02))
    # books on the two lower shelves
    import random
    random.seed(4)
    for z in (0.055, 0.405):
        x = -0.38
        while x < 0.3:
            w = random.uniform(0.045, 0.075)
            h = random.uniform(0.2, 0.28)
            p.append(rbox('book', (w, 0.24, h), (x + w / 2, -0.02, z + h / 2), random.choice(BOOKS), 0.012))
            x += w + 0.006
    p.append(ball('potS', 1.0, (0.0, -0.02, 0.83), POT, scale=(0.09, 0.09, 0.07), seg=12, rings=8))
    p.append(ball('leafS', 0.1, (0.0, -0.02, 0.93), LEAF, seg=12, rings=8))
    return join('bookshelf', p)


def plant():
    p = [cone('pot', 0.15, 0.19, 0.3, (0, 0, 0.15), POT, verts=20, bevel=0.03),
         cyl('soil', 0.17, 0.02, (0, 0, 0.29), SOIL, verts=20, bevel=0.005)]
    import math
    for i in range(7):
        a = i / 7 * math.tau
        r = 0.12 if i % 2 else 0.16
        p.append(ball('leaf', 1.0, (math.cos(a) * r, math.sin(a) * r, 0.5 + (i % 3) * 0.08),
                      LEAF if i % 2 else LEAF2, scale=(0.13, 0.07, 0.17), seg=12, rings=8,
                      rot=(math.sin(a) * 0.6, -math.cos(a) * 0.6, a)))
    p.append(ball('top', 0.13, (0, 0, 0.72), LEAF, seg=14, rings=8))
    return join('plant', p)


def rug():
    p = [cyl('rug', 1.0, 0.02, (0, 0, 0.01), RUG, verts=40, bevel=0.008, scale=(1.2, 0.9, 1)),
         cyl('rug2', 0.75, 0.02, (0, 0, 0.016), RUG2, verts=40, bevel=0.008, scale=(1.2, 0.9, 1))]
    return join('rug', p)


def lamp_desk():
    p = [cyl('base', 0.08, 0.03, (0, 0, 0.015), METAL, verts=16, bevel=0.01),
         cyl('arm', 0.012, 0.3, (0, 0, 0.17), METAL, verts=8, bevel=0.004),
         cone('shade', 0.11, 0.05, 0.12, (0, 0, 0.34), SHADE, verts=18, bevel=0.01),
         ball('bulb', 0.04, (0, 0, 0.29), BULB, seg=10, rings=6)]
    return join('lamp_desk', p)


def clock():
    import math
    p = [cyl('rim', 0.22, 0.05, (0, 0, 0), WOOD_D, verts=28, bevel=0.02, rot=(deg(90), 0, 0)),
         cyl('face', 0.19, 0.02, (0, -0.02, 0), WHITE, verts=28, bevel=0.006, rot=(deg(90), 0, 0))]
    for i in range(12):
        a = i / 12 * math.tau
        p.append(ball('tick', 0.012 if i % 3 else 0.018, (math.sin(a) * 0.155, -0.032, math.cos(a) * 0.155), DARK,
                      seg=8, rings=6))
    body = join('clock', p)
    hh = join('ClockHour', [rbox('h', (0.022, 0.01, 0.1), (0, -0.04, 0.045), DARK, 0.008)], (0, 0, 0))
    mm = join('ClockMinute', [rbox('m', (0.016, 0.01, 0.15), (0, -0.046, 0.07), FABRIC, 0.006)], (0, 0, 0))
    parent_keep(hh, body)
    parent_keep(mm, body)
    return body


def mug():
    p = [cyl('cup', 0.045, 0.09, (0, 0, 0.045), MUG, verts=16, bevel=0.012),
         cyl('cocoa', 0.038, 0.01, (0, 0, 0.085), COCOA, verts=16, bevel=0.003),
         torus('handle', 0.03, 0.009, (0.05, 0, 0.048), MUG, rot=(deg(90), 0, 0), maj_seg=12, min_seg=6)]
    return join('mug', p)


def book():
    p = [rbox('cover', (0.2, 0.15, 0.035), (0, 0, 0.0175), BOOKS[1], 0.008),
         rbox('pages', (0.19, 0.14, 0.03), (0.006, 0, 0.0175), WHITE, 0.004)]
    return join('book', p)


def sofa():
    p = [rbox('base', (1.6, 0.8, 0.3), (0, 0, 0.25), SOFA, 0.09, 4),
         rbox('back', (1.6, 0.22, 0.48), (0, 0.29, 0.56), SOFA, 0.1, 4),
         rbox('armL', (0.22, 0.8, 0.36), (-0.72, 0, 0.45), SOFA, 0.1, 4),
         rbox('armR', (0.22, 0.8, 0.36), (0.72, 0, 0.45), SOFA, 0.1, 4),
         rbox('cush1', (0.6, 0.6, 0.13), (-0.31, -0.07, 0.45), SOFA2, 0.06, 4),
         rbox('cush2', (0.6, 0.6, 0.13), (0.31, -0.07, 0.45), SOFA2, 0.06, 4)]
    for x in (-0.7, 0.7):
        for y in (-0.3, 0.3):
            p.append(cyl('foot', 0.04, 0.1, (x, y, 0.05), WOOD_D, verts=10))
    return join('sofa', p)


for fn in (bed, desk, chair, computer, wardrobe, bookshelf, plant, rug, lamp_desk, clock, mug, book, sofa):
    fn()

export_glb(OUT)
