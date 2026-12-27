# Builds OnePlot's nicer 3D gear in Blender and writes src/three/gearData.js (run: python3 tools/make_models.py).
# Axes used here are the app's: x = right, y = up, z = front. Sizes in metres. Our own generic shapes, no brand's design.
import bpy, bmesh, math, base64, json, os
import numpy as np
from mathutils import Matrix, Vector
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
parts = {}
def B(p): return Vector((p[0], -p[2], p[1]))  # app -> Blender
def obj(bm, model, matname, smooth=35):
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
    parts.setdefault(model, []).append((matname, me, smooth))
def rot(rx=0, ry=0, rz=0): # degrees, app axes
    return Matrix.Rotation(math.radians(-ry) * -1, 4, 'Z') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(-rz), 4, 'Y')
def box(model, m, w, h, d, at=(0, 0, 0), bev=0.008, r=(0, 0, 0), seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, w / 2.2, h / 2.2, d / 2.2), segments=seg, affect='EDGES', profile=0.5)
    bm.transform(Matrix.Translation(B(at)) @ rot(*r)); obj(bm, model, m)
def lathe(model, m, prof, at=(0, 0, 0), axis='z', seg=28, smooth=40, caps=True): # prof: [(along axis, radius)]
    bm = bmesh.new(); rings = []
    for a, rad in prof:
        ring = []
        for i in range(seg):
            t = i / seg * math.tau; u, v = math.cos(t) * rad, math.sin(t) * rad
            p = {'z': (u, v, a), 'y': (u, a, v), 'x': (a, u, v)}[axis]
            ring.append(bm.verts.new(B((p[0] + at[0], p[1] + at[1], p[2] + at[2]))))
        rings.append(ring)
    for A, C in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((A[i], A[(i + 1) % seg], C[(i + 1) % seg], C[i]))
    if caps: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj(bm, model, m, smooth)
def prism(model, m, side, width, bev=0.01, at=(0, 0, 0)): # side = outline in (z, y), pushed out along x
    bm = bmesh.new(); L = [bm.verts.new(B((-width / 2 + at[0], y + at[1], z + at[2]))) for z, y in side]
    f = bm.faces.new(L); e = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=B((width, 0, 0)), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=2, affect='EDGES', profile=0.5)
    obj(bm, model, m)
def tube(model, m, pts, r, seg=8):
    for a, b in zip(pts, pts[1:]):
        A, C = B(a), B(b); d = C - A; bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length + r)
        bm.transform(Matrix.Translation((A + C) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); obj(bm, model, m, 60)

# ---- moving head: base (top at y = 0, hanging down), yoke (turns), heads (point along +z around their pivot)
box('mhBase', 'body', 0.38, 0.115, 0.30, (0, -0.075, 0), 0.022, seg=3)
box('mhBase', 'dark', 0.30, 0.025, 0.22, (0, -0.012, 0), 0.006)
box('mhBase', 'screen', 0.13, 0.05, 0.006, (0, -0.075, 0.151), 0.002)
for x in (-0.205, 0.205): tube('mhBase', 'metal', [(x * 0.92, -0.05, -0.06), (x * 1.06, -0.05, -0.06), (x * 1.06, -0.05, 0.06), (x * 0.92, -0.05, 0.06)], 0.009)
for x in (-0.1, 0.1): box('mhBase', 'metal', 0.05, 0.03, 0.09, (x, 0.012, 0), 0.006)
lathe('mhYoke', 'dark', [(0.0, 0.10), (-0.018, 0.10)], axis='y', seg=28)
box('mhYoke', 'body', 0.40, 0.05, 0.13, (0, -0.038, 0), 0.02, seg=3)
for s in (-1, 1):
    prism('mhYoke', 'body', [(-0.075, -0.03), (0.075, -0.03), (0.062, -0.27), (0.03, -0.345), (-0.03, -0.345), (-0.062, -0.27)], 0.05, 0.012, (s * 0.178, 0, 0))
    lathe('mhYoke', 'dark', [(s * 0.203, 0.036), (s * 0.209, 0.030)], (0, -0.30, 0), 'x', 20)
lathe('headBeam', 'body', [(-0.185, 0.085), (-0.172, 0.108), (-0.05, 0.118), (0.06, 0.112), (0.13, 0.104), (0.168, 0.100), (0.170, 0.090), (0.160, 0.078)], seg=32)
for z in (-0.15, -0.125, -0.10, -0.075): lathe('headBeam', 'dark', [(z, 0.121), (z + 0.010, 0.121)], seg=32)
lathe('headBeam', 'metal', [(0.156, 0.1035), (0.172, 0.1035), (0.172, 0.088)], seg=32, caps=False)
box('headBeam', 'body', 0.29, 0.09, 0.09, (0, 0, 0), 0.02)
lathe('headWash', 'body', [(-0.135, 0.075), (-0.12, 0.105), (-0.03, 0.150), (0.03, 0.170), (0.11, 0.172), (0.122, 0.164), (0.116, 0.150)], seg=36)
for z in (-0.105, -0.085, -0.065, -0.045): lathe('headWash', 'dark', [(z, 0.122 + (z + 0.105) * 0.62), (z + 0.009, 0.126 + (z + 0.105) * 0.62)], seg=32)
lathe('headWash', 'metal', [(0.100, 0.1745), (0.112, 0.1745)], seg=36, caps=False)
# ---- LED PAR: yoke bracket (hangs from y = 0) and the can (points along +z)
for s in (-1, 1): box('parYoke', 'metal', 0.006, 0.22, 0.035, (s * 0.15, -0.125, 0), 0.002)
box('parYoke', 'metal', 0.306, 0.006, 0.035, (0, -0.016, 0), 0.002)
box('parYoke', 'metal', 0.05, 0.04, 0.05, (0, -0.002, 0), 0.008)
for s in (-1, 1): lathe('parYoke', 'dark', [(s * 0.148, 0.022), (s * 0.172, 0.026), (s * 0.178, 0.020)], (0, -0.22, 0), 'x', 14)
lathe('parCan', 'body', [(-0.10, 0.085), (-0.09, 0.105), (0.0, 0.118), (0.10, 0.132), (0.152, 0.134), (0.156, 0.124), (0.148, 0.116)], seg=32)
for i in range(16):
    t = i / 16 * math.tau; box('parCan', 'dark', 0.008, 0.026, 0.085, (math.sin(t) * 0.103, math.cos(t) * 0.103, -0.062), 0.002, (0, 0, -math.degrees(t)), 1)
# ---- line array element: trapezoid box, grille, rigging plates (hangs from its top, y = 0 .. -0.26)
prism('laBox', 'cab', [(0.24, -0.004), (0.24, -0.256), (-0.24, -0.225), (-0.24, -0.035)], 0.86, 0.012)
box('laBox', 'grille', 0.82, 0.215, 0.012, (0, -0.13, 0.243), 0.004)
box('laBox', 'dark', 0.12, 0.20, 0.006, (0, -0.13, 0.251), 0.002)
for s in (-1, 1): box('laBox', 'metal', 0.014, 0.262, 0.09, (s * 0.440, -0.13, 0.15), 0.003); box('laBox', 'metal', 0.014, 0.20, 0.06, (s * 0.440, -0.13, -0.17), 0.003)
for s in (-1, 1): box('laFrame', 'metal', 0.05, 0.07, 0.72, (s * 0.40, 0.045, 0), 0.008)
for z in (-0.28, 0.0, 0.28): box('laFrame', 'metal', 0.80, 0.05, 0.05, (0, 0.045, z), 0.008)
box('laFrame', 'dark', 0.10, 0.10, 0.10, (0, 0.10, 0), 0.01)
# ---- subwoofer (stands on y = 0)
box('sub', 'cab', 1.08, 0.545, 0.74, (0, 0.295, -0.01), 0.014)
box('sub', 'grille', 1.00, 0.475, 0.014, (0, 0.295, 0.362), 0.006)
for x in (-0.25, 0.25): lathe('sub', 'dark', [(0.369, 0.205), (0.373, 0.195)], (x, 0.295, 0), seg=36)
for s in (-1, 1):
    for z in (-0.2, 0.15): box('sub', 'dark', 0.01, 0.07, 0.17, (s * 0.541, 0.36, z), 0.004)
    for z in (-0.3, 0.28): box('sub', 'dark', 0.09, 0.03, 0.04, (s * 0.46, 0.012, z), 0.008)
lathe('sub', 'metal', [(0.565, 0.03), (0.575, 0.03), (0.576, 0.02)], (0, 0, 0), 'y', 16)
# ---- point-source top (centre at its own middle, y = 0)
prism('top', 'cab', [(0.19, 0.35), (0.19, -0.35), (-0.19, -0.33), (-0.19, 0.33)], 0.42, 0.018)
box('top', 'grille', 0.375, 0.64, 0.014, (0, 0, 0.192), 0.006)
lathe('top', 'dark', [(0.199, 0.155), (0.202, 0.148)], (0, -0.13, 0), seg=32)
box('top', 'dark', 0.24, 0.15, 0.005, (0, 0.19, 0.200), 0.002)
for s in (-1, 1): box('top', 'dark', 0.01, 0.17, 0.10, (s * 0.211, 0.0, -0.02), 0.004)
# ---- wedge monitor (stands on y = 0, its grille looks up and forward along +z)
prism('wedge', 'cab', [(0.21, 0.012), (0.21, 0.075), (-0.10, 0.36), (-0.21, 0.30), (-0.21, 0.012)], 0.60, 0.014)
a = math.degrees(math.atan2(0.285, 0.31))
box('wedge', 'grille', 0.545, 0.012, 0.385, (0, 0.2215, 0.0595), 0.005, (a, 0, 0))
box('wedge', 'dark', 0.30, 0.02, 0.03, (0, 0.012, -0.12), 0.006); box('wedge', 'dark', 0.30, 0.02, 0.03, (0, 0.012, 0.12), 0.006)
for s in (-1, 1): box('wedge', 'dark', 0.01, 0.06, 0.14, (s * 0.301, 0.14, -0.08), 0.004)
# ---- lectern body: flared column on a plinth, sloped desk with a lip
prism('lectern', 'main', [(-0.17, 0.06), (0.20, 0.06), (0.235, 1.06), (-0.20, 0.985)], 0.50, 0.018)
box('lectern', 'trim', 0.64, 0.055, 0.50, (0, 0.03, 0), 0.014)
box('lectern', 'main', 0.70, 0.045, 0.53, (0, 1.052, 0.0), 0.014, (9.5 * -1, 0, 0), 3)
box('lectern', 'trim', 0.60, 0.022, 0.018, (0, 1.045, -0.235), 0.005)
for s in (-1, 1): box('lectern', 'trim', 0.012, 0.92, 0.02, (s * 0.254, 0.55, 0.19), 0.004)

# ---- write
out, tris = {}, 0
for model, lst in parts.items():
    bymat = {}
    for m, me, smooth in lst:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(smooth))
        me.calc_loop_triangles(); cn = me.corner_normals; vs = me.vertices
        P = bymat.setdefault(m, ({}, [], [], []))
        for t in me.loop_triangles:
            for li, vi in zip(t.loops, t.vertices):
                v = vs[vi].co; n = cn[li].vector
                key = tuple(round(q * 10000) for q in (v.x, v.z, -v.y)) + tuple(round(q * 127) for q in (n.x, n.z, -n.y))
                if key not in P[0]: P[0][key] = len(P[1]); P[1].append(key[:3]); P[2].append(key[3:])
                P[3].append(P[0][key])
    out[model] = {}
    for m, (_, p, n, i) in bymat.items():
        b = lambda a, t: base64.b64encode(np.asarray(a, dtype=t).tobytes()).decode()
        out[model][m] = [b(p, '<i2'), b(n, 'i1'), b(i, '<u2')]; tris += len(i) // 3
    print(model, {m: len(v[3]) // 3 for m, v in bymat.items()})
js = '// Made by tools/make_models.py in Blender. Do not edit by hand.\n// model -> material -> [positions (0.1 mm steps), normals, triangles], base64\nexport default ' + json.dumps(out, separators=(',', ':')) + ';\n'
open(ROOT + '/src/three/gearData.js', 'w').write(js); print('triangles', tris, 'KB', len(js) // 1024)
