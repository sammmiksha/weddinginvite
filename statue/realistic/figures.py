"""Sculpted extras of the statue as signed distance fields (system Python: numpy + scipy + scikit-image).

The figures themselves are the posed MPFB bodies (humans.py); this file only adds the groom's safa
(turban) with its kalgi brooch and feather plume, and his embroidered mojari shoes, fitted to the
measured head and feet. Each part is meshed with sparse marching cubes in figure-local coordinates,
placed into the statue frame and saved to build/fig_<name>__<material>.npz (verts, faces).

Head-local frame (shapes.head_frame): X = figure's left, F = face forward, Z = up, origin at the centre of
the skull at eye level.
"""

import os
import sys
import time

import numpy as np
from skimage.measure import marching_cubes

import shapes as S

OUT = S.BUILD
TAU = S.TAU
T0 = time.time()
PARTS = ("safa__ivory", "kalgi__gold", "plume__feather", "shoe_l__gold", "shoe_r__gold")


def log(msg):
    print(f"[{time.time() - T0:6.1f}s] {msg}", flush=True)


# --------------------------------------------------------------------------------------------
# SDF primitives (p: (N, 3) float arrays)


def length(v):
    return np.sqrt(np.sum(v * v, axis=-1))


def sphere(p, c, r):
    return length(p - np.asarray(c)) - r


def ellipsoid(p, c, r):
    r = np.asarray(r, float)
    q = (p - np.asarray(c)) / r
    k0 = length(q)
    k1 = length(q / r)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def round_cone(p, a, b, r1, r2):
    """Cone with spherical caps from a (radius r1) to b (radius r2) (Quilez)."""
    a = np.asarray(a, float)
    ba = np.asarray(b, float) - a
    l2 = ba @ ba
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = pa @ ba
    z = y - l2
    x = pa * l2 - y[:, None] * ba
    x2 = np.sum(x * x, axis=-1)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d_main = (np.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
    d_b = np.sqrt(x2 + z2) * il2 - r2
    d_a = np.sqrt(x2 + y2) * il2 - r1
    return np.where(np.sign(z) * a2 * z2 > k, d_b, np.where(np.sign(y) * a2 * y2 < k, d_a, d_main))


def round_box(p, c, b, r):
    q = np.abs(p - np.asarray(c)) - (np.asarray(b) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def chain(p, pts, radii, k):
    d = None
    for i in range(len(pts) - 1):
        s = round_cone(p, pts[i], pts[i + 1], radii[i], radii[i + 1])
        d = s if d is None else smin(d, s, k)
    return d


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


# --------------------------------------------------------------------------------------------
# safa (turban), kalgi, plume — head-local coordinates


class Safa:
    """Turban sized on the groom's measured skull: layered wraps meeting in a chevron at the front, a broad
    flattish crown and a fan pleat; the brooch sits on the front left and the plume rises from it."""

    def __init__(self):
        self.sp = dict(S.safa_params())
        self.c, self.r = self.sp["centre"], self.sp["radii"].copy()
        self.sp["radii"] = self.r
        self.crown = self.sp["crown"]
        self.edge_front, self.edge_back = self.sp["edge_front"], self.sp["edge_back"]
        b = S.body("groom")
        self.frame = b.head
        # everything under the turban: scalp + 1 cm of hair (the short02 proxy is ~7 mm thick)
        sc = S.scalp_mask("groom")
        self.cover = b.head.local(b.V[sc] + b.N[sc] * 0.010)
        if b.hair is not None:
            self.cover = np.concatenate([self.cover, b.head.local(b.hair[0] + b.hair[1] * 0.003)])
        self.fit()
        # the brooch on the front left, on the surface
        d = unit([0.30, 1.0, 0.0])
        z = self.edge_front + 0.032
        t = np.linspace(0.0, 0.25, 400)
        pts = np.array([0, 0, z]) + t[:, None] * d
        out = np.argmax(self.base(pts) > 0)
        self.brooch = pts[out] + d * 0.002
        self.brooch_n = d

    def cut(self, q):
        """Lower edge: on the forehead at the front, above the ears, at the nape behind."""
        return S.safa_cut(self.sp, q)

    def base(self, q):
        T = ellipsoid(q, self.c, self.r)
        T = smax(T, self.cut(q) - q[:, 2], 0.006)
        return smax(T, q[:, 2] - self.crown, 0.03)

    def fit(self):
        """Check (and if needed grow) the turban so the scalp and hair are inside with a margin, edges excepted."""
        q = self.cover[self.cover[:, 2] > self.cut(self.cover) + 0.012]
        for _ in range(30):
            d = self.base(q)
            if d.max() < -0.004:
                break
            self.r *= 1.02
            self.crown += 0.003
        log(f"  safa radii {np.round(self.r, 3)}, crown {self.crown:.3f}, max cover sdf {self.base(q).max():.4f}")

    def turban(self, q):
        T = self.base(q)
        theta = np.arctan2(q[:, 0], q[:, 1])  # 0 at the front, + toward the left
        rel_z = q[:, 2] - self.cut(q)
        g = (rel_z - 0.034 * np.abs(theta) + 0.008 * theta) / 0.0135
        layer = g - np.floor(g)
        T = T - 0.0026 * np.sqrt(np.clip(layer * (1 - layer), 0, None)) * 2 + 0.0010 * layer
        # fan pleat rising over the left top
        fc = self.c + [0.30 * self.r[0], -0.15 * self.r[1], 0]
        fc[2] = self.crown - 0.008
        fan = ellipsoid(q, fc, (0.060, 0.080, 0.024))
        fpl = np.arctan2(q[:, 1] - fc[1], q[:, 0] - fc[0])
        fan = fan - 0.0025 * np.abs(np.sin(7 * fpl))
        return smin(T, fan, 0.014)

    def kalgi(self, q):
        b, n = self.brooch, self.brooch_n
        side = unit(np.cross([0, 0, 1.0], n))
        up = np.cross(n, side)
        loc = np.stack([(q - b) @ side, (q - b) @ n, (q - b) @ up], -1)
        j = ellipsoid(loc, (0, 0.002, 0), (0.014, 0.0055, 0.020))
        j = np.minimum(j, sphere(loc, (0, 0.007, 0.003), 0.0055))
        for k, dz in enumerate((-0.026, -0.036, -0.045)):
            j = np.minimum(j, sphere(loc, (0.002 * k, 0.003, dz), 0.0034 - 0.0004 * k))
        for a in np.linspace(0, TAU, 10, endpoint=False):
            j = np.minimum(j, sphere(loc, (0.0115 * np.cos(a), 0.006, 0.016 * np.sin(a)), 0.0019))
        stem = round_cone(loc, (0, 0.002, 0.015), (0, -0.002, 0.030), 0.0028, 0.0022)
        return np.minimum(j, stem)

    def plume(self, q):
        b, n = self.brooch, self.brooch_n
        side = unit(np.cross([0, 0, 1.0], n))
        up = np.cross(n, side)
        loc = np.stack([(q - b) @ side, (q - b) @ n, (q - b) @ up], -1)
        plume = None
        for k in range(5):  # soft feathers fanning up and back from the brooch
            spread = (k - 2) * 0.22
            base = np.array([0.0, -0.002, 0.026])
            d1 = unit([np.sin(spread) * 0.8, -0.25, 1.0])
            mid = base + d1 * 0.050
            tip = mid + unit(d1 + [0, -0.55, -0.1]) * 0.050
            spine = chain(loc, [base, mid, tip], [0.0020, 0.0016, 0.0008], 0.003)
            for a, c in ((base, mid), (mid, tip)):
                ax = unit(c - a)
                sd = unit(np.cross(ax, [0, 1.0, 0]))
                rel = loc - (a + c) / 2
                along = rel @ ax
                across = rel @ sd
                vane = round_box(np.stack([across, rel @ np.cross(ax, sd), along], -1), (0, 0, 0),
                                 (0.0090, 0.0018, 0.029), 0.0017)
                barbs = 0.0007 * (0.5 + 0.5 * np.cos((along - 2.2 * np.abs(across)) * 1100))
                spine = smin(spine, vane + barbs, 0.003)
            plume = spine if plume is None else smin(plume, spine, 0.002)
        return plume


# --------------------------------------------------------------------------------------------
# shoes


class Mojari:
    """Embroidered mojari with a slightly upturned pointed toe, sized so the MPFB foot is inside."""

    def __init__(self, side):
        b = S.body("groom")
        s = "L" if side > 0 else "R"
        A, T = b.J[f"ankle.{s}"], b.J[f"toe.{s}"]
        f = np.array([T[0] - A[0], T[1] - A[1], 0.0])
        f = unit(f)
        self.f = f
        self.s = np.array([-f[1], f[0], 0.0])
        foot = b.V[b.mask("foot", side=side) | (b.mask("leg", side=side) & (b.V[:, 2] < A[2] + 0.03))]
        along = (foot - A) @ f
        self.heel = A + f * (along.min() - 0.006)
        self.heel[2] = 0.0
        self.L = along.max() - along.min() + 0.030  # gently pointed toe beyond the toes
        self.ankle_z = A[2]
        self.foot = foot
        q = self.local(foot)
        self.st = np.array([0.05, 0.25, 0.45, 0.62, 0.76])
        self.w = np.array([np.abs(q[np.abs(q[:, 0] / self.L - t) < 0.09, 1]).max(initial=0.02) + 0.005 for t in self.st])
        self.h = np.array([q[np.abs(q[:, 0] / self.L - t) < 0.09, 2].max(initial=0.02) + 0.005 for t in self.st])
        self.h = np.minimum(self.h, A[2] + 0.004)
        self.fit()

    def local(self, p):
        return np.stack([(p - self.heel) @ self.f, (p - self.heel) @ self.s, p[:, 2]], -1)

    def shell(self, q):
        L = self.L
        d = None
        for tc, w, h in zip(self.st, self.w, self.h):
            e = ellipsoid(q, (tc * L, 0, 0.0), (0.085, w, h))
            d = e if d is None else smin(d, e, 0.03)
        tipc = round_cone(q, (0.72 * L, 0, 0.012), (1.0 * L, 0, 0.020), 0.020, 0.006)
        d = smin(d, tipc, 0.025)
        return smax(d, -q[:, 2] - 0.005, 0.002)  # flat sole just below the floor

    def opening(self, q):
        return ellipsoid(q, (0.13 * self.L, 0, self.ankle_z + 0.035), (0.075, self.w[0] * 0.95, 0.045))

    def fit(self):
        q = self.local(self.foot)
        q = q[(self.opening(q) > 0.004) & (q[:, 2] < self.ankle_z - 0.02)]  # the churidar covers the ankle
        for _ in range(30):
            d = self.shell(q)
            if d.max() < -0.0015:
                break
            self.w *= 1.02
            self.h *= 1.02
        log(f"  mojari L {self.L:.3f} w {np.round(self.w, 3)} h {np.round(self.h, 3)} max foot sdf {self.shell(q).max():.4f}")

    def sdf(self, p):
        q = self.local(p)
        L = self.L
        t = q[:, 0] / L
        d = smax(self.shell(q), -self.opening(q), 0.006)
        # embroidery on the vamp: rings and a vine
        vamp = S.smoothstep(0.35, 0.45, t) * (1 - S.smoothstep(0.85, 0.95, t)) * S.smoothstep(0.012, 0.02, q[:, 2])
        pat = 0.5 + 0.5 * np.cos(TAU * (q[:, 0] / 0.010) + 6 * np.sin(q[:, 1] / 0.012))
        d = d - 0.0005 * vamp * pat ** 3
        sole = smax(self.shell(q) - 0.002, q[:, 2] - 0.004, 0.002)  # welt: the shell's bottom, a little proud
        return smin(d, sole, 0.003)


# --------------------------------------------------------------------------------------------
# meshing


def mesh_sdf(f, lo, hi, h, block=16):
    """Marching cubes block by block, only where the coarse field says the surface passes."""
    lo = np.asarray(lo, float)
    hi = np.asarray(hi, float)
    nb = np.ceil((hi - lo) / (h * block)).astype(int)
    bc = [lo[i] + (np.arange(nb[i]) + 0.5) * h * block for i in range(3)]
    BC = np.stack(np.meshgrid(*bc, indexing="ij"), -1).reshape(-1, 3)
    dc = np.concatenate([f(BC[i:i + 300000]) for i in range(0, len(BC), 300000)])
    half = h * block * np.sqrt(3) / 2
    idx = np.argwhere((np.abs(dc) < 1.5 * half + 2 * h).reshape(nb))
    log(f"  {tuple(nb * block)} voxels, {len(idx)}/{dc.size} active blocks")
    off = np.stack(np.meshgrid(*(np.arange(block + 1),) * 3, indexing="ij"), -1).reshape(-1, 3)
    per = max(1, 1200000 // len(off))
    verts, faces, nverts = [], [], 0
    for i in range(0, len(idx), per):
        chunk = idx[i:i + per]
        pts = lo + ((chunk[:, None, :] * block + off[None]) * h).reshape(-1, 3)
        vals = f(pts).reshape(len(chunk), block + 1, block + 1, block + 1).astype(np.float32)
        for b, vol in zip(chunk, vals):
            if vol.min() > 0 or vol.max() < 0:
                continue
            v, fc, _, _ = marching_cubes(vol, level=0.0, spacing=(h, h, h))
            verts.append(v + lo + b * block * h)
            faces.append(fc + nverts)
            nverts += len(v)
    V = np.concatenate(verts)
    F = np.concatenate(faces)
    key = np.round(V / (h * 0.05)).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    V = V[first]
    F = inv.reshape(-1)[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return V, F


def save_mesh(name, who, verts, faces):
    os.makedirs(OUT, exist_ok=True)
    verts = S.place(verts, who)
    np.savez_compressed(os.path.join(OUT, f"fig_{name}.npz"), verts=verts.astype(np.float32),
                        faces=faces.astype(np.int32))
    log(f"  fig_{name}: {len(verts)} verts, {len(faces)} tris")


def head_mesh(fn, frame, lo, hi, h):
    """Mesh an SDF given in head-local coordinates; returns figure-local verts."""
    V, F = mesh_sdf(fn, lo, hi, h)
    return frame.world(V), F


def main(only=None):
    def want(name):
        return only is None or any(o in name for o in only)

    if only is None:  # stale parts from the old stylised figures (SDF heads, hands, old names)
        for f in os.listdir(OUT):
            if f.startswith("fig_") and f.endswith(".npz") and f[4:-4] not in PARTS:
                os.remove(os.path.join(OUT, f))
                log(f"removed stale {f}")

    if any(want(n) for n in PARTS[:3]):
        log("safa")
        sf = Safa()
        lo = np.array([-sf.r[0] - 0.03, sf.c[1] - sf.r[1] - 0.03, min(sf.edge_back, sf.edge_front) - 0.02])
        hi = np.array([sf.r[0] + 0.03, sf.c[1] + sf.r[1] + 0.03, sf.crown + 0.03])
        if want("safa__ivory"):
            save_mesh("safa__ivory", "groom", *head_mesh(sf.turban, sf.frame, lo, hi, 0.0006))
        b = sf.brooch
        if want("kalgi__gold"):
            save_mesh("kalgi__gold", "groom", *head_mesh(sf.kalgi, sf.frame, b - 0.035, b + 0.04, 0.0003 * 2))
        if want("plume__feather"):
            save_mesh("plume__feather", "groom", *head_mesh(sf.plume, sf.frame, b - [0.06, 0.12, 0.0], b + [0.06, 0.04, 0.13],
                                                             0.00035))

    for side, tag in ((-1, "r"), (1, "l")):
        name = f"shoe_{tag}__gold"
        if not want(name):
            continue
        log(name)
        mj = Mojari(side)
        ends = np.array([mj.heel, mj.heel + mj.f * mj.L])
        lo = ends.min(0) - 0.07
        hi = ends.max(0) + 0.07
        lo[2], hi[2] = -0.006, mj.ankle_z + 0.05
        save_mesh(name, "groom", *mesh_sdf(mj.sdf, lo, hi, 0.0006))


if __name__ == "__main__":
    main(sys.argv[1:] or None)
