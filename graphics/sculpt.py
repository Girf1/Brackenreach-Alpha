"""Make the editable Brackenreach head studies and bake their Catmull-Clark surfaces.

Run with the Blender 4.5 LTS Python module. Only the sampled surfaces ship.
"""
import argparse
from collections import defaultdict
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Heights, temple width, back depth and frontal planes from midline to ear.
# All measurements are in thousandths of a local unit. Keep orbit, lip and
# alar loops close together so subdivision preserves those changes of plane.
FRONT = (0, .085, .17, .26, .38, .51, .65, .78, .90, .975, 1)
HUMAN = [
    (-307,  6,-146, 151,151,151,151,151,151,150,150,149,148,147),
    (-302, 61,-90, 184,184,183,181,178,174,169,162,151,142,136),
    (-279,109, -42, 210,210,209,207,204,199,190,177,159,132, 99),
    (-246,156,  28, 218,218,217,214,209,203,191,174,149,109, 62),
    (-218,181,  90, 208,208,207,206,203,196,183,165,143,104, 30),
    (-194,192, 130, 210,210,210,208,204,195,181,162,137, 93, 20),
    (-172,199, 145, 222,222,220,216,208,197,181,160,132, 89, 18),
    (-154,204, 160, 220,221,220,216,209,199,181,159,131, 86, 16),
    (-140,208, 174, 225,227,222,218,210,199,182,159,129, 82, 14),
    (-114,214, 191, 216,218,216,213,209,199,184,161,126, 76, 12),
    ( -87,222, 204, 215,216,218,215,210,202,190,165,125, 74, 10),
    ( -70,230, 213, 215,215,216,215,211,206,196,172,130, 72, 10),
    ( -56,237, 218, 215,215,215,214,210,208,200,178,133, 73,  9),
    ( -39,244, 220, 215,215,214,212,209,208,204,185,144, 75,  7),
    ( -12,250, 223, 217,215,212,208,205,205,204,190,153, 81,  6),
    (  15,249, 225, 218,216,211,205,198,196,195,179,145, 75,  5),
    (  48,243, 226, 219,215,209,201,191,188,187,171,127, 68,  4),
    (  71,241, 226, 220,218,213,208,201,198,193,172,123, 65,  3),
    (  96,240, 226, 227,227,225,224,222,219,210,184,129, 64,  3),
    ( 120,236, 222, 226,226,225,224,221,216,205,177,123, 60,  2),
    ( 152,232, 219, 216,216,215,212,207,198,184,150,107, 55,  1),
    ( 211,220, 207, 202,201,199,194,188,175,155,128, 89, 44,  0),
    ( 266,194, 192, 181,181,179,175,167,155,137,112, 78, 39, -3),
    ( 317,146, 154, 139,139,137,134,128,119,105, 85, 58, 28, -6),
    ( 354, 77,  85,  72, 72, 71, 69, 66, 61, 53, 43, 28, 12, -6),
    ( 358,  5,   8,   3,  3,  3,  3,  3,  2,  2,  1,  0, -1, -2),
]
# The draconic face has its own lower jaw, mouth crease, projecting
# muzzle, orbital shelves and hinge. Only the crown seats are shared.
DRAGON = [
    (-286,  7,-157, 166,166,166,166,166,166,165,164,164,163,162),
    (-278,103, -57, 285,285,283,281,277,273,264,252,228,189,135),
    (-243,188,  58, 341,341,340,337,329,316,290,246,187,106, 62),
    (-211,219, 134, 367,367,365,362,356,344,305,246,174, 94, 28),
    (-173,224, 155, 373,373,371,369,365,354,322,264,179, 89, 18),
    (-151,222, 164, 367,367,366,364,360,349,320,270,176, 83, 17),
    (-142,224, 171, 380,380,379,377,372,359,329,277,181, 88, 16),
    (-117,224, 185, 403,403,401,399,393,382,346,283,192, 99, 17),
    ( -78,229, 197, 404,403,402,399,392,370,332,276,204,119, 23),
    ( -50,240, 207, 389,388,385,381,368,322,285,252,213,149, 28),
    ( -24,258, 212, 347,346,339,322,290,251,233,218,201,155, 36),
    (  -6,264, 216, 292,290,280,261,235,218,206,198,177,121, 32),
    (  19,253, 222, 262,260,248,225,204,196,192,180,136, 81, 16),
    (  53,244, 225, 247,245,232,214,201,198,197,177,129, 69,  8),
    (  77,246, 226, 246,248,249,244,230,223,217,194,142, 74,  6),
    ( 108,246, 224, 236,241,247,253,258,253,241,212,149, 80,  4),
    ( 137,239, 220, 225,227,229,232,231,227,210,188,135, 72,  2),
    *HUMAN[-6:],
]

# A second shape key models the bridge, tip, wings and nostril base as a
# continuous part of the skin. A flat key lets the game morph that volume.
BRIDGE = {
    -87: (2, 1, 0, 0), -70: (31, 19, 18, 3), -56: (70, 49, 29, 7),
    -39: (72, 53, 22, 3), -12: (55, 37, 9, 0), 15: (43, 28, 6, 0),
    48: (29, 17, 5, 0), 71: (19, 12, 3, 0), 96: (5, 3, 1, 0),
}


def cage(sections, raised):
    for y, width, back, *depth in sections:
        assert len(depth) == len(FRONT)
        if raised:
            for i, delta in enumerate(BRIDGE.get(y, ())):
                depth[i] += delta
        front = [(width*x, z) for x, z in zip(FRONT, depth)]
        rear = [(width*math.cos(i*math.pi/16), depth[-1] - (back+depth[-1])*math.sin(i*math.pi/16))
                for i in range(1, 9)]
        half = front + rear
        for x, z in half + [(-x, z) for x, z in half[-2:0:-1]]:
            yield x/1000, -z/1000, y/1000


def sculpt(name, sections, offset, nasal):
    import bpy
    import bmesh
    vertices = list(cage(sections, False))
    count = len(vertices) // len(sections)
    faces = []
    for i in range(len(vertices)-count):
        nxt = i+1 if (i+1) % count else i+1-count
        faces.append((i, nxt, nxt+count, i+count))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    verify = bmesh.new()
    verify.from_mesh(mesh)
    assert all(e.is_manifold or e.is_boundary for e in verify.edges)
    assert sum(e.is_boundary for e in verify.edges) == count*2
    verify.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location.x = offset
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj.shape_key_add(name='Basis')
    if nasal:
        key = obj.shape_key_add(name='Nasal projection')
        for point, pos in zip(key.data, cage(sections, True)):
            point.co = pos
        key.value = 1
    sub = obj.modifiers.new('Facial planes', 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    return obj


def sample(obj):
    import bpy
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    levels = defaultdict(list)
    for v in evaluated.data.vertices:
        x, z, y = v.co
        if x >= -1e-7:
            levels[round(y*10000)].append((x, -z))
    rows = []
    for y, half in sorted(levels.items()):
        # Follow the longitudinal edges in order by their connectivity around
        # the section. At the chin the entire section lies ahead of the origin.
        center = (max(p[1] for p in half)+min(p[1] for p in half))*.5
        arc = sorted(half, key=lambda p: math.atan2(max(0, p[0]), p[1]-center))
        assert len(arc) == 37 and max(arc)[0] == arc[20][0]
        rows.append([y, round(arc[20][0]*10000), -round(arc[-1][1]*10000),
                     *[round(z*10000) for x, z in arc[:21]]])
    assert len(rows) == len(obj.data.vertices)//36*2-1
    return rows


def table(name, rows):
    return '  const '+name+' = [\n'+''.join('    ['+','.join(map(str,row))+'],\n' for row in rows)+'  ];\n'


def main():
    import bpy
    parser = argparse.ArgumentParser()
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--blend', action='store_true')
    args = parser.parse_args()
    if not bpy.app.background or bpy.data.filepath or bpy.app.binary_path:
        raise SystemExit('Start the study in a fresh standalone Python process.')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    human = sculpt('Kit', HUMAN, 0, True)
    face = sample(human)
    key = human.data.shape_keys.key_blocks['Nasal projection']
    key.value = 0
    flat = sample(human)
    key.value = 1
    nose = [[i]+[a-b for a,b in zip(p[3:12], q[3:12])] for i,(p,q) in enumerate(zip(face, flat)) if p != q]
    dragon = sculpt('Drake', DRAGON, .75, False)
    block = table('humanCage', flat) + table('nasalKey', nose) + table('dragonCage', sample(dragon))
    path = ROOT / 'static/character-mesh-head.js'
    src = path.read_text('utf-8')
    start = src.index('  // Begin Blender surfaces\n') + len('  // Begin Blender surfaces\n')
    end = src.index('  // End Blender surfaces', start)
    if args.write:
        path.write_text(src[:start]+block+src[end:], encoding='utf-8', newline='\n')
    elif src[start:end] != block:
        raise SystemExit('The sampled head is out of date.')
    if args.blend:
        folder = ROOT / '.runtime' / 'phase-one'
        folder.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Brackenreach.blend'), compress=True)
    print('Verified', len(face), 'sections and', len(nose), 'nasal key rows')


if __name__ == '__main__':
    main()
