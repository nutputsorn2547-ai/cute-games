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
PORC = mat('Porcelain', '#fbfdff', 0.25)
WATER = mat('Water', '#9fd8f0', 0.1)
STEEL = mat('Steel', '#d7dde2', 0.35, metal=0.1)
PAINT = mat('Paint', '#ffd6a5', 0.6)         # recolorable (fridge, cabinets, stove)
PAINT2 = mat('Paint2', '#fff1de', 0.6)
TEDDY = mat('Teddy', '#d9a37a', 1.0)
TEDDY2 = mat('Teddy2', '#f3d3b5', 1.0)
CLOUD = mat('Cloud', '#ffffff', 0.95)
CACTUS = mat('Cactus', '#8cc98a', 0.7)
FLOWER = mat('Flower', '#ff9fb5', 0.7)
ART1 = mat('Art1', '#ffc9a8', 0.9)
ART2 = mat('Art2', '#a8d8c8', 0.9)
ART3 = mat('Art3', '#fff1b8', 0.9)
BURNER = mat('Burner', '#4b4650', 0.5)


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


def legs4(p, w, d, h, r=0.03, m=None, inset=0.06):
    for x in (-w / 2 + inset, w / 2 - inset):
        for y in (-d / 2 + inset, d / 2 - inset):
            p.append(cyl('leg', r, h, (x, y, h / 2), m or WOOD_D, verts=10, bevel=0.01))


def bed_cloud():
    import math
    p = [rbox('base', (1.5, 2.0, 0.3), (0, 0, 0.17), WHITE, 0.12, 4),
         rbox('mattress', (1.38, 1.84, 0.2), (0, 0.0, 0.41), PILLOW, 0.09, 4),
         rbox('blanket', (1.42, 1.15, 0.09), (0, -0.33, 0.52), FABRIC, 0.04, 4),
         rbox('fold', (1.44, 0.2, 0.11), (0, 0.26, 0.535), FABRIC2, 0.05, 4),
         ball('pillow', 1.0, (0, 0.62, 0.57), PILLOW, scale=(0.5, 0.2, 0.08), seg=20, rings=10)]
    # cloud-shaped headboard
    for i, (x, z, r) in enumerate(((-0.55, 0.62, 0.3), (-0.2, 0.82, 0.36), (0.2, 0.84, 0.36), (0.56, 0.62, 0.3),
                                   (0, 0.55, 0.32))):
        p.append(ball('puff', r, (x, 0.95, z), CLOUD, scale=(1, 0.32, 1), seg=20, rings=12))
    return join('bed_cloud', p)


def desk_small():
    p = [rbox('top', (1.0, 0.6, 0.05), (0, 0, 0.695), WOOD_L, 0.02),
         rbox('apron', (0.92, 0.52, 0.08), (0, 0, 0.63), WOOD, 0.015)]
    for x in (-0.44, 0.44):
        for y in (-0.24, 0.24):
            p.append(cone('leg', 0.03, 0.022, 0.67, (x, y, 0.335), WOOD_D, verts=10, bevel=0.008))
    return join('desk_small', p)


def stool():
    p = [cyl('seat', 0.2, 0.06, (0, 0, 0.42), WOOD, verts=24, bevel=0.025),
         cyl('cushion', 0.18, 0.05, (0, 0, 0.47), FABRIC, verts=24, bevel=0.022),
         torus('ring', 0.15, 0.012, (0, 0, 0.18), WOOD_D, maj_seg=20, min_seg=6)]
    import math
    for i in range(3):
        a = i / 3 * math.tau
        p.append(cyl('leg', 0.022, 0.42, (math.cos(a) * 0.14, math.sin(a) * 0.14, 0.2), WOOD_D, verts=8, bevel=0.008,
                     rot=(math.sin(a) * 0.08, -math.cos(a) * 0.08, 0)))
    return join('stool', p)


def armchair():
    p = [rbox('base', (0.86, 0.8, 0.3), (0, 0, 0.27), SOFA, 0.1, 4),
         rbox('back', (0.86, 0.22, 0.5), (0, 0.29, 0.6), SOFA, 0.1, 4),
         rbox('armL', (0.18, 0.78, 0.36), (-0.36, 0, 0.47), SOFA, 0.08, 4),
         rbox('armR', (0.18, 0.78, 0.36), (0.36, 0, 0.47), SOFA, 0.08, 4),
         rbox('cush', (0.54, 0.6, 0.12), (0, -0.07, 0.47), SOFA2, 0.05, 4)]
    legs4(p, 0.76, 0.66, 0.12, 0.035)
    return join('armchair', p)


def laptop():
    p = [rbox('base', (0.36, 0.25, 0.02), (0, -0.02, 0.01), METAL, 0.008),
         rbox('keys', (0.3, 0.12, 0.004), (0, -0.04, 0.021), WHITE, 0.002),
         rbox('lid', (0.36, 0.02, 0.24), (0, 0.11, 0.13), METAL, 0.008, rot=(deg(-12), 0, 0)),
         rbox('screen', (0.32, 0.004, 0.2), (0, 0.097, 0.13), SCREEN, 0.002, rot=(deg(-12), 0, 0))]
    return join('laptop', p)


def dresser():
    p = [rbox('body', (0.9, 0.48, 0.82), (0, 0, 0.45), PAINT, 0.04),
         rbox('top', (0.94, 0.52, 0.04), (0, 0, 0.88), WOOD_L, 0.015)]
    for z in (0.22, 0.46, 0.7):
        p.append(rbox('drawer', (0.8, 0.02, 0.2), (0, -0.245, z), PAINT2, 0.015))
        p.append(ball('knob', 0.022, (0, -0.265, z), WOOD_D, seg=10, rings=6))
    legs4(p, 0.82, 0.4, 0.05, 0.03)
    return join('dresser', p)


def beanbag():
    p = [ball('bag', 1.0, (0, 0.02, 0.24), SOFA, scale=(0.42, 0.42, 0.26), seg=24, rings=14),
         ball('back', 1.0, (0, 0.2, 0.42), SOFA, scale=(0.36, 0.18, 0.26), seg=20, rings=12),
         ball('dent', 1.0, (0, -0.06, 0.42), SOFA2, scale=(0.24, 0.22, 0.06), seg=16, rings=8)]
    return join('beanbag', p)


def coffee_table():
    p = [rbox('top', (1.0, 0.6, 0.05), (0, 0, 0.395), WOOD_L, 0.025, 4),
         rbox('shelf', (0.86, 0.46, 0.03), (0, 0, 0.12), WOOD, 0.012)]
    legs4(p, 0.92, 0.52, 0.37, 0.028)
    return join('coffee_table', p)


def side_table():
    p = [cyl('top', 0.22, 0.04, (0, 0, 0.53), WOOD_L, verts=24, bevel=0.015),
         cyl('stem', 0.03, 0.5, (0, 0, 0.26), WOOD_D, verts=10, bevel=0.01),
         cyl('foot', 0.15, 0.03, (0, 0, 0.015), WOOD_D, verts=20, bevel=0.01)]
    return join('side_table', p)


def dining_table():
    p = [rbox('top', (1.4, 0.8, 0.06), (0, 0, 0.72), WOOD_L, 0.03, 4)]
    legs4(p, 1.28, 0.68, 0.69, 0.035)
    return join('dining_table', p)


def cabinet_low():
    p = [rbox('body', (1.0, 0.42, 0.55), (0, 0, 0.32), PAINT, 0.035),
         rbox('top', (1.04, 0.46, 0.04), (0, 0, 0.6), WOOD_L, 0.015),
         rbox('doorL', (0.46, 0.02, 0.44), (-0.245, -0.215, 0.32), PAINT2, 0.015),
         rbox('doorR', (0.46, 0.02, 0.44), (0.245, -0.215, 0.32), PAINT2, 0.015),
         ball('k1', 0.02, (-0.05, -0.235, 0.36), WOOD_D, seg=8, rings=6),
         ball('k2', 0.02, (0.05, -0.235, 0.36), WOOD_D, seg=8, rings=6)]
    legs4(p, 0.92, 0.34, 0.05, 0.025)
    return join('cabinet_low', p)


def floor_lamp():
    p = [cyl('base', 0.16, 0.04, (0, 0, 0.02), METAL, verts=20, bevel=0.015),
         cyl('pole', 0.015, 1.3, (0, 0, 0.68), METAL, verts=8, bevel=0.005),
         cone('shade', 0.24, 0.15, 0.28, (0, 0, 1.42), SHADE, verts=24, bevel=0.015),
         ball('bulb', 0.06, (0, 0, 1.33), BULB, seg=12, rings=8)]
    return join('floor_lamp', p)


def cactus():
    p = [cone('pot', 0.065, 0.08, 0.1, (0, 0, 0.05), POT, verts=16, bevel=0.012),
         ball('body', 1.0, (0, 0, 0.17), CACTUS, scale=(0.055, 0.055, 0.09), seg=14, rings=10),
         ball('arm', 1.0, (0.05, 0, 0.2), CACTUS, scale=(0.025, 0.025, 0.04), seg=10, rings=6),
         ball('flower', 0.02, (0, 0, 0.265), FLOWER, seg=8, rings=6)]
    return join('cactus', p)


def plant_tall():
    import math
    p = [cyl('pot', 0.2, 0.36, (0, 0, 0.18), WHITE, verts=20, bevel=0.04),
         cyl('soil', 0.18, 0.02, (0, 0, 0.35), SOIL, verts=20, bevel=0.005),
         cyl('trunk', 0.025, 0.7, (0, 0, 0.7), WOOD_D, verts=8, bevel=0.01)]
    for i in range(9):
        a = i / 9 * math.tau
        z = 0.85 + (i % 3) * 0.18
        r = 0.18 + (i % 2) * 0.06
        p.append(ball('leaf', 1.0, (math.cos(a) * r, math.sin(a) * r, z), LEAF if i % 2 else LEAF2,
                      scale=(0.2, 0.08, 0.12), seg=12, rings=8, rot=(0, -0.4, a)))
    return join('plant_tall', p)


def rug_round():
    p = [cyl('rug', 0.8, 0.02, (0, 0, 0.01), RUG, verts=40, bevel=0.008),
         cyl('rug2', 0.55, 0.02, (0, 0, 0.016), RUG2, verts=40, bevel=0.008),
         cyl('rug3', 0.3, 0.02, (0, 0, 0.02), RUG, verts=32, bevel=0.008)]
    return join('rug_round', p)


def frame():
    # hangs on a wall: origin at the wall surface, picture faces -Y
    p = [rbox('frame', (0.5, 0.04, 0.4), (0, -0.02, 0), WOOD, 0.015),
         rbox('mat', (0.42, 0.01, 0.32), (0, -0.041, 0), WHITE, 0.004),
         ball('sun', 0.05, (0.1, -0.047, 0.06), ART3, scale=(1, 0.15, 1), seg=12, rings=6),
         rbox('hill1', (0.3, 0.01, 0.12), (-0.06, -0.047, -0.08), ART2, 0.03),
         rbox('hill2', (0.22, 0.01, 0.1), (0.1, -0.048, -0.1), ART1, 0.03)]
    return join('frame', p)


def teddy():
    p = [ball('body', 1.0, (0, 0, 0.1), TEDDY, scale=(0.09, 0.08, 0.1), seg=16, rings=10),
         ball('head', 0.075, (0, -0.01, 0.24), TEDDY, seg=16, rings=10),
         ball('earL', 0.028, (-0.055, 0, 0.3), TEDDY, seg=10, rings=6),
         ball('earR', 0.028, (0.055, 0, 0.3), TEDDY, seg=10, rings=6),
         ball('snout', 1.0, (0, -0.07, 0.23), TEDDY2, scale=(0.03, 0.02, 0.022), seg=10, rings=6),
         ball('belly', 1.0, (0, -0.06, 0.1), TEDDY2, scale=(0.05, 0.025, 0.06), seg=10, rings=6),
         ball('eyeL', 0.009, (-0.028, -0.068, 0.26), DARK, seg=6, rings=4),
         ball('eyeR', 0.009, (0.028, -0.068, 0.26), DARK, seg=6, rings=4),
         ball('armL', 1.0, (-0.09, -0.02, 0.13), TEDDY, scale=(0.03, 0.03, 0.05), seg=10, rings=6),
         ball('armR', 1.0, (0.09, -0.02, 0.13), TEDDY, scale=(0.03, 0.03, 0.05), seg=10, rings=6),
         ball('legL', 1.0, (-0.05, -0.05, 0.03), TEDDY, scale=(0.035, 0.045, 0.03), seg=10, rings=6),
         ball('legR', 1.0, (0.05, -0.05, 0.03), TEDDY, scale=(0.035, 0.045, 0.03), seg=10, rings=6)]
    return join('teddy', p)


def toilet():
    p = [rbox('tank', (0.42, 0.18, 0.36), (0, 0.22, 0.62), PORC, 0.05, 4),
         rbox('lid', (0.44, 0.2, 0.04), (0, 0.22, 0.82), PORC, 0.015),
         cone('base', 0.15, 0.19, 0.32, (0, -0.02, 0.16), PORC, verts=20, bevel=0.03),
         ball('bowl', 1.0, (0, -0.06, 0.36), PORC, scale=(0.2, 0.26, 0.1), seg=20, rings=10),
         ball('seat', 1.0, (0, -0.06, 0.44), FABRIC2, scale=(0.19, 0.24, 0.025), seg=20, rings=8),
         rbox('flush', (0.06, 0.02, 0.02), (0.14, 0.12, 0.74), STEEL, 0.006)]
    return join('toilet', p)


def sink():
    p = [rbox('cab', (0.6, 0.42, 0.66), (0, 0, 0.35), PAINT, 0.04),
         rbox('door', (0.5, 0.02, 0.5), (0, -0.215, 0.36), PAINT2, 0.015),
         rbox('top', (0.64, 0.46, 0.06), (0, 0, 0.71), PORC, 0.02),
         ball('basin', 1.0, (0, -0.02, 0.745), WATER, scale=(0.2, 0.15, 0.012), seg=20, rings=8),
         cyl('tap', 0.015, 0.14, (0, 0.15, 0.8), STEEL, verts=8, bevel=0.005),
         rbox('spout', (0.03, 0.1, 0.025), (0, 0.11, 0.87), STEEL, 0.01),
         rbox('mirror', (0.48, 0.03, 0.56), (0, 0.2, 1.42), STEEL, 0.03),
         rbox('glass', (0.42, 0.01, 0.5), (0, 0.183, 1.42), mat('Mirror', '#e9f6ff', 0.05, emit=0.15), 0.004)]
    return join('sink', p)


def bathtub():
    p = [rbox('outer', (1.5, 0.75, 0.52), (0, 0, 0.3), PORC, 0.15, 4),
         rbox('water', (1.3, 0.56, 0.02), (0, 0, 0.5), WATER, 0.008),
         ball('bubble1', 0.08, (-0.3, -0.05, 0.53), CLOUD, seg=10, rings=6),
         ball('bubble2', 0.06, (-0.18, 0.08, 0.53), CLOUD, seg=10, rings=6),
         ball('bubble3', 0.07, (0.35, 0.0, 0.53), CLOUD, seg=10, rings=6),
         cyl('tap', 0.02, 0.2, (0.62, 0.0, 0.66), STEEL, verts=8, bevel=0.006)]
    for x in (-0.6, 0.6):
        for y in (-0.26, 0.26):
            p.append(ball('foot', 0.05, (x, y, 0.04), WOOD_D, seg=10, rings=6))
    return join('bathtub', p)


def fridge():
    p = [rbox('body', (0.66, 0.62, 1.7), (0, 0, 0.87), PAINT, 0.08, 4),
         rbox('door1', (0.62, 0.03, 0.5), (0, -0.315, 1.43), PAINT2, 0.04),
         rbox('door2', (0.62, 0.03, 0.98), (0, -0.315, 0.62), PAINT2, 0.04),
         rbox('h1', (0.03, 0.03, 0.22), (0.24, -0.345, 1.36), STEEL, 0.012),
         rbox('h2', (0.03, 0.03, 0.3), (0.24, -0.345, 0.86), STEEL, 0.012),
         ball('magnet', 1.0, (-0.12, -0.335, 1.5), FLOWER, scale=(0.04, 0.012, 0.04), seg=10, rings=6)]
    return join('fridge', p)


def stove():
    p = [rbox('body', (0.9, 0.6, 0.86), (0, 0, 0.45), PAINT, 0.04),
         rbox('top', (0.94, 0.64, 0.05), (0, 0, 0.905), PAINT2, 0.02),
         rbox('oven', (0.6, 0.02, 0.36), (0.12, -0.305, 0.42), mat('OvenGlass', '#5b5560', 0.2), 0.02),
         rbox('handle', (0.5, 0.03, 0.025), (0.12, -0.33, 0.66), STEEL, 0.01)]
    for x in (0.0, 0.3):
        for y in (-0.12, 0.14):
            p.append(cyl('burner', 0.09, 0.015, (x, y, 0.935), BURNER, verts=18, bevel=0.005))
    for i, x in enumerate((-0.3, -0.18)):
        p.append(ball('knob', 0.025, (x - 0.02, -0.31, 0.75), STEEL, seg=8, rings=6))
    p.append(cyl('pot', 0.11, 0.12, (-0.27, 0.0, 0.99), STEEL, verts=18, bevel=0.02))
    return join('stove', p)


for fn in (bed_cloud, desk_small, stool, armchair, laptop, dresser, beanbag, coffee_table, side_table,
           dining_table, cabinet_low, floor_lamp, cactus, plant_tall, rug_round, frame, teddy, toilet, sink,
           bathtub, fridge, stove):
    fn()
for fn in (bed, desk, chair, computer, wardrobe, bookshelf, plant, rug, lamp_desk, clock, mug, book, sofa):
    fn()

export_glb(OUT)
