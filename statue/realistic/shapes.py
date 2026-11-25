"""Garment geometry for the bride & groom statue, fitted to the posed MPFB bodies (numpy; scipy for fitting).

Shared by textures.py / figures.py / jewels.py (system Python) and build_statue.py (Blender).

Inputs (written by humans.py): build/body_<who>.npz (posed skin mesh) and build/body_<who>.json (joints,
bone frames, statue placement). Each figure lives in its own local frame: x = y = 0 on the body axis,
facing -Y, its right hand side at -X, Z up, metres, feet on z = 0. place(points, who) moves local points
into the statue frame.

Every garment piece is a grid of points P[v, u] with u, v in [0, 1]. A piece's texture, if any, is
addressed by the same (u, v): image x = u, image y = v (v = 0 at the bottom row).

Fitting the cloth to the bodies needs scipy (cKDTree for the collision push, run in system Python).
model() caches the result to build/garments.npz; Blender's Python (no scipy) only reads that cache,
so run `python shapes.py` before building the statue.
"""

import functools
import hashlib
import json
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
CACHE = os.path.join(BUILD, "garments.npz")
TAU = 2 * np.pi
WHO = ("bride", "groom")

# statue placement (x, y, yaw degrees; positive yaw turns the figure's front toward +X), from humans.py
PLACEMENT = {k: tuple(float(x) for x in v)
             for k, v in json.load(open(os.path.join(BUILD, "body_bride.json")))["placement"].items()}


# --------------------------------------------------------------------------------------------
# helpers


def smoothstep(e0, e1, x):
    t = np.clip((np.asarray(x, float) - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def periodic_noise(seed, terms=6):
    """Smooth periodic function of u in [0, 1), roughly in [-1, 1]."""
    rng = np.random.default_rng(seed)
    k = np.arange(1, terms + 1)
    amp = rng.normal(size=terms) / k
    amp /= np.abs(amp).sum()
    ph = rng.uniform(0, TAU, size=terms)

    def f(u):
        u = np.asarray(u, float)[..., None]
        return (amp * np.sin(TAU * k * u + ph)).sum(-1)

    return f


def around(u):
    """Angle for u in [0, 1]: seam at the back (+Y), counter-clockwise seen from above (u = 0.5 at the front)."""
    return np.pi / 2 + TAU * np.asarray(u, float)


def grid(nu, nv):
    u = np.linspace(0, 1, nu + 1)
    v = np.linspace(0, 1, nv + 1)
    return np.meshgrid(u, v)  # U[v, u], V[v, u]


def stack(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), -1)


def unit_vec(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def axis_basis(direction):
    """Unit axis d and two perpendicular unit vectors; e1 stays horizontal when possible."""
    d = unit_vec(direction)
    ref = np.array([0, 0, 1.0]) if abs(d[2]) < 0.9 else np.array([0, 1.0, 0])
    e1 = unit_vec(np.cross(d, ref))
    return d, e1, np.cross(e1, d)


def catmull_rom(points, n):
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    seg = len(p) - 3
    s = np.linspace(0, seg, n)
    i = np.clip(s.astype(int), 0, seg - 1)
    t = (s - i)[:, None]
    p0, p1, p2, p3 = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (
        2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t**3
    )


def resample_path(points, n, dense=600):
    """Catmull-Rom through points, resampled to n points evenly spaced by arc length."""
    c = catmull_rom(points, dense)
    seg = np.linalg.norm(np.diff(c, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, c[:, j]) for j in range(3)], -1), s[-1]


def transport_frames(C):
    """Tangents and a parallel-transported normal along a polyline."""
    T = unit_vec(np.gradient(C, axis=0))
    _, e1, _ = axis_basis(T[0])
    E1 = np.empty_like(C)
    E1[0] = e1
    for i in range(1, len(C)):
        v = E1[i - 1] - (E1[i - 1] @ T[i]) * T[i]
        E1[i] = v / np.linalg.norm(v)
    return T, E1, np.cross(T, E1)


def gauss1d(a, sigma, axis=0, wrap=False):
    """Gaussian blur of an array along one axis (sigma in samples)."""
    if sigma <= 0:
        return np.asarray(a, float)
    a = np.moveaxis(np.asarray(a, float), axis, 0)
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    pad = np.concatenate([a[-r:], a, a[:r]]) if wrap else np.concatenate([a[:1].repeat(r, 0), a, a[-1:].repeat(r, 0)])
    out = sum(w * pad[i:i + len(a)] for i, w in enumerate(k))
    return np.moveaxis(out, 0, axis)


def erode(A, axis, K, reach, wrap=False):
    """Min-plus convolution with a parabola: out[i] = min_k A[i + k] + K k^2 (soft, cloth-like dents)."""
    A = np.moveaxis(np.asarray(A, float), axis, 0)
    out = A.copy()
    n = len(A)
    for k in range(1, reach + 1):
        for s in (k, -k):
            if wrap:
                sh = np.roll(A, s, 0)
            else:
                sh = np.full_like(A, np.inf)
                if s > 0:
                    sh[s:] = A[:n - s]
                else:
                    sh[:n + s] = A[-s:]
            out = np.minimum(out, sh + K * k * k)
    return np.moveaxis(out, 0, axis)


class Frame:
    """Orthonormal local frame: columns = local axes in parent coordinates, uniform scale."""

    def __init__(self, origin, axes, scale=1.0):
        self.o = np.asarray(origin, float)
        self.M = np.stack([np.asarray(a, float) for a in axes], -1)
        self.s = scale

    def local(self, p):
        return (np.asarray(p) - self.o) @ self.M / self.s

    def world(self, q):
        return self.o + self.s * (np.asarray(q, float) @ self.M.T)

    def dir_world(self, v):
        return np.asarray(v, float) @ self.M.T


def yaw_matrix(deg):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    # rotating the front (-Y) toward +X for positive angles
    return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1.0]]).T


def place(points, who):
    x, y, yaw = PLACEMENT[who]
    R = yaw_matrix(yaw)
    return np.asarray(points) @ R.T + np.array([x, y, 0.0])


def unplace(points, who):
    x, y, yaw = PLACEMENT[who]
    R = yaw_matrix(yaw)
    return (np.asarray(points) - np.array([x, y, 0.0])) @ R


def place_dir(v, who):
    return np.asarray(v) @ yaw_matrix(PLACEMENT[who][2]).T


def to_local(points, src, dst):
    """Points from src's local frame into dst's local frame."""
    return unplace(place(points, src), dst)


def dir_to_local(v, src, dst):
    return np.asarray(v) @ (yaw_matrix(PLACEMENT[dst][2]).T @ yaw_matrix(PLACEMENT[src][2])).T


def partner(who):
    return "groom" if who == "bride" else "bride"


# --------------------------------------------------------------------------------------------
# bodies


def seg_dist(P, a, b):
    a = np.asarray(a, float)
    ab = np.asarray(b, float) - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


PART_NAMES = ("hand", "arm", "foot", "leg", "head", "neck", "torso")


def classify(V, J, head, labels=None):
    """Body part of every vertex: the npz labels when humans.py wrote real ones, else the nearest bone segment.
    Returns part names and side (+1 figure's left, -1 right, 0 centre)."""
    segs = [("torso", J["hips"] + [0, 0, -0.08], J["waist"], 0.15), ("torso", J["waist"], J["chest"], 0.15),
            ("torso", J["chest"], J["neck"], 0.12), ("neck", J["neck"], J["head"], 0.05)]
    for s in "LR":
        segs += [("arm", J[f"shoulder.{s}"], J[f"elbow.{s}"], 0.05), ("arm", J[f"elbow.{s}"], J[f"wrist.{s}"], 0.042),
                 ("hand", J[f"wrist.{s}"], J[f"hand_end.{s}"], 0.045), ("leg", J[f"hip.{s}"], J[f"knee.{s}"], 0.07),
                 ("leg", J[f"knee.{s}"], J[f"ankle.{s}"], 0.05), ("foot", J[f"ankle.{s}"], J[f"toe.{s}"], 0.04)]
    D = np.stack([seg_dist(V, a, b) - r for _, a, b, r in segs], 1)
    names = np.array([s[0] for s in segs])
    side = np.array([0] * 4 + [1 if s == "L" else -1 for s in "LR" for _ in range(6)])
    k = np.argmin(D, 1)
    limb = np.isin(names, ["arm", "hand"])
    Dl = np.where(limb[None], D, np.inf)
    kl = np.argmin(Dl, 1)
    k = np.where(Dl[np.arange(len(V)), kl] < 0.0, kl, k)  # arms and hands win where they touch the body
    part = names[k].astype(object)
    if labels is not None and len(np.unique(labels)) > 2:
        part = np.array(PART_NAMES, dtype=object)[labels]
    # side from the nearest segment of the same kind
    same = names[None, :] == part[:, None].astype(str)
    sd = side[np.argmin(np.where(same, D, np.inf), 1)]
    sd[~same.any(1)] = 0
    up, fwd, o = head["y"], head["z"], head["o"]
    rel = V - o
    hz, hf = rel @ up, rel @ fwd
    is_head = ((hz > -0.045) | ((hz > -0.09) & (hf > 0.03))) & (np.linalg.norm(rel, axis=1) < 0.24) \
        & ~np.isin(part, ["arm", "hand"])
    part[is_head] = "head"
    sd[is_head] = 0
    low = (part == "leg") & (V[:, 2] < min(J["ankle.L"][2], J["ankle.R"][2]) - 0.01)
    part[low] = "foot"
    legs = np.isin(part, ["leg", "foot"])
    sd[legs] = np.sign(V[legs, 0])
    return part.astype(str), sd


class Body:
    def __init__(self, who):
        d = np.load(os.path.join(BUILD, f"body_{who}.npz"))
        meta = json.load(open(os.path.join(BUILD, f"body_{who}.json")))
        self.who = who
        self.V = d["verts"].astype(float)
        self.F = d["faces"].astype(np.int64)
        self.N = unit_vec(d["normals"].astype(float))
        self.J = {k: np.asarray(v, float) for k, v in meta["joints"].items()}
        self.frames = {k: {a: np.asarray(v, float) for a, v in f.items()} for k, f in meta["frames"].items()}
        self.height = float(meta["height"])
        self.part, self.side = classify(self.V, self.J, self.frames["head"], d["part"] if "part" in d else None)
        # hair proxy (optional): vertices + outward normals
        self.hair = (d["hair_verts"].astype(float), unit_vec(d["hair_normals"].astype(float))) \
            if "hair_verts" in d and "hair_normals" in d and len(d["hair_verts"]) else None
        self._head()

    def mask(self, *parts, side=None):
        m = np.isin(self.part, parts)
        return m if side is None else m & (self.side == side)

    def _head(self):
        """Head frame: X = figure's left, F = face forward, Z = up (from the posed head bone), origin at the
        centre of the skull at eye level. Landmarks (head-local) found on the mesh."""
        f = self.frames["head"]
        M = np.stack([f["x"], f["z"], f["y"]], 1)
        q = (self.V - f["o"]) @ M
        hm = self.part == "head"
        mid = hm & (np.abs(q[:, 0]) < 0.006)
        cand = np.nonzero(mid & (q[:, 2] > -0.04) & (q[:, 2] < 0.06))[0]
        nose = cand[np.argmax(q[cand, 1])]
        cand = np.nonzero(mid & (q[:, 2] > q[nose, 2] + 0.012) & (q[:, 2] < q[nose, 2] + 0.07)
                          & (q[:, 1] > q[nose, 1] - 0.05))[0]
        nasion = cand[np.argmin(q[cand, 1])]
        z_eye = q[nasion, 2] - 0.004
        band = hm & (np.abs(q[:, 2] - z_eye) < 0.02) & (np.abs(q[:, 0]) < 0.05)
        f_c = 0.5 * (q[band, 1].min() + q[band, 1].max())
        c = np.array([0.0, f_c, z_eye])
        self.head = Frame(f["o"] + M @ c, [M[:, 0], M[:, 1], M[:, 2]])
        ql = q - c
        self.head_q = ql  # every vertex in head-local coordinates
        lm = {"nose": ql[nose], "nasion": ql[nasion], "crown": ql[hm][np.argmax(ql[hm, 2])]}
        chin_c = np.nonzero(mid & (ql[:, 1] > ql[nose, 1] - 0.05))[0]
        lm["chin"] = ql[chin_c[np.argmin(ql[chin_c, 2])]]
        fh = np.nonzero(mid & (np.abs(ql[:, 2] - 0.055) < 0.012))[0]
        lm["forehead"] = ql[fh[np.argmax(ql[fh, 1])]]
        for sx, tag in ((1, "L"), (-1, "R")):
            ear = hm & (sx * ql[:, 0] > 0.045) & (ql[:, 2] > -0.05) & (ql[:, 2] < 0.04) & (ql[:, 1] < 0.0) \
                & (ql[:, 1] > -0.05)
            idx = np.nonzero(ear)[0]
            outer = idx[np.argmax(sx * ql[idx, 0])]
            lm[f"ear.{tag}"] = ql[outer]
            near = idx[sx * ql[idx, 0] > sx * ql[outer, 0] - 0.016]
            lm[f"earlobe.{tag}"] = ql[near[np.argmin(ql[near, 2])]]
            lm[f"eye.{tag}"] = np.array([sx * 0.032, ql[nasion, 1] - 0.022, ql[nasion, 2] - 0.004])
        self.landmarks = lm
        self.head_mask = hm


@functools.cache
def body(who):
    return Body(who)


def head_frame(who):
    return body(who).head


def body_cloud(who, frame_who):
    """Vertices and normals of who's body in frame_who's local frame."""
    b = body(who)
    if who == frame_who:
        return b.V, b.N
    return to_local(b.V, who, frame_who), dir_to_local(b.N, who, frame_who)


# --------------------------------------------------------------------------------------------
# measuring slices


def hull2d(P):
    """Convex hull (counter-clockwise) of 2D points, Andrew's monotone chain."""
    P = np.unique(np.round(np.asarray(P, float), 7), axis=0)
    if len(P) < 3:
        return P

    def half(pts):
        h = []
        for p in pts:
            while len(h) >= 2 and ((h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0])) <= 0:
                h.pop()
            h.append(p)
        return h

    lower = half(P)
    upper = half(P[::-1])
    return np.array(lower[:-1] + upper[:-1])


def poly_radial(poly, c, theta):
    """Distance from c to a convex polygon's boundary in directions theta."""
    d = np.stack([np.cos(theta), np.sin(theta)], -1)[:, None]
    p = poly[None]
    e = np.roll(poly, -1, 0)[None] - p
    w = p - np.asarray(c)
    den = d[..., 0] * e[..., 1] - d[..., 1] * e[..., 0]
    den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    t = (w[..., 0] * e[..., 1] - w[..., 1] * e[..., 0]) / den
    s = (w[..., 0] * d[..., 1] - w[..., 1] * d[..., 0]) / den
    ok = (s >= -1e-9) & (s <= 1 + 1e-9) & (t > 0)
    return np.where(ok, t, 0).max(1)


class Table:
    """Radial profile r(u, z) of horizontal slices around a centre line (cx(z), cy(z)); u as in around()."""

    def __init__(self, zs, cx, cy, R):
        self.z, self.cx, self.cy, self.R = np.asarray(zs, float), np.asarray(cx, float), np.asarray(cy, float), R
        self.nu = R.shape[1] - 1

    def centre(self, z):
        return np.interp(z, self.z, self.cx), np.interp(z, self.z, self.cy)

    def r(self, u, z):
        u, z = np.broadcast_arrays(np.asarray(u, float), np.asarray(z, float))
        fi = np.clip(np.interp(z, self.z, np.arange(len(self.z))), 0, len(self.z) - 1)
        i0 = np.minimum(fi.astype(int), len(self.z) - 2)
        tz = fi - i0
        fu = (u % 1.0) * self.nu
        j0 = np.minimum(fu.astype(int), self.nu - 1)
        tu = fu - j0
        R = self.R
        a = R[i0, j0] * (1 - tu) + R[i0, j0 + 1] * tu
        b = R[i0 + 1, j0] * (1 - tu) + R[i0 + 1, j0 + 1] * tu
        return a * (1 - tz) + b * tz

    def point(self, u, z, extra=0.0):
        cx, cy = self.centre(z)
        r = self.r(u, z) + extra
        t = around(u)
        return stack(cx + r * np.cos(t), cy + r * np.sin(t), z)

    def perimeter(self, z):
        u = np.linspace(0, 1, 257)
        p = self.point(u[:, None], np.atleast_1d(z)[None])
        return np.linalg.norm(np.diff(p, axis=0), axis=-1).sum(0)


def slice_table(P2, Pz, zs, band, nu=144, centre=None, smooth=1.0, cy_smooth=2.0):
    """Hull radial table of points (P2: xy, Pz: z) sliced at zs (+-band). centre: fixed (cx, cy), per-slice
    (n, 2) array, or None (each slice centred on its bounding box; centres smoothed along z)."""
    th = around(np.linspace(0, 1, nu + 1))
    hulls, cx, cy = [], [], []
    for z in zs:
        s = np.abs(Pz - z) < band
        pts = P2[s]
        if len(pts) < 3:
            hulls.append(None)
            cx.append(np.nan)
            cy.append(np.nan)
            continue
        h = hull2d(pts)
        hulls.append(h)
        cx.append(0.5 * (pts[:, 0].min() + pts[:, 0].max()))
        cy.append(0.5 * (pts[:, 1].min() + pts[:, 1].max()))
    cx, cy = np.array(cx), np.array(cy)
    good = np.isfinite(cx)
    idx = np.arange(len(zs))
    cx = np.interp(idx, idx[good], cx[good])
    cy = np.interp(idx, idx[good], cy[good])
    if centre is None:
        cx, cy = gauss1d(cx, cy_smooth), gauss1d(cy, cy_smooth)
    else:
        cx, cy = np.broadcast_to(np.asarray(centre, float), (len(zs), 2)).T.copy()
    R = np.zeros((len(zs), nu + 1))
    for i, h in enumerate(hulls):
        if h is not None and len(h) >= 3:
            R[i] = poly_radial(h, (cx[i], cy[i]), th)
    for i in np.nonzero(~good)[0]:  # empty slices copy their nearest neighbour
        R[i] = R[idx[good][np.argmin(np.abs(idx[good] - i))]]
    if smooth > 0:
        R = np.maximum(gauss1d(R, smooth, axis=0), R - 0.002)
        R = wrap_blur_u(R, 1.0)
    return Table(zs, cx, cy, R)


def wrap_blur_u(R, sigma):
    """Blur a periodic table along u (last column duplicates the first)."""
    Rc = gauss1d(R[:, :-1], sigma, axis=1, wrap=True)
    return np.concatenate([Rc, Rc[:, :1]], 1)


@functools.cache
def torso_table(who):
    """Torso + neck (+ the shoulder tops inside the shoulder joints) from the hips to above the neck joint."""
    b = body(who)
    J = b.J
    jx = abs(J["shoulder.L"][0])
    armpit = J["shoulder.L"][2] - 0.075
    m = b.mask("torso", "neck") | (b.mask("arm") & (b.V[:, 2] > armpit) & (np.abs(b.V[:, 0]) < jx))
    m |= b.mask("leg") & (b.V[:, 2] > J["hip.L"][2])
    zs = np.arange(J["hips"][2] - 0.05, J["neck"][2] + 0.065, 0.01)
    return slice_table(b.V[m, :2], b.V[m, 2], zs, 0.012)


@functools.cache
def natural_waist(who):
    """Height of the narrowest torso slice between the hips and the chest."""
    t = torso_table(who)
    J = body(who).J
    zs = np.linspace(J["hips"][2] + 0.04, J["chest"][2] - 0.06, 60)
    return float(zs[np.argmin(t.perimeter(zs))])


# --------------------------------------------------------------------------------------------
# collision push


class Obstacle:
    """Point cloud with outward normals; points closer than the clearance along the nearest point's
    normal are inside / too close."""

    def __init__(self, pts, nrm, name=""):
        from scipy.spatial import cKDTree

        self.p = np.asarray(pts, float).reshape(-1, 3)
        self.n = unit_vec(np.asarray(nrm, float).reshape(-1, 3))
        self.tree = cKDTree(self.p)
        self.name = name

    def depth(self, Q, clear, reach=0.08, deep=0.03, step=0.02):
        """Push vectors (zero where clear). Points that seem more than `deep` inside are left alone
        (nearest-vertex signs are unreliable there); each call moves at most `step`."""
        d, i = self.tree.query(Q, k=1, distance_upper_bound=reach)
        ok = np.isfinite(d)
        out = np.zeros_like(Q)
        if not ok.any():
            return out
        ii = i[ok]
        s = np.sum((Q[ok] - self.p[ii]) * self.n[ii], axis=1)
        need = np.clip(clear - s, 0, step) * (s > -deep)
        out[ok] = self.n[ii] * need[:, None]
        return out


def resting_mask(who):
    """Hands and forearms: they lie on the clothes, so torso garments dent under them."""
    b = body(who)
    m = b.mask("hand")
    for s in "LR":
        E, W = b.J[f"elbow.{s}"], b.J[f"wrist.{s}"]
        t = ((b.V - E) @ (W - E)) / ((W - E) @ (W - E))
        m |= b.mask("arm") & (seg_dist(b.V, E, W) < 0.065) & (t > 0.2)
    return m


def body_obstacle(who, frame_who, exclude=None):
    V, N = body_cloud(who, frame_who)
    if exclude is not None:
        V, N = V[~exclude], N[~exclude]
    return Obstacle(V, N, name=f"body_{who}")


def grid_obstacle(P, N, thick=0.0, two_sided=False, name=""):
    P = np.asarray(P, float).reshape(-1, 3)
    N = unit_vec(np.asarray(N, float).reshape(-1, 3))
    if two_sided:
        return Obstacle(np.concatenate([P + N * thick / 2, P - N * thick / 2]), np.concatenate([N, -N]), name)
    return Obstacle(P + N * thick, N, name)


def _blur_grid(D, wrap_u, n=2):
    for _ in range(n):
        if wrap_u:
            Dc = D[:, :-1]
            Du = (np.roll(Dc, 1, 1) + 2 * Dc + np.roll(Dc, -1, 1)) / 4
            Du = np.concatenate([Du, Du[:, :1]], 1)
        else:
            Du = D.copy()
            Du[:, 1:-1] = (D[:, :-2] + 2 * D[:, 1:-1] + D[:, 2:]) / 4
        Dv = Du.copy()
        Dv[1:-1] = (Du[:-2] + 2 * Du[1:-1] + Du[2:]) / 4
        D = Dv
    return D


def push(P, obstacles, clear, iters=6, wrap_u=False, fixed_rows=0, spread=2, relax=3):
    """Push grid points out of obstacles along the nearest surface normal, keeping `clear` metres away.
    Displacements are spread to the neighbours (no kinks), then smoothed as a whole (`relax` blur passes)
    and made exact again by two plain passes."""
    P = np.asarray(P, float)
    shp = P.shape
    G = P.reshape(shp[0], -1, 3) if P.ndim == 3 else P.reshape(1, -1, 3)
    G0 = G.copy()
    G = G.copy()

    def step(G, smooth):
        D = sum(ob.depth(G.reshape(-1, 3), clear) for ob in obstacles).reshape(G.shape)
        if fixed_rows:
            D[:fixed_rows] = 0
        if smooth and np.any(D):
            Ds = _blur_grid(D, wrap_u, spread)
            D = np.where(np.linalg.norm(D, axis=-1, keepdims=True) >= np.linalg.norm(Ds, axis=-1, keepdims=True), D, Ds)
            if fixed_rows:
                D[:fixed_rows] = 0
        return D

    for it in range(iters):
        D = step(G, spread and it < iters - 1)
        if not np.any(D):
            break
        G = G + D
    if relax and G.shape[0] > 2 and np.any(G != G0):
        G = G0 + _blur_grid(G - G0, wrap_u, relax)
        for _ in range(3):
            G = G + step(G, False)
    return G.reshape(shp)


def cap_tube(P, pts, clear, max_pull, rho=0.03):
    """Pull a tube-like garment (rings along v, around a roughly vertical axis) in under whatever lies on it
    (hands, forearms): per ring the radius is capped at the obstacle's distance from the ring centre minus
    `clear`, with soft parabolic dents (bending radius `rho`), pulling in at most `max_pull` (about the ease, so
    the cloth stays outside the skin where a hand presses into the body)."""
    G = np.asarray(P, float).copy()
    nv, nu = G.shape[:2]
    ctr = G[:, :-1, :2].mean(1)
    z = G[:, :, 2].mean(1)
    cap = np.full((nv, nu - 1), np.inf)
    for i in range(nv):
        band = pts[np.abs(pts[:, 2] - z[i]) < 0.012]
        if not len(band):
            continue
        rel = band[:, :2] - ctr[i]
        a = (np.arctan2(rel[:, 1], rel[:, 0]) - np.pi / 2) % TAU  # same angle as around()
        np.minimum.at(cap[i], (a / TAU * (nu - 1)).astype(int) % (nu - 1), np.hypot(rel[:, 0], rel[:, 1]) - clear)
    if not np.isfinite(cap).any():
        return G
    r_mean = np.linalg.norm(G[:, :-1, :2] - ctr[:, None], axis=-1).mean()
    dz = np.abs(np.diff(z)).mean() + 1e-6
    cap = erode(cap, 1, K=(r_mean * TAU / (nu - 1)) ** 2 / (2 * rho), reach=(nu - 1) // 8, wrap=True)
    cap = erode(cap, 0, K=dz * dz / (2 * rho), reach=int(0.06 / dz) + 1)
    rel = G[:, :-1, :2] - ctr[:, None]
    r = np.linalg.norm(rel, axis=-1)
    a = (np.arctan2(rel[..., 1], rel[..., 0]) - np.pi / 2) % TAU
    c = np.take_along_axis(cap, (a / TAU * (nu - 1)).astype(int) % (nu - 1), 1)
    k = np.where(r > c, np.maximum(c, r - max_pull) / np.maximum(r, 1e-9), 1.0)
    G[:, :-1, :2] = ctr[:, None] + rel * k[..., None]
    G[:, -1] = G[:, 0]
    return G


def residual(P, obstacles, clear):
    Q = np.asarray(P, float).reshape(-1, 3)
    return max(float(np.linalg.norm(ob.depth(Q, clear), axis=1).max()) for ob in obstacles)


# --------------------------------------------------------------------------------------------
# generic surfaces


def grid_normals(P, outward_hint):
    """Unit normals of a grid surface, flipped to agree with outward_hint (vector, array or callable).
    Collapsed rows (zero area) inherit the normal of the row above."""
    du = np.gradient(P, axis=1)
    dv = np.gradient(P, axis=0)
    C = np.cross(du, dv)
    n = np.linalg.norm(C, axis=-1, keepdims=True)
    N = np.where(n > 1e-12, C / np.maximum(n, 1e-30), np.nan)
    for i in range(1, len(N)):
        bad = np.isnan(N[i, :, 0])
        N[i, bad] = N[i - 1, bad]
    N = np.nan_to_num(N)
    hint = outward_hint(P) if callable(outward_hint) else np.broadcast_to(outward_hint, P.shape)
    if np.sum(N * hint) < 0:
        N = -N
    return N


def tube_normals(P):
    """Outward normals of a tube-like grid (rings along v): away from each ring's centre."""
    return grid_normals(P, lambda Q: Q - Q.mean(axis=1, keepdims=True))


def piece_disc(center, direction, radius, squash=1.0, nu=72, nv=6, dome=0.003, e1=None):
    """Closing plate; v runs from the rim (0) to the centre (1)."""
    d, b1, b2 = axis_basis(direction)
    if e1 is not None:
        b1 = unit_vec(e1)
        b2 = np.cross(d, b1)
    U, V = grid(nu, nv)
    t = TAU * U
    rr = radius * (1 - V)
    off = (np.cos(t)[..., None] * b1 + squash * np.sin(t)[..., None] * b2) * rr[..., None]
    return np.asarray(center) + off + d * (dome * (1 - (1 - V) ** 2))[..., None]


def piece_rim(outer_ring, inner_ring, rows=3, bulge=0.004, down=np.array([0, 0, -1.0])):
    """Rounded strip joining two rings (hem of a garment and its inner shell)."""
    t = np.linspace(0, 1, rows + 1)[:, None, None]
    pts = outer_ring[None] * (1 - t) + inner_ring[None] * t
    return pts + np.asarray(down) * bulge * np.sin(np.pi * t)


def sleeve_cuff_disc(P):
    """Plate closing the sleeve's cuff ring (the arm/hand pierces it)."""
    ring = P[-1]
    centre = ring[:-1].mean(0)
    axis = unit_vec(P[-1, :-1].mean(0) - P[-4, :-1].mean(0))
    V = np.linspace(0, 1, 5)[:, None, None]
    return ring[None] * (1 - V) + centre[None, None] * V - axis * 0.004 * np.sin(np.pi * V / 2)


def drape(control, normals, widths, curv_radius, n_s, n_c, pleats, pleat_amp, seed):
    """Cloth strip along a control path. Returns centre-surface grid P[s, c] and normals N[s, c].

    widths / curv_radius / pleat_amp are given per control point and interpolated.
    The strip bends around the body (curv_radius) and carries soft pleats across its width.
    """
    C, _ = resample_path(control, n_s)
    k = np.linspace(0, 1, len(control))
    # control-point parameter of every resampled point (by nearest arc position along the polyline)
    seg = np.linalg.norm(np.diff(np.asarray(control, float), axis=0), axis=1)
    kc = np.concatenate([[0], np.cumsum(seg)]) / seg.sum()
    s = np.interp(np.linspace(0, 1, n_s), kc, k)
    Nraw = np.stack([np.interp(s, k, np.asarray(normals, float)[:, j]) for j in range(3)], -1)
    w = np.interp(s, k, widths)
    R = np.interp(s, k, curv_radius)
    A = np.interp(s, k, pleat_amp)
    T = unit_vec(np.gradient(C, axis=0))
    B = unit_vec(np.cross(T, Nraw))
    N = unit_vec(np.cross(B, T))
    c = np.linspace(-0.5, 0.5, n_c + 1)
    rng = np.random.default_rng(seed)
    phase = np.interp(s, np.linspace(0, 1, 8), rng.uniform(0, TAU, 8))
    across = c[None, :] * w[:, None]
    wrap = -(across**2) / (2 * R[:, None])
    # pleats only push outward so the cloth never sinks into the body underneath
    wave = 0.5 + 0.5 * np.sin(TAU * pleats * (c[None, :] + 0.5) + phase[:, None])
    pleat = A[:, None] * wave**1.4 * (1 - (2 * c[None, :]) ** 8)
    P = C[:, None] + B[:, None] * across[..., None] + N[:, None] * (wrap + pleat)[..., None]
    return P, np.broadcast_to(N[:, None], P.shape).copy()


def sheet_pieces(P, N, thickness):
    """Two faces of a cloth strip plus the four edge strips. Returns dict name->grid."""
    outer = P + N * thickness / 2
    inner = P - N * thickness / 2
    return {
        "outer": outer,
        "inner": inner,
        "edge_a": np.stack([outer[:, 0], inner[:, 0]]),
        "edge_b": np.stack([outer[:, -1], inner[:, -1]]),
        "end_a": np.stack([outer[0], inner[0]]),
        "end_b": np.stack([outer[-1], inner[-1]]),
    }


def strip_widths(P):
    return np.linalg.norm(P[:, -1] - P[:, 0], axis=-1)


def settle_sheet(P, N, obstacles, thick, clear=0.004, iters=5):
    """Push a cloth sheet (centre surface) out of the obstacles and recompute its normals."""
    P2 = push(P, obstacles, clear + thick / 2, iters=iters)
    return P2, grid_normals(P2, N)


# --------------------------------------------------------------------------------------------
# sleeves (shared by both figures)


def arm_sleeve(who, side, end_back, ease, wrinkles=0.0, rows_per_m=170, nu=72):
    """Sleeve swept along shoulder - elbow - (wrist - end_back), radii measured from the arm cross-sections.
    Returns spec dict with grid P[v, u], total length, dome length."""
    b = body(who)
    s = "L" if side > 0 else "R"
    J, E, W = b.J[f"shoulder.{s}"], b.J[f"elbow.{s}"], b.J[f"wrist.{s}"]
    end = W - unit_vec(W - E) * end_back
    C, L = resample_path([J, E, end], 300)
    # arm vertices proper: nearest to this arm's bones without the "limb wins" override
    trunk = [(b.J["hips"] + [0, 0, -0.08], b.J["waist"], 0.15), (b.J["waist"], b.J["chest"], 0.15),
             (b.J["chest"], b.J["neck"], 0.12)]
    dt = np.min(np.stack([seg_dist(b.V, a, c) - r for a, c, r in trunk], 1), 1)
    da = np.minimum(seg_dist(b.V, J, E) - 0.05, seg_dist(b.V, E, W) - 0.045)
    pts = b.V[(da < dt) & ~b.mask("hand", "head")]
    d = np.linalg.norm(pts[:, None] - C[None], axis=-1)
    k = np.argmin(d, 1)
    T = unit_vec(np.gradient(C, axis=0))
    along = np.sum((pts - C[k]) * T[k], axis=1)
    keep = ~(((k == len(C) - 1) & (along > 0.002)) | ((k == 0) & (along < -0.002)))
    k, dist = k[keep], np.linalg.norm(pts[keep] - C[k[keep]], axis=1)
    rad = np.full(len(C), np.nan)
    for i in range(len(C)):
        w = (k >= i - 8) & (k <= i + 8)
        if w.sum() > 5:
            rad[i] = np.percentile(dist[w], 95)
    good = np.isfinite(rad)
    idx = np.arange(len(C))
    rad = np.interp(idx, idx[good], rad[good])
    s_c = np.linspace(0, L, len(C))
    k6 = int(np.searchsorted(s_c, 0.06))  # near the joint the slices catch the whole shoulder: use the deltoid's
    rad[:k6] = np.minimum(rad[:k6], rad[k6])  # girth there; the push fits the dome onto the shoulder
    rad = gauss1d(rad, 4.0) + ease
    spec = dict(path=[J, E, end], C=C, L=L, radii=rad, dome=float(rad[0]), wrinkles=wrinkles, side=side)
    P, total = sleeve_geometry(spec, nu=nu, rows_per_m=rows_per_m)
    spec.update(total=total, dome_len=spec["dome"] * np.pi / 2)
    return spec, P


def sleeve_geometry(spec, nu=72, rows_per_m=170, dome_rows=14):
    """Capsule-topped sleeve swept along a shoulder-elbow-wrist path.

    v runs from the closed dome (inside the shoulder) to the cuff; v is proportional to arc length
    (dome included) so textures can be laid out in metres. Returns (P[v, u], total length).
    """
    C, L = spec["C"], spec["L"]
    T, E1, E2 = transport_frames(C)
    s_c = np.linspace(0, L, len(C))
    r0 = spec["dome"]
    dome_len = r0 * np.pi / 2
    total = dome_len + L
    nv = dome_rows + int(L * rows_per_m)
    sv = np.linspace(0, 1, nv + 1) * total
    th = TAU * np.linspace(0, 1, nu + 1)
    P = np.empty((nv + 1, nu + 1, 3))
    elbow_s = np.linalg.norm(np.asarray(spec["path"][1]) - spec["path"][0])
    radii = np.asarray(spec["radii"])
    for i, s in enumerate(sv):
        if s < dome_len:
            phi = s / r0
            centre = C[0] - T[0] * r0 * np.cos(phi)
            rad = r0 * np.sin(phi)
            e1, e2 = E1[0], E2[0]
        else:
            ss = s - dome_len
            k = min(int(round(ss / L * (len(C) - 1))), len(C) - 1)
            centre = np.array([np.interp(ss, s_c, C[:, j]) for j in range(3)])
            e1, e2 = E1[k], E2[k]
            rad = np.interp(ss, s_c, radii)
        rr = np.full(nu + 1, rad)
        if spec["wrinkles"] and s >= dome_len:
            ss = s - dome_len
            env = np.exp(-(((ss - elbow_s) / 0.07) ** 2)) + 0.6 * smoothstep(L - 0.14, L - 0.03, ss)
            side = (0.5 + 0.5 * np.cos(th - 2.2)) ** 2 + 0.25  # creases gather on the inner side
            wave = np.sin(TAU * ss / 0.045 + 2.4 * np.sin(th + 0.6) + 1.3 * np.sin(2 * th + 1.0))
            rr = rr + spec["wrinkles"] * env * side * np.clip(wave, 0.0, 1.0)
        off = (np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2) * rr[:, None]
        P[i] = centre + off
    return P, total


def sleeve_dome_rows(P, spec):
    """Number of grid rows in the closed dome (they stay inside the shoulder)."""
    v = np.linspace(0, 1, P.shape[0]) * spec["total"]
    return int(np.searchsorted(v, spec["dome_len"]))

def forearm_row(P, spec):
    """First grid row below the elbow."""
    v = np.linspace(0, 1, P.shape[0]) * spec["total"]
    return int(np.searchsorted(v, spec["dome_len"] + np.linalg.norm(spec["path"][1] - spec["path"][0]) + 0.03))



# --------------------------------------------------------------------------------------------
# groom


def groom_collar_base(u):
    """Height of the collar's lower edge (= sherwani top) around the neck: lower at the front."""
    J = body("groom").J
    t = around(u)
    back = 0.5 + 0.5 * np.sin(t)  # 1 at the back
    return J["neck"][2] - 0.045 + 0.035 * back


COLLAR_H = 0.048


@functools.cache
def neck_table(who):
    b = body(who)
    J = b.J
    ax = unit_vec(J["head"] - J["neck"])
    rel = b.V - J["neck"]
    along = rel @ ax
    radial = np.linalg.norm(rel - along[:, None] * ax, axis=1)
    m = b.mask("torso", "neck", "head") & (radial < 0.085) & (along > -0.08) & (along < 0.12)
    m &= ~(b.mask("head") & (b.head_q[:, 1] > b.landmarks["chin"][1] - 0.04) & (b.head_q[:, 2] < -0.03))
    zs = np.arange(J["neck"][2] - 0.07, J["neck"][2] + 0.08, 0.005)
    return slice_table(b.V[m, :2], b.V[m, 2], zs, 0.008, smooth=1.5)


def sherwani_hem():
    return float(body("groom").J["knee.L"][2] - 0.005)


@functools.cache
def sherwani_table():
    """Radial profile of the sherwani: fitted on the chest (with ease), hanging straight from the hips and
    flaring a little to the knee-length hem."""
    b = body("groom")
    J = b.J
    hem = sherwani_hem()
    z_top = J["neck"][2] - 0.005
    zs = np.arange(hem - 0.01, z_top + 0.011, 0.01)
    jx = abs(J["shoulder.L"][0])
    armpit = J["shoulder.L"][2] - 0.075
    m = b.mask("torso", "neck") | (b.mask("arm") & (b.V[:, 2] > armpit) & (np.abs(b.V[:, 0]) < jx))
    m |= b.mask("leg") & (b.V[:, 2] < J["waist"][2] + 0.02)
    free = slice_table(b.V[m, :2], b.V[m, 2], zs, 0.012)
    # the centre line follows the chest, then settles on the hips' centre below the waist
    z_hip = J["hips"][2]
    hc = free.centre(z_hip)
    zc = smoothstep(J["waist"][2], z_hip, zs)
    centres = np.stack([free.cx * (1 - zc) + hc[0] * zc, free.cy * (1 - zc) + hc[1] * zc], -1)
    R = slice_table(b.V[m, :2], b.V[m, 2], zs, 0.012, centre=centres).R
    cx, cy = centres.T
    # hanging: below the hips the coat is at least as wide as anything above it (down to the hem)
    below = zs < z_hip
    run = R.copy()
    for i in range(len(zs) - 2, -1, -1):
        if below[i]:
            run[i] = np.maximum(run[i], run[i + 1])
    flare = 1 + 0.10 * smoothstep(z_hip, hem, zs)  # gentle A-line
    R = run * flare[:, None]
    ease = 0.014 + 0.014 * smoothstep(J["waist"][2], z_hip - 0.1, zs)
    R = gauss1d(R, 1.5, axis=0) + ease[:, None]
    R = wrap_blur_u(R, 1.5)
    return Table(zs, cx, cy, R)


_sh_phase = periodic_noise(31)
PLACKET_HALF = 0.020


def sherwani_fold(u, z):
    hem = sherwani_hem()
    h = np.clip((body("groom").J["hips"][2] - 0.05 - z) / (body("groom").J["hips"][2] - 0.05 - hem), 0, 1)
    c = np.cos(TAU * (14 * u + 0.3 * _sh_phase(u)))
    return 0.018 * h**1.5 * np.clip(c, 0, None) ** 0.8


def piece_sherwani(nu=180, nv=170):
    """v = 0 at the hem, 1 at the collar's lower edge."""
    t = sherwani_table()
    U, V = grid(nu, nv)
    hem = sherwani_hem()
    z = hem + V * (groom_collar_base(U) - hem)
    r = t.r(U, z) * (1 + sherwani_fold(U, z))
    cx, cy = t.centre(z)
    th = around(U)
    P = stack(cx + r * np.cos(th), cy + r * np.sin(th), z)
    front = np.abs(P[..., 0] - cx) < PLACKET_HALF
    P[..., 1] -= 0.0028 * (front & (np.sin(th) < 0)) * smoothstep(PLACKET_HALF, PLACKET_HALF - 0.003,
                                                                   np.abs(P[..., 0] - cx))
    return P


def piece_collar(nu=120, nv=10):
    t = neck_table("groom")
    gap = np.radians(7.0)
    U, V = grid(nu, nv)
    ua = (np.pi + gap + U * (TAU - 2 * gap)) / TAU  # from the front opening around the back (u=0.5 is the front)
    z0 = groom_collar_base(ua)
    z = z0 - 0.025 + V * (COLLAR_H + 0.025)  # reaches down inside the sherwani's neck so no skin shows
    lean = 0.006 * V  # mandarin collar leans in a little at the top
    flare = 0.010 * (1 - smoothstep(0.0, 0.45, V))  # and spreads over the sherwani at its base
    outer = t.point(ua, z, extra=0.012 - lean + flare)
    return outer


def piece_button(center, normal, radius=0.0072, height=0.0060, nu=20, nv=8):
    d, e1, e2 = axis_basis(normal)
    U, V = grid(nu, nv)
    t = TAU * U
    phi = V * np.pi / 2  # 0 at rim, pi/2 at the top
    ring = radius * np.cos(phi)
    return (np.asarray(center) + (ring * np.cos(t))[..., None] * e1 + (ring * np.sin(t))[..., None] * e2
            + (height * np.sin(phi) - 0.001)[..., None] * d)


# ---- churidar legs

_leg_noise = [periodic_noise(41), periodic_noise(42)]


def churidar_bottom(side):
    s = "L" if side > 0 else "R"
    return float(body("groom").J[f"ankle.{s}"][2] - 0.012)


@functools.cache
def leg_table(side):
    b = body("groom")
    s = "L" if side > 0 else "R"
    A, K, H = b.J[f"ankle.{s}"], b.J[f"knee.{s}"], b.J[f"hip.{s}"]
    z0 = churidar_bottom(side)
    z1 = sherwani_hem() + 0.22
    zs = np.arange(z0, z1 + 0.001, 0.01)
    m = b.mask("leg", "foot", "torso") & (np.sign(b.V[:, 0]) == side) & (b.V[:, 2] < z1 + 0.03)
    # only near the leg's own axis (the foot reaches forward below the ankle)
    near = np.minimum(seg_dist(b.V, A, K), seg_dist(b.V, K, H)) < 0.11
    m &= near & ~((b.V[:, 2] < A[2] + 0.03) & (np.linalg.norm((b.V - A)[:, :2], axis=1) > 0.055))
    t = slice_table(b.V[m, :2], b.V[m, 2], zs, 0.012, smooth=3.0)
    return Table(t.z, t.cx, t.cy, wrap_blur_u(gauss1d(t.R, 3.0, axis=0), 3.0))  # smooth legs (no muscle lumps)


def piece_leg(side, nu=96, nv=150):
    t = leg_table(side)
    U, V = grid(nu, nv)
    z0, z1 = t.z[0], t.z[-1]
    zg = z0 + 0.13  # gathers only above the ankle
    z = np.where(V < 0.4, z0 + V / 0.4 * (zg - z0), zg + (V - 0.4) / 0.6 * (z1 - zg))  # dense rows in the gathers
    wobble = _leg_noise[(side + 1) // 2](U)
    depth = 0.0035 * (0.7 + 0.3 * _leg_noise[1 - (side + 1) // 2](U + 0.37))
    phase = TAU * z / 0.022 + 0.9 * wobble
    gathers = (0.5 + 0.5 * np.sin(phase)) ** 2 * (1 - smoothstep(zg - 0.05, zg, z))
    ease = 0.007 + 0.003 * (1 - smoothstep(z0, z0 + 0.04, z)) + 0.010 * smoothstep(z0 + 0.35, z1, z)
    return t.point(U, z, extra=ease + depth * gathers)


# ---- shawl, turban tail


def surface_hit(cloud, origin, direction, gap=0.0, tube=0.025):
    """Outermost point of a point cloud along a ray (within `tube` of it), plus `gap` further out."""
    d = unit_vec(direction)
    rel = cloud - origin
    t = rel @ d
    perp = np.linalg.norm(rel - t[:, None] * d, axis=1)
    m = perp < tube
    return np.asarray(origin, float) + d * ((t[m].max() if m.any() else 0.0) + gap)


def safa_cut(sp, q):
    """Height of the turban's lower edge (head-local): on the forehead at the front, above the ears at the
    sides, at the nape behind."""
    f = np.clip((q[..., 1] - sp["centre"][1]) / sp["radii"][1], -1, 1)
    mid = 0.5 * (sp["edge_front"] + sp["edge_back"])
    return mid + 0.5 * (sp["edge_front"] - sp["edge_back"]) * f + sp["ear_lift"] * (1 - f * f) ** 2


@functools.cache
def safa_params():
    """Turban size and placement on the groom's head (head-local): centre and radii of the main ellipsoid,
    lower-edge heights and crown height, grown until scalp + 1 cm of hair is inside by >= 6 mm."""
    b = body("groom")
    q = b.head_q[b.head_mask]
    lm = b.landmarks
    skull = q[(q[:, 2] > lm["ear.L"][2] + 0.035) | ((q[:, 1] < lm["nasion"][1] - 0.06) & (q[:, 2] > lm["earlobe.L"][2]))]
    lo, hi = skull.min(0), skull.max(0)
    half = 0.5 * (hi - lo)
    sp = dict(centre=np.array([0.0, 0.5 * (lo[1] + hi[1]) - 0.004, lm["nasion"][2] + 0.040]),
              radii=np.array([half[0] + 0.030, half[1] + 0.028, hi[2] - lm["nasion"][2] + 0.004]),
              crown=hi[2] + 0.034, edge_front=lm["nasion"][2] + 0.040, edge_back=lm["earlobe.L"][2] - 0.012,
              ear_lift=0.0)
    sp["ear_lift"] = lm["ear.L"][2] + 0.032 - safa_cut(sp, np.array([0.0, sp["centre"][1], 0.0]))
    sc = scalp_mask("groom")
    cover = b.head.local(b.V[sc] + b.N[sc] * 0.010)
    if b.hair is not None:
        cover = np.concatenate([cover, b.head.local(b.hair[0] + b.hair[1] * 0.003)])
    cover = cover[cover[:, 2] > safa_cut(sp, cover) + 0.012]
    for _ in range(40):
        k = np.sqrt((((cover - sp["centre"]) / sp["radii"]) ** 2).sum(1))
        if k.max() < 1 - 0.006 / sp["radii"].min():
            break
        sp["radii"] = sp["radii"] * 1.02
    sp["crown"] = max(sp["crown"], cover[:, 2].max() + 0.012)
    return sp


def groom_shawl(cloud):
    """Over the right shoulder (-X): front fall over the bent forearm down past the knee, back fall
    down the back. cloud: everything it rests on (body + sherwani + sleeves + collar). Returns P, N, widths."""
    J = body("groom").J
    S = J["shoulder.R"]
    x0 = S[0] + 0.045
    zk = J["knee.R"][2] - 0.08
    fwd, back = np.array([0, -1.0, 0]), np.array([0, 1.0, 0])

    def on(z, d, gap, dx=0.0):
        return surface_hit(cloud, np.array([x0 + dx, 0.0, z]), d, gap)

    ctrl = [on(zk, fwd, 0.03, -0.01), on(zk + 0.25, fwd, 0.025), on(J["hips"][2], fwd, 0.02),
            on(J["waist"][2] + 0.04, fwd, 0.018), on(0.5 * (J["elbow.R"][2] + J["wrist.R"][2]), fwd, 0.012),
            on(S[2] + 0.02, fwd, 0.010, 0.01),
            surface_hit(cloud, np.array([x0 + 0.03, -0.03, S[2]]), [0, -0.4, 1], 0.008),
            surface_hit(cloud, np.array([x0 + 0.03, 0.035, S[2]]), [0, 0.5, 1], 0.008),
            on(S[2] - 0.04, back, 0.010, 0.01), on(J["chest"][2] - 0.05, back, 0.015),
            on(J["waist"][2] - 0.05, back, 0.02), on(J["hips"][2] - 0.15, back, 0.025), on(zk + 0.08, back, 0.03, -0.01)]
    nrm = [[-0.1, -1, 0]] * 5 + [[-0.1, -1, 0.4], [0, -0.4, 1], [0, 0.5, 1], [-0.1, 1, 0.3]] + [[-0.1, 1, 0]] * 4
    wid = [0.30, 0.29, 0.27, 0.24, 0.20, 0.15, 0.11, 0.11, 0.16, 0.22, 0.26, 0.28, 0.30]
    cur = [0.6, 0.5, 0.45, 0.35, 0.12, 0.15, 0.10, 0.10, 0.2, 0.35, 0.45, 0.5, 0.6]
    amp = [0.010, 0.009, 0.008, 0.006, 0.003, 0.003, 0.002, 0.002, 0.004, 0.006, 0.008, 0.009, 0.010]
    P, N = drape(np.array(ctrl), nrm, wid, cur, n_s=300, n_c=40, pleats=4.0, pleat_amp=np.asarray(amp) * 2.0, seed=51)
    return P, N, np.interp(np.linspace(0, 1, P.shape[0]), np.linspace(0, 1, len(wid)), wid)


def groom_turban_tail(cloud):
    """Tail of the safa: from under the back of the turban down behind the right shoulder.
    cloud: what it lies on (body, sherwani, collar, shawl)."""
    b = body("groom")
    hf = b.head
    sp = safa_params()
    c, r = sp["centre"], sp["radii"]
    top = hf.world(c + [-0.30 * r[0], -0.80 * r[1], -0.30 * r[2]])  # starts inside the turban
    top2 = hf.world(c + [-0.40 * r[0], -1.0 * r[1], -0.72 * r[2]])
    J = b.J
    x = 0.5 * J["shoulder.R"][0]
    back = np.array([0.0, 1.0, 0.0])
    ctrl = [top, top2] + [surface_hit(cloud, np.array([x, 0.0, z]), back, gap)
                          for z, gap in ((J["neck"][2] - 0.07, 0.012), (J["chest"][2] - 0.05, 0.014),
                                         (J["waist"][2] + 0.02, 0.016))]
    nrm = [hf.dir_world([-0.3, -0.9, 0.3]), hf.dir_world([-0.3, -1.0, -0.1]), [-0.2, 1, 0.3], [-0.1, 1, 0.05],
           [-0.1, 1, 0]]
    wid = [0.07, 0.09, 0.11, 0.13, 0.14]
    cur = [0.05, 0.08, 0.15, 0.25, 0.3]
    amp = [0.002, 0.003, 0.004, 0.006, 0.007]
    P, N = drape(np.array(ctrl), np.array(nrm, float), wid, cur, n_s=110, n_c=18, pleats=2.5,
                 pleat_amp=np.asarray(amp) * 2.0, seed=61)
    return P, N, np.interp(np.linspace(0, 1, P.shape[0]), np.linspace(0, 1, len(wid)), wid)


# --------------------------------------------------------------------------------------------
# bride


def choli_hem():
    return skirt_top() - 0.05


def skirt_top():
    """The lehenga sits at the natural waist (not above the waist joint by more than a few cm)."""
    return min(natural_waist("bride"), float(body("bride").J["waist"][2]) + 0.035) + 0.005


def bride_neckline_value(x, y, z):
    """< 1 inside the open neckline (rounded and fairly deep at the front, shallow at the back)."""
    J = body("bride").J
    zn = J["neck"][2] + 0.012
    front = (x / 0.088) ** 2 + ((z - zn) / 0.130) ** 2
    back = (x / 0.075) ** 2 + ((z - zn) / 0.070) ** 2
    return np.where(y < 0, front, back)


CHOLI_EASE = 0.0045


def piece_choli(nu=160, nv=110):
    """Blouse from inside the skirt's waistband up to the neckline (and over the shoulder tops).
    v = 0 at the hem, 1 on the neckline; rows are spaced evenly in height per column."""
    t = torso_table("bride")
    z0 = choli_hem()
    z_hi = body("bride").J["neck"][2] + 0.05
    u = np.linspace(0, 1, nu + 1)
    zz = np.linspace(z0, z_hi, 400)
    P = t.point(u[None], zz[:, None], extra=CHOLI_EASE)
    cx, cy = t.centre(zz)
    inside = bride_neckline_value(P[..., 0] - cx[:, None], P[..., 1] - cy[:, None], P[..., 2]) < 1
    first = np.where(inside.any(0), np.argmax(inside, 0), len(zz) - 1)
    z_top = zz[np.maximum(first - 1, 1)]
    V = np.linspace(0, 1, nv + 1)[:, None]
    z = z0 + V * (z_top[None] - z0)
    return t.point(u[None], z, extra=CHOLI_EASE)


SKIRT_THICK = 0.012
_sk_fold_phase = periodic_noise(11)
_sk_fold_amp = periodic_noise(12)
_sk_fold_twist = periodic_noise(13)
SKIRT_FOLDS = 26
KALIS = 24
SKIRT_HEM_R = 0.66  # nominal bell radius at the hem (≈0.7 with the pooled edge); dented only where the groom stands


def skirt_fold_rel(h):
    return 0.004 + 0.10 * h**1.3  # deep soft kali pleats


def skirt_fold(u, h):
    arg = TAU * (SKIRT_FOLDS * u + 0.35 * _sk_fold_phase(u)) + 0.9 * _sk_fold_twist(u) * h
    c = np.cos(arg)
    return np.sign(c) * np.abs(c) ** 0.7 * (0.8 + 0.25 * _sk_fold_amp(u))


def polar_cap(points, centre, zs, nu, z_band=0.012):
    """Smallest horizontal distance from centre of the given points per (z row, u column) (inf if none)."""
    th = around(np.linspace(0, 1, nu + 1))[:-1]
    rel = points[:, :2] - centre
    r = np.hypot(rel[:, 0], rel[:, 1])
    a = np.arctan2(rel[:, 1], rel[:, 0])
    ui = np.round(((a - th[0]) % TAU) / TAU * nu).astype(int) % nu
    cap = np.full((len(zs), nu), np.inf)
    for i, z in enumerate(zs):
        s = np.abs(points[:, 2] - z) < z_band
        if s.any():
            np.minimum.at(cap[i], ui[s], r[s])
    return cap


def skirt_radius_field(u, zs, obstacles_pts, centre):
    """Base radius r(u, z) of the lehenga: waist matching the torso, hips enclosed, bell flare to the hem,
    folds, then pressed flat where the groom stands (soft parabolic dents)."""
    b = body("bride")
    t = torso_table("bride")
    top = skirt_top()
    nu = len(u) - 1
    h = np.clip((top - zs) / top, 0, 1)[:, None]
    # waist: torso + ease (over the choli)
    r_w = t.r(u[None], np.full((1, 1), top)) + CHOLI_EASE + 0.006
    # what the skirt must contain: hips/legs (hands and arms excluded), hanging straight down
    m = b.mask("torso", "leg", "foot") & (b.V[:, 2] < top + 0.02)
    env = slice_table(b.V[m, :2], b.V[m, 2], zs, 0.012, nu=nu, centre=centre, smooth=1.0).R
    for i in range(len(zs) - 2, -1, -1):
        env[i] = np.maximum(env[i], env[i + 1])
    env = env + 0.014
    flare_r = (r_w.mean() + (SKIRT_HEM_R - r_w.mean()) * h**0.6 + 0.02 * smoothstep(0.93, 1.0, h)
               + 0.04 * smoothstep(0.97, 1.0, h))  # full bell, the hem pooling out on the floor
    blend = smoothstep(0.0, 0.3, h)
    base = r_w * (1 - blend) + flare_r * blend
    rel = skirt_fold_rel(h)
    base = np.maximum(base, env / (1 - rel))
    base = np.maximum(base, gauss1d(base, 2.0, axis=0))
    r = base * (1 + rel * skirt_fold(u[None], h))
    # dents where the groom (body and clothes) is in the way
    cap = polar_cap(obstacles_pts, centre, zs, nu) - 0.010
    cap = np.concatenate([cap, cap[:, :1]], 1)
    cap = erode(cap, 1, K=0.45 * (TAU / nu) ** 2 / 0.12 * 0.3, reach=nu // 12, wrap=True)
    cap = erode(cap, 0, K=(zs[1] - zs[0]) ** 2 / (2 * 0.20), reach=40)
    soft = 0.012
    r_cap = np.where(np.isfinite(cap), cap, 10.0)
    r = np.minimum(r, r_cap + soft) - soft * np.exp(-np.clip(r_cap + soft - r, 0, None) / soft) * 0.5
    return np.minimum(r, np.maximum(r_cap, 0.02))


def piece_skirt(groom_pts, nu=384, nv=128):
    """v = 0 at the hem, 1 at the waist (z = v * top; the hem lifts a little at the fold crests)."""
    top = skirt_top()
    centre = np.array(torso_table("bride").centre(top))
    u = np.linspace(0, 1, nu + 1)
    v = np.linspace(0, 1, nv + 1)
    zs = v * top
    r = skirt_radius_field(u, zs, groom_pts, centre)
    U, V = np.meshgrid(u, v)
    z = zs[:, None] + (1 - V) ** 6 * 0.014 * (skirt_fold(U, 1.0) + 1) / 2
    th = around(U)
    return stack(centre[0] + r * np.cos(th), centre[1] + r * np.sin(th), z), centre


def piece_skirt_inner(sk, centre, nv=16):
    """Inside of the skirt: follows the hem inward, then closes like the inside of a bell."""
    V = np.linspace(0, 1, nv + 1)[:, None, None]
    rows = np.clip((V[:, 0, 0] * 0.42 * (len(sk) - 1)).astype(int), 0, len(sk) - 1)
    ring = sk[rows].copy()
    rel = ring[..., :2] - centre
    rr = np.linalg.norm(rel, axis=-1, keepdims=True)
    ring[..., :2] = centre + rel * np.clip((rr - SKIRT_THICK) / rr, 0, 1)
    close = 1 - smoothstep(0.3, 1.0, V)
    ring[..., :2] = centre + (ring[..., :2] - centre) * close
    return ring


def scalp_mask(who):
    """Head vertices under the hair: above the hairline at the front, everything behind the face."""
    b = body(who)
    q = b.head_q
    lm = b.landmarks
    return b.head_mask & ((q[:, 2] > lm["forehead"][2] + 0.012) | (q[:, 1] < lm["nasion"][1] - 0.075))


HAIR_SHELL = 0.019  # hair thickness over the skull (the long01 proxy is 7 mm on top, ~19 mm at the back)


def bride_hair_cloud():
    """The bride's hair as points + outward normals: the exported hair proxy when body_bride.npz has it
    (plus the skull shell under it), else a stand-in: a shell over the skull plus the long hair hanging
    straight down behind her back (3-4 cm off the shoulder blades) to below the waist."""
    b = body("bride")
    sc = scalp_mask("bride")
    if b.hair is not None:
        hv, hn = b.hair
        return np.concatenate([b.V[sc] + b.N[sc] * 0.008, hv + hn * 0.002]), np.concatenate([b.N[sc], hn])
    pts = [b.V[sc] + b.N[sc] * HAIR_SHELL]
    nrm = [b.N[sc]]
    J = b.J
    trunk = b.mask("torso", "neck")
    z_end = J["waist"][2] - 0.085
    zs = np.arange(J["neck"][2] + 0.04, z_end - 0.005, -0.01)
    xs = np.linspace(-0.15, 0.15, 31)
    y_prev = np.full(len(xs), -1.0)
    for z in zs:
        band = trunk & (np.abs(b.V[:, 2] - z) < 0.015)
        yb = np.array([b.V[band & (np.abs(b.V[:, 0] - x) < 0.02), 1].max(initial=-1.0) for x in xs])
        y = np.maximum(yb + 0.035, y_prev - 0.001)  # hangs straight, curving in only slowly
        y_prev = y
        ok = y > 0
        taper = 1 - smoothstep(0.10, 0.15, np.abs(xs))
        pts.append(np.stack([xs[ok], (y * (0.6 + 0.4 * taper))[ok], np.full(ok.sum(), z)], -1))
        nrm.append(np.tile([0, 1.0, 0], (ok.sum(), 1)))
    return np.concatenate(pts), np.concatenate(nrm)


def fibonacci_dirs(n):
    i = np.arange(n) + 0.5
    z = 1 - 2 * i / n
    r = np.sqrt(1 - z * z)
    a = np.pi * (1 + 5**0.5) * i
    return np.stack([r * np.cos(a), r * np.sin(a), z], -1)


@functools.cache
def head_shell(who, offset):
    """Shell over the scalp `offset` metres out (head-local, around the head-frame origin): support distance
    of the offset scalp per direction on a sphere (directions without scalp take their nearest neighbour)."""
    b = body(who)
    sc = scalp_mask(who)
    P = b.head.local(b.V[sc] + b.N[sc] * offset)
    if b.hair is not None:  # the real hair proxy, where it lies on the head
        H = b.head.local(b.hair[0] + b.hair[1] * max(offset - HAIR_SHELL, 0.003))
        P = np.concatenate([P, H[np.linalg.norm(H, axis=1) < 0.16]])
    D = fibonacci_dirs(1500)
    cosang = D @ unit_vec(P).T
    r = np.where(cosang > 0.96, D @ P.T, -np.inf).max(1)
    good = np.isfinite(r)
    r[~good] = r[good][np.argmax(D[~good] @ D[good].T, 1)]
    nb = np.argsort(-(D @ D.T), 1)[:, :7]
    for _ in range(2):  # smooth over neighbouring directions, never shrinking
        r = np.maximum(r, r[nb].mean(1))
    return D, r


def shell_point(who, offset, direction):
    """Head-local point on the shell in the given direction(s)."""
    D, r = head_shell(who, offset)
    d = unit_vec(direction)
    w = np.clip(d @ D.T, -1, 1)
    k = np.argsort(-w, axis=-1)[..., :4]
    wk = np.exp((np.take_along_axis(w, k, -1) - 1) * 400)
    rr = (r[k] * wk).sum(-1) / wk.sum(-1)
    return d * rr[..., None]


VEIL_OFFSET = HAIR_SHELL + 0.006


def veil_hairline(u):
    """Front edge of the veil on the head (head-local): right jaw -> over the crown, set back from the
    hairline so the parting and the maang tikka show -> left jaw."""
    dirs = np.array([
        [-0.75, -0.30, -0.85], [-1.0, -0.12, -0.40], [-1.0, 0.04, 0.05], [-0.90, 0.13, 0.45], [-0.60, 0.19, 0.85],
        [-0.30, 0.22, 1.00], [0.0, 0.23, 1.05],
    ])
    dirs = np.vstack([dirs, dirs[-2::-1] * [-1, 1, 1]])
    pts = shell_point("bride", VEIL_OFFSET, dirs)
    curve, _ = resample_path(pts, 400)
    t = np.linspace(0, 1, len(curve))
    return np.stack([np.interp(u, t, curve[:, j]) for j in range(3)], -1)


def body_envelope(points, nz=110, na=144, z_max=1.6):
    """Max horizontal radius of the points per (z bin, azimuth bin) about the figure axis, smoothed."""
    pts = points
    zb = np.clip((pts[:, 2] / z_max * nz).astype(int), 0, nz - 1)
    ang = np.arctan2(pts[:, 0], -pts[:, 1])  # 0 at the front, + toward +X
    ab = ((ang + np.pi) / TAU * na).astype(int) % na
    r = np.hypot(pts[:, 0], pts[:, 1])
    env = np.zeros((nz, na))
    np.maximum.at(env, (zb, ab), r)
    for _ in range(3):  # fill gaps and smooth
        env = np.maximum(env, 0.5 * (np.roll(env, 1, 1) + np.roll(env, -1, 1)))
        env[1:-1] = np.maximum(env[1:-1], 0.5 * (env[:-2] + env[2:]))
    return env, z_max


def envelope_at(env, z_max, z, alpha):
    nz, na = env.shape
    zi = np.clip(z / z_max * nz, 0, nz - 1).astype(int)
    ai = (((alpha + np.pi) / TAU * na).astype(int)) % na
    best = env[zi, ai]
    for dz in (-2, -1, 1, 2):  # the cloth clears what lies just above and below as well
        best = np.maximum(best, env[np.clip(zi + dz, 0, nz - 1), ai])
    for da in (-1, 1):
        best = np.maximum(best, env[zi, (ai + da) % na])
    return best


VEIL_ALPHA = (np.radians(-80), np.radians(84))  # right edge, left edge (through the back)


def bride_veil(env_points, nu=150, nv=260):
    """Veil: front edge frames the face, falls over the shoulders, down the back and the left side to
    the floor; the right side is shorter (it ends over the right forearm). Returns P, N (grids [v, u])."""
    b = body("bride")
    hf = b.head
    hair_line = veil_hairline(np.linspace(0, 1, nu + 1))
    env, zmax = body_envelope(env_points)
    J = b.J
    u = np.linspace(0, 1, nu + 1)
    a0, a1 = VEIL_ALPHA
    alpha = a0 - u * (TAU - (a1 - a0))  # through the back
    z_fore = J["elbow.R"][2] - 0.10
    cols = []
    for j, uj in enumerate(u):
        dS = unit_vec(hair_line[j])
        al = alpha[j]
        local_back = unit_vec(hf.M.T @ np.array([np.sin(al), -np.cos(al), -0.75]))  # head is turned
        tt = np.linspace(0, 1, 7)[:, None]
        head_pts = hf.world(shell_point("bride", VEIL_OFFSET, (1 - tt) * dS + tt * local_back))
        body_pts = []
        z_end = 0.004 + (z_fore - 0.004) * (1 - smoothstep(0.06, 0.26, uj))  # right side ends at the forearm
        last = head_pts[-1]
        zs = np.concatenate([np.arange(last[2] - 0.06, 0.3, -0.07), [0.22, 0.14, 0.07, 0.03, 0.004]])
        for z in zs:
            if z < z_end - 1e-6:
                continue
            clear = 0.025 + 0.04 * (1 - z / 1.4) + 0.06 * max(0.0, 0.5 - z)  # stands off a little, pools
            rr = envelope_at(env, zmax, np.array([z]), np.array([al]))[0] + clear
            if z > last[2] - 0.15:
                rr = max(rr, np.hypot(last[0], last[1]) * (1 - (last[2] - z) * 0.5))
            body_pts.append([rr * np.sin(al), -rr * np.cos(al), z])
        if z_end > 0.01 and (not body_pts or body_pts[-1][2] > z_end + 0.01):
            rr = envelope_at(env, zmax, np.array([z_end]), np.array([al]))[0] + 0.02
            body_pts.append([rr * np.sin(al), -rr * np.cos(al), z_end])
        path = np.vstack([head_pts, np.array(body_pts)]) if body_pts else head_pts
        cols.append(catmull_rom(path, 900))
    # rows at equal arc length from the front edge, so the cloth's coordinates stay metric
    # (shorter columns end in collapsed rows)
    arcs = [np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(cc, axis=0), axis=1))]) for cc in cols]
    t = np.linspace(0, max(a[-1] for a in arcs), nv + 1)
    P = np.stack([np.stack([np.interp(np.minimum(t, a[-1]), a, cc[:, k]) for k in range(3)], -1)
                  for cc, a in zip(cols, arcs)], axis=1)  # [v, u]
    # folds: vertical flutes deepening toward the floor, pushing outward only
    hz = P[..., 2]
    amp = 0.003 + 0.026 * smoothstep(1.25, 0.1, hz)
    ph = periodic_noise(71)(u)[None, :]
    wave = (0.5 + 0.5 * np.sin(TAU * (19 * u[None, :] + 0.6 * ph) + 2.5 * (1.3 - hz))) ** 1.5
    radial = unit_vec(np.stack([P[..., 0], P[..., 1], np.zeros_like(hz)], -1) + 1e-9)
    P = P + radial * (amp * wave * smoothstep(1.35, 1.2, hz))[..., None]
    N = grid_normals(P, lambda Q: unit_vec(Q - np.array([0, 0, 1.0]) * np.clip(Q[..., 2:3], 0, 1.4)))
    return P, N


def bride_dupatta2(cloud, skirt_centre):
    """Second dupatta: from the right shoulder down the outside of the right arm, over the elbow and the
    forearm, then hanging in front of the skirt toward her right; latkans along its lower edge.
    cloud: everything it rests on (body, choli, sleeves, skirt)."""
    J = body("bride").J
    S, E, W = J["shoulder.R"], J["elbow.R"], J["wrist.R"]
    c4 = surface_hit(cloud, E + 0.62 * (W - E), [-0.1, -0.6, 0.8], 0.010)  # over the forearm, near the hands
    ctrl = [surface_hit(cloud, S + [0.015, 0.0, 0.0], [-0.35, -0.1, 1.0], 0.008),
            surface_hit(cloud, S + 0.30 * (E - S), [-1.0, -0.25, 0.0], 0.010),
            surface_hit(cloud, S + 0.68 * (E - S), [-1.0, -0.40, 0.0], 0.010),
            surface_hit(cloud, E, [-0.70, -0.70, 0.15], 0.010), c4]
    nrm = [[-0.35, -0.1, 1.0], [-1.0, -0.25, 0.0], [-1.0, -0.4, 0.0], [-0.7, -0.7, 0.3], [-0.15, -0.6, 0.8]]
    a0 = np.arctan2(c4[0] - skirt_centre[0], -(c4[1] - skirt_centre[1]))  # azimuth of the forearm point
    for dz, da, gap in ((0.12, -0.15, 0.018), (0.30, -0.42, 0.018), (0.50, -0.68, 0.016)):  # down toward her right knee
        a = a0 + da
        d = np.array([np.sin(a), -np.cos(a), 0.0])
        ctrl.append(surface_hit(cloud, np.array([skirt_centre[0], skirt_centre[1], c4[2] - dz]), d, gap, tube=0.03))
        nrm.append([d[0], d[1], 0.3])
    wid = [0.09, 0.12, 0.14, 0.16, 0.18, 0.22, 0.26, 0.30]
    cur = [0.07, 0.07, 0.07, 0.06, 0.06, 0.35, 0.4, 0.45]
    amp = [0.002, 0.003, 0.003, 0.003, 0.004, 0.008, 0.009, 0.010]
    P, N = drape(np.array(ctrl), nrm, wid, cur, n_s=170, n_c=34, pleats=2.0, pleat_amp=np.asarray(amp) * 1.2, seed=27)
    return P, N, np.interp(np.linspace(0, 1, P.shape[0]), np.linspace(0, 1, len(wid)), wid)


# --------------------------------------------------------------------------------------------
# assembly


def _cache_key():
    h = hashlib.sha1()
    for who in WHO:
        for ext in ("npz", "json"):
            with open(os.path.join(BUILD, f"body_{who}.{ext}"), "rb") as f:
                h.update(f.read())
    with open(os.path.abspath(__file__), "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def _encode(obj, path, arrays):
    """Nested dicts/lists/tuples of arrays and scalars -> JSON-able structure + flat array dict."""
    if isinstance(obj, np.ndarray):
        arrays[path] = obj
        return {"__nd__": path}
    if isinstance(obj, dict):
        return {k: _encode(v, f"{path}/{k}", arrays) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return {"__seq__": [_encode(v, f"{path}/{i}", arrays) for i, v in enumerate(obj)]}
    if isinstance(obj, np.generic):
        return obj.item()
    return obj


def _decode(obj, arrays):
    if isinstance(obj, dict):
        if "__nd__" in obj:
            return arrays[obj["__nd__"]]
        if "__seq__" in obj:
            return [_decode(v, arrays) for v in obj["__seq__"]]
        return {k: _decode(v, arrays) for k, v in obj.items()}
    return obj


@functools.cache
def model():
    """All garments, figure-local: dict(pieces={name: piece dict + 'who'}, sheets={...}, info={...}).
    Cached in build/garments.npz (keyed on the body files and this source; numpy-version independent)."""
    key = _cache_key()
    if os.path.exists(CACHE):
        with np.load(CACHE, allow_pickle=False) as d:
            meta = json.loads(str(d["__meta__"]))
            if meta["key"] == key:
                return _decode(meta["model"], {k: d[k] for k in d.files if k != "__meta__"})
    try:
        import scipy  # noqa: F401
    except ImportError as e:
        raise RuntimeError("garments.npz is missing or stale: run `python shapes.py` (system Python) first") from e
    m = _build_model()
    os.makedirs(BUILD, exist_ok=True)
    arrays = {}
    meta = dict(key=key, model=_encode(m, "m", arrays))
    np.savez(CACHE, __meta__=np.array(json.dumps(meta)), **arrays)
    return m


def _build_model():
    pieces, sheets, info = {}, {}, {}

    def add(who, name, pts, tex=None, facing="out", inside=None, bands=None, usplit=1, weight=1.0, fabric="ivory"):
        pieces[name] = dict(who=who, points=np.asarray(pts, float), tex=tex, facing=facing,
                            inside=None if inside is None else np.asarray(inside, float), bands=bands, usplit=usplit,
                            weight=weight, fabric=fabric)

    def add_sheet(who, prefix, P, N, thick, tex, inside, bands, usplit_edge, fabric):
        for k, g in sheet_pieces(P, N, thick).items():
            face = k in ("outer", "inner")
            add(who, f"{prefix}_{k}", g, tex=tex if face else None,
                facing={"outer": "out", "inner": "in"}.get(k, "any"), inside=inside,
                bands=bands if face else None, usplit=usplit_edge if k.startswith("edge") else 1,
                weight=1.0 if face else 0.6, fabric=fabric)

    G, B = body("groom"), body("bride")
    g_body, b_in_g = body_obstacle("groom", "groom"), body_obstacle("bride", "groom")
    b_body, g_in_b = body_obstacle("bride", "bride"), body_obstacle("groom", "bride")
    g_rest, b_rest = resting_mask("groom"), resting_mask("bride")
    g_trunk, b_trunk = body_obstacle("groom", "groom", exclude=g_rest), body_obstacle("bride", "bride", exclude=b_rest)

    # groom -----------------------------------------------------------------------------
    gJ = G.J
    gc = np.array([0, 0, gJ["waist"][2]])
    sh = piece_sherwani()
    sh = push(cap_tube(sh, G.V[g_rest], 0.005, 0.014), [g_trunk, b_in_g], 0.006, wrap_u=True)
    info["sherwani_hem_r"] = float(np.hypot(*(sh[0, :-1, :2] - sh[0, :-1, :2].mean(0)).T).mean())
    sh_n = tube_normals(sh)
    add("groom", "sherwani", sh, tex="sherwani", inside=gc, bands=[0, 0.25, 0.5, 0.75, 1.0], usplit=3)
    nin = 16
    V = np.linspace(0, 1, nin + 1)[:, None, None]
    rows = np.clip((V[:, 0, 0] * 0.25 * (len(sh) - 1)).astype(int), 0, len(sh) - 1)
    shi = sh[rows] - sh_n[rows] * 0.006
    ctr = shi[..., :2].reshape(-1, 2).mean(0)
    shi[..., :2] = ctr + (shi[..., :2] - ctr) * (1 - smoothstep(0.35, 1.0, V))
    add("groom", "sherwani_inner", shi, facing="in", inside=gc, weight=0.25)
    add("groom", "sherwani_rim", piece_rim(sh[0], shi[0], bulge=0.002), facing="any", inside=gc, weight=0.5)

    co = push(piece_collar(), [g_body], 0.004)
    nc = tube_normals(co)
    ci = co - nc * 0.004
    neck_c = np.array([*co[..., :2].reshape(-1, 2).mean(0), co[..., 2].mean()])
    add("groom", "collar_outer", co, tex="collar", inside=neck_c)
    add("groom", "collar_inner", ci, facing="in", inside=neck_c, weight=0.5)
    add("groom", "collar_top", np.stack([co[-1], ci[-1]]), facing="any", inside=neck_c, weight=0.5)
    add("groom", "collar_end_a", np.stack([co[:, 0], ci[:, 0]]), facing="any", inside=neck_c, weight=0.5)
    add("groom", "collar_end_b", np.stack([co[:, -1], ci[:, -1]]), facing="any", inside=neck_c, weight=0.5)

    sher_ob = grid_obstacle(sh, sh_n, name="sherwani")
    g_sleeves = {}
    for side, tag in ((-1, "r"), (1, "l")):
        spec, P = arm_sleeve("groom", side, 0.012, 0.011, wrinkles=0.0035)
        P = push(P, [g_body, b_in_g], 0.005, wrap_u=True, fixed_rows=3)
        k = forearm_row(P, spec)
        P[k:] = push(P[k:], [g_body, sher_ob], 0.004, wrap_u=True)
        g_sleeves[side] = (spec, P)
        Jp = spec["path"][0]
        add("groom", f"groom_sleeve_{tag}", P, tex="groom_sleeve", inside=Jp, bands=[0, 0.34, 0.67, 1.0], usplit=2)
        add("groom", f"groom_cuff_{tag}", sleeve_cuff_disc(P), facing="any", inside=Jp, weight=0.5)
        info[f"groom_sleeve_{tag}"] = dict(total=spec["total"], dome_len=spec["dome_len"],
                                           circ=float(TAU * spec["radii"].mean()))
        lg = push(piece_leg(side), [g_body], 0.004, wrap_u=True)
        add("groom", f"leg_{tag}", lg, inside=np.array([*leg_table(side).centre(0.4), 0.4]))
    sleeve_obs = [grid_obstacle(P, tube_normals(P), name="sleeve") for _, P in g_sleeves.values()]
    # buttons down the placket (skipped where the right hand rests on the chest)
    hand = G.V[G.mask("hand")]
    zb = np.linspace(groom_collar_base(0.5) - 0.025, gJ["hips"][2] - 0.02, 11)
    nb = 0
    for z in zb:
        p = sh[:, sh.shape[1] // 2]
        i = np.argmin(np.abs(p[:, 2] - z))
        c = p[i]
        n = sh_n[i, sh.shape[1] // 2]
        if np.min(np.linalg.norm(hand - c, axis=1)) < 0.03:
            continue
        add("groom", f"button_{nb}", piece_button(c, n), inside=c - n * 0.05, weight=0.6, fabric="gold")
        nb += 1

    rest_on = np.concatenate([G.V, sh.reshape(-1, 3), co.reshape(-1, 3)] + [P.reshape(-1, 3) for _, P in g_sleeves.values()])
    P, N, wid = groom_shawl(rest_on)
    shawl_obs = [g_body, b_in_g, sher_ob, *sleeve_obs, grid_obstacle(co, nc, name="collar")]
    P, N = settle_sheet(P, N, shawl_obs, 0.004)
    sheets["shawl"] = (P, N, wid)
    add_sheet("groom", "shawl", P, N, 0.004, "shawl", gc, [0, 0.2, 0.4, 0.6, 0.8, 1.0], 4, "ivory")
    shawl_ob = grid_obstacle(P, N, 0.004, two_sided=True, name="shawl")
    rest_on = np.concatenate([rest_on, P.reshape(-1, 3)])
    P, N, wid = groom_turban_tail(rest_on)
    P, N = settle_sheet(P, N, [g_body, sher_ob, shawl_ob, *sleeve_obs], 0.003)
    sheets["tail"] = (P, N, wid)
    add_sheet("groom", "tail", P, N, 0.003, None, np.array([0, 0, gJ["neck"][2]]), None, 1, "ivory")

    # groom geometry as seen from the bride (obstacles for her clothes)
    groom_cloth = [sh, *[P for _, P in g_sleeves.values()], pieces["leg_r"]["points"], pieces["leg_l"]["points"],
                   sheets["shawl"][0]]
    groom_pts = to_local(np.concatenate([G.V] + [c.reshape(-1, 3) for c in groom_cloth]), "groom", "bride")
    g_obs_b = [g_in_b, Obstacle(to_local(sh, "groom", "bride"), dir_to_local(sh_n, "groom", "bride"), "sherwani")]
    for spec, P in g_sleeves.values():
        g_obs_b.append(Obstacle(to_local(P, "groom", "bride"),
                                dir_to_local(tube_normals(P), "groom", "bride"),
                                "sleeve"))
    for tag in ("r", "l"):
        P = pieces[f"leg_{tag}"]["points"]
        g_obs_b.append(Obstacle(to_local(P, "groom", "bride"), dir_to_local(tube_normals(P), "groom", "bride"), "leg"))

    # bride -----------------------------------------------------------------------------
    bJ = B.J
    bc = np.array([0, 0, 0.6])
    ch = piece_choli()
    ch = push(cap_tube(ch, B.V[b_rest], 0.005, 0.004), [b_trunk, *g_obs_b], 0.004, wrap_u=True)
    ch_n = tube_normals(ch)
    add("bride", "choli", ch, tex="choli", inside=np.array([0, 0, bJ["chest"][2]]), usplit=2, fabric="red")
    add("bride", "choli_rim", piece_rim(ch[-1], ch[-1] - ch_n[-1] * 0.0035, rows=3, bulge=0.0015,
                                        down=np.array([0, 0, 1.0])), facing="any", inside=bJ["chest"], weight=0.5,
        fabric="red")
    choli_ob = grid_obstacle(ch, ch_n, name="choli")

    sk, sk_c = piece_skirt(groom_pts[groom_pts[:, 2] < skirt_top() + 0.05])
    sk = push(cap_tube(sk, B.V[b_rest], 0.005, 0.03), [b_trunk, *g_obs_b], 0.006, wrap_u=True)
    sk_n = tube_normals(sk)
    info["skirt_hem_r"] = float(np.linalg.norm(sk[0, :-1, :2] - sk_c, axis=1).mean())
    info["skirt_top"] = skirt_top()
    info["skirt_centre"] = sk_c
    bcs = np.array([sk_c[0], sk_c[1], 0.6])
    add("bride", "skirt", sk, tex="skirt", inside=bcs, bands=[0, 0.2, 0.4, 0.6, 0.8, 1.0], usplit=6, fabric="red")
    ski = piece_skirt_inner(sk, sk_c)
    add("bride", "skirt_inner", ski, facing="in", inside=bcs, usplit=3, weight=0.25, fabric="red")
    add("bride", "skirt_rim", piece_rim(sk[0], ski[0]), facing="any", inside=bcs, usplit=4, weight=0.5, fabric="red")
    skirt_ob = grid_obstacle(sk, sk_n, name="skirt")

    b_sleeves = {}
    for side, tag in ((-1, "r"), (1, "l")):
        spec, P = arm_sleeve("bride", side, 0.095, 0.0045)
        P = push(P, [b_body, *g_obs_b], 0.004, wrap_u=True, fixed_rows=3)
        k = forearm_row(P, spec)
        P[k:] = push(P[k:], [b_body, choli_ob, skirt_ob], 0.004, wrap_u=True)
        b_sleeves[side] = (spec, P)
        Jp = spec["path"][0]
        add("bride", f"bride_sleeve_{tag}", P, tex="bride_sleeve", inside=Jp, bands=[0, 0.5, 1.0], usplit=2,
            fabric="red")
        add("bride", f"bride_cuff_{tag}", sleeve_cuff_disc(P), facing="any", inside=Jp, weight=0.5, fabric="red")
        info[f"bride_sleeve_{tag}"] = dict(total=spec["total"], dome_len=spec["dome_len"],
                                           circ=float(TAU * spec["radii"].mean()))
    b_sleeve_obs = [grid_obstacle(P, tube_normals(P), name="bsleeve") for _, P in b_sleeves.values()]

    hair_p, hair_n = bride_hair_cloud()
    hair_ob = Obstacle(hair_p, hair_n, "hair")
    rest_on = np.concatenate([B.V, sk.reshape(-1, 3), ch.reshape(-1, 3)] + [P.reshape(-1, 3) for _, P in b_sleeves.values()])
    P, N, wid = bride_dupatta2(rest_on, sk_c)
    dup_obs = [b_body, hair_ob, skirt_ob, choli_ob, *b_sleeve_obs, *g_obs_b]
    P, N = settle_sheet(P, N, dup_obs, 0.0035, iters=6)
    sheets["dupatta"] = (P, N, wid)
    add_sheet("bride", "dupatta", P, N, 0.0035, "dupatta", bc, [0, 0.34, 0.67, 1.0], 3, "red")
    dup_ob = grid_obstacle(P, N, 0.0035, two_sided=True, name="dupatta")

    near_g = groom_pts[(np.hypot(groom_pts[:, 0], groom_pts[:, 1]) < 0.30) & (groom_pts[:, 1] > -0.06)]
    env_pts = np.concatenate([sk.reshape(-1, 3), ch.reshape(-1, 3), hair_p, sheets["dupatta"][0].reshape(-1, 3),
                              *[P.reshape(-1, 3) for _, P in b_sleeves.values()], near_g, B.V])
    P, N = bride_veil(env_pts)
    veil_obs = [b_body, hair_ob, skirt_ob, choli_ob, dup_ob, *b_sleeve_obs, *g_obs_b]
    P, N = settle_sheet(P, N, veil_obs, 0.003, iters=6)
    # the ponytail's strands are thinner than the veil's row spacing (~9 mm): clear them by more than that
    P = push(P, [hair_ob], 0.012, iters=8, relax=2)
    P = push(P, [b_body], 0.004, iters=3, relax=0)
    N = grid_normals(P, N)
    sheets["veil"] = (P, N, strip_widths(P))
    add_sheet("bride", "veil", P, N, 0.003, "veil", bc, [0, 0.2, 0.4, 0.6, 0.8, 1.0], 4, "red")

    info["height"] = {w: body(w).height for w in WHO}
    info["waist_z"] = natural_waist("bride")
    info["waist_perimeter"] = float(torso_table("bride").perimeter(natural_waist("bride"))[0])
    return dict(pieces=pieces, sheets=sheets, info=info)


def build_all():
    """All garment pieces in statue coordinates:
    name -> dict(points, tex, facing, inside, bands, usplit, weight, fabric)."""
    out = {}
    for name, p in model()["pieces"].items():
        who = p["who"]
        out[name] = dict(points=place(p["points"], who), tex=p["tex"], facing=p["facing"],
                         inside=None if p["inside"] is None else place(p["inside"][None], who)[0],
                         bands=p["bands"], usplit=p["usplit"], weight=p["weight"], fabric=p["fabric"])
    return out


def quad_count(pieces):
    return sum((p["points"].shape[0] - 1) * (p["points"].shape[1] - 1) for p in pieces.values())


if __name__ == "__main__":
    ps = build_all()
    q = quad_count(ps)
    print(f"{len(ps)} pieces, {q} quads, ~{2 * q} triangles")
    allp = np.concatenate([p["points"].reshape(-1, 3) for p in ps.values()])
    print("bounds", allp.min(0).round(3), allp.max(0).round(3))
    info = model()["info"]
    for k, v in info.items():
        print(k, v)
