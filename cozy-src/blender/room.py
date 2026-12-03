"""Level 1 rented room shell: 6 x 6 m floor (12 x 12 grid of 0.5 m cells),
two cut-away walls (back = three.js -Z, left = -X) and a window above the desk.
Objects: Floor, Walls, WindowGlass (tinted by time of day), WindowFrame.
Recolorable materials: Floor1/Floor2, Wall, WallLow.
"""
import sys, os
import bpy
sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa

OUT = sys.argv[-1]
reset()

F1 = mat('Floor1', '#e6bd8e', 0.7)
F2 = mat('Floor2', '#dcae7f', 0.7)
WALL = mat('Wall', '#fbefe1', 0.95)
LOW = mat('WallLow', '#f6d7c3', 0.9)
TRIM = mat('Trim', '#fffaf2', 0.8)
FRAME = mat('WinFrame', '#ffffff', 0.7)
GLASS = mat('Glass', '#bfe6ff', 0.2, emit=1.0)
CURT = mat('Curtain', '#ffe0a6', 0.95)
ROD = mat('Rod', '#c99466', 0.6)

HALF = 3.0
H = 2.6
WIN_Y = -1.0   # three.js z = +1.0 (over the desk)

# floor planks
planks = []
for i in range(12):
    y = -HALF + 0.25 + i * 0.5
    planks.append(rbox('plank', (6.0, 0.49, 0.1), (0, y, -0.05), F1 if i % 2 else F2, 0.02))
planks.append(rbox('slab', (6.4, 6.4, 0.16), (-0.2, 0.2, -0.16), LOW, 0.05))
join('Floor', planks)

back = rbox('back', (6.4, 0.2, H + 0.1), (-0.2, HALF + 0.1, H / 2 - 0.05), WALL, 0.05)
left = rbox('left', (0.2, 6.4, H + 0.1), (-HALF - 0.1, 0.2, H / 2 - 0.05), WALL, 0.05)
cut = rbox('cut', (0.8, 1.3, 1.1), (-HALF - 0.1, WIN_Y, 1.5), None, 0.0)
boolean_cut(left, cut)
walls = [back, left,
         rbox('lowB', (6.0, 0.03, 0.85), (0, HALF - 0.01, 0.425), LOW, 0.012),
         rbox('lowL', (0.03, 6.0, 0.85), (-HALF + 0.01, 0, 0.425), LOW, 0.012),
         rbox('trimB', (6.0, 0.06, 0.05), (0, HALF - 0.02, 0.86), TRIM, 0.02),
         rbox('trimL', (0.06, 6.0, 0.05), (-HALF + 0.02, 0, 0.86), TRIM, 0.02),
         rbox('baseB', (6.0, 0.05, 0.1), (0, HALF - 0.02, 0.05), TRIM, 0.02),
         rbox('baseL', (0.05, 6.0, 0.1), (-HALF + 0.02, 0, 0.05), TRIM, 0.02)]
join('Walls', walls)

wx = -HALF - 0.1
fr = [rbox('top', (0.3, 1.46, 0.08), (wx, WIN_Y, 2.09), FRAME, 0.03),
      rbox('bot', (0.3, 1.46, 0.08), (wx, WIN_Y, 0.91), FRAME, 0.03),
      rbox('l', (0.3, 0.08, 1.26), (wx, WIN_Y - 0.69, 1.5), FRAME, 0.03),
      rbox('r', (0.3, 0.08, 1.26), (wx, WIN_Y + 0.69, 1.5), FRAME, 0.03),
      rbox('mv', (0.06, 0.04, 1.1), (wx, WIN_Y, 1.5), FRAME, 0.015),
      rbox('mh', (0.06, 1.3, 0.04), (wx, WIN_Y, 1.5), FRAME, 0.015),
      rbox('sill', (0.4, 1.56, 0.06), (wx + 0.1, WIN_Y, 0.86), FRAME, 0.025),
      cyl('rod', 0.022, 2.0, (-HALF + 0.12, WIN_Y, 2.22), ROD, verts=10, bevel=0.01, rot=(deg(90), 0, 0))]
for side in (-1, 1):
    for k in range(5):
        y = WIN_Y + side * (0.72 + k * 0.07)
        fr.append(cyl('pleat', 0.045, 1.55, (-HALF + 0.12, y, 1.42), CURT, verts=10, bevel=0.03))
join('WindowFrame', fr)
join('WindowGlass', [rbox('glass', (0.02, 1.3, 1.1), (wx, WIN_Y, 1.5), GLASS, 0.0)])

export_glb(OUT)
