# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "pillow"]
# ///
"""Makes the pictures of the burger layers (src/assets/web/layers/).

    uv run scripts/burger-layers.py            # all of them, about five minutes
    uv run scripts/burger-layers.py patty      # some of them

Every ingredient is modelled here in code and rendered with Blender (the bpy
package, a 430 MB download), lit and coloured after the menu's own photos. To
add one: write its function, list it in BUILD, and give it a name and a group
in bergeerd_admin/src/lib/layers.ts, where the admin panel's layer editor offers it.

World units: a bun has radius 1. The camera is orthographic and looks down by
ELEV degrees. A picture is SPAN units wide, which the website counts as 240.
Height 0 is the centre of the layer's top face; `t`, which each function
returns, is how far below it the next layer rests.
"""
import json
import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from PIL import Image, ImageEnhance, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "src/assets/web/layers"
ELEV = 15.0
SPAN = 2.4
WIDTH, SAMPLES = 640, 72


# ------------------------------------------------------------------ helpers
def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)


def fbm(p, octaves=4, scale=1.0, seed=0.0):
    v = Vector((p[0] * scale + seed, p[1] * scale - seed, p[2] * scale + seed * 0.5))
    return noise.fractal(v, 1.0, 2.0, octaves)


def new_mesh(name, verts, faces, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def revolve(profile, seg=256, name="rev", deform=None):
    """Surface of revolution of [(r, z), ...] from the top axis to the bottom axis."""
    verts, faces = [], []
    n = len(profile)
    for j, (r, z) in enumerate(profile):
        for i in range(seg):
            a = 2 * math.pi * i / seg
            p = (r * math.cos(a), r * math.sin(a), z)
            verts.append(deform(p, r, a, j / (n - 1)) if deform else p)
    for j in range(n - 1):
        for i in range(seg):
            i2 = (i + 1) % seg
            faces.append((j * seg + i, (j + 1) * seg + i, (j + 1) * seg + i2, j * seg + i2))
    faces.append(tuple(range(seg)))
    faces.append(tuple((n - 1) * seg + i for i in reversed(range(seg))))
    return new_mesh(name, verts, faces)


def smooth_profile(pts, steps=14):
    """Catmull-Rom through the points."""
    out = []
    p = [pts[0]] + list(pts) + [pts[-1]]
    for k in range(1, len(p) - 2):
        a, b, c, d = p[k - 1], p[k], p[k + 1], p[k + 2]
        for s in range(steps):
            t = s / steps
            out.append(
                tuple(
                    0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t**3)
                    for i in range(2)
                )
            )
    out.append(pts[-1])
    return out


def grid(fn, nu, nv, name="grid", close_u=False):
    verts = [fn(u / (nu if close_u else nu - 1), v / (nv - 1)) for v in range(nv) for u in range(nu)]
    faces = []
    for v in range(nv - 1):
        for u in range(nu if close_u else nu - 1):
            u2 = (u + 1) % nu
            faces.append((v * nu + u, v * nu + u2, (v + 1) * nu + u2, (v + 1) * nu + u))
    return new_mesh(name, verts, faces)


def solidify(ob, t, offset=0.0):
    m = ob.modifiers.new("s", "SOLIDIFY")
    m.thickness, m.offset = t, offset
    return ob


def subsurf(ob, n=1):
    m = ob.modifiers.new("ss", "SUBSURF")
    m.levels = m.render_levels = n
    return ob


class Mat:
    """Small wrapper that keeps the node code readable."""

    def __init__(self, name, color="#ffffff", rough=0.5, sss=0.0, sss_r=(1, 0.4, 0.2), sss_scale=0.1, coat=0.0, trans=0.0, spec=0.5):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.nt = self.m.node_tree
        self.b = self.nt.nodes["Principled BSDF"]
        self.set("Base Color", srgb(color))
        self.set("Roughness", rough)
        self.set("Subsurface Weight", sss)
        self.set("Subsurface Radius", sss_r)
        self.set("Subsurface Scale", sss_scale)
        self.set("Coat Weight", coat)
        self.set("Coat Roughness", 0.18)
        self.set("Transmission Weight", trans)
        self.set("Specular IOR Level", spec)
        self.bump_in = None

    def set(self, k, v):
        self.b.inputs[k].default_value = v

    def node(self, t, **kw):
        n = self.nt.nodes.new(t)
        for k, v in kw.items():
            if hasattr(n, k):
                setattr(n, k, v)
            else:
                n.inputs[k.replace("_", " ")].default_value = v
        return n

    def link(self, a, b):
        self.nt.links.new(a, b)

    def coords(self):
        return self.node("ShaderNodeTexCoord").outputs["Object"]

    def noise(self, scale, detail=6, rough=0.55, dist=0.0, stretch=None):
        n = self.node("ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=rough, Distortion=dist)
        c = self.coords()
        if stretch:
            m = self.node("ShaderNodeMapping")
            m.inputs["Scale"].default_value = stretch
            self.link(c, m.inputs["Vector"])
            c = m.outputs["Vector"]
        self.link(c, n.inputs["Vector"])
        return n.outputs["Fac"] if "Fac" in n.outputs else n.outputs[0]

    def noise_vector(self, scale, amount):
        """Object coordinates pushed about by noise, so that cells look grown."""
        n = self.node("ShaderNodeTexNoise", Scale=scale, Detail=3.0)
        c = self.coords()
        self.link(c, n.inputs["Vector"])
        return self.mix(amount, c, n.outputs["Color"])

    def ramp(self, fac, stops):
        r = self.node("ShaderNodeValToRGB")
        e = r.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (p, c) in zip(e, stops):
            el.position = p
            el.color = srgb(c) if isinstance(c, str) else (c, c, c, 1)
        self.link(fac, r.inputs["Fac"])
        return r.outputs["Color"]

    def attr(self, name):
        n = self.node("ShaderNodeAttribute", attribute_name=name)
        return n.outputs["Fac"]

    def mix(self, fac, a, b, mode="MIX"):
        n = self.node("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        if isinstance(fac, (int, float)):
            n.inputs[0].default_value = fac
        else:
            self.link(fac, n.inputs[0])
        for sock, v in ((n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, str):
                sock.default_value = srgb(v)
            else:
                self.link(v, sock)
        return n.outputs[2]

    def color(self, out):
        self.link(out, self.b.inputs["Base Color"])
        return self

    def rough(self, out):
        self.link(out, self.b.inputs["Roughness"])
        return self

    def bump(self, height, strength=0.3, distance=0.02):
        n = self.node("ShaderNodeBump")
        n.inputs["Strength"].default_value = strength
        n.inputs["Distance"].default_value = distance
        self.link(height, n.inputs["Height"])
        if self.bump_in:
            self.link(self.bump_in, n.inputs["Normal"])
        self.bump_in = n.outputs["Normal"]
        self.link(self.bump_in, self.b.inputs["Normal"])
        if "Coat Normal" in self.b.inputs:
            self.link(self.bump_in, self.b.inputs["Coat Normal"])
        return self

    def on(self, *obs):
        for o in obs:
            o.data.materials.append(self.m)
        return obs[0]


def attribute(ob, name, fn):
    a = ob.data.attributes.new(name, "FLOAT", "POINT")
    a.data.foreach_set("value", [fn(v.co) for v in ob.data.vertices])


def scatter_disc(n, r, min_d, seed, inner=0.0, tries=6000):
    rnd = random.Random(seed)
    pts = []
    for _ in range(tries):
        if len(pts) >= n:
            break
        a, q = rnd.random() * 2 * math.pi, r * math.sqrt(rnd.random())
        if q < inner:
            continue
        p = (q * math.cos(a), q * math.sin(a))
        if all((p[0] - x) ** 2 + (p[1] - y) ** 2 > min_d**2 for x, y in pts):
            pts.append(p)
    return pts


# ------------------------------------------------------------------ breads
def crust(name, dark="#8f3d08", mid="#c8701a", light="#e2953a", gloss=0.55):
    m = Mat(name, mid, rough=0.42, sss=0.12, sss_r=(0.9, 0.35, 0.1), sss_scale=0.05, coat=gloss)
    big = m.ramp(m.noise(1.7, 5, 0.6), [(0.3, dark), (0.52, mid), (0.75, light)])
    fine = m.ramp(m.noise(26, 6, 0.7), [(0.35, "#b0590f"), (0.7, "#ffffff")])
    m.color(m.mix(0.28, big, fine, "MULTIPLY"))
    m.bump(m.noise(60, 4, 0.7), 0.12, 0.01).bump(m.noise(5, 5, 0.6), 0.18, 0.05)
    return m


def crumb(name, base="#f0cf94", toast="#c98a3f"):
    m = Mat(name, base, rough=0.85, sss=0.3, sss_r=(1, 0.6, 0.3), sss_scale=0.06)
    v = m.node("ShaderNodeTexVoronoi", Scale=17)
    m.link(m.coords(), v.inputs["Vector"])
    t = m.ramp(m.noise(4.5, 8, 0.7), [(0.35, base), (0.6, "#e6b469"), (0.78, toast)])
    m.color(m.mix(m.ramp(v.outputs["Distance"], [(0.0, 0.55), (0.35, 0.0)]), t, "#a86a2a"))
    m.bump(v.outputs["Distance"], 0.55, 0.03).bump(m.noise(45, 6, 0.7), 0.35, 0.015)
    return m


def sesame(points, seed=3):
    """Teardrop seeds lying on (position, normal) pairs."""
    rnd = random.Random(seed)
    m = Mat("seed", "#f6e3bd", rough=0.38, sss=0.35, sss_r=(1, 0.7, 0.4), sss_scale=0.03)
    m.color(m.ramp(m.noise(7, 3), [(0.35, "#e9c98f"), (0.55, "#f8ead0"), (0.8, "#fff8ea")]))
    prof = []
    for k in range(17):
        t = k / 16
        r = 0.5 * math.sin(math.pi * t) ** 0.75 * (1 - 0.42 * t)
        prof.append((max(r, 0.001), 0.5 - t))
    base = revolve(prof, 14, "seed")
    m.on(base)
    me = base.data
    bpy.data.objects.remove(base)
    for p, n in points:
        o = bpy.data.objects.new("seed", me)
        s = 0.062 * rnd.uniform(0.86, 1.12)
        n = Vector(n)
        t = n.orthogonal().normalized()
        t = Matrix.Rotation(rnd.random() * 2 * math.pi, 3, n) @ t
        b = n.cross(t)
        tilt = rnd.uniform(-0.18, 0.18)
        zdir = (t + n * tilt).normalized()
        ndir = (n - t * tilt).normalized()
        rot = Matrix((b * s * 0.78, ndir * s * 0.42, zdir * s * 1.25)).transposed()
        o.matrix_world = Matrix.Translation(Vector(p) + n * s * 0.10) @ rot.to_4x4()
        bpy.context.collection.objects.link(o)


def bun_top():
    prof = smooth_profile([(0.0, 0.66), (0.3, 0.635), (0.6, 0.54), (0.84, 0.375), (0.985, 0.16), (1.0, 0.02), (0.95, -0.075), (0.84, -0.095)], 12)
    prof += [(0.4, -0.085), (0.0, -0.085)]

    def d(p, r, a, t):
        k = 1 + 0.018 * fbm(p, 3, 1.5, 4)
        z = p[2] + 0.02 * fbm(p, 3, 1.3, 9) * min(1, r * 1.5)
        return (p[0] * k, p[1] * k, z)

    ob = revolve(prof, 220, "bun", d)
    m = crust("crustTop")
    # The rim is paler, where the bread bulged over the tin.
    m.on(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    rnd = random.Random(12)
    pts = []
    tries = 0
    while len(pts) < 300 and tries < 20000:
        tries += 1
        a = rnd.random() * 2 * math.pi
        r = min(0.97, abs(rnd.gauss(0, 0.46)))
        if rnd.random() > 1.0 - max(0, r - 0.55) * 1.6:
            continue
        x, y = r * math.cos(a), r * math.sin(a)
        ok, loc, nor, _ = ob.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)))
        if ok and nor.z > 0.12 and all((loc - q).length > 0.052 for q, _ in pts):
            pts.append((loc, nor))
    sesame(pts)
    return dict(top=0.66, t=0.045)


def bun_bottom():
    prof = [(0.0, 0.0), (0.5, 0.004), (0.86, 0.0), (0.94, -0.004)]
    prof += smooth_profile([(0.965, -0.02), (0.995, -0.1), (0.985, -0.19), (0.9, -0.255), (0.75, -0.27)], 8) + [(0.0, -0.27)]

    def d(p, r, a, t):
        k = 1 + 0.02 * fbm(p, 3, 1.4, 21)
        return (p[0] * k, p[1] * k, p[2] + 0.012 * fbm(p, 4, 3.0, 2))

    ob = revolve(prof, 220, "bunB", d)
    crust("crustB", dark="#9a4a10", mid="#cf7c22", light="#e6a148", gloss=0.25).on(ob)
    ob.data.materials.append(crumb("crumb", "#e8bd78", "#b06f28").m)
    for f in ob.data.polygons:
        if f.normal.z > 0.6 and f.center.z > -0.05:
            f.material_index = 1
    return dict(t=0.27)


def rounded_box(name, hx, hy, hz, e, seed, top_bulge=0.0, nu=200, nv=90, wob=0.03):
    def fn(u, v):
        a, b = u * 2 * math.pi, (v - 0.5) * math.pi
        se = lambda w, p: math.copysign(abs(w) ** p, w)
        x = hx * se(math.cos(b), 0.35) * se(math.cos(a), e)
        y = hy * se(math.cos(b), 0.35) * se(math.sin(a), e)
        z = hz * se(math.sin(b), 0.7)
        if z > 0:
            z += top_bulge * max(0, 1 - (x / hx) ** 2) * max(0, 1 - (y / hy) ** 2)
        k = 1 + wob * fbm((x, y, z), 4, 1.7, seed)
        return (x * k, y * k, z * k)

    return grid(fn, nu, nv, name, close_u=True)


def flour_crust(name):
    m = Mat(name, "#d9984f", rough=0.8, sss=0.15, sss_r=(0.9, 0.5, 0.2), sss_scale=0.05)
    tan = m.ramp(m.noise(2.4, 7, 0.65), [(0.3, "#b8682a"), (0.5, "#d8964c"), (0.72, "#ecc48c")])
    flour = m.ramp(m.noise(9, 9, 0.75, 0.6), [(0.5, 0.0), (0.72, 0.62)])
    m.color(m.mix(flour, tan, "#f7e8d0"))
    m.bump(m.noise(28, 8, 0.75), 0.4, 0.02).bump(m.noise(4, 6, 0.65), 0.4, 0.06)
    return m


def ciabatta_top():
    ob = rounded_box("ciaT", 1.08, 0.92, 0.17, 0.55, 5, top_bulge=0.24, wob=0.05)
    flour_crust("flourT").on(ob)
    return dict(t=0.05)


def ciabatta_bottom():
    ob = rounded_box("ciaB", 1.06, 0.9, 0.12, 0.5, 8, wob=0.04)
    for v in ob.data.vertices:
        if v.co.z > 0.05:
            v.co.z = 0.05 + (v.co.z - 0.05) * 0.1 + 0.012 * fbm(v.co, 5, 5, 3)
        v.co.z -= 0.06
    flour_crust("flourB").on(ob)
    ob.data.materials.append(crumb("crumbC", "#f6e4c0", "#d9a864").m)
    for f in ob.data.polygons:
        if f.normal.z > 0.75:
            f.material_index = 1
    return dict(t=0.2)


# ------------------------------------------------------------------ meat
def patty():
    def d(p, r, a, t):
        x, y, z = p
        ed = max(0.0, (r - 0.6) / 0.42)
        lob = 0.055 * fbm((math.cos(a) * 2, math.sin(a) * 2, 0), 4, 1.6, 3) + 0.045 * fbm((math.cos(a) * 7, math.sin(a) * 7, z * 4), 4, 1.2, 7)
        k = 1 + lob * ed * 1.5 + 0.03 * fbm(p, 4, 6, 1) * ed
        h = 0.03 * fbm(p, 5, 4.5, 11) + 0.022 * fbm(p, 4, 13, 5)
        return (x * k, y * k, z + h * (1 if z > -0.1 else 0.7) - 0.03 * ed * abs(math.sin(a * 3 + 1)))

    prof = [(0.004, 0.0)] + [(0.94 * i / 90, 0.0) for i in range(1, 91)]
    prof += smooth_profile([(0.97, -0.012), (1.035, -0.055), (1.04, -0.11), (0.985, -0.165)], 10)
    prof += [(0.6, -0.17), (0.004, -0.17)]
    ob = revolve(prof, 620, "patty", d)
    tex = bpy.data.textures.new("crumble", "CLOUDS")
    tex.noise_scale, tex.noise_depth = 0.06, 4
    dm = ob.modifiers.new("d", "DISPLACE")
    dm.texture, dm.strength, dm.mid_level, dm.texture_coords = tex, 0.055, 0.5, "LOCAL"
    m = Mat("beef", "#4a2212", rough=0.5, sss=0.06, sss_r=(0.8, 0.2, 0.1), sss_scale=0.03, coat=0.18)
    a = m.ramp(m.noise(5, 9, 0.72, 0.4), [(0.28, "#1c0a04"), (0.46, "#481d0b"), (0.62, "#783816"), (0.8, "#a8652f")])
    b = m.ramp(m.noise(34, 6, 0.75), [(0.32, "#3a1a10"), (0.62, "#ffffff")])
    m.color(m.mix(0.5, a, b, "MULTIPLY"))
    m.rough(m.ramp(m.noise(9, 5), [(0.35, 0.28), (0.65, 0.68)]))
    m.bump(m.noise(30, 8, 0.75), 0.6, 0.02)
    m.on(ob)
    return dict(t=0.17)


def chicken():
    rnd = random.Random(4)
    m = Mat("chicken", "#ecd6ba", rough=0.42, sss=0.25, sss_r=(1, 0.6, 0.35), sss_scale=0.06, coat=0.25)
    base = m.ramp(m.noise(5, 7, 0.65), [(0.3, "#cf9558"), (0.5, "#ecd0a8"), (0.75, "#faeee0")])
    w = m.node("ShaderNodeTexWave", Scale=1.15, Distortion=5.0, Detail=4.0)
    w.inputs["Detail Scale"].default_value = 1.6
    m.link(m.coords(), w.inputs["Vector"])
    grill = m.ramp(w.outputs["Fac"], [(0.8, 0.0), (0.97, 0.75)])
    broken = m.ramp(m.noise(4, 7, 0.7), [(0.42, 0.0), (0.58, 1.0)])
    char = m.ramp(m.noise(3.4, 9, 0.75, 0.6), [(0.5, 0.0), (0.575, 0.95)])
    c = m.mix(m.mix(1.0, grill, broken, "MULTIPLY"), base, "#6b3212")
    c = m.mix(m.ramp(m.noise(2.3, 6), [(0.42, 0.0), (0.58, 0.8)]), c, "#b9722f")
    m.color(m.mix(char, c, "#42190a"))
    m.bump(m.noise(20, 7, 0.65, stretch=(1, 4, 1)), 0.35, 0.02)
    for i, (x, y, sx, sy, rz) in enumerate([(-0.52, 0.18, 0.55, 0.42, 0.3), (0.46, 0.25, 0.58, 0.42, -0.35), (-0.05, -0.28, 0.62, 0.42, 0.08), (0.68, -0.22, 0.38, 0.33, 0.6), (-0.68, -0.26, 0.38, 0.32, -0.5)]):
        ob = rounded_box("ch", sx, sy, 0.085, 0.8, 30 + i, top_bulge=0.03, wob=0.13, nu=140, nv=60)
        ob.location = (x, y, -0.09 + rnd.uniform(-0.015, 0.03))
        ob.rotation_euler = (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), rz)
        m.on(ob)
    return dict(t=0.16)


def bacon():
    m = Mat("bacon", "#9c3420", rough=0.45, sss=0.08, sss_r=(1, 0.3, 0.15), sss_scale=0.03, coat=0.2)
    s = m.attr("stripe")
    c = m.ramp(s, [(0.0, "#5e160c"), (0.24, "#8f2a17"), (0.4, "#efbe94"), (0.5, "#a83a22"), (0.7, "#7a2011"), (0.82, "#f0c49c"), (1.0, "#7a2212")])
    m.color(m.mix(m.ramp(m.noise(7, 7, 0.7), [(0.38, 0.0), (0.7, 0.85)]), c, "#54170b"))
    m.bump(m.noise(22, 7, 0.7), 0.35, 0.02)
    for i, (y, rz, ph, z) in enumerate([(0.42, 0.12, 0.0, 0.0), (0.05, -0.1, 1.4, 0.03), (-0.36, 0.09, 2.6, 0.01)]):
        def fn(u, v, ph=ph, i=i):
            x = (u - 0.5) * 2.12
            w = 0.215 + 0.02 * math.sin(u * 17 + ph)
            yy = (v - 0.5) * 2 * w + 0.035 * math.sin(u * 9 + ph) + 0.03 * fbm((x, i, 0), 3, 2.2, 6)
            zz = 0.034 * math.sin(u * 15 + ph + v * 1.3) + 0.014 * math.sin(u * 31 + v * 4 + i) + 0.02 * fbm((x, v, i), 3, 2.6, 2)
            return (x, yy, zz)

        ob = grid(fn, 240, 26, "bacon")
        n = len(ob.data.vertices)
        a = ob.data.attributes.new("stripe", "FLOAT", "POINT")
        a.data.foreach_set("value", [min(1, max(0, (k // 240) / 25 + 0.09 * fbm(ob.data.vertices[k].co, 4, 3.2, 14 + i))) for k in range(n)])
        ob.location, ob.rotation_euler = (0, y, z), (0, 0, rz)
        solidify(ob, 0.028)
        subsurf(ob)
        m.on(ob)
    return dict(t=0.075)


# ------------------------------------------------------------------ cheese
def cheese(color, edge, light):
    m = Mat("cheese", color, rough=0.3, sss=0.4, sss_r=(1, 0.55, 0.12), sss_scale=0.08, coat=0.35)
    m.color(m.ramp(m.noise(2.2, 4), [(0.3, edge), (0.5, color), (0.78, light)]))
    m.bump(m.noise(7, 4), 0.06, 0.02)
    for k, (rz, z) in enumerate([(math.pi / 4 + 0.05, 0.0), (math.pi / 4 + 0.62, -0.045)]):
        def fn(u, v, k=k):
            x, y = (u - 0.5) * 1.66, (v - 0.5) * 1.66
            r = math.hypot(x, y)
            # Melted: the slice follows what is under it, and its corners hang.
            drop = -0.42 * max(0, r - 0.86) ** 1.35 - 0.02 * max(0, r - 0.6)
            return (x * (1 - 0.05 * max(0, r - 0.86)), y * (1 - 0.05 * max(0, r - 0.86)), drop + 0.012 * fbm((x, y, k), 3, 2.0, 5 + k))

        ob = grid(fn, 90, 90, "slice")
        solidify(ob, 0.042, -1)
        b = ob.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method = 0.014, 3, "ANGLE"
        ob.rotation_euler, ob.location = (0, 0, rz), (0, 0, z)
        m.on(ob)
    return dict(t=0.06)


def white_cheese():
    m = Mat("feta", "#fbf6ea", rough=0.62, sss=0.45, sss_r=(1, 0.9, 0.7), sss_scale=0.06)
    m.color(m.ramp(m.noise(6, 6), [(0.3, "#e9dfc8"), (0.6, "#fdfaf2")]))
    m.bump(m.noise(17, 8, 0.75), 0.55, 0.03)
    rnd = random.Random(9)
    for x, y in scatter_disc(58, 0.92, 0.17, 5):
        s = rnd.uniform(0.07, 0.17)
        seed = rnd.random() * 90
        ob = rounded_box("f", s * rnd.uniform(0.9, 1.4), s, s * 0.62, 0.7, seed, wob=0.0, nu=52, nv=28)
        for v in ob.data.vertices:
            v.co += v.co.normalized() * 0.055 * fbm(v.co, 4, 11, seed) * (s / 0.12)
        ob.location = (x, y, rnd.uniform(-0.05, 0.0))
        ob.rotation_euler = (rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), rnd.random() * 6)
        m.on(ob)
    return dict(t=0.075)


def halloumi():
    """Thick grilled slabs: white and springy at the sides, seared on top."""
    m = Mat("halloumi", "#fbf3df", rough=0.4, sss=0.4, sss_r=(1, 0.85, 0.6), sss_scale=0.07, coat=0.3)
    base = m.ramp(m.noise(4, 6), [(0.3, "#f3e4c2"), (0.6, "#fdf8ea")])
    gold = m.mix(m.ramp(m.noise(3.2, 8, 0.7, 0.5), [(0.4, 0.0), (0.66, 0.85)]), base, "#dc9a45")
    w = m.node("ShaderNodeTexWave", Scale=1.25, Distortion=1.1, Detail=3.0)
    m.link(m.coords(), w.inputs["Vector"])
    bars = m.ramp(w.outputs["Fac"], [(0.72, 0.0), (0.9, 0.9)])
    broken = m.ramp(m.noise(6, 7, 0.7), [(0.34, 0.25), (0.55, 1.0)])
    seared = m.mix(m.mix(1.0, bars, broken, "MULTIPLY"), gold, "#7a3a12")
    m.color(m.mix(m.attr("face"), base, seared))
    m.bump(m.noise(14, 7, 0.65), 0.25, 0.02)
    for i, (x, y, z, rz) in enumerate([(-0.45, 0.02, 0.0, 0.1), (0.45, -0.04, 0.012, -0.07)]):
        ob = rounded_box("hal", 0.43, 0.74, 0.085, 0.32, 40 + i, wob=0.045, nu=220, nv=80)
        attribute(ob, "face", lambda c: min(1, max(0, (c.z - 0.035) / 0.03)))
        ob.location, ob.rotation_euler = (x, y, z - 0.085), (0.0, 0.03 * (-1) ** i, rz)
        m.on(ob)
    return dict(t=0.15)


# ------------------------------------------------------------------ vegetables
def leaf_material(name, dark, mid, light, vein, vein_scale=1.0, veins=0.3):
    m = Mat(name, mid, rough=0.38, sss=0.25, sss_r=(0.5, 1, 0.2), sss_scale=0.05, coat=0.25)
    c = m.ramp(m.attr("h"), [(0.0, light), (0.4, mid), (1.0, dark)])
    c = m.mix(m.ramp(m.noise(5, 5), [(0.4, 0.0), (0.7, 0.5)]), c, dark)
    v = m.node("ShaderNodeTexVoronoi", Scale=9 * vein_scale, feature="SMOOTH_F1")
    m.link(m.noise_vector(3.0, 0.25), v.inputs["Vector"])
    m.color(m.mix(m.ramp(v.outputs["Distance"], [(0.35, 0.0), (0.7, veins)]), c, vein))
    m.bump(v.outputs["Distance"], 0.3, 0.03).bump(m.noise(26, 5, 0.6), 0.2, 0.012)
    return m


def lettuce():
    m = leaf_material("lettuce", "#2f7a12", "#5da526", "#8cc24c", "#b9dc7c")
    for k in range(4):
        R, ph, z0 = [1.1, 1.06, 0.98, 0.84][k], k * 1.7, k * 0.03 - 0.03

        def fn(u, v, R=R, ph=ph, z0=z0, k=k):
            a = u * 2 * math.pi
            c, s_ = math.cos(a), math.sin(a)
            r = 0.01 + v * R * (1 + 0.05 * math.sin(a * 4 + ph) + 0.07 * fbm((c * 2, s_ * 2, k), 3, 1.5, 8))
            f = max(0, v - 0.35) / 0.65
            wob = a + 0.10 * math.sin(a * 5 + ph) + 0.05 * math.sin(a * 11 + ph * 3)
            # Curls grow towards the rim, and the finer ones only live on it.
            ruffle = f**1.5 * 0.062 * math.sin(wob * 15 + ph) + f**3 * 0.045 * math.sin(wob * 34 + ph * 2) + f**4 * 0.022 * math.sin(wob * 71 + ph)
            fold = f**2.5 * 0.055 * math.cos(wob * 34 + ph * 2) + f**4 * 0.02 * math.cos(wob * 71 + ph)
            z = z0 + ruffle + 0.05 * fbm((r * c, r * s_, k), 4, 2.4, 3 + k) - 0.09 * f**2
            return ((r + fold) * c, (r + fold) * s_ * 0.96, z)

        ob = grid(fn, 1100, 64, "leaf", close_u=True)
        attribute(ob, "h", lambda c, R=R: min(1, max(0, (math.hypot(c.x, c.y) / R) * 0.8 - 0.05 + 0.3 * fbm(c, 4, 4, 2))))
        solidify(ob, 0.008)
        m.on(ob)
    return dict(t=0.09)


def tomato():
    skin = Mat("tskin", "#c01c0c", rough=0.22, sss=0.25, sss_r=(1, 0.2, 0.1), sss_scale=0.05, coat=0.5)
    for i, (x, y, z, rz) in enumerate([(-0.5, 0.2, 0.0, 0.2), (0.5, 0.22, 0.0, 1.3), (0.0, -0.3, 0.05, 2.2)]):
        flesh = Mat(f"tflesh{i}", "#e2402a", rough=0.2, sss=0.4, sss_r=(1, 0.25, 0.12), sss_scale=0.08, coat=0.6)
        co = flesh.attr("cell")
        base = flesh.ramp(flesh.noise(9, 5), [(0.3, "#cf2a17"), (0.7, "#ef6a4e")])
        flesh.color(flesh.mix(co, base, "#c9320f"))
        flesh.bump(co, -0.6, 0.05).bump(flesh.noise(22, 5), 0.1, 0.01)
        R = 0.5
        cells = 6

        def cell(px, py):
            r, a = math.hypot(px, py) / R, math.atan2(py, px)
            w = abs(((a / (2 * math.pi) * cells) % 1) - 0.5) * 2  # 0 in the middle of a chamber
            inside = min(1, max(0, (0.72 - w) / 0.16)) * min(1, max(0, (r - 0.24) / 0.07)) * min(1, max(0, (0.8 - r) / 0.07))
            return inside

        prof = [(0.0001, 0)] + [(R * 0.97 * k / 60, 0) for k in range(1, 61)] + smooth_profile([(R * 0.985, -0.006), (R, -0.035), (R * 0.985, -0.066)], 5) + [(0.0001, -0.07)]
        ob = revolve(prof, 180, "tom", lambda p, r, a, t: (p[0] * (1 + 0.02 * math.sin(a * 3 + 1)), p[1] * (1 + 0.02 * math.sin(a * 5)), p[2] - (0.012 * cell(p[0], p[1]) if p[2] == 0 else 0)))
        attribute(ob, "cell", lambda c: cell(c.x, c.y) if c.z > -0.03 else 0)
        flesh.on(ob)
        ob.data.materials.append(skin.m)
        for f in ob.data.polygons:
            if math.hypot(f.center.x, f.center.y) > R * 0.955:
                f.material_index = 1
        rot = Matrix.Rotation(rz, 4, "Z")
        ob.matrix_world = Matrix.Translation((x, y, z)) @ rot
        seedm = Mat("tseed", "#f3d58e", rough=0.3, sss=0.3, sss_scale=0.02, coat=0.4)
        rnd = random.Random(i)
        for c in range(cells):
            for s in range(5):
                a = (c + 0.5 + rnd.uniform(-0.22, 0.22)) / cells * 2 * math.pi
                r = R * rnd.uniform(0.36, 0.72)
                bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1)
                sd = bpy.context.object
                sd.matrix_world = ob.matrix_world @ Matrix.Translation((r * math.cos(a), r * math.sin(a), -0.004)) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Diagonal((0.026, 0.016, 0.011, 1))
                seedm.on(sd)
    return dict(t=0.085)


def onion_mat(purple="#8e2f6e"):
    m = Mat("onion", "#f3dfee", rough=0.22, sss=0.35, sss_r=(1, 0.7, 0.9), sss_scale=0.05, coat=0.5)
    c = m.ramp(m.attr("rim"), [(0.0, "#f8eef4"), (0.55, "#ecc9df"), (0.8, "#b65b96"), (1.0, purple)])
    m.color(c)
    m.bump(m.noise(30, 4, stretch=(1, 1, 5)), 0.08, 0.01)
    return m


def onion():
    m = onion_mat()

    def ring(x, y, z, R, w, h, tx, ty, seed):
        prof = [(-w, 0), (-w * 0.6, h * 0.1), (w * 0.6, h * 0.1), (w, 0), (w * 1.05, -h * 0.5), (w, -h), (-w, -h)]
        n, k = 160, len(prof)
        verts, faces, rim = [], [], []
        for i in range(n):
            a = 2 * math.pi * i / n
            rr = R * (1 + 0.05 * math.sin(2 * a + seed) + 0.03 * math.sin(3 * a + seed * 2))
            zz = 0.016 * math.sin(2 * a + seed)
            for r, dz in prof:
                verts.append(((rr + r) * math.cos(a), (rr + r) * math.sin(a), dz + zz))
                rim.append(1.0 if r >= w else (0.55 if r > 0 else 0.12))
        for i in range(n):
            for j in range(k):
                faces.append((i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k))
        ob = new_mesh("ring", verts, faces)
        a = ob.data.attributes.new("rim", "FLOAT", "POINT")
        a.data.foreach_set("value", rim)
        subsurf(ob, 2)
        ob.location, ob.rotation_euler = (x, y, z), (tx, ty, seed)
        m.on(ob)

    rings = [(-0.48, 0.22, 0.0, 0.42), (0.46, 0.3, 0.0, 0.44), (0.02, -0.28, 0.05, 0.47), (0.62, -0.26, 0.05, 0.33), (-0.64, -0.24, 0.05, 0.33)]
    for i, (x, y, z, R) in enumerate(rings):
        ring(x, y, z, R, 0.026, 0.062, 0.03 * (-1) ** i, 0.04 * (-1) ** (i // 2), i * 1.3)
        if i < 3:
            ring(x + 0.02, y - 0.015, z - 0.01, R * 0.74, 0.023, 0.058, 0.05, -0.03, i * 2.1 + 0.5)
    return dict(t=0.06)


def pickled_onion():
    """Soft petals of red onion, dyed pink right through by the vinegar."""
    m = Mat("pickled", "#e0689a", rough=0.2, sss=0.4, sss_r=(1, 0.4, 0.55), sss_scale=0.07, coat=0.6)
    c = m.ramp(m.attr("rim"), [(0.0, "#ea8fb0"), (0.45, "#d6558a"), (1.0, "#a51f5c")])
    m.color(m.mix(m.ramp(m.noise(5, 5), [(0.4, 0.0), (0.75, 0.3)]), c, "#f4b4ca"))
    m.bump(m.noise(26, 4, stretch=(1, 1, 4)), 0.1, 0.01)
    rnd = random.Random(21)
    # The last few hang over the front edge, as in the photos.
    spots = [(x, y, rnd.random() * 2 * math.pi, 0.0) for x, y in scatter_disc(32, 0.72, 0.17, 31)]
    spots += [(-0.55, -0.62, -2.0, 0.16), (0.12, -0.74, -1.3, 0.2), (0.62, -0.58, -0.9, 0.17)]
    for i, (x, y, rz, hang) in enumerate(spots):
        R, arc = rnd.uniform(0.24, 0.42), rnd.uniform(1.3, 2.2)
        W, lean = rnd.uniform(0.055, 0.09), rnd.uniform(0.35, 0.9)

        def fn(u, v, R=R, arc=arc, W=W, lean=lean, i=i):
            a, s = (u - 0.5) * arc, (v - 0.5) * 2
            w = W * max(0.0, 1 - abs(2 * u - 1) ** 2.3) ** 0.85 + 0.003
            r = R + s * w * math.cos(lean)
            cup = 0.028 * (1 - s * s)
            return (r * math.cos(a) - R, r * math.sin(a), s * w * math.sin(lean) * 0.7 + cup + 0.02 * math.sin(a * 3 + i))

        ob = grid(fn, 70, 16, "petal")
        n = len(ob.data.vertices)
        at = ob.data.attributes.new("rim", "FLOAT", "POINT")
        at.data.foreach_set("value", [min(1, max(0, (k // 70) / 15 * 0.9 + 0.2 * fbm(ob.data.vertices[k].co, 3, 5, i))) for k in range(n)])
        solidify(ob, 0.024)
        subsurf(ob)
        ob.location = (x, y, -0.05 + 0.028 * (i % 4))
        ob.rotation_euler = (rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), rz)
        if hang:
            bpy.context.view_layer.update()
            inv = ob.matrix_world.inverted()
            for vert in ob.data.vertices:
                q = ob.matrix_world @ vert.co
                q.z -= hang * max(0.0, math.hypot(q.x, q.y) - 0.84) * 3.2
                vert.co = inv @ q
        m.on(ob)
    return dict(t=0.08)


def arugula():
    """Rocket: long leaves with a round tip, deep side lobes and a pale rib."""
    m = leaf_material("arugula", "#1d4f14", "#357a24", "#4f9636", "#79b257", 0.7, 0.35)
    rib = Mat("rib", "#b5d48c", rough=0.4, coat=0.2)
    rnd = random.Random(14)
    spots = [(-0.46, 0.4, 2.6), (0.0, 0.5, 1.2), (0.46, 0.36, 0.6), (-0.5, 0.12, 3.3), (0.0, 0.12, 0.2), (0.52, 0.04, -0.1), (-0.1, -0.08, 2.9), (-0.52, -0.2, 3.7), (0.24, -0.26, -0.5), (-0.24, -0.42, 4.2), (0.12, -0.5, -1.4), (0.54, -0.3, -0.7)]
    for i, (x, y, rz) in enumerate(spots):
        L, W = rnd.uniform(0.4, 0.48), rnd.uniform(0.2, 0.25)
        curl, ph = rnd.uniform(0.05, 0.12), rnd.uniform(-0.03, 0.03)

        def half(t, ph=ph, W=W):
            tip = math.exp(-(((t - 0.78) / 0.2) ** 2))
            lobes = 0.62 * math.exp(-(((t - 0.5 - ph) / 0.055) ** 2)) + 0.45 * math.exp(-(((t - 0.31 + ph) / 0.045) ** 2))
            end = max(0.0, 1 - max(0.0, (t - 0.7) / 0.3) ** 2.4) ** 0.6
            return W * max(0.13 * min(1, t * 6), tip, lobes) * end + 0.004

        def spine(t, L=L, curl=curl):
            return ((t - 0.5) * 2 * L, -curl * (2 * t - 1) ** 2)

        def fn(u, v, half=half, spine=spine, i=i):
            s, (lx, lz) = (v - 0.5) * 2, spine(u)
            w = half(u)
            # Lobes point forward, towards the tip.
            return (lx + 0.35 * abs(s) * w * (u < 0.66), s * w, lz + 0.3 * abs(s) ** 1.5 * w + 0.014 * math.sin(u * 22 + i) * abs(s) + 0.02 * fbm((lx, s * w, i), 3, 4, i))

        ob = grid(fn, 150, 31, "rocket")
        attribute(ob, "h", lambda c, W=W: min(1, max(0, 0.95 - abs(c.y) / W * 0.6 + 0.3 * fbm(c, 3, 5, 3))))
        solidify(ob, 0.008)
        ob.location, ob.rotation_euler = (x, y, 0.0 + 0.03 * (i % 3)), (rnd.uniform(-0.25, 0.25), rnd.uniform(-0.12, 0.12), rz)
        m.on(ob)

        def stem(u, v, spine=spine):
            lx, lz = spine(u * 1.02 - 0.06)
            b = v * 2 * math.pi
            return (lx, 0.012 * (1.25 - u) * math.cos(b), lz + 0.008 + 0.01 * math.sin(b))

        st = grid(stem, 50, 9, "stem")
        st.location, st.rotation_euler = ob.location, ob.rotation_euler
        rib.on(st)
    return dict(t=0.075)


def discs(n, R, seed, skin_c, flesh_in, flesh_out, seed_c, thick=0.055, min_d=0.3, area=0.72, tilt=0.09, ridges=0, hole=0.0, seeds=9, seed_r=0.45):
    skin = Mat("skin", skin_c, rough=0.3, sss=0.15, sss_r=(0.5, 1, 0.2), sss_scale=0.03, coat=0.4)
    skin.color(skin.mix(skin.ramp(skin.noise(12, 5), [(0.4, 0.0), (0.7, 0.5)]), skin_c, flesh_out))
    fl = Mat("flesh", flesh_out, rough=0.22, sss=0.45, sss_r=(0.7, 1, 0.35), sss_scale=0.07, coat=0.45)
    fl.color(fl.mix(fl.ramp(fl.noise(16, 5), [(0.4, 0.0), (0.75, 0.35)]), fl.ramp(fl.attr("rad"), [(0.0, flesh_in), (0.62, flesh_in), (0.8, flesh_out), (0.95, flesh_out)]), "#ffffff"))
    fl.bump(fl.noise(24, 5), 0.12, 0.01)
    sd_m = Mat("cseed", seed_c, rough=0.3, sss=0.3, sss_scale=0.02, coat=0.4)
    rnd = random.Random(seed)
    pts = sorted(scatter_disc(n, area, min_d, seed), key=lambda p: rnd.random())
    for i, (x, y) in enumerate(pts):
        r0 = R * rnd.uniform(0.9, 1.08)
        prof = [(r0 * hole + 0.0001, 0)] + [(r0 * (hole + (0.93 - hole) * k / 24), 0) for k in range(1, 25)]
        prof += smooth_profile([(r0 * 0.965, -0.003), (r0, -thick * 0.45), (r0 * 0.97, -thick)], 5) + [(r0 * hole + 0.0001, -thick)]
        ob = revolve(prof, 110, "disc", lambda p, r, a, t: (p[0] * (1 + (0.02 * math.sin(a * ridges) if ridges else 0)), p[1] * (1 + (0.02 * math.sin(a * ridges) if ridges else 0)), p[2] + 0.018 * (p[0] / R) ** 2))
        if hole:
            # An open ring: drop the two caps that revolve() adds.
            import bmesh

            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4], context="FACES_ONLY")
            bm.to_mesh(ob.data)
            bm.free()
        attribute(ob, "rad", lambda c, r0=r0: math.hypot(c.x, c.y) / r0)
        fl.on(ob)
        ob.data.materials.append(skin.m)
        for f in ob.data.polygons:
            if math.hypot(f.center.x, f.center.y) > r0 * 0.94:
                f.material_index = 1
        ob.matrix_world = Matrix.Translation((x, y, 0.03 * (i % 3))) @ Matrix.Rotation(rnd.uniform(-tilt, tilt), 4, "X") @ Matrix.Rotation(rnd.uniform(-tilt, tilt), 4, "Y") @ Matrix.Rotation(rnd.random() * 6, 4, "Z")
        for s in range(seeds):
            a = (s + rnd.uniform(-0.2, 0.2)) / max(1, seeds) * 2 * math.pi
            r = r0 * seed_r * rnd.uniform(0.75, 1.15)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1)
            so = bpy.context.object
            so.matrix_world = ob.matrix_world @ Matrix.Translation((r * math.cos(a), r * math.sin(a), 0.001)) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Diagonal((R * 0.12, R * 0.05, R * 0.03, 1))
            sd_m.on(so)
    return dict(t=0.07)


def pickles():
    return discs(12, 0.29, 7, "#4c5d0e", "#9c9c34", "#75821e", "#cfc878", thick=0.055, ridges=26, seeds=9, min_d=0.36)


def cucumber():
    return discs(9, 0.36, 12, "#1f4a14", "#dcebb4", "#b7d684", "#eef3cf", thick=0.045, min_d=0.42, seeds=12)


def jalapeno():
    return discs(15, 0.2, 3, "#2c6b12", "#c9d98a", "#6fa032", "#f4efc6", thick=0.07, min_d=0.3, area=0.8, tilt=0.2, seeds=7, seed_r=0.4)


def basil():
    m = leaf_material("basil", "#174a12", "#2c6d22", "#43892f", "#5f9f45", 0.6, 0.35)
    rnd = random.Random(5)
    spots = [(-0.6, 0.2, 0.25), (-0.2, 0.42, -0.5), (0.3, 0.36, 0.5), (0.64, 0.12, -0.35), (0.42, -0.3, 0.2), (-0.08, -0.42, -0.15), (-0.5, -0.32, 0.6), (0.04, 0.02, 1.2)]
    for i, (x, y, rz) in enumerate(spots):
        L, W = rnd.uniform(0.38, 0.46), rnd.uniform(0.22, 0.28)
        curl = rnd.uniform(0.05, 0.13)

        def fn(u, v, L=L, W=W, curl=curl, i=i):
            t = u
            w = W * math.sin(math.pi * min(1, t * 0.98 + 0.01)) ** 0.8 * (1.12 - 0.45 * t)
            s = (v - 0.5) * 2
            lx, ly = (t - 0.5) * 2 * L, s * w
            quilt = 0.02 * abs(math.sin(t * 15 + abs(s) * 3)) * (1 - abs(s)) ** 0.4
            return (lx, ly, 0.11 * abs(s) ** 1.4 * w / 0.25 + quilt * w / W - curl * (2 * t - 1) ** 2 + 0.02 * fbm((lx, ly, i), 3, 4, i))

        ob = grid(fn, 90, 45, "basil")
        attribute(ob, "h", lambda c, W=W: min(1, abs(c.y) / W * 1.1 + 0.1 + 0.25 * fbm(c, 3, 5, 3)))
        solidify(ob, 0.008)
        ob.location, ob.rotation_euler = (x, y, 0.02 + 0.03 * (i % 3)), (rnd.uniform(-0.2, 0.2), rnd.uniform(-0.12, 0.12), rz)
        m.on(ob)
        stem = grid(lambda u, v, L=L, curl=curl: ((u - 0.5) * 2 * L, 0.009 * (1.3 - u) * math.cos(v * 2 * math.pi), 0.007 + 0.009 * math.sin(v * 2 * math.pi) + 0.004 - curl * (2 * u - 1) ** 2), 40, 9, "stem")
        stem.location, stem.rotation_euler = ob.location, ob.rotation_euler
        Mat("stem", "#8dc26c", rough=0.4, coat=0.2).on(stem)
    return dict(t=0.075)


def scallion():
    m = Mat("scallion", "#6fae3a", rough=0.28, sss=0.35, sss_r=(0.6, 1, 0.3), sss_scale=0.03, coat=0.35)
    m.color(m.ramp(m.attr("rim"), [(0.0, "#e4f2c0"), (0.5, "#a5d168"), (1.0, "#3f8a24")]))
    rnd = random.Random(8)
    for i, (x, y) in enumerate(scatter_disc(64, 0.9, 0.15, 2)):
        for q, (R, h) in enumerate([(rnd.uniform(0.055, 0.08), 0.05), (0.034, 0.045)]):
            prof = [(R * 0.74, 0), (R, 0), (R, -h), (R * 0.74, -h), (R * 0.74, 0)]
            verts, faces, rim, n = [], [], [], 36
            for r, z in prof[:4]:
                for k in range(n):
                    a = 2 * math.pi * k / n
                    verts.append((r * math.cos(a), r * math.sin(a) * 0.92, z))
                    rim.append(1.0 if r == R else 0.2)
            for j in range(4):
                for k in range(n):
                    faces.append((j * n + k, j * n + (k + 1) % n, ((j + 1) % 4) * n + (k + 1) % n, ((j + 1) % 4) * n + k))
            ob = new_mesh("s", verts, faces)
            a = ob.data.attributes.new("rim", "FLOAT", "POINT")
            a.data.foreach_set("value", rim)
            random.seed(i)
            ob.location = (x, y, 0.0)
            rr = random.Random(i)
            ob.rotation_euler = (rr.uniform(-0.5, 0.5), rr.uniform(-0.5, 0.5), rr.random() * 6)
            m.on(ob)
    return dict(t=0.055)


def paprika():
    m = Mat("paprika", "#b3200d", rough=0.36, sss=0.15, sss_r=(1, 0.2, 0.08), sss_scale=0.04, coat=0.3)
    base = m.ramp(m.noise(3, 5), [(0.3, "#6d0b03"), (0.55, "#a81c08"), (0.8, "#cf3a10")])
    m.color(m.mix(m.ramp(m.noise(4.2, 9, 0.75, 0.8), [(0.55, 0.0), (0.68, 0.92)]), base, "#1f0905"))
    m.bump(m.noise(12, 6, 0.65), 0.3, 0.03)
    rnd = random.Random(3)
    spots = [(-0.52, 0.34, 0.3), (0.25, 0.42, -0.25), (0.62, 0.02, 0.5), (-0.1, 0.0, 0.1), (-0.62, -0.18, -0.4), (0.28, -0.4, 0.15), (-0.3, -0.45, -0.1)]
    for i, (x, y, rz) in enumerate(spots):
        L, W, ph = rnd.uniform(0.42, 0.52), rnd.uniform(0.17, 0.22), rnd.random() * 6

        def fn(u, v, L=L, W=W, ph=ph, i=i):
            s = (v - 0.5) * 2
            w = W * (1 - abs(2 * u - 1) ** 5 * 0.55)
            lx = (u - 0.5) * 2 * L
            return (lx, s * w + 0.05 * math.sin(u * 5 + ph), 0.055 * (1 - s * s) + 0.022 * math.sin(u * 6 + ph) + 0.02 * fbm((lx, s, i), 3, 3, i))

        ob = grid(fn, 80, 24, "pap")
        solidify(ob, 0.035)
        subsurf(ob)
        ob.location, ob.rotation_euler = (x, y, 0.02 * (i % 3)), (rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1), rz)
        m.on(ob)
    return dict(t=0.08)


# ------------------------------------------------------------------ cooked and sauces
def strands(m, n, seed, r_tube, length, amp, rad=0.86, flat=0.55, zspan=0.07):
    rnd = random.Random(seed)
    for i in range(n):
        a0, q = rnd.random() * 2 * math.pi, rad * math.sqrt(rnd.random())
        x, y, h = q * math.cos(a0), q * math.sin(a0), rnd.random() * 2 * math.pi
        L, curv = length * rnd.uniform(0.6, 1.2), rnd.uniform(-1, 1) * amp
        z0, ph = -zspan * rnd.random(), rnd.random() * 6
        path = []
        px, py, d = x, y, h
        N = 34
        for k in range(N):
            d += curv / N * 6 + 0.13 * math.sin(k * 0.5 + ph)
            px += L / N * math.cos(d)
            py += L / N * math.sin(d)
            rr = math.hypot(px, py)
            if rr > 0.98:
                px, py = px * 0.98 / rr, py * 0.98 / rr
            path.append(Vector((px, py, z0 + 0.03 * math.sin(k * 0.35 + ph))))
        verts, faces, S = [], [], 10
        for k, p in enumerate(path):
            t = (path[min(N - 1, k + 1)] - path[max(0, k - 1)])
            t = t.normalized() if t.length > 1e-5 else Vector((1, 0, 0))
            side = Vector((-t.y, t.x, 0))
            taper = min(1, k / 3 + 0.35, (N - 1 - k) / 3 + 0.35)
            for s in range(S):
                b = 2 * math.pi * s / S
                verts.append(p + side * math.cos(b) * r_tube * taper + Vector((0, 0, 1)) * math.sin(b) * r_tube * flat * taper)
        for k in range(N - 1):
            for s in range(S):
                faces.append((k * S + s, k * S + (s + 1) % S, (k + 1) * S + (s + 1) % S, (k + 1) * S + s))
        faces += [tuple(reversed(range(S))), tuple((N - 1) * S + s for s in range(S))]
        m.on(subsurf(new_mesh("st", verts, faces)))


def caramel_onion():
    m = Mat("caramel", "#a8621c", rough=0.2, sss=0.4, sss_r=(1, 0.45, 0.1), sss_scale=0.06, coat=0.6)
    m.color(m.ramp(m.noise(3.2, 6, 0.6), [(0.28, "#4a1f06"), (0.48, "#8f4c10"), (0.72, "#cf9238")]))
    m.bump(m.noise(20, 4, stretch=(1, 1, 3)), 0.15, 0.01)
    strands(m, 105, 6, 0.058, 0.62, 0.55, rad=0.84, flat=0.4, zspan=0.11)
    return dict(t=0.1)


def sauce_sheet(R, thick, seed, drips, squish=1.0, lobes=0.09):
    """A poured sheet: rounded edge, an uneven outline, tongues running down."""

    def rim(a):
        r = R * (1 + lobes * fbm((math.cos(a) * 1.6, math.sin(a) * 1.6, 0), 3, 1.0, seed))
        run = 0.0
        for da, w, L in drips:
            d = math.atan2(math.sin(a - da), math.cos(a - da)) / w
            run = max(run, L / (1 + (d * 0.95) ** 4))
        return r, run

    seg, prof = 420, []
    N = 46
    for j in range(N + 1):
        t = j / N
        prof.append(t)
    verts, faces = [], []
    for t in prof:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            r, run = rim(a)
            if t < 0.72:
                q = t / 0.72 * (r - thick * 0.6)
                z = 0.014 * fbm((q * math.cos(a), q * math.sin(a), 0), 3, 2.4, seed + 3)
            else:
                b = (t - 0.72) / 0.28
                ang = b * math.pi * 0.5
                q = r - thick * 0.6 + thick * 0.6 * math.sin(min(ang * 1.6, math.pi / 2)) + 0.035 * run * b
                z = -(run + thick) * (b**1.5)
            verts.append((q * math.cos(a) * squish, q * math.sin(a), z))
    M = len(prof)
    for j in range(M - 1):
        for i in range(seg):
            i2 = (i + 1) % seg
            faces.append((j * seg + i, (j + 1) * seg + i, (j + 1) * seg + i2, j * seg + i2))
    ob = new_mesh("sauce", verts, faces)
    w = ob.modifiers.new("w", "WELD")  # the innermost ring is a single point
    w.merge_threshold = 0.0005
    solidify(ob, 0.03, -1)
    return subsurf(ob)


FRONT = -math.pi / 2
DRIPS = [(FRONT - 1.0, 0.1, 0.09), (FRONT - 0.42, 0.13, 0.19), (FRONT - 0.2, 0.08, 0.08), (FRONT + 0.38, 0.11, 0.13), (FRONT + 0.92, 0.09, 0.06)]


def sauce(c, dark, light, specks=None, seed=1, trans=0.0):
    ob = sauce_sheet(0.95, 0.045, seed, DRIPS)
    m = Mat("sauce", c, rough=0.28, sss=0.25, sss_r=(1, 0.6, 0.3), sss_scale=0.05, coat=0.55, trans=trans)
    base = m.ramp(m.noise(1.3, 2, 0.4), [(0.2, dark), (0.5, c), (0.85, light)])
    if specks:
        v = m.node("ShaderNodeTexVoronoi", Scale=21)
        m.link(m.coords(), v.inputs["Vector"])
        base = m.mix(m.ramp(v.outputs["Distance"], [(0.0, 0.9), (0.13, 0.0)]), base, specks)
    m.color(base)
    m.bump(m.noise(2.2, 2), 0.12, 0.06)
    m.on(ob)
    return dict(t=0.045)


def mushroom():
    cream = Mat("cream", "#efe2cc", rough=0.22, sss=0.4, sss_r=(1, 0.8, 0.55), sss_scale=0.06, coat=0.55)
    cream.color(cream.ramp(cream.noise(3, 5, 0.6), [(0.3, "#d9c3a0"), (0.6, "#f6ecda")]))
    cream.bump(cream.noise(6, 4), 0.2, 0.04)
    ob = sauce_sheet(0.93, 0.045, 4, [(d[0] + 0.12, d[1], d[2] * 0.8) for d in DRIPS])
    ob.location.z = -0.035
    cream.on(ob)
    m = Mat("shroom", "#d8b78e", rough=0.36, sss=0.35, sss_r=(1, 0.7, 0.45), sss_scale=0.05, coat=0.3)
    m.color(m.ramp(m.attr("rim"), [(0.0, "#ecd8b8"), (0.55, "#d9b88c"), (0.82, "#a87444"), (1.0, "#6f4322")]))
    m.bump(m.noise(16, 6, 0.65), 0.22, 0.015)
    rnd = random.Random(2)
    outline = []
    # Cross-section of a sliced mushroom: cap above, stem below.
    for k in range(40):
        t = k / 39
        a = math.pi * (1 - t)
        outline.append((0.2 * math.cos(a), 0.02 + 0.165 * math.sin(a) ** 0.85))
    outline += [(0.17, -0.03), (0.09, -0.03), (0.058, -0.07), (0.066, -0.17), (0.0, -0.185), (-0.066, -0.17), (-0.058, -0.07), (-0.09, -0.03), (-0.17, -0.03)]
    for i, (x, y) in enumerate(scatter_disc(19, 0.8, 0.29, 6)):
        n = len(outline)
        s = rnd.uniform(0.85, 1.2)
        rings = [(1.0, 0.022), (0.97, 0.03), (0.86, 0.034), (0.5, 0.033), (0.02, 0.032)]
        verts, faces, rimv = [], [], []
        for q, z in rings:
            for (ox, oy) in outline:
                verts.append((ox * q * s, oy * q * s, z + 0.05 * (ox * q) ** 2 * 4))
                rimv.append(q**3 if oy > -0.02 else 0.35)
        for j in range(len(rings) - 1):
            for k in range(n):
                faces.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k))
        faces.append(tuple((len(rings) - 1) * n + k for k in range(n)))
        o = new_mesh("mush", verts, faces)
        at = o.data.attributes.new("rim", "FLOAT", "POINT")
        at.data.foreach_set("value", rimv)
        solidify(o, 0.045, -1)
        o.location = (x, y, 0.015 + 0.03 * (i % 3))
        o.rotation_euler = (rnd.uniform(-0.18, 0.28), rnd.uniform(-0.2, 0.2), rnd.random() * 6)
        m.on(o)
    return dict(t=0.09)


BUILD = {
    "bunTop": bun_top,
    "bunBottom": bun_bottom,
    "ciabattaTop": ciabatta_top,
    "ciabattaBottom": ciabatta_bottom,
    "patty": patty,
    "chicken": chicken,
    "cheddar": lambda: cheese("#fb8a10", "#ee7406", "#ff9f26"),
    "smokedCheese": lambda: cheese("#e9bd72", "#c98d3c", "#f3d6a0"),
    "whiteCheese": white_cheese,
    "halloumi": halloumi,
    "lettuce": lettuce,
    "tomato": tomato,
    "onion": onion,
    "pickledOnion": pickled_onion,
    "caramelOnion": caramel_onion,
    "scallion": scallion,
    "pickles": pickles,
    "cucumber": cucumber,
    "jalapeno": jalapeno,
    "paprika": paprika,
    "bacon": bacon,
    "basil": basil,
    "arugula": arugula,
    "mushroom": mushroom,
    "sauceBurger": lambda: sauce("#e8ae70", "#dc9a58", "#efbf88", "#b5622a", 1),
    "sauceGarlic": lambda: sauce("#f1e6cc", "#e8dabb", "#f8f1e0", "#7f8f4c", 5),
    "sauceMango": lambda: sauce("#e87a08", "#d86806", "#f39420", "#9a1f08", 7),
    "sauceHoneyMustard": lambda: sauce("#efb82c", "#e2a31c", "#f8cf58", "#6b3a0c", 11),
    "sauce": lambda: sauce("#8f2a0a", "#7c2107", "#a93c14", "#4a1206", 9),
}


# ------------------------------------------------------------------ scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    cy = sc.cycles
    cy.device, cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold = "CPU", SAMPLES, True, 0.03
    cy.use_denoising = True
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 6, 3, 3, 4
    cy.caustics_reflective = cy.caustics_refractive = False
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = srgb("#ffe6c8")
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.26

    def area(loc, size, power, color, target=(0, 0, 0)):
        l = bpy.data.lights.new("a", "AREA")
        l.size, l.energy, l.color = size, power, srgb(color)[:3]
        o = bpy.data.objects.new("a", l)
        o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)

    # The photos: one big soft key from above and in front, warm bounce, soft rim.
    area((-1.4, -3.6, 4.6), 2.2, 300, "#fff1dc")
    area((3.6, -2.2, 2.0), 3.0, 80, "#ffd2a0")
    area((0.4, 3.0, 4.6), 2.6, 90, "#ffe9cf")

    cam = bpy.data.cameras.new("c")
    cam.type, cam.ortho_scale = "ORTHO", SPAN
    co = bpy.data.objects.new("c", cam)
    e = math.radians(ELEV)
    co.location = (0, -10 * math.cos(e), 10 * math.sin(e))
    co.rotation_euler = (math.pi / 2 - e, 0, 0)
    sc.collection.objects.link(co)
    sc.camera = co
    return sc


def finish(png, t):
    """Trims a render, puts a soft shadow under it and saves it; returns its measures."""
    im = Image.open(png).convert("RGBA")
    w, h = im.size
    unit = 240 / w
    alpha = im.getchannel("A")
    rgb = ImageEnhance.Contrast(ImageEnhance.Color(im.convert("RGB")).enhance(1.12)).enhance(1.06)
    im = Image.merge("RGBA", (*rgb.split(), alpha))

    # The shadow it casts on the layer below: its own outline, lower and blurred.
    down = Image.new("L", im.size)
    down.paste(alpha, (0, round(9 / unit)))
    down = down.filter(ImageFilter.GaussianBlur(5 / unit)).point(lambda a: int(a * 0.36))
    shadow = Image.merge("RGBA", (*(Image.new("L", im.size) for _ in range(3)), down))
    im = Image.alpha_composite(shadow, im)

    rows = np.nonzero(np.asarray(alpha).max(axis=1) > 12)[0]
    top, bottom = max(0, rows[0] - 2), min(h, rows[-1] + round(16 / unit))
    im.crop((0, top, w, bottom)).save(OUT / f"{png.stem}.webp", quality=82, alpha_quality=85, method=6)
    return {
        "t": round(t * 100 * math.cos(math.radians(ELEV)), 1),
        "top": round((h / 2 - top) * unit, 1),
        "bottom": round((bottom - h / 2) * unit, 1),
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    listing = OUT / "metrics.json"
    metrics = json.loads(listing.read_text()) if listing.exists() else {}
    with tempfile.TemporaryDirectory() as tmp:
        for kind in sys.argv[1:] or BUILD:
            sc = reset()
            t = BUILD[kind]()["t"]
            sc.render.resolution_x, sc.render.resolution_y = WIDTH, int(WIDTH * 0.62)
            png = Path(tmp) / f"{kind}.png"
            sc.render.filepath = str(png)
            bpy.ops.render.render(write_still=True)
            metrics[kind] = finish(png, t)
    lines = [f'  "{k}": {json.dumps(m)}' for k, m in sorted(metrics.items())]
    listing.write_text("{\n" + ",\n".join(lines) + "\n}\n")


if __name__ == "__main__":
    main()
