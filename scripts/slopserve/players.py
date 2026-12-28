"""Original SlopServe mascot rigs and the flat-screen fallback.
Build both with Blender 5.2:
blender -b --factory-startup -P scripts/slopserve/players.py
The GLB has one vertex-coloured material and a separate pivot per moving part.
"""
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
folder = Path(__file__).resolve().parents[2] / "public/models/slopserve"
folder.mkdir(parents=True, exist_ok=True)
fabric = bpy.data.materials.new("Sorbet")
nodes = fabric.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Fur"
shader = nodes["Principled BSDF"]
fabric.node_tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
shader.inputs["Roughness"].default_value = 0.52

ink, white, cream, pink, gold = "230f36", "fffefe", "ffefd0", "ff7898", "ffc024"
verts, faces, colors = [], [], []


def part(name, pivot, parent=None):
    """Positions use Blender coordinates: feet on Z=0, nose towards -Y."""
    mesh = None
    if verts:
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([p - Vector(pivot) for p in verts], [], faces)
        mesh.update()
        mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
        attr = mesh.color_attributes.new(name="Fur", type="BYTE_COLOR", domain="POINT")
        attr.data.foreach_set("color_srgb", colors)
        mesh.materials.append(fabric)
        verts.clear()
        faces.clear()
        colors.clear()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = Vector(pivot) - (parent.location if parent else Vector())
    return obj


def surface(rows, color):
    rgba = [v / 255 for v in bytes.fromhex(color)] + [1]
    n = len(rows[0])
    for j, ring in enumerate(rows):
        base = len(verts)
        verts.extend(ring)
        colors.extend(rgba * n)
        if j:
            for k in range(n):
                a, b = base + k, base + (k + 1) % n
                faces.append((a - n, b - n, b, a))


def circle(n):
    return [(math.cos(math.tau * k / n), math.sin(math.tau * k / n)) for k in range(n)]


def oval(p, size, color, tilt=0, n=12):
    x, y, z = size
    rotate = Matrix.Rotation(tilt, 3, "Y")
    rows = []
    for i in range(n // 2 + 1):
        a = i * math.tau / n - math.pi / 2
        rows.append([Vector(p) + rotate @ Vector((x * u * math.cos(a), y * v * math.cos(a),
                                                  z * math.sin(a))) for u, v in circle(n)])
    surface(rows, color)


def rod(a, b, radius, color, tip=None):
    start, end = Vector(a), Vector(b)
    rotate = (end - start).to_track_quat("Z", "Y").to_matrix()
    rings = [(start, 0), (start, radius), (end, radius if tip is None else tip), (end, 0)]
    surface([[p + rotate @ Vector((r*u, r*v, 0)) for u, v in circle(8)] for p, r in rings], color)


def racket(color):
    def head(x, y):
        return Vector((0.8 + 0.74 * y + 0.67 * x, -0.16, 0.95 + 0.67 * y - 0.74 * x))

    rod(head(0, -.21), head(0, .28), .069, ink)
    rod(head(0, .08), head(0, .25), .072, white)
    for side in [-1, 1]:
        rod(head(0, .21), head(side * .17, .44), .04, color)
    rim = [head(x * .36, .79 + z * .46) for x, z in circle(28)]
    for i, pt in enumerate(rim):
        rod(rim[i-1], pt, .055, color if not 12 <= i <= 15 else white)
    for i in range(-3, 4):
        t = i / 4
        h = math.sqrt(1 - t*t)
        rod(head(-h*.36, .79+t*.46), head(h*.36, .79+t*.46), .012, cream)
        rod(head(t*.36, .79-h*.46), head(t*.36, .79+h*.46), .012, cream)


def animal(name, fur, kit, trim):
    root = part(name, (0, 0, 0))
    for s in [-1, 1]:
        x = s * .32
        # Stout legs, striped socks and contrasting gum soles.
        rod((x, 0, .54), (x, 0, .21), .142, white)
        rod((x, 0, .4), (x, 0, .35), .15, trim)
        oval((x, -.08, .147), (.246, .33, .15), white)
        oval((x, -.08, .078), (.252, .34, .078), trim)
        oval((x, -.18, .186), (.238, .196, .107), kit)
        for y in [-.23, -.31]:
            rod((x-.097, y, .266), (x+.097, y, .266), .022, white)
        part(name + ("_Left" if s < 0 else "_Right"), (x, 0, .55), root)
    oval((0, 0, .55), (.49, .35, .23), ink)
    oval((0, 0, .925), (.514, .405, .52), kit, n=16)
    oval((0, 0, .697), (.50, .395, .115), trim, n=16)
    oval((0, 0, .749), (.51, .40, .074), white, n=16)
    # Double lightning chevron on the back.
    for s in [-1, 1]:
        rod((s*.18, .38, 1.07), (0, .4, .91), .045, white)
    oval((.22, -.37, 1.045), (.093, .036, .089), gold)
    part(name + "_Jersey", (0, 0, .61), root)
    for s in [-1, 1]:
        shoulder = (.424*s, 0, 1.13)
        paw = (.8*s, -.16, .95)
        rod(shoulder, paw, .155, fur)
        oval(shoulder, (.206, .214, .21), trim)
        oval((.669*s, -.115, .99), (.155, .184, .179), white)
        oval(paw, (.174, .186, .184), fur)
        if s == 1:
            racket(gold if name in ("Bunny", "Frog") else kit)
        part(name + ("_Racket" if s > 0 else "_Paw"), shoulder, root)

    if name == "Fox":
        oval((-.34, .41, .68), (.267, .29, .56), fur, -.98)
        oval((-.64, .42, .90), (.207, .237, .294), cream, -.98)
    elif name != "Frog":
        oval((0, .4, .59), (.23, .23, .23), white if name == "Bunny" else fur)
    part(name + "_Tail", (0, .33, .56), root)

    oval((0, 0, 1.839), (.862, .692, .69), fur, n=24)
    if name == "Fox":
        for s in [-1, 1]:
            oval((.378*s, -.43, 1.62), (.453, .234, .294), cream, -.22*s, 16)
        oval((0, -.604, 1.61), (.35, .18, .234), cream, n=16)
    elif name == "Frog":
        oval((0, -.235, 1.638), (.803, .482, .416), "cefb85", n=20)
    else:
        oval((0, -.528, 1.621), (.52, .211, .267), cream, n=16)

    # Big eyes sit in separate pivots so the match can blink and squint.
    for s in [-1, 1]:
        oval((s*.50, -.577, 1.688), (.122, .045, .073), pink)
        if name == "Frog":
            oval((.477*s, -.246, 2.21), (.335, .352, .35), fur, n=16)
    if name != "Frog":
        oval((0, -.766 if name == "Fox" else -.731, 1.706),
             (.112, .061, .074), "d3396b" if name == "Bunny" else ink)
    else:
        for s in [-1, 1]:
            oval((s*.108, -.704, 1.859), (.029, .026, .042), "158377")
    head = part(name + "_Head", (0, 0, 1.836), root)

    # The mouth can cheer, gasp or flatten independently of the muzzle.
    oval((0, -.716 if name == "Frog" else -.738, 1.537), (.161, .066, .088), ink, n=16)
    oval((0, -.766 if name == "Frog" else -.782, 1.507), (.094, .037, .05), pink)
    part(name + "_Mouth", (0, 0, 1.537), head)

    for s in [-1, 1]:
        frog = name == "Frog"
        x, y, z = (.472*s, -.543, 2.215) if frog else (.346*s, -.621, 1.891)
        if frog:
            oval((x, y, z), (.231, .116, .237), white, n=16)
            y -= .098
        oval((x, y, z), (.128, .082, .164), ink, n=16)
        oval((x-.036, y-.067, z+.064), (.046, .022, .047), white)
        oval((x+.041, y-.070, z-.043), (.021, .017, .021), "bbd8ff")
    part(name + "_Eyes", (0, 0, z), head)

    for s in [-1, 1]:
        if name == "Fox":
            # Broad pointed ears with cream linings, and a dark brown cap.
            for y, size, color in [(0, 1, "592237"), (-.035, .91, fur), (-.154, .58, cream)]:
                rows = []
                for i, r in [(0,.83), (.19,1), (.83,.39), (.96,.21), (1,0)]:
                    p = Vector((s*(.527 + .2*i), y, 2.12 + .76*i*size))
                    rows.append([p + Vector((u*.323*size*r, v*.222*size*r, 0)) for u,v in circle(14)])
                surface(rows, color)
        elif name == "Bunny":
            oval((s*.394, 0, 2.582), (.237, .176, .637), fur, s*.238, 16)
            oval((s*.402, -.134, 2.634), (.134, .079, .47), "ed5081", s*.238)
        elif name == "Bear":
            oval((s*.626, -.015, 2.315), (.316, .225, .327), fur, n=16)
            oval((s*.634, -.168, 2.329), (.197, .128, .204), "3456c5")
        else:
            oval((.23*s, -.246, 2.52), (.161, .114, .105), gold, .3*s)
    if name == "Frog":
        for i in [-1, 0, 1]:
            top = (i*.284, -.224, 2.82 - abs(i)*.085)
            rod((i*.171, -.224, 2.446), top, .138, gold, .024)
            oval(top, (.062, .056, .062), cream)
        oval((0, -.362, 2.53), (.061, .024, .071), "ff456d")
    else:
        oval((0, -.005, 2.172), (.809, .642, .178), trim, n=24)
        oval((0, -.024, 2.194), (.804, .641, .136), kit, n=24)
        # Two tails at the knot keep the headband legible from behind.
        for s in [-1, 1]:
            oval((.14*s, .65, 2.057), (.078, .059, .217), kit, -.7*s)
        oval((0, .644, 2.17), (.13, .105, .097), trim)
        if name == "Bear":
            oval((0, -.534, 2.147), (.61, .362, .061), gold, n=16)
        else:
            for i in range(5):
                angle = i * math.tau / 5
                oval((-.43 + .097 * math.cos(angle), -.624, 2.2 + .097 * math.sin(angle)),
                     (.068, .067, .068), white if name == "Bunny" else gold)
            oval((-.43, -.68, 2.2), (.067, .06, .066), gold if name == "Bunny" else kit)
    part(name + "_Ears", (0, 0, 2.16), head)
    return root


def bake_contact(root):
    """Bake short-range occlusion into the existing vertex colours, no UVs."""
    meshes = [o for o in root.children_recursive if o.type == "MESH"]
    points, triangles = [], []
    for obj in meshes:
        base = len(points)
        points.extend(obj.matrix_world @ vert.co for vert in obj.data.vertices)
        triangles.extend([base + i for i in poly.vertices] for poly in obj.data.polygons)
    tree = BVHTree.FromPolygons(points, triangles)
    samples = []
    for i in range(32):
        z = 2 * (i + .5) / 32 - 1
        r = math.sqrt(1 - z*z)
        samples.append(Vector((r * math.cos(2.4*i), r * math.sin(2.4*i), z)))
    for obj in meshes:
        if obj.name.endswith(("_Eyes", "_Mouth", "_Racket")):
            continue
        attr = obj.data.color_attributes["Fur"]
        for v, tint in zip(obj.data.vertices, attr.data):
            # The bind pose uses translation-only pivots.
            n = v.normal
            p = obj.matrix_world @ v.co + .008*n
            hits = 0
            for d in samples:
                weight = d.dot(n)
                if weight > .05:
                    length = tree.ray_cast(p, d, .27)[3]
                    if length is not None:
                        hits += weight * (1 - length / .27)
            fade = min(1, hits / 8)
            r, g, b, a = tint.color
            tint.color = (r * (1-.42*fade), g * (1-.55*fade), b * (1-.3*fade), a)


roster = [
    animal("Fox", "ff8322", "ff483c", "b51448"),
    animal("Bunny", "ffaccf", "ff483c", "b51448"),
    animal("Bear", "65b8fe", "00e5d3", "1e56dc"),
    animal("Frog", "66e87b", "00e5d3", "1e56dc"),
]
bpy.context.view_layer.update()
for mascot in roster:
    bake_contact(mascot)
bpy.ops.export_scene.gltf(
    filepath=str(folder / "mascots.glb"), export_format="GLB", export_yup=True,
    export_vertex_color="ACTIVE", export_texcoords=False, export_normals=True,
    export_tangents=False, export_materials="EXPORT",
)

# The fallback and the scoreboard use a single head-on group portrait.
for index, mascot in enumerate(roster):
    mascot.location.x = (index - 1.5) * 4.5
camera = bpy.data.cameras.new("Lineup")
camera.type = "ORTHO"
camera.ortho_scale = 18
scene.camera = bpy.data.objects.new("Camera", camera)
scene.camera.location = (0, -20, 1.52)
scene.camera.rotation_euler = (math.pi / 2, 0, 0)
scene.collection.objects.link(scene.camera)
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (.60, .57, .74)
for i, position in enumerate([(-3, -5, 6), (6, 3, 4)]):
    light = bpy.data.lights.new("Studio", "SUN")
    light.energy = 4 if not i else 6
    light.angle = .24
    lamp = bpy.data.objects.new("Lamp", light)
    lamp.rotation_euler = Vector(position).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(lamp)
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.max_bounces = 2
scene.render.film_transparent = True
scene.render.resolution_x = 1280
scene.render.resolution_y = 320
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 92
scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = str(folder / "mascots.webp")
scene.view_settings.view_transform = "Khronos PBR Neutral"
bpy.ops.render.render(write_still=True)
