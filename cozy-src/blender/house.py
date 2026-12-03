"""House shells built from src/config/houseShapes.json (the same file the game
uses for walking and placement rules, so the model and the rules never drift).

Usage: python house.py <houseKey> <out.glb>     e.g.  python house.py l1 room_l1.glb

Objects per floor n (the game hides upper floors in cut-away view):
  F<n>_Floor, F<n>_Walls, F<n>_WindowFrame, F<n>_WindowGlass, F<n>_Railing
  Stairs (belongs to floor 0)
Recolorable materials: Floor1/Floor2, Wall, WallLow, Tile, Deck.
Coordinates: JSON uses three.js (x, z); Blender y = -z, Blender z = three y.
"""
import sys, os, json
import bpy
sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa

KEY = sys.argv[-2]
OUT = sys.argv[-1]
SHAPES = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'src', 'config', 'houseShapes.json')))
H = SHAPES[KEY]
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
TILE = mat('Tile', '#cfe8ee', 0.5)
TILE2 = mat('Tile2', '#e6f4f7', 0.5)
KTILE = mat('KitchenTile', '#f4e3c3', 0.55)
DECK = mat('Deck', '#c79a6e', 0.8)
RAIL = mat('Railing', '#ffffff', 0.7)
STEP = mat('Step', '#d9a877', 0.75)


def B(x, z):
    """three.js (x, z) -> Blender (x, y)"""
    return x, -z


def box3(name, minx, maxx, minz, maxz, y0, y1, m, bevel=0.03, seg=2):
    """axis-aligned box given in three.js coordinates"""
    cx, cz = (minx + maxx) / 2, (minz + maxz) / 2
    bx, by = B(cx, cz)
    return rbox(name, (maxx - minx, maxz - minz, y1 - y0), (bx, by, (y0 + y1) / 2), m, bevel, seg)


def floor(n, f):
    b = f['bounds']
    e = f['elevation']
    parts = []
    holes = f['holes']
    # planks along x, 0.5 m wide rows along z; skip rows/segments inside holes
    rows = round((b['maxZ'] - b['minZ']) / 0.5)
    for i in range(rows):
        z0 = b['minZ'] + i * 0.5
        segs = [(b['minX'], b['maxX'])]
        for h in holes:
            if h['minZ'] < z0 + 0.5 and h['maxZ'] > z0:
                nxt = []
                for a, c in segs:
                    if h['maxX'] <= a or h['minX'] >= c:
                        nxt.append((a, c))
                        continue
                    if h['minX'] > a: nxt.append((a, h['minX']))
                    if h['maxX'] < c: nxt.append((h['maxX'], c))
                segs = nxt
        for a, c in segs:
            parts.append(box3('plank', a, c, z0 + 0.005, z0 + 0.495, e - 0.1, e, F1 if i % 2 else F2, 0.02, 1))
    # slab under the planks (thicker for upper floors = ceiling of the floor below)
    thick = 0.16 if e == 0 else 0.2
    slab = [(b['minX'] - 0.2, b['maxX'], b['minZ'] - 0.2, b['maxZ'])]
    for h in holes:
        nxt = []
        for (a, c, d, g) in slab:
            if h['maxX'] <= a or h['minX'] >= c or h['maxZ'] <= d or h['minZ'] >= g:
                nxt.append((a, c, d, g)); continue
            if h['minZ'] > d: nxt.append((a, c, d, h['minZ']))
            if h['maxZ'] < g: nxt.append((a, c, h['maxZ'], g))
            lo, hi = max(d, h['minZ']), min(g, h['maxZ'])
            if h['minX'] > a: nxt.append((a, h['minX'], lo, hi))
            if h['maxX'] < c: nxt.append((h['maxX'], c, lo, hi))
        slab = nxt
    for (a, c, d, g) in slab:
        parts.append(box3('slab', a, c, d, g, e - 0.1 - thick, e - 0.1, LOW, 0.04))
    # zones: tiles for bathroom / kitchen, deck for balcony
    for z in f['zones']:
        m1, m2 = (TILE, TILE2) if z['type'] == 'bathroom' else (KTILE, KTILE) if z['type'] == 'kitchen' else (DECK, DECK)
        step = 0.5 if z['type'] != 'balcony' else 0.25
        x = z['minX']
        k = 0
        while x < z['maxX'] - 0.01:
            zz = z['minZ']
            while zz < z['maxZ'] - 0.01:
                x1 = min(x + step, z['maxX'])
                z1 = min(zz + (step if z['type'] != 'balcony' else z['maxZ'] - z['minZ']), z['maxZ'])
                parts.append(box3('tile', x + 0.01, x1 - 0.01, zz + 0.01, z1 - 0.01, e, e + 0.012,
                                  m1 if k % 2 == 0 else m2, 0.004, 1))
                k += 1
                zz = z1
            x += step
            if z['type'] != 'balcony' and round((z['maxZ'] - z['minZ']) / step) % 2 == 0:
                k += 1
    join(f'F{n}_Floor', parts)


def walls(n, f):
    b = f['bounds']
    e = f['elevation']
    hgt = f['wallHeight']
    back = box3('back', b['minX'] - 0.2, b['maxX'], b['minZ'] - 0.2, b['minZ'], e - 0.05, e + hgt, WALL, 0.05)
    left = box3('left', b['minX'] - 0.2, b['minX'], b['minZ'] - 0.2, b['maxZ'], e - 0.05, e + hgt, WALL, 0.05)
    frames, glass = [], []
    for w in f['windows']:
        at, wd = w['at'], w['width']
        if w['wall'] == 'left':
            cut = box3('cut', b['minX'] - 0.5, b['minX'] + 0.3, at - wd / 2, at + wd / 2, e + 0.95, e + 2.05, None, 0)
            boolean_cut(left, cut)
            frames += window_frame('left', b['minX'] - 0.1, at, wd, e)
            glass.append(box3('glass', b['minX'] - 0.11, b['minX'] - 0.09, at - wd / 2, at + wd / 2, e + 0.95, e + 2.05,
                              GLASS, 0))
        else:
            cut = box3('cut', at - wd / 2, at + wd / 2, b['minZ'] - 0.5, b['minZ'] + 0.3, e + 0.95, e + 2.05, None, 0)
            boolean_cut(back, cut)
            frames += window_frame('back', b['minZ'] - 0.1, at, wd, e)
            glass.append(box3('glass', at - wd / 2, at + wd / 2, b['minZ'] - 0.11, b['minZ'] - 0.09, e + 0.95, e + 2.05,
                              GLASS, 0))
    parts = [back, left]
    W = b['maxX'] - b['minX']
    D = b['maxZ'] - b['minZ']
    # wainscot, trim, baseboards
    parts += [box3('lowB', b['minX'], b['maxX'], b['minZ'], b['minZ'] + 0.03, e, e + 0.85, LOW, 0.012),
              box3('lowL', b['minX'], b['minX'] + 0.03, b['minZ'], b['maxZ'], e, e + 0.85, LOW, 0.012),
              box3('trimB', b['minX'], b['maxX'], b['minZ'], b['minZ'] + 0.06, e + 0.835, e + 0.885, TRIM, 0.02),
              box3('trimL', b['minX'], b['minX'] + 0.06, b['minZ'], b['maxZ'], e + 0.835, e + 0.885, TRIM, 0.02),
              box3('baseB', b['minX'], b['maxX'], b['minZ'], b['minZ'] + 0.05, e, e + 0.1, TRIM, 0.02),
              box3('baseL', b['minX'], b['minX'] + 0.05, b['minZ'], b['maxZ'], e, e + 0.1, TRIM, 0.02)]
    # interior half walls (bathroom etc.) with a rounded cap
    for p in f['partitions']:
        parts.append(box3('part', p['minX'], p['maxX'], p['minZ'], p['maxZ'], e, e + p['height'], WALL, 0.03))
        parts.append(box3('cap', p['minX'] - 0.02, p['maxX'] + 0.02, p['minZ'] - 0.02 if p['minZ'] > b['minZ'] else p['minZ'],
                          p['maxZ'] + 0.02, e + p['height'], e + p['height'] + 0.05, TRIM, 0.02))
    join(f'F{n}_Walls', parts)
    if frames:
        join(f'F{n}_WindowFrame', frames)
        join(f'F{n}_WindowGlass', glass)
    _ = W, D


def window_frame(wall, pos, at, wd, e):
    """frame + sill + curtains; `pos` is the wall plane (x for left wall, z for back wall)"""
    out = []
    if wall == 'left':
        def bx(dx0, dx1, z0, z1, y0, y1, m, bev=0.03):
            return box3('f', pos + dx0, pos + dx1, z0, z1, y0, y1, m, bev)
        out += [bx(-0.15, 0.15, at - wd / 2 - 0.08, at + wd / 2 + 0.08, e + 2.05, e + 2.13, FRAME),
                bx(-0.15, 0.15, at - wd / 2 - 0.08, at + wd / 2 + 0.08, e + 0.87, e + 0.95, FRAME),
                bx(-0.15, 0.15, at - wd / 2 - 0.08, at - wd / 2, e + 0.95, e + 2.05, FRAME),
                bx(-0.15, 0.15, at + wd / 2, at + wd / 2 + 0.08, e + 0.95, e + 2.05, FRAME),
                bx(-0.03, 0.03, at - 0.02, at + 0.02, e + 0.95, e + 2.05, FRAME, 0.012),
                bx(-0.03, 0.03, at - wd / 2, at + wd / 2, e + 1.48, e + 1.52, FRAME, 0.012),
                bx(0.0, 0.3, at - wd / 2 - 0.13, at + wd / 2 + 0.13, e + 0.83, e + 0.89, FRAME, 0.025)]
        bx_, by_ = B(pos + 0.22, at)
        out.append(cyl('rod', 0.022, wd + 0.7, (bx_, by_, e + 2.22), ROD, verts=10, bevel=0.01, rot=(deg(90), 0, 0)))
        for side in (-1, 1):
            for k in range(4):
                zz = at + side * (wd / 2 + 0.07 + k * 0.07)
                px, py = B(pos + 0.22, zz)
                out.append(cyl('pleat', 0.045, 1.55, (px, py, e + 1.42), CURT, verts=8, bevel=0.0))
    else:
        def bz(x0, x1, dz0, dz1, y0, y1, m, bev=0.03):
            return box3('f', x0, x1, pos + dz0, pos + dz1, y0, y1, m, bev)
        out += [bz(at - wd / 2 - 0.08, at + wd / 2 + 0.08, -0.15, 0.15, e + 2.05, e + 2.13, FRAME),
                bz(at - wd / 2 - 0.08, at + wd / 2 + 0.08, -0.15, 0.15, e + 0.87, e + 0.95, FRAME),
                bz(at - wd / 2 - 0.08, at - wd / 2, -0.15, 0.15, e + 0.95, e + 2.05, FRAME),
                bz(at + wd / 2, at + wd / 2 + 0.08, -0.15, 0.15, e + 0.95, e + 2.05, FRAME),
                bz(at - 0.02, at + 0.02, -0.03, 0.03, e + 0.95, e + 2.05, FRAME, 0.012),
                bz(at - wd / 2, at + wd / 2, -0.03, 0.03, e + 1.48, e + 1.52, FRAME, 0.012),
                bz(at - wd / 2 - 0.13, at + wd / 2 + 0.13, 0.0, 0.3, e + 0.83, e + 0.89, FRAME, 0.025)]
        bx_, by_ = B(at, pos + 0.22)
        out.append(cyl('rod', 0.022, wd + 0.7, (bx_, by_, e + 2.22), ROD, verts=10, bevel=0.01, rot=(0, deg(90), 0)))
        for side in (-1, 1):
            for k in range(4):
                xx = at + side * (wd / 2 + 0.07 + k * 0.07)
                px, py = B(xx, pos + 0.22)
                out.append(cyl('pleat', 0.045, 1.55, (px, py, e + 1.42), CURT, verts=8, bevel=0.0))
    return out


def railings(n, f):
    e = f['elevation']
    parts = []
    for r in f['railings']:
        parts.append(box3('rail', r['minX'], r['maxX'], r['minZ'], r['maxZ'], e + 0.85, e + 0.92, RAIL, 0.025))
        along_x = (r['maxX'] - r['minX']) > (r['maxZ'] - r['minZ'])
        length = (r['maxX'] - r['minX']) if along_x else (r['maxZ'] - r['minZ'])
        k = max(2, int(length / 0.25) + 1)
        for i in range(k):
            t = i / (k - 1)
            if along_x:
                x = r['minX'] + 0.04 + t * (r['maxX'] - r['minX'] - 0.08); z = (r['minZ'] + r['maxZ']) / 2
            else:
                z = r['minZ'] + 0.04 + t * (r['maxZ'] - r['minZ'] - 0.08); x = (r['minX'] + r['maxX']) / 2
            bx_, by_ = B(x, z)
            parts.append(cyl('post', 0.022, 0.86, (bx_, by_, e + 0.43), RAIL, verts=6, bevel=0.0))
    if parts:
        join(f'F{n}_Railing', parts)


def stairs(s, floors):
    if not s:
        return
    p = s['path']
    (x0, y0, z0), (x1, y1, z1) = p[1], p[2]
    blk = s['block']
    n = 14
    parts = []
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        za, zb = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
        top = y0 + (y1 - y0) * t1
        parts.append(box3('step', blk['minX'] + 0.05, blk['maxX'] - 0.05, min(za, zb), max(za, zb), top - 0.08, top,
                          STEP, 0.02, 1))
        parts.append(box3('riser', blk['minX'] + 0.08, blk['maxX'] - 0.08, min(za, zb) + 0.05, max(za, zb) - 0.02,
                          0, top - 0.08, LOW, 0.0))
    # side rail on the open (right) side
    for i in range(0, n + 1, 3):
        t = i / n
        zz = z0 + (z1 - z0) * t
        yy = y0 + (y1 - y0) * t
        bx_, by_ = B(blk['maxX'] - 0.08, zz)
        parts.append(cyl('post', 0.02, 0.85, (bx_, by_, yy + 0.42), RAIL, verts=6, bevel=0.0))
    join('Stairs', parts)


for i, f in enumerate(H['floors']):
    floor(i, f)
    walls(i, f)
    railings(i, f)
stairs(H['stairs'], H['floors'])
export_glb(OUT)
