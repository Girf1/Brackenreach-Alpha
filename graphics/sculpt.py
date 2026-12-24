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
    (-279,96, -42, 210,210,209,207,204,199,190,177,159,132, 99),
    (-246,145,  28, 222,222,220,217,210,203,191,174,149,109, 62),
    (-218,176,  90, 208,208,207,206,203,196,183,165,143,104, 30),
    (-194,190, 130, 219,219,218,214,209,199,181,162,137, 93, 20),
    (-172,199, 145, 222,222,220,216,208,197,181,160,132, 89, 18),
    (-154,204, 160, 220,221,220,216,209,199,181,159,131, 86, 16),
    (-140,208, 174, 225,227,222,218,210,199,182,159,129, 82, 14),
    (-114,214, 191, 225,225,221,215,209,199,184,161,126, 76, 12),
    ( -87,222, 204, 218,218,217,214,210,202,190,165,125, 74, 10),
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
    (-286,  8,-295, 306,306,306,306,306,306,305,304,304,302,301),
    (-280, 92,-218, 399,399,398,397,394,390,382,360,325,286,244),
    (-251,161,  13, 429,429,428,426,424,419,406,362,271,141, 42),
    (-223,213, 116, 438,438,435,433,427,419,399,330,209,112, 30),
    (-196,222, 149, 448,448,447,445,442,433,411,333,196, 94, 22),
    (-166,224, 162, 455,455,454,452,447,437,413,336,194, 89, 18),
    (-149,226, 169, 459,459,458,455,448,439,418,343,198, 91, 18),
    (-139,226, 171, 473,473,472,468,464,456,431,348,203, 96, 18),
    (-110,228, 185, 480,480,479,478,472,461,436,358,211,110, 18),
    ( -68,233, 197, 484,484,483,481,473,459,427,347,247,151, 30),
    ( -43,247, 207, 473,473,469,467,450,410,361,314,258,181, 47),
    ( -23,268, 212, 423,421,413,394,366,321,290,270,241,191, 59),
    (  -3,266, 216, 342,338,321,296,261,234,223,215,203,157, 42),
    (  19,253, 222, 280,271,250,224,204,196,192,180,136, 81, 16),
    (  53,244, 225, 247,245,232,214,201,198,197,177,129, 69,  8),
    (  77,246, 226, 246,248,249,244,230,223,217,194,142, 74,  6),
    ( 108,246, 224, 236,245,260,270,279,275,260,222,149, 80,  4),
    ( 137,239, 220, 225,227,229,232,231,227,210,188,135, 72,  2),
    ( 177,231, 220, 218,218,218,215,211,201,187,159,116, 58,  1),
    ( 210,217, 209, 186,186,186,184,179,168,152,128, 90, 45,  0),
    ( 232,196, 192, 142,142,141,140,136,128,117,100, 74, 37, -2),
    ( 252,140, 152, 104,104,103,101, 99, 93, 83, 71, 50, 25, -6),
    ( 264, 75,  86,  52, 52, 52, 51, 50, 47, 41, 35, 26, 14,-10),
    ( 268,  6,  20, -11,-11,-11,-11,-11,-11,-11,-12,-12,-12,-13),
]

# A second shape key models the bridge, tip, wings and nostril base as a
# continuous part of the skin. A flat key lets the game morph that volume.
BRIDGE = {
    -87: (13, 7, 9, 1), -70: (54, 42, 36, 6), -56: (64, 54, 38, 10),
    -39: (62, 49, 27, 5), -12: (49, 31, 11, 1), 15: (43, 28, 6, 0),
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
    if nasal:
        # Independent corrective shapes. Control points stay on their
        # transverse loop so all keys share a stable attachment grid.
        for label in ('Mature planes', 'Elven profile'):
            key = obj.shape_key_add(name=label)
            for point in key.data:
                x, z, h = point.co
                def zone(u, y, w, r):
                    return math.exp(-((abs(x)-u)/w)**2 - ((h-y)/r)**2)
                if z > -.035:
                    continue
                if label == 'Mature planes':
                    change = (.017*zone(.151,-.018,.066,.054) - .014*zone(.165,-.102,.055,.051)
                              - .011*zone(.105,.038,.059,.031) + .011*zone(.086,.100,.088,.037)
                              + .014*zone(0,-.25,.077,.044) + .020*zone(.029,-.14,.069,.070)
                              - .010*zone(.098,-.134,.019,.045))
                else:
                    change = (.014*zone(.155,-.025,.047,.055) - .006*zone(.11,.05,.052,.030)
                              + .013*zone(0,-.248,.051,.035) + .010*zone(.022,-.132,.054,.062)
                              - .012*zone(.126,-.165,.044,.079))
                point.co.y -= change
    sub = obj.modifiers.new('Facial planes', 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2
    return obj


def sample(obj):
    import bpy
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    # Trace the evaluated horizontal edges. Sorting by polar angle can
    # swap columns along an undercut or compress a projecting muzzle.
    points = {}
    edges = defaultdict(list)
    starts = defaultdict(list)
    for v in evaluated.data.vertices:
        x, z, y = v.co
        if x >= -1e-7:
            points[v.index] = (round(y*100000), round(x*100000), -round(z*100000))
    for edge in evaluated.data.edges:
        a,b = edge.vertices
        if a in points and b in points and abs(points[a][0]-points[b][0]) <= 1:
            edges[a].append(b)
            edges[b].append(a)
    for k, around in edges.items():
        if len(around) == 1:
            starts[points[k][0]].append(k)
    rows = []
    for y, ends in sorted(starts.items()):
        assert len(ends) == 2, (y,ends)
        here = max(ends, key=lambda i: points[i][2])
        arc = []
        previous = None
        while here is not None:
            arc.append(points[here][1:])
            previous,here = here,next((i for i in edges[here] if i != previous),None)
        assert len(arc) == 73 and arc[0][0] == arc[-1][0] == 0
        assert all(b[0] > a[0] for a,b in zip(arc,arc[1:41]))
        # Keep full density on the face, half on the back of the skull.
        sample_points = arc[:41] + arc[42:73:2]
        rows.append([y, *[x for x,z in sample_points], *[z for x,z in sample_points]])
    assert len(rows) == len(obj.data.vertices)//36*4-3
    return rows


def key_rows(obj, base, name):
    block = obj.data.shape_keys.key_blocks[name]
    block.value = 1
    result = sample(obj)
    block.value = 0
    rows = []
    for i,(a,b) in enumerate(zip(result,base)):
        assert a[:58] == b[:58]
        dz = [p-q for p,q in zip(a[58:],b[58:])]
        while dz and dz[-1] == 0:
            dz.pop()
        if dz:
            rows.append([i,*dz])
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
    human = sculpt('Human', HUMAN, 0, True)
    human.data.shape_keys.key_blocks['Nasal projection'].value = 0
    flat = sample(human)
    nose = key_rows(human, flat, 'Nasal projection')
    age = key_rows(human, flat, 'Mature planes')
    elf = key_rows(human, flat, 'Elven profile')
    human.data.shape_keys.key_blocks['Nasal projection'].value = 1
    human.data.shape_keys.key_blocks['Mature planes'].value = 1
    dragon = sculpt('Dragonborn', DRAGON, .75, False)
    scout = sculpt('Elf', HUMAN, 1.5, True)
    scout.data.shape_keys.key_blocks['Elven profile'].value = 1
    block = (table('humanCage', flat) + table('nasalKey', nose) + table('matureKey', age)
             + table('elvenKey', elf) + table('dragonCage', sample(dragon)))
    path = ROOT / 'static/character-mesh-head.js'
    src = path.read_text('utf-8')
    start = src.index('  // Begin Blender surfaces\n') + len('  // Begin Blender surfaces\n')
    end = src.index('  // End Blender surfaces', start)
    if args.write:
        path.write_text(src[:start]+block+src[end:], encoding='utf-8', newline='\n')
    elif src[start:end] != block:
        raise SystemExit('The sampled head is out of date.')
    if args.blend:
        folder = ROOT / '.runtime' / 'rig-study'
        folder.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Brackenreach.blend'), compress=True)
    print('Verified', len(flat), 'sections and', len(nose), 'nasal key rows')


if __name__ == '__main__':
    main()
