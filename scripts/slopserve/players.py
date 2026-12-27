"""Build the 8 x 8 transparent TV sprite atlas.
blender -b --factory-startup -P scripts/slopserve/players.py
Append -- --preview for a smaller PNG in output/playwright.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parents[2]
preview = "--preview" in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 5 if preview else 24
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
prefs = bpy.context.preferences.addons["cycles"].preferences
if any(t[0] == "OPTIX" for t in prefs.get_device_types(bpy.context)):
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == "OPTIX"
    scene.cycles.device = "GPU"

scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 1280 if preview else 2560
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG" if preview else "WEBP"
scene.render.image_settings.quality = 89
scene.render.image_settings.color_mode = "RGBA"
output = root / ("output/playwright/serve-models.png" if preview else "src/games/slopserve/ui/players.webp")
output.parent.mkdir(parents=True, exist_ok=True)
scene.render.filepath = str(output)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.world = bpy.data.worlds.new("Dusk")
scene.world.color = (0.44, 0.48, 0.72)

def sun(direction, color, energy):
    data = bpy.data.lights.new("Floodlight", "SUN")
    data.energy = energy
    data.color = color
    data.angle = 0.13
    light = bpy.data.objects.new("Lamp", data)
    light.rotation_euler = Vector(direction).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(light)

sun((-3, -6, 7), (1, 0.82, 0.66), 5)
sun((4, 3, 4), (0.35, 0.84, 1), 10)
sun((-5, 5, 1), (1, 0.36, 0.45), 8)
pitch = 0.11
camera = bpy.data.cameras.new("Grid")
camera.type = "ORTHO"
camera.ortho_scale = 40
scene.camera = bpy.data.objects.new("Camera", camera)
scene.camera.location = (0, -50 * math.cos(pitch), 50 * math.sin(pitch))
scene.camera.rotation_euler = (math.pi / 2 - pitch, 0, 0)
scene.collection.objects.link(scene.camera)

# Batch the complete roster into one mesh. Coordinates are relative to each
# player's shoes. The camera frames five model units per cell.
verts, faces, indices, materials = [], [], [], {}
ink, white, gold = "101435", "fff9e6", "ffc336"

def material(hex_code):
    if hex_code not in materials:
        m = bpy.data.materials.new(hex_code)
        m.diffuse_color = (*(pow(c / 255, 2.2) for c in bytes.fromhex(hex_code)), 1)
        shader = m.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = m.diffuse_color
        shader.inputs["Roughness"].default_value = 0.35
        materials[hex_code] = m
    return list(materials).index(hex_code)

def surface(rows, color):
    index = material(color)
    n = len(rows[0])
    for j, ring in enumerate(rows):
        base = len(verts)
        verts.extend(offset + p for p in ring)
        if j:
            for k in range(n):
                a, b = base + k, base + (k + 1) % n
                faces.append((a - n, b - n, b, a))
                indices.append(index)

circle = [(math.cos(k * math.pi / 10), math.sin(k * math.pi / 10)) for k in range(20)]

def oval(p, radii, color, tilt=0):
    x, y, z = radii
    rotate = Matrix.Rotation(tilt, 3, "Y")
    rows = []
    for i in range(-5, 6):
        a = i * math.pi / 10
        rows.append([Vector(p) + rotate @ Vector((x * u * math.cos(a), y * v * math.cos(a), z * math.sin(a))) for u, v in circle])
    surface(rows, color)

def rod(a, b, radius, color, tip=None):
    start, end = Vector(a), Vector(b)
    rotate = (end - start).to_track_quat("Z", "Y").to_matrix()
    rows = []
    for at, size in [(start, 0), (start, radius), (end, radius if tip is None else tip), (end, 0)]:
        rows.append([at + rotate @ Vector((size * u, size * v, 0)) for u, v in circle[::2]])
    surface(rows, color)

def racket(grip, angle, color):
    def r(x, z):
        return grip + Vector((math.cos(angle) * z + math.sin(angle) * x, 0, math.sin(angle) * z - math.cos(angle) * x))
    rod(r(0, -0.09), r(0, 0.25), 0.047, ink)
    rod(r(0, 0.04), r(0, 0.21), 0.049, white)
    for d in (-1, 1):
        rod(r(0, 0.18), r(d * 0.14, 0.4), 0.03, color)
    hoop = [r(u * 0.306, 0.69 + v * 0.375) for u, v in circle]
    for i, point in enumerate(hoop):
        rod(hoop[i-1], point, 0.045, color if i < 14 else ink)
    for i in range(-3, 4):
        t = i / 4
        h = math.sqrt(1 - t*t)
        rod(r(-h*.30, .69+t*.37), r(h*.30, .69+t*.37), .009, white)
        rod(r(t*.30, .69-h*.37), r(t*.30, .69+h*.37), .009, white)

def player(seat, frame):
    global offset
    x, y = frame % 8, seat * 2 + frame // 8
    offset = Vector((5 * (x - 3.5), 0, 0)) + Vector((0, math.sin(pitch), math.cos(pitch))) * (5 * (3.5 - y) - 1.65)
    front = seat >= 2
    d = -1 if front else 1
    cloth, trim = ("00e5e3", "0548bf") if front else ("ff3b28", "a4053e")
    skin = ["9a4f35", "ffba74", "fdb67c", "99513b"][seat]
    hair = ["261535", "ffc133", "29163d", "662033"][seat]
    # Row 1: idle, split step, four running strides, win, miss.
    # Row 2: one forehand from contact into follow-through and recovery.
    running = 2 <= frame <= 5
    stroke = max(0, frame - 8)
    stride = [1, 0, -1, 0][frame-2] if running else 0
    lean = [0, .12, .02, -.13, -.15, -.08, -.025, 0][stroke] if frame >= 8 else (.14 if running else -.06)
    hip = .87 + (.07 * abs(stride) if running else 0) + (.13 if frame == 6 else -.1 if frame in (1,7) else 0)
    chest = (lean, 0, hip + .36)
    for side in [-1, 1]:
        forward = (frame - 2) * math.pi / 2
        reach = (.47 if not running else .14 + .65 * math.cos(forward)) * side
        lift = .115 + (max(0, side * math.sin(forward)) * .40 if running else 0)
        foot = (reach, -.27 * side, lift)
        knee = (.38 * side + .21 * stride if not running else reach*.6+.17, .22 * d, .49 + (lift-.115)*.6)
        thigh = (.205 * side, 0, hip)
        rod(thigh, knee, .164, skin, .123)
        oval(knee, (.126,.126,.126), skin)
        rod(knee, foot, .112, white, .095)
        rod(thigh, Vector(thigh).lerp(Vector(knee), .76), .195, ink, .217)
        oval(foot, (.253, .258, .129), white)
        oval(Vector(foot) + Vector((0, 0, -.052)), (.26,.25,.084), trim)
        oval(Vector(foot) + Vector((.06*side, -.1, .055)), (.133,.163,.077), cloth)
    oval((0,0,hip), (.414,.285,.219), ink)
    oval(chest, (.442,.304,.491), cloth, lean)
    oval((lean,0,hip+.17), (.435,.302,.104), trim)
    oval((lean,0,hip+.24), (.446,.311,.059), white)
    # Bent off arm and a wrist that leads the rotating racket.
    grip = [
        (.83,-.07,1.04,.98), (.62,-.55,1.34,1.16), (.17,-.81,1.51,2.21),
        (-.43,-.73,1.48,2.53), (-.32,-.64,1.24,2.64), (.13,-.55,1.1,2.06),
        (.55,-.33,1.02,1.34), (.78,-.12,1.04,.94),
    ][stroke]
    if frame == 6:
        grip = (.71,0,1.95,1.39)
    elif frame == 7:
        grip = (.63,-.03,.74,-.26)
    for side in [-1, 1]:
        twist = math.sin(math.pi*stroke/7) if frame >= 8 else stride*.6
        shoulder = Vector((lean + (.34-.11*abs(twist))*side, -.20*side*twist, hip+.53))
        wrist = Vector(grip[:3]) if side == 1 else Vector((-.73-.14*twist, .08*d+.2*twist, 1.96 if frame == 6 else hip+.20+.2*twist))
        elbow = shoulder.lerp(wrist, .5) + Vector((.105*side, -.145, -.21))
        rod(shoulder, elbow, .15, skin)
        oval(elbow, (.137,.137,.137), skin)
        rod(elbow, wrist, .125, skin)
        rod(elbow.lerp(wrist,.6), wrist, .143, white)
        oval(shoulder, (.211,.22,.221), trim)
        oval(wrist, (.153,.154,.155), skin)
    racket(Vector(grip[:3]), grip[3], gold if seat % 2 else cloth)

    head = Vector((lean*1.4, 0, hip+1.13))
    def detail(dx, dy, dz, size, color):
        oval(head + Vector((dx,dy*d,dz)), size, color)
    detail(0,0,0, (.53,.49,.51), skin)
    detail(0,-.145,.115, (.555,.495,.504), hair)
    for side in (-1,1):
        detail(.49*side,0,-.1, (.106,.10,.134), skin)
        detail(.46*side,.13,.05, (.066,.14,.18), hair)
    if seat in (1,3):
        detail(-.18, -.42, .45, (.30,.29,.31), hair)
        detail(0, -.05, .19, (.582,.596,.116), trim)
        detail(0, -.05, .23, (.59,.604,.076), cloth)
        detail(0, .37, .20, (.566,.36,.049), white)
        detail(0,-.61,.19, (.20,.06,.10), gold)
    else:
        detail(0,0,.343, (.589,.602,.33), cloth)
        detail(0,.38,.23, (.604,.42,.063), trim)
        detail(0,-.51,.265, (.33,.128,.098), white)
        detail(0,0,.67, (.07,.07,.049), white)
    if front:
        detail(0,.469,.015,(.508,.117,.176), ink)
        for side in [-1,1]:
            detail(.211*side,.56,.03,(.189,.058,.127), trim)
            detail(.186*side,.609,.06,(.09,.019,.021), white)
        detail(0,.44,-.23,(.138,.036,.049), ink)
        detail(0,.472,-.226,(.108,.025,.026), white)
    else:
        rod((lean-.11,-.291,hip+.47), (lean+.11,-.291,hip+.47), .046, white)

for seat in range(4):
    for frame in range(16):
        player(seat, frame)

mesh = bpy.data.meshes.new("Roster")
mesh.from_pydata(verts, [], faces)
mesh.update()
for mat in materials.values():
    mesh.materials.append(mat)
mesh.polygons.foreach_set("material_index", indices)
mesh.polygons.foreach_set("use_smooth", [True] * len(indices))
scene.collection.objects.link(bpy.data.objects.new("Players", mesh))
bpy.ops.render.render(write_still=True)
