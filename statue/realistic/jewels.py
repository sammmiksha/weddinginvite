"""Jewellery, beads, latkans and trims of the statue as explicit meshes (system Python: numpy + scipy).

Everything is anchored to the posed MPFB bodies (build/body_<who>.npz) and to the fitted garments
(shapes.model()): positions are projected onto the body surface with a KD-tree on the body vertices and
normals, head jewellery is placed from the head frame and landmarks found on the face, and bead centres
are pushed off the skin and clothes. Output is split by material and placed into the statue frame:
build/jewel_<name>__<material>.npz (verts float32, faces int32), material in gold / emerald / pearl / ruby.
"""

import os

import numpy as np
from scipy.cluster.vq import kmeans2
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree

import figures as Fg
import shapes as S

OUT = S.BUILD
TAU = 2 * np.pi
log = Fg.log
DOWN = np.array([0, 0, -1.0])


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


class Mesh:
    """Triangle soup accumulator."""

    def __init__(self):
        self.V, self.F, self.n = [], [], 0

    def add(self, V, F):
        self.V.append(np.asarray(V, float))
        self.F.append(np.asarray(F, np.int64) + self.n)
        self.n += len(V)

    def add_grid(self, P, close_u=False):
        """Quad grid P[v, u] -> triangles (optionally closing u)."""
        nv, nu = P.shape[:2]
        idx = np.arange(nv * nu).reshape(nv, nu)
        if close_u:
            idx = np.concatenate([idx, idx[:, :1]], 1)
        a, b, c, d = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]
        F = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
        self.add(P.reshape(-1, 3), F)

    def sphere(self, c, r, axes=None, scale=(1, 1, 1), nu=12, nv=7):
        th = np.linspace(0, TAU, nu, endpoint=False)
        ph = np.linspace(0, np.pi, nv)
        x = np.sin(ph)[:, None] * np.cos(th)[None]
        y = np.sin(ph)[:, None] * np.sin(th)[None]
        z = np.cos(ph)[:, None] * np.ones_like(th)[None]
        P = np.stack([x * scale[0], y * scale[1], z * scale[2]], -1) * r
        if axes is not None:
            P = P @ np.asarray(axes)
        self.add_grid(np.asarray(c) + P, close_u=True)

    def tube(self, pts, r, nseg=8):
        C = np.asarray(pts, float)
        if len(C) < 2:
            return
        T, E1, E2 = S.transport_frames(C)
        th = np.linspace(0, TAU, nseg, endpoint=False)
        P = C[:, None] + r * (np.cos(th)[None, :, None] * E1[:, None] + np.sin(th)[None, :, None] * E2[:, None])
        self.add_grid(P, close_u=True)
        self.sphere(C[0], r, nu=nseg, nv=4)
        self.sphere(C[-1], r, nu=nseg, nv=4)

    def torus(self, c, axis, R, r, nu=40, nv=10, squash=1.0, e1=None):
        d, b1, b2 = S.axis_basis(axis)
        if e1 is not None:
            b1 = unit(np.asarray(e1) - (np.asarray(e1) @ d) * d)
            b2 = np.cross(d, b1)
        th = np.linspace(0, TAU, nu, endpoint=False)
        ph = np.linspace(0, TAU, nv, endpoint=False)
        ring = np.cos(th)[:, None] * b1 + squash * np.sin(th)[:, None] * b2
        P = (np.asarray(c) + ring[:, None] * (R + r * np.cos(ph))[None, :, None]
             + d * (r * np.sin(ph))[None, :, None])
        nu_, nv_ = P.shape[:2]
        idx = np.arange(nu_ * nv_).reshape(nu_, nv_)
        idx = np.concatenate([idx, idx[:1]], 0)
        idx = np.concatenate([idx, idx[:, :1]], 1)
        a, b, cc, dd = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]
        F = np.concatenate([np.stack([a, b, cc], -1).reshape(-1, 3), np.stack([a, cc, dd], -1).reshape(-1, 3)])
        self.add(P.reshape(-1, 3), F)

    def lathe(self, top, axis, profile, nseg=18):
        """Surface of revolution: profile = [(radius, distance along axis from top)], closed at both ends."""
        d, e1, e2 = S.axis_basis(axis)
        prof = np.asarray(profile, float)
        th = np.linspace(0, TAU, nseg, endpoint=False)
        ring = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
        P = np.asarray(top) + prof[:, 1, None, None] * d + prof[:, 0, None, None] * ring[None]
        self.add_grid(P, close_u=True)

    def result(self):
        if not self.V:
            return np.zeros((0, 3)), np.zeros((0, 3), np.int64)
        return np.concatenate(self.V), np.concatenate(self.F)


class Set:
    """Meshes of one piece of jewellery split by material."""

    def __init__(self):
        self.m = {}

    def __getitem__(self, material):
        return self.m.setdefault(material, Mesh())


def beads_on(path, spacing):
    """Points evenly spaced along a polyline."""
    path = np.asarray(path, float)
    n = max(int(np.linalg.norm(np.diff(path, axis=0), axis=1).sum() / spacing) + 1, 2)
    return S.resample_path(path, n)[0]


# --------------------------------------------------------------------------------------------
# surfaces


class Surface:
    """Point cloud with outward normals (body verts, garment grids): projection and clearance."""

    def __init__(self, pts, nrm):
        self.p = np.asarray(pts, float).reshape(-1, 3)
        self.n = unit(np.asarray(nrm, float).reshape(-1, 3))
        self.tree = cKDTree(self.p)

    def project(self, q, offset=0.0, iters=3):
        """Onto the local tangent plane of the nearest point, `offset` metres out."""
        q = np.array(q, float).reshape(-1, 3)
        for _ in range(iters):
            _, i = self.tree.query(q)
            s = np.sum((q - self.p[i]) * self.n[i], axis=1)
            q = q - (s - offset)[:, None] * self.n[i]
        return q

    def normal(self, q):
        _, i = self.tree.query(np.asarray(q, float).reshape(-1, 3), k=4)
        return unit(self.n[i].mean(1))

    def clear(self, q, dist, iters=4):
        """Push points out to at least `dist` from the surface (along its normals)."""
        q = np.array(q, float).reshape(-1, 3)
        for _ in range(iters):
            d, i = self.tree.query(q, distance_upper_bound=0.08)
            ok = np.isfinite(d)
            if not ok.any():
                break
            s = np.sum((q[ok] - self.p[i[ok]]) * self.n[i[ok]], axis=1)
            need = np.clip(dist - s, 0, None) * (s > -0.03)
            q[ok] += self.n[i[ok]] * need[:, None]
        return q

    def gap(self, q, reach=0.03):
        """Signed distance-ish of points to the surface (nearest point's tangent plane); inf beyond `reach`."""
        q = np.asarray(q, float).reshape(-1, 3)
        d, i = self.tree.query(q, distance_upper_bound=reach)
        out = np.full(len(q), np.inf)
        ok = np.isfinite(d)
        out[ok] = np.sum((q[ok] - self.p[i[ok]]) * self.n[i[ok]], axis=1)
        return out


def ring_tube(mesh, loop, axis, r, nv=8):
    """Closed tube of radius r along a closed loop around `axis` (a bangle that follows the wrist)."""
    loop = np.asarray(loop, float)
    c = loop.mean(0)
    radial = loop - c
    radial = unit(radial - np.outer(radial @ axis, axis))
    ph = np.linspace(0, TAU, nv, endpoint=False)
    P = loop[:, None] + r * (np.cos(ph)[None, :, None] * axis + np.sin(ph)[None, :, None] * radial[:, None])
    n_l, n_p = P.shape[:2]
    idx = np.arange(n_l * n_p).reshape(n_l, n_p)
    idx = np.concatenate([idx, idx[:1]], 0)
    idx = np.concatenate([idx, idx[:, :1]], 1)
    a, b, cc, d = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]
    mesh.add(P.reshape(-1, 3), np.concatenate([np.stack([a, b, cc], -1).reshape(-1, 3),
                                               np.stack([a, cc, d], -1).reshape(-1, 3)]))


def body_surface(who, mask=None):
    b = S.body(who)
    m = np.ones(len(b.V), bool) if mask is None else mask
    return Surface(b.V[m], b.N[m])


def grid_surface(*grids):
    pts = [np.asarray(g, float) for g in grids]
    return Surface(np.concatenate([p.reshape(-1, 3) for p in pts]),
                   np.concatenate([S.tube_normals(p).reshape(-1, 3) for p in pts]))


def front_surface(P, lift=0.0):
    """Interpolator (x, z) -> y of the most forward surface of grid P (front half), minus lift."""
    pts = P.reshape(-1, 3)
    pts = pts[pts[:, 1] < 0]
    interp = LinearNDInterpolator(pts[:, [0, 2]], pts[:, 1])

    def y(x, z):
        best = np.full(np.shape(x), np.inf)
        for dx in (-0.012, -0.006, 0.0, 0.006, 0.012):  # rest on the most forward nearby point
            best = np.minimum(best, interp(np.asarray(x) + dx, z))
        return best - lift

    return y


def u_curve(x0, z_top, z_bot, n=60, flat=1.0, xc=0.0):
    a = np.linspace(-np.pi / 2, np.pi / 2, n)
    x = xc + x0 * np.sin(a)
    z = z_bot + (z_top - z_bot) * (1 - np.cos(a) ** flat)
    return x, z


def necklace(st, strand_path, r_big, r_small, spacing, every, big_mat, small_mat, avoid):
    """Beads along a path: every `every`-th bead a big stone, the rest small gold beads; beads kept off `avoid`."""
    C = beads_on(strand_path, spacing)
    for i, c in enumerate(C):
        big = i % every == every // 2
        r = r_big if big else r_small
        c = avoid.clear(c, r + 0.0012)[0]
        st[big_mat if big else small_mat].sphere(c, r, scale=(1, 1, 1.12) if big else (1, 1, 1))
    return C


# --------------------------------------------------------------------------------------------
# groom


def groom_jewels(model):
    out = {}
    G = S.body("groom")
    pcs = model["pieces"]
    sher = pcs["sherwani"]["points"]
    avoid = Surface(np.concatenate([G.V, sher.reshape(-1, 3), pcs["groom_sleeve_r"]["points"].reshape(-1, 3),
                                    model["sheets"]["shawl"][0].reshape(-1, 3)]),
                    np.concatenate([G.N, S.tube_normals(sher).reshape(-1, 3),
                                    S.tube_normals(pcs["groom_sleeve_r"]["points"]).reshape(-1, 3),
                                    model["sheets"]["shawl"][1].reshape(-1, 3)]))
    ysurf = front_surface(sher)
    # mala: three strands of emeralds with gold beads, pendant on the longest -------------------
    mala = Set()
    J = G.J
    z_top = S.groom_collar_base(0.5) + 0.012
    for k, (x0, drop) in enumerate(((0.070, 0.15), (0.080, 0.20), (0.090, 0.25))):  # to mid-chest
        x, z = u_curve(x0, z_top + 0.01 * k, z_top - drop, n=90, flat=0.85)
        r_big = 0.0058
        y = ysurf(x, z) - r_big - 0.002
        ok = np.isfinite(y)
        C = necklace(mala, np.stack([x[ok], y[ok], z[ok]], -1), r_big, 0.0022, 0.0086, 2, "emerald", "gold", avoid)
        if k == 2:
            bottom = C[np.argmin(C[:, 2])]
            pc = bottom + [0, -0.004, -0.032]
            pc = avoid.clear(pc, 0.008)[0]
            ax = unit(avoid.normal(pc)[0])
            mala["gold"].lathe(pc - ax * 0.004, ax, [(0.0, 0.0), (0.016, 0.0005), (0.021, 0.003), (0.020, 0.006),
                                                     (0.0, 0.007)], 28)
            mala["emerald"].sphere(pc + ax * 0.006, 0.0075, scale=(1, 1, 1))
            _, e1, e2 = S.axis_basis(ax)
            for a in np.linspace(0, TAU, 14, endpoint=False):
                mala["pearl"].sphere(pc + ax * 0.002 + 0.0245 * (np.cos(a) * e1 + np.sin(a) * e2), 0.0026)
            mala["pearl"].sphere(pc + DOWN * 0.035 + ax * 0.002, 0.0055, scale=(1, 1, 1.4))
            mala["gold"].tube([bottom, pc + DOWN * -0.022], 0.0012)
            mala["gold"].tube([pc + DOWN * 0.022, pc + DOWN * 0.028], 0.0012)
    out["mala"] = mala
    # turban: strings of pearls swagged across the front -----------------------------------
    sf = Fg.Safa()
    hf = sf.frame
    safa = Set()
    for k in range(3):
        t = np.linspace(0, 1, 60)
        X = 0.032 - 0.13 * t
        Z = sf.edge_front + 0.030 - 0.012 * k - 0.026 * np.sin(np.pi * t) + 0.028 * t
        q = np.stack([X, np.full_like(t, 0.0), Z], -1)
        on = []
        for p in q:  # march outward from the axis to the turban surface
            d = unit([p[0], 1.0, 0.0])
            ray = np.array([0, 0, p[2]]) + np.linspace(0, 0.25, 500)[:, None] * d
            hit = ray[np.argmax(sf.turban(ray) > 0)]
            on.append(hit + d * (0.0032 - 0.0003 * k))
        for c in beads_on(hf.world(np.array(on)), 0.0068):
            safa["pearl"].sphere(c, 0.0032 - 0.0003 * k)
    out["safa_pearls"] = safa
    # shawl border trims ------------------------------------------------------------------
    trim = Set()
    P, N, _ = model["sheets"]["shawl"]
    for edge, n in ((P[:, 0], N[:, 0]), (P[:, -1], N[:, -1]), (P[0], N[0]), (P[-1], N[-1])):
        for c in beads_on(edge + n * 0.001, 0.0058):
            trim["gold"].sphere(c, 0.0019, nu=8, nv=5)
    out["shawl_trim"] = trim
    return out


# --------------------------------------------------------------------------------------------
# bride


def hand_frame(b, side):
    """Wrist point, finger direction and the back-of-hand normal (the most visible side) of one hand."""
    s = "L" if side > 0 else "R"
    W, H = b.J[f"wrist.{s}"], b.J[f"hand_end.{s}"]
    along = unit(H - W)
    hm = b.mask("hand", side=side)
    hv, hn = b.V[hm], b.N[hm]
    t = (hv - W) @ along
    palm = (t > 0.02) & (t < 0.07)
    # back of the hand: the side of the palm area that faces the viewer (front and up)
    n = hn[palm]
    view = unit([0, -0.7, 0.7])
    k = n[n @ view > 0.3].sum(0)
    back = unit(k - (k @ along) * along)
    return W, along, back, hv, hn


def finger_rings(b, side, W, along, hv):
    """Ring placements on the index, middle and ring fingers: centre, axis, radius."""
    t = (hv - W) @ along
    band = hv[(t > 0.085) & (t < 0.115)]
    if len(band) < 20:
        return []
    cen, lab = kmeans2(band, 4, seed=3, minit="++")
    rings = []
    for i in range(4):
        pts = band[lab == i]
        if len(pts) < 6:
            continue
        c = pts.mean(0)
        u, s, vt = np.linalg.svd(pts - c)
        ax = vt[0] if vt[0] @ along > 0 else -vt[0]
        r = np.percentile(np.linalg.norm((pts - c) - np.outer((pts - c) @ ax, ax), axis=1), 90)
        rings.append((c, ax, r))
    # keep the three fingers nearest the hand's centre line (skip the little finger)
    rings.sort(key=lambda x: np.linalg.norm(np.cross(x[0] - W, along)))
    return rings[:3]


def bride_jewels(model):
    out = {}
    B = S.body("bride")
    J = B.J
    hf = B.head
    lm = B.landmarks
    hair = B.hair
    skin = body_surface("bride")
    head_cloud = Surface(np.concatenate([B.V] + ([hair[0]] if hair is not None else [])),
                         np.concatenate([B.N] + ([hair[1]] if hair is not None else [])))
    st = Set()

    def hw(q):
        return hf.world(np.asarray(q, float))

    # maang tikka: chain along the parting from under the veil edge, pendant on the forehead ----------
    top = S.veil_hairline(np.array([0.5]))[0]
    q = np.stack([np.zeros(14), np.linspace(top[1], lm["forehead"][1] - 0.004, 14),
                  np.linspace(top[2] - 0.006, lm["forehead"][2] + 0.016, 14)], -1)
    chain_pts = head_cloud.project(hw(q), offset=0.0018)
    for c in beads_on(chain_pts, 0.0042):
        st["gold"].sphere(c, 0.0016, nu=8, nv=5)
    pend = skin.project(hw(lm["forehead"] + [0, 0, 0.004]), offset=0.0006)[0]
    n = skin.normal(pend)[0]
    st["gold"].lathe(pend, n, [(0.0, 0.0), (0.0085, 0.0004), (0.010, 0.002), (0.0095, 0.0035), (0.0, 0.0045)], 26)
    _, e1, e2 = S.axis_basis(n)
    for a in np.linspace(0, TAU, 12, endpoint=False):
        st["pearl"].sphere(pend + n * 0.003 + 0.0115 * (np.cos(a) * e1 + np.sin(a) * e2), 0.0016, nu=8, nv=5)
    st["ruby"].sphere(pend + n * 0.005, 0.0042)
    st["pearl"].sphere(skin.clear(pend + DOWN * 0.016, 0.004)[0], 0.003, scale=(1, 1, 1.4))
    # jhumkas from the earlobes ------------------------------------------------------------
    for tag, sx in (("L", 1), ("R", -1)):
        lobe = hw(lm[f"earlobe.{tag}"])
        stud = skin.project(lobe, offset=0.003)[0]
        st["gold"].sphere(stud, 0.0042)
        st["ruby"].sphere(stud + skin.normal(stud)[0] * 0.003, 0.0022)
        top = stud + DOWN * 0.006
        st["gold"].lathe(top, DOWN, [(0.0, 0.0), (0.004, 0.001), (0.006, 0.006), (0.0095, 0.015), (0.0115, 0.022),
                                     (0.011, 0.024), (0.0, 0.024)], 24)
        _, e1, e2 = S.axis_basis(DOWN)
        for a in np.linspace(0, TAU, 14, endpoint=False):
            p = top + DOWN * 0.0255 + 0.0108 * (np.cos(a) * e1 + np.sin(a) * e2)
            st["pearl"].sphere(p, 0.0016, nu=8, nv=5)
            st["gold"].sphere(p + DOWN * 0.004, 0.0012, nu=8, nv=5)
        st["emerald"].sphere(top + DOWN * 0.029, 0.0028)
    # nath: hoop through the left nostril, beads on the lower arc, chain to the hair ------------
    nose = lm["nose"]
    nost = skin.project(hw(nose + [0.012, -0.012, -0.007]), offset=0.0)[0]
    a_dir = unit(hf.dir_world([0.75, 0.35, 0.0]))
    b_dir = DOWN
    R = 0.019
    centre = nost + b_dir * R + a_dir * 0.004
    t = np.linspace(-0.42 * np.pi, 1.42 * np.pi, 80)
    hoop = centre + R * (np.sin(t)[:, None] * a_dir - np.cos(t)[:, None] * b_dir)
    hoop = skin.clear(hoop, 0.0012)
    st["gold"].tube(hoop, 0.00085, nseg=8)
    for tt in np.linspace(0.30 * np.pi, 0.95 * np.pi, 9):
        p = centre + (R + 0.0005) * (np.sin(tt) * a_dir - np.cos(tt) * b_dir)
        st["pearl"].sphere(skin.clear(p, 0.002)[0], 0.0018, nu=8, nv=5)
    st["ruby"].sphere(centre + R * (np.sin(0.62 * np.pi) * a_dir - np.cos(0.62 * np.pi) * b_dir) + b_dir * 0.004,
                      0.0028, scale=(1, 1, 1.3))
    hook = centre + R * (np.sin(0.45 * np.pi) * a_dir - np.cos(0.45 * np.pi) * b_dir)
    hair_pt = head_cloud.project(hw(lm["ear.L"] + [-0.006, 0.020, 0.040]), offset=0.002)[0]
    mid = (hook + hair_pt) / 2 + DOWN * 0.016
    sag = skin.clear(S.catmull_rom(np.array([hook, mid, hair_pt]), 40), 0.002)
    for c in beads_on(sag, 0.0032):
        st["gold"].sphere(c, 0.0012, nu=8, nv=5)
    # choker -------------------------------------------------------------------------------
    nt = S.neck_table("bride")
    zc = J["neck"][2] + 0.032
    cx, cy = nt.centre(zc)
    ang = np.linspace(-0.62, 0.62, 17)  # around the front (u = 0.5 is the front)
    for i, ua in enumerate(0.5 + ang * 0.5):
        p = nt.point(np.array([ua]), np.array([zc]), extra=0.0045)[0]
        dirn = unit(np.array([p[0] - cx, p[1] - cy, 0.0]))
        p = skin.clear(p, 0.004)[0]
        axes = np.stack([unit(np.cross([0, 0, 1.0], dirn)), dirn, [0, 0, 1.0]])
        st["emerald"].sphere(p, 0.0058, axes=axes, scale=(1, 0.55, 1.25))
        st["gold"].sphere(p + dirn * 0.001 + DOWN * 0.012, 0.0028, scale=(1, 1, 1.35))
        if i % 2 == 0:
            st["pearl"].sphere(p + dirn * 0.002 + DOWN * 0.0195, 0.0019, nu=8, nv=5)
    for dz, rr in ((0.008, 0.0025), (-0.008, 0.0035)):
        ring = nt.point(0.5 + np.linspace(-0.33, 0.33, 60), np.full(60, zc + dz), extra=0.0045 + rr)
        st["gold"].tube(skin.clear(ring, 0.003), 0.0016)
    # rani haar: layered strands on the choli ------------------------------------------------
    choli = model["pieces"]["choli"]["points"]
    avoid = Surface(np.concatenate([B.V, choli.reshape(-1, 3)]),
                    np.concatenate([B.N, S.tube_normals(choli).reshape(-1, 3)]))
    ysurf = front_surface(choli)
    z0 = J["neck"][2] - 0.005
    layers = [(0.062, 0.075, 0.0024), (0.070, 0.115, 0.0026), (0.078, 0.155, 0.0024), (0.086, 0.195, 0.0028),
              (0.094, 0.235, 0.0025)]
    strands = []
    for k, (x0, drop, r) in enumerate(layers):
        x, z = u_curve(x0, z0, z0 - drop, n=90, flat=0.9 + 0.05 * k)
        y = ysurf(x, z) - r - 0.0012
        ok = np.isfinite(y)
        path = np.stack([x[ok], y[ok], z[ok]], -1)
        C = necklace(st, path, r * 1.6, r, 2.3 * r, 5, "emerald" if k % 2 else "pearl", "gold", avoid)
        strands.append(C)
        if k in (1, 3, 4):
            bottom = C[np.argmin(C[:, 2])]
            n = avoid.normal(bottom)[0]
            st["gold"].lathe(bottom + n * 0.003 + DOWN * 0.004, unit(DOWN - n * 0.15),
                             [(0.0, 0.0), (0.008, 0.004), (0.011, 0.012), (0.008, 0.020), (0.0, 0.026)], 20)
            st["emerald"].sphere(bottom + n * 0.008 + DOWN * 0.016, 0.004, scale=(1, 1, 1.3))
    for k in range(len(strands) - 1):  # satlada net: short links between neighbouring layers
        A, Bs = strands[k], strands[k + 1]
        for xs in np.linspace(-0.05, 0.05, 6):
            pa = A[np.argmin(np.abs(A[:, 0] - xs) + 10 * (A[:, 2] > z0 - 0.01))]
            pb = Bs[np.argmin(np.abs(Bs[:, 0] - xs) + 10 * (Bs[:, 2] > z0 - 0.01))]
            if pa[2] - pb[2] > 0.01:
                st["gold"].tube([pa, pb], 0.0009, nseg=6)
    out["bride_set"] = st
    out["bride_hands"] = bride_hand_jewels(model)
    out.update(bride_cloth_jewels(model))
    return out


def bride_hand_jewels(model):
    """Bangles round the wrists, haath phool and rings on the hands."""
    B = S.body("bride")
    st = Set()
    pcs = model["pieces"]
    cloth = [pcs[k]["points"] for k in ("choli", "skirt")]
    for side in (-1, 1):
        s = "L" if side > 0 else "R"
        E, W = B.J[f"elbow.{s}"], B.J[f"wrist.{s}"]
        axv = unit(W - E)
        own = B.mask("arm", "hand", side=side)
        other = B.mask("arm", "hand", side=-side)
        other_hand = Surface(B.V[other], B.N[other])
        behind = Surface(np.concatenate([B.V[~own & ~other]] + [c.reshape(-1, 3) for c in cloth]),
                         np.concatenate([B.N[~own & ~other]] + [S.tube_normals(c).reshape(-1, 3) for c in cloth]))
        sleeve = pcs[f"bride_sleeve_{s.lower()}"]["points"]
        sleeve_end = sleeve[-1, :-1].mean(0)
        arm = B.V[own]
        _, e1, e2 = S.axis_basis(axv)
        th = (np.arange(48) + 0.5) / 48 * TAU
        dirs = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
        placed = 0
        for i in range(20):
            sb = 0.010 + 0.0050 * i
            c = W - axv * sb
            if (c - sleeve_end) @ axv < 0.006:  # stop short of the sleeve's cuff
                break
            rel = arm - c
            sl = np.abs(rel @ axv) < 0.010
            if sl.sum() < 8:
                continue
            q = rel[sl] - np.outer(rel[sl] @ axv, axv)
            x, y = q @ e1, q @ e2
            mid = 0.5 * (x.min() + x.max()) * e1 + 0.5 * (y.min() + y.max()) * e2  # centre of the wrist section
            c, q = c + mid, q - mid
            a = np.arctan2(q @ e2, q @ e1) % TAU
            rad = np.full(48, np.nan)
            np.fmax.at(rad, (a / TAU * 48).astype(int) % 48, np.linalg.norm(q, axis=1))
            ok = np.isfinite(rad)
            rad = np.interp(np.arange(48), np.nonzero(ok)[0], rad[ok], period=48)
            rad = np.max(np.stack([np.roll(rad, k) for k in (-2, -1, 0, 1, 2)]), 0)  # a bangle can't dip in
            rad = np.convolve(np.r_[rad[-3:], rad, rad[:3]], np.ones(7) / 7, "valid")
            kada = i % 6 == 0
            r = 0.0034 if kada else 0.0021 + 0.0005 * (i % 3 == 0)
            loop = c + dirs * (rad + r + 0.0012)[:, None]
            outer = c + dirs * (rad + 2 * r + 0.0012)[:, None]
            # the other hand must stay clear; against the waist a bangle may press in a little (behind the arm)
            if other_hand.gap(outer).min() < 0.001 or behind.gap(outer).min() < -0.012:
                continue
            ring_tube(st["gold" if kada or i % 2 == 0 else "ruby"], loop, axv, r)
            if kada:
                for p, d in zip(loop[::2], dirs[::2]):
                    st["ruby"].sphere(p + d * r, 0.0013, nu=8, nv=5)
            placed += 1
        log(f"  bangles {s}: {placed}")
        # haath phool on the back of the hand, chains to rings and the wrist
        W0, along, back, hv, hn = hand_frame(B, side)
        hand = Surface(hv, hn)
        centre = hand.project(W0 + along * 0.050 + back * 0.03, offset=0.0015)[0]
        nrm = hand.normal(centre)[0]
        st["gold"].lathe(centre, nrm, [(0.0, 0.0), (0.009, 0.0005), (0.0105, 0.0025), (0.0, 0.004)], 24)
        st["ruby"].sphere(centre + nrm * 0.004, 0.0035)
        _, f1, f2 = S.axis_basis(nrm)
        for a in np.linspace(0, TAU, 10, endpoint=False):
            st["pearl"].sphere(centre + nrm * 0.0025 + 0.0128 * (np.cos(a) * f1 + np.sin(a) * f2), 0.0017, nu=8, nv=5)
        for c, ax, r in finger_rings(B, side, W0, along, hv):
            st["gold"].torus(c, ax, r + 0.0012, 0.0011, nu=28, nv=8)
            top = hand.project(c + back * 0.02, offset=0.0012)[0]
            st["emerald"].sphere(top, 0.0022)
            path = hand.project(S.catmull_rom(np.array([centre, 0.5 * (centre + top) + back * 0.01, top]), 24),
                                offset=0.0012)
            for p in beads_on(path, 0.0026):
                st["gold"].sphere(p, 0.0010, nu=6, nv=4)
        wrist_pt = hand.project(W0 + along * 0.008 + back * 0.03, offset=0.0012)[0]
        for p in beads_on(hand.project(S.catmull_rom(np.array([centre, 0.5 * (centre + wrist_pt) + back * 0.01,
                                                                    wrist_pt]), 20), offset=0.0012), 0.0026):
            st["gold"].sphere(p, 0.0010, nu=6, nv=4)
    return st


def bride_cloth_jewels(model):
    """Latkans on the second dupatta, bead trims on the veil and dupatta edges."""
    out = {}
    P, N, _ = model["sheets"]["dupatta"]
    lat = Set()
    # the long edge that hangs lower at the end carries the latkans
    col = 0 if P[-1, 0, 2] < P[-1, -1, 2] else -1
    edge, nrm_edge = P[:, col], N[:, col]
    s_idx = np.linspace(int(0.42 * len(edge)), len(edge) - 3, 13).astype(int)
    for i in s_idx:
        top = edge[i] + nrm_edge[i] * 0.004
        hang = unit(DOWN + nrm_edge[i] * 0.25)
        string_end = top + hang * 0.026
        lat["gold"].tube([top, string_end], 0.0010, nseg=6)
        lat["pearl"].sphere(string_end, 0.0030)
        lat["gold"].lathe(string_end + hang * 0.002, hang, [(0.0, 0.0), (0.004, 0.002), (0.006, 0.008),
                                                            (0.0092, 0.016), (0.0098, 0.019), (0.0, 0.019)], 20)
        _, e1, e2 = S.axis_basis(hang)
        for a in np.linspace(0, TAU, 10, endpoint=False):
            lat["gold"].sphere(string_end + hang * 0.0215 + 0.0094 * (np.cos(a) * e1 + np.sin(a) * e2), 0.0013,
                               nu=8, nv=5)
        lat["ruby"].sphere(string_end + hang * 0.025, 0.0024)
    out["latkans"] = lat
    trim = Set()
    for c in (0, -1):
        for p in beads_on(P[:, c] + N[:, c] * 0.001, 0.0058):
            trim["gold"].sphere(p, 0.0019, nu=8, nv=5)
    VP, VN, _ = model["sheets"]["veil"]
    for edge, n in ((VP[0], VN[0]), (VP[:, 0], VN[:, 0]), (VP[:, -1], VN[:, -1])):
        keep = np.r_[True, np.linalg.norm(np.diff(edge, axis=0), axis=1) > 1e-6]  # collapsed rows
        for p in beads_on(edge[keep] + n[keep] * 0.001, 0.0062):
            trim["gold"].sphere(p, 0.0021, nu=8, nv=5)
    out["veil_trim"] = trim
    return out


# --------------------------------------------------------------------------------------------


def save(name, who, mesh):
    V, F = mesh.result()
    if len(F) == 0:
        return
    V = S.place(V, who)
    np.savez_compressed(os.path.join(OUT, f"jewel_{name}.npz"), verts=V.astype(np.float32), faces=F.astype(np.int32))
    log(f"jewel_{name}: {len(V)} verts, {len(F)} tris")
    return f"jewel_{name}.npz"


def main():
    model = S.model()
    written = set()
    for who, sets in (("groom", groom_jewels(model)), ("bride", bride_jewels(model))):
        for piece, st in sets.items():
            for material, mesh in st.m.items():
                written.add(save(f"{piece}__{material}", who, mesh))
    for f in os.listdir(OUT):  # stale outputs (old per-figure files, pieces no longer made)
        if f.startswith("jewel_") and f.endswith(".npz") and f not in written:
            os.remove(os.path.join(OUT, f))
            log(f"removed stale {f}")


if __name__ == "__main__":
    main()
