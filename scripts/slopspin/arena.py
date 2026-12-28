"""Build SlopSpin's one GLB. Run blender -b --factory-startup -P scripts/slopspin/arena.py."""
import sys
from math import cos, radians, sin, tau
from pathlib import Path

import bmesh
import bpy

# Reuse the project's Blender primitive library. One vertex-painted draw per
# moving rotor and per arena finish. Dimensions are in simulation units.
ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "scripts/slopfight/blender"))
from common import Geo, export_glb, hexc, mix

INK = "#090e25"
STEEL = "#46527b"
CHROME = "#ceecff"
CYAN = "#51eaff"
VIOLET = "#955cff"


def polar(r, a, h):
    return (r * cos(a), r * sin(a), h)


def plate(g, outline, angle, bottom, top, tint, bevel=0):
    g.prism(outline, top-bottom, (0, 0, top), (-90, 0, angle), bevel=bevel, color=tint)


def band(g, inner, outer, z, color, n, gap=0, rise=0):
    for i in range(n):
        a, b = tau * i/n + gap, tau * (i+1)/n - gap
        g.quad([polar(inner, a, z), polar(outer, a, z+rise),
                polar(outer, b, z+rise), polar(inner, b, z)], color, noise=0, jit=0)


def stadium():
    # Shallow paraboloid matched by the moving tips, from y=0 to y=80.
    bowl, deck, lights, rim = Geo("Basin"), Geo("Deck"), Geo("LED"), Geo("Rim")
    bowl.lathe([(i * 100, i*i * .8) for i in range(10, -1, -1)],
               color="#8ca8df", segs=112, noise=0, jit=0)

    deck.lathe([(1110, -220), (1162, -70), (1162, 34), (1125, 109),
                (1088, 125), (1045, 125), (1000, 80)], segs=112, color=STEEL)
    # Drum brake and perforated undertray. Keep all driven lamps in one mesh.
    deck.lathe([(1100, -230), (1174, -176), (1174, -146), (1144, -122)],
               segs=96, color=INK)
    deck.lathe([(1173, -171), (1180, -160), (1172, -149)], segs=96, color=CHROME)
    deck.lathe([(1150, -35), (1170, -21), (1170, -10), (1162, -3)], segs=96, color=CHROME)
    deck.lathe([(1162, -3), (1166, 28), (1127, 94)], segs=96, color=INK)
    deck.lathe([(1131, 87), (1127, 106), (1111, 123)], segs=96, color=CHROME)
    for i in range(96):
        a = tau*i/96
        def panel(g, r, z, depth, color, gap=.006):
            g.quad([polar(r, a+gap, z), polar(r, a+.065-gap, z),
                    polar(r, a+.065-gap, z+depth), polar(r, a+gap, z+depth)], color,
                   noise=0, jit=0)
        panel(lights, 1169, -128, 77, CYAN, .003)
        panel(lights, 1170, -85, 13, CHROME, .003)
        panel(deck, 1171, 1, 30, STEEL)
        if i % 6 == 0:
            plate(deck, [(1110,-66), (1180,-56), (1188,66), (1110,74)], i*3.75,
                  -182, 93, INK, 8)
        else:
            panel(lights, 1169, 38, 8, "#ffb13c", .012)
    band(deck, 1027, 1107, 128, INK, 112)
    band(deck, 1110, 1135, 113, CHROME, 112, rise=-32)
    band(rim, 980, 1003, 82, "#ffffff", 112)
    band(rim, 1002, 1027, 82, "#ffffff", 112, rise=34)
    band(lights, 1045, 1098, 130, CYAN, 192, gap=.003)
    band(lights, 1053, 1066, 131, "#ffffff", 192, gap=.003)

    # Gussets with recessed sockets, inlaid heat vents, racing chevrons.
    for i in range(16):
        a, d = i*tau/16, 360*i/16
        plate(deck, [(992, -39), (1130, -92), (1164, -66), (1164, 34),
                     (1117, 67), (997, 34)], d, 60, 153, INK, 9)
        plate(deck, [(1013, -29), (1115, -72), (1155, -50), (1155, 22),
                     (1117, 53), (1028, 27)], d, 145, 172, "#8ba5ce", 8)
        deck.cyl(29, 4, polar(1094, a, 172), segs=8, color=INK)
        deck.cyl(21, 7, polar(1094, a, 176), segs=6, color=CHROME)
        deck.cyl(10, 2, polar(1094, a, 183), segs=6, color=STEEL)
        for j in (-1, 1):
            plate(lights, [(1037, -28), (1051, -31), (1059, 27), (1044, 25)],
                  d+5.3*j, 128, 137, "#e9ffff")
    # Recessed channels and illuminated rails for each of the sixteen clamps.
        for y in (-17, 0, 17):
            plate(deck, [(1106,y-4),(1149,y-8),(1152,y),(1107,y+4)], d, 173, 174, INK)
        plate(lights, [(1018,-22), (1030,-25), (1037,20), (1029,18)], d, 172, 176, CYAN)

    # The track floats above receding tiers of seats.
    deck.lathe([(4300, 680), (3700, 25), (2700, -290), (1350, -680), (0, -680)],
               segs=80, color="#101736")
    for j in range(5):
        r, h = 1380 + j*395, -570 + j*122
        deck.lathe([(r+190, h), (r+55, h), (r, h-55)], color="#263567", segs=80)
        band(lights, r+1, r+35, h-48, CYAN if j % 2 else VIOLET, 96, gap=.002, rise=34)
        for k in range(120):
            a = tau * (k + .4 * j) / 120
            if deck.rng.random() > .62:
                continue
            w = .005 + deck.rng.random()*.014
            y = h + deck.rng.uniform(10, 74)
            tint = deck.rng.choice([CHROME, CYAN, VIOLET, "#ffe6a0"])
            lights.quad([polar(r+110, a, y), polar(r+110, a, y+20),
                         polar(r+110, a+w, y+20), polar(r+110, a+w, y)], tint)
    for g in (deck, bowl, lights, rim):
        mesh = g.build().data
        # The lathe primitive caps cylinders. Remove the end faces so
        # the nested rail shells stay open above the playing surface.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        caps = [f for f in bm.faces if len(f.verts) > 64]
        bmesh.ops.delete(bm, geom=caps, context="FACES_ONLY")
        bm.to_mesh(mesh)
        bm.free()


def rotor(i, color, dark, count, blade):
    # Layered bearing, coloured shock collar and a cast-metal wing with
    # different profiles for the three-claw, four-fang, turbine and crescent.
    g = Geo(f"Rotor{i}")
    g.lathe([(0, 0), (8, 0), (21, 17), (22, 32), (54, 48), (87, 58),
             (91, 76), (91, 88)], color=INK, segs=32)
    g.lathe([(22, 21), (41, 34), (57, 34), (61, 41), (58, 49)], color=color, segs=24)
    g.lathe([(67, 48), (90, 60), (96, 66), (96, 71)], segs=32, color=CHROME)
    g.cyl(98, 17, (0, 0, 76), segs=32, color=dark)
    g.cyl(93, 12, (0, 0, 85), segs=32, color=INK)
    g.cyl(85, 11, (0, 0, 89), segs=24, color=color)
    for j in range(count):
        d = 360*j/count
        accent = mix(hexc(color), hexc(CHROME), .38)
        plate(g, blade, d, 66, 108, CHROME, 6)
        # Split the machined cutting edge with a dark washer and paint pinstripe.
        outside = [(x * 1.008, y * 1.008) for x, y in blade]
        plate(g, outside, d, 81, 92, INK, 1.4)
        plate(g, [(x*1.014, y*1.014) for x,y in blade], d, 83, 87, color)
        inset = [(78 + (x-78)*.88, y*.8) for x, y in blade]
        plate(g, inset, d, 105, 119, dark, 3)
        tip = [(80 + (x-80)*.83, y*.65) for x, y in blade]
        plate(g, tip, d, 116, 124, color, 3)
        plate(g, [(48, -10), (81, -22), (98, -9), (64, 21)], d,
              123, 127, accent, 1)
        plate(g, [(64, 8), (96, -13), (84, 3)], d, 126, 129, dark)
        for k in (0, 7):
            plate(g, [(91+k,-17),(95+k,-18),(102+k,-6),(98+k,-5)], d, 124, 126, INK)
        g.cyl(8, 3, polar(77, radians(d), 126), segs=6, color=INK)
        g.cyl(4, 4, polar(77, radians(d), 127), segs=6, color=CHROME)
    g.lathe([(61, 102), (66, 122), (61, 130), (56, 135)], segs=12, color=INK)
    g.lathe([(60, 126), (60, 133), (54, 139)], segs=24, color=CHROME)
    band(g, 51, 58, 139, color, 24, gap=.045)
    g.cyl(50, 5, (0, 0, 138), color=dark, segs=24)
    g.cyl(46, 4, (0, 0, 141), color=color, segs=24)
    g.build()


bpy.ops.wm.read_factory_settings(use_empty=True)
stadium()
rotor(0, CYAN, "#1462b5", 3, [(28, -42), (60, -92), (89, -89), (129, -14),
                              (99, 56), (86, 19), (66, 40), (26, 29)])
rotor(1, "#ff7666", "#b61537", 4, [(27, -31), (110, -71), (105, -35), (130, -19),
                                   (96, 50), (59, 54), (66, 33), (30, 31)])
rotor(2, "#c8ff4d", "#328433", 6, [(30, -12), (95, -52), (127, -18),
                                   (124, 7), (84, 39), (59, 19), (31, 23)])
rotor(3, "#cc9aff", "#7021b1", 5, [(40, -19), (105, -52), (123, -33),
                                    (109, -14), (121, 44), (88, 27), (36, 29)])
export_glb(str(ROOT / "public/models/slopspin/arena.glb"), bake_ao=False)
