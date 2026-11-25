"""Parametric geometry for the bride & groom plaster statue (pure numpy, no Blender).

Shared by textures.py (system Python: embroidery height maps need the same surfaces for masks)
and build_statue.py (Blender: builds meshes from these grids).

Conventions: metres, Z up, figures face -Y. Every piece is a grid of points P[v, u] with
u, v in [0, 1]. u runs around (or across) the piece, v runs along it. A piece's texture,
if any, is addressed by the same (u, v): image x = u, image y = v (v = 0 at the bottom row).
"""

import numpy as np

TAU = 2 * np.pi
BRIDE_X = -0.40
GROOM_X = 0.40


# --------------------------------------------------------------------------------------------
# helpers


def hermite(xs, ys, x):
    """Smooth monotone-ish cubic through (xs, ys), clamped at the ends."""
    xs = np.asarray(xs, float)
    ys = np.asarray(ys, float)
    x = np.clip(np.asarray(x, float), xs[0], xs[-1])
    m = np.gradient(ys, xs)
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    h = xs[i + 1] - xs[i]
    t = (x - xs[i]) / h
    t2, t3 = t * t, t * t * t
    return (
        (2 * t3 - 3 * t2 + 1) * ys[i]
        + (t3 - 2 * t2 + t) * h * m[i]
        + (-2 * t3 + 3 * t2) * ys[i + 1]
        + (t3 - t2) * h * m[i + 1]
    )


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


def superellipse(theta, a, b, n):
    c, s = np.cos(theta), np.sin(theta)
    return a * np.sign(c) * np.abs(c) ** (2 / n), b * np.sign(s) * np.abs(s) ** (2 / n)


def around(u):
    """Angle for u in [0, 1]: seam at the back (+Y), counter-clockwise seen from above."""
    return np.pi / 2 + TAU * u


def grid(nu, nv):
    u = np.linspace(0, 1, nu + 1)
    v = np.linspace(0, 1, nv + 1)
    return np.meshgrid(u, v)  # U[v, u], V[v, u]


def stack(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), -1)


def perimeter(a, b, n, samples=256):
    t = np.linspace(0, TAU, samples + 1)
    x, y = superellipse(t[:, None], a, b, n)
    return np.hypot(np.diff(x, axis=0), np.diff(y, axis=0)).sum(0)


# --------------------------------------------------------------------------------------------
# bride


SKIRT_TOP = 1.03
SKIRT_THICK = 0.012
_sk_fold_phase = periodic_noise(11)
_sk_fold_amp = periodic_noise(12)
_sk_fold_twist = periodic_noise(13)
SKIRT_FOLDS = 26


def skirt_h(z):
    """0 at the waist, 1 at the hem."""
    return np.clip((SKIRT_TOP - z) / SKIRT_TOP, 0, 1)


def skirt_radius(z):
    return 0.155 + 0.405 * skirt_h(z) ** 0.72


def skirt_fold_rel(z):
    """Relative fold depth (fraction of the radius)."""
    h = skirt_h(z)
    return 0.004 + 0.075 * h**1.3


def skirt_fold(u, z):
    """Fold profile in [-1, 1] around the skirt; folds twist slightly toward the hem."""
    h = skirt_h(z)
    arg = TAU * (SKIRT_FOLDS * u + 0.35 * _sk_fold_phase(u)) + 0.9 * _sk_fold_twist(u) * h
    c = np.cos(arg)
    return np.sign(c) * np.abs(c) ** 0.7 * (0.8 + 0.25 * _sk_fold_amp(u))


def skirt_envelope(z, d):
    """Distance from the bride's axis, in horizontal direction d, just outside the fold crests."""
    h = skirt_h(z)
    r = skirt_radius(z)
    blend = smoothstep(0.0, 0.25, h)
    grow = 1 + 1.1 * skirt_fold_rel(z)
    rx = (0.158 + (r - 0.158) * blend) * grow + 0.008
    ry = (0.118 + (r - 0.118) * blend) * grow + 0.008
    return 1 / np.sqrt((d[0] / rx) ** 2 + (d[1] / ry) ** 2)


def skirt_point(u, z, inset=0.0):
    h = skirt_h(z)
    r = skirt_radius(z)
    blend = smoothstep(0.0, 0.25, h)  # waist is an ellipse matching the torso, flares to a circle
    rx = (0.158 + (r - 0.158) * blend) * (1 + skirt_fold_rel(z) * skirt_fold(u, z)) - inset
    ry = (0.118 + (r - 0.118) * blend) * (1 + skirt_fold_rel(z) * skirt_fold(u, z)) - inset
    t = around(u)
    return stack(BRIDE_X + rx * np.cos(t), ry * np.sin(t), z)


def skirt_z(u, v):
    """v = 0 at the hem, 1 at the waist; the hem lifts a little at the fold crests."""
    z = v * SKIRT_TOP
    return z + (1 - v) ** 6 * 0.014 * (skirt_fold(u, 0.0) + 1) / 2


def piece_skirt(nu=256, nv=96):
    U, V = grid(nu, nv)
    return skirt_point(U, skirt_z(U, V))


def piece_skirt_inner(nu=256, nv=16):
    """Inside of the skirt: follows the hem, then closes like the inside of a bell."""
    U, V = grid(nu, nv)
    z_hem = skirt_z(U, 0 * V)
    z = z_hem + V * (0.85 - z_hem)
    pts = skirt_point(U, z, inset=SKIRT_THICK)
    close = 1 - smoothstep(0.3, 1.0, V)
    pts[..., 0] = BRIDE_X + (pts[..., 0] - BRIDE_X) * close
    pts[..., 1] *= close
    return pts


def piece_rim(outer_ring, inner_ring, rows=3, bulge=0.004, down=np.array([0, 0, -1.0])):
    """Rounded strip joining two rings (hem of a garment and its inner shell)."""
    t = np.linspace(0, 1, rows + 1)[:, None, None]
    pts = outer_ring[None] * (1 - t) + inner_ring[None] * t
    return pts + down * bulge * np.sin(np.pi * t)


# torso profiles: z, half-width a, half-depth b
BRIDE_TORSO = dict(
    z=[0.98, 1.03, 1.12, 1.22, 1.30, 1.36, 1.40, 1.425, 1.445],
    a=[0.150, 0.150, 0.155, 0.165, 0.172, 0.186, 0.180, 0.135, 0.064],
    b=[0.110, 0.110, 0.118, 0.128, 0.122, 0.108, 0.094, 0.075, 0.058],
    n=2.5,
)
CHOLI_HEM = 1.155


def torso_ab(profile, z):
    return hermite(profile["z"], profile["a"], z), hermite(profile["z"], profile["b"], z)


def bride_neckline_value(x, y, z):
    """< 1 inside the open neckline (front deeper than back)."""
    front = (x / 0.085) ** 2 + ((z - 1.445) / 0.13) ** 2
    back = (x / 0.08) ** 2 + ((z - 1.445) / 0.085) ** 2
    return np.where(y < 0, front, back)


def choli_mask(x, y, z):
    """1 on the choli (blouse), 0 on the bare mannequin; ~2 mm soft edges."""
    hem = smoothstep(-0.002, 0.002, z - CHOLI_HEM)
    neck = smoothstep(-0.02, 0.02, bride_neckline_value(x, y, z) - 1)
    return hem * neck


def bride_torso_point(u, z, with_choli=True):
    a, b = torso_ab(BRIDE_TORSO, z)
    t = around(u)
    x, y = superellipse(t, a, b, BRIDE_TORSO["n"])
    # bust
    for side in (-1, 1):
        g = np.exp(-(((x - side * 0.085) / 0.06) ** 2) - ((z - 1.235) / 0.06) ** 2)
        y = y - np.where(y < 0, 0.035 * g, 0)
    if with_choli:
        m = choli_mask(x, y, z)
        r = np.hypot(x, y) + 1e-9
        x = x + 0.004 * m * x / r
        y = y + 0.004 * m * y / r
    return stack(BRIDE_X + x, y, z)


def bride_torso_z(v):
    return BRIDE_TORSO["z"][0] + v * (BRIDE_TORSO["z"][-1] - BRIDE_TORSO["z"][0])


def piece_bride_torso(nu=128, nv=96):
    U, V = grid(nu, nv)
    return bride_torso_point(U, bride_torso_z(V))


def piece_neck(cx, profile_z, profile_r, nu=48, nv=24):
    """Mannequin neck stump: revolved profile ending on the axis (closed top)."""
    U, V = grid(nu, nv)
    z = hermite(np.linspace(0, 1, len(profile_z)), profile_z, V)
    r = hermite(np.linspace(0, 1, len(profile_r)), profile_r, V)
    t = around(U)
    return stack(cx + r * np.cos(t), r * np.sin(t) * 0.92, z)


def axis_basis(direction):
    """Unit axis d and two perpendicular unit vectors; e1 stays horizontal when possible."""
    d = np.asarray(direction, float)
    d = d / np.linalg.norm(d)
    ref = np.array([0, 0, 1.0]) if abs(d[2]) < 0.9 else np.array([0, 1.0, 0])
    e1 = np.cross(d, ref)
    e1 /= np.linalg.norm(e1)
    return d, e1, np.cross(e1, d)


def piece_tube(center, direction, length0, length1, r0, r1, squash=0.9, nu=48, nv=14, roll=0.0):
    """Short tube (sleeve / cap stub) around an axis; v runs from length0 to length1."""
    d, e1, e2 = axis_basis(direction)
    U, V = grid(nu, nv)
    s = length0 + V * (length1 - length0)
    r = r0 + (r1 - r0) * V
    t = TAU * U + roll
    off = (np.cos(t)[..., None] * e1 + squash * np.sin(t)[..., None] * e2) * r[..., None]
    return np.asarray(center) + s[..., None] * d + off


def piece_disc(center, direction, radius, squash=0.9, nu=48, nv=6, dome=0.003, roll=0.0):
    """Closing plate; v runs from the rim (0) to the centre (1)."""
    d, e1, e2 = axis_basis(direction)
    U, V = grid(nu, nv)
    t = TAU * U + roll
    rr = radius * (1 - V)
    off = (np.cos(t)[..., None] * e1 + squash * np.sin(t)[..., None] * e2) * rr[..., None]
    return np.asarray(center) + off + d * (dome * (1 - (1 - V) ** 2))[..., None]


def tube_radius_at(sleeve, length):
    """Radius of a piece_tube sleeve at a distance along its axis (so cap plates meet the wall)."""
    f = (length - sleeve["l0"]) / (sleeve["l1"] - sleeve["l0"])
    return sleeve["r0"] + (sleeve["r1"] - sleeve["r0"]) * f


BRIDE_SLEEVE = dict(r0=0.060, r1=0.068, l0=-0.03, l1=0.072)


def bride_sleeve_axis(side):
    center = np.array([BRIDE_X + side * 0.168, 0.0, 1.335])
    direction = np.array([side * 1.0, 0.0, -0.55])
    return center, direction / np.linalg.norm(direction)


# ---- draped cloth (dupatta / stole)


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


def drape(control, normals, widths, curv_radius, n_s, n_c, pleats, pleat_amp, seed):
    """Cloth strip along a control path. Returns centre-surface grid P[s, c] and normals N[s, c].

    widths / curv_radius / pleat_amp are given per control point and interpolated.
    The strip bends around the body (curv_radius) and carries soft pleats across its width.
    """
    C = catmull_rom(control, n_s)
    k = np.linspace(0, 1, len(control))
    s = np.linspace(0, 1, n_s)
    Nraw = np.stack([np.interp(s, k, np.asarray(normals)[:, j]) for j in range(3)], -1)
    w = np.interp(s, k, widths)
    R = np.interp(s, k, curv_radius)
    A = np.interp(s, k, pleat_amp)
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    B = np.cross(T, Nraw)
    B /= np.linalg.norm(B, axis=1, keepdims=True)
    N = np.cross(B, T)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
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
    """Two faces of a cloth strip plus the four edge strips. Returns dict name->grid, facing."""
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


def bride_dupatta():
    """Over the bride's right shoulder (-X), short front fall, long fall down the back over the skirt."""
    bx = BRIDE_X
    ctrl, nrm, wid, cur, amp = [], [], [], [], []

    def add(p, n, w, r, a):
        ctrl.append(p)
        nrm.append(n)
        wid.append(w)
        cur.append(r)
        amp.append(a)

    add([bx - 0.120, -0.188, 1.02], [-0.15, -1, 0], 0.20, 0.30, 0.006)
    add([bx - 0.115, -0.188, 1.18], [-0.15, -1, 0], 0.17, 0.30, 0.005)
    add([bx - 0.108, -0.125, 1.375], [-0.10, -0.8, 0.6], 0.12, 0.20, 0.004)
    add([bx - 0.100, -0.040, 1.442], [0, -0.2, 1], 0.085, 0.15, 0.004)
    add([bx - 0.100, 0.035, 1.442], [0, 0.2, 1], 0.085, 0.15, 0.004)
    add([bx - 0.110, 0.110, 1.37], [-0.15, 0.8, 0.5], 0.13, 0.20, 0.005)
    add([bx - 0.125, 0.140, 1.20], [-0.25, 1, 0], 0.20, 0.22, 0.006)
    for z, beta in [(1.00, 38), (0.75, 33), (0.50, 30), (0.25, 28), (0.05, 27)]:
        bt = np.radians(beta)
        d = np.array([-np.sin(bt), np.cos(bt)])
        r = skirt_envelope(z, d)
        add([bx + d[0] * r, d[1] * r, z], [d[0], d[1], 0], 0.26 + 0.18 * (1 - z), r, 0.006 + 0.008 * (1 - z))
    P, N = drape(ctrl, nrm, wid, cur, n_s=170, n_c=26, pleats=4.5, pleat_amp=np.asarray(amp) * 2.4, seed=21)
    return P, N, np.interp(np.linspace(0, 1, P.shape[0]), np.linspace(0, 1, len(wid)), wid)


# --------------------------------------------------------------------------------------------
# groom


GROOM_KURTA = dict(
    z=[0.55, 0.75, 0.95, 1.05, 1.25, 1.40, 1.48, 1.52, 1.545],
    a=[0.255, 0.218, 0.190, 0.176, 0.196, 0.206, 0.214, 0.150, 0.068],
    b=[0.180, 0.158, 0.136, 0.126, 0.136, 0.126, 0.106, 0.080, 0.062],
    n=2.4,
)
KURTA_HEM = 0.55
_ku_phase = periodic_noise(31)
PLACKET_HALF = 0.018
PLACKET_Z = (1.02, 1.528)


def kurta_fold(u, z):
    h = np.clip((1.0 - z) / 0.45, 0, 1)
    c = np.cos(TAU * (16 * u + 0.3 * _ku_phase(u)))
    return 0.028 * h**1.4 * np.sign(c) * np.abs(c) ** 0.8


def placket_mask(x, y, z):
    across = 1 - smoothstep(PLACKET_HALF - 0.0015, PLACKET_HALF + 0.0015, np.abs(x))
    along = smoothstep(PLACKET_Z[0] - 0.002, PLACKET_Z[0] + 0.002, z)
    return across * along * (y < 0)


def kurta_point(u, z, inset=0.0, with_placket=True):
    a, b = torso_ab(GROOM_KURTA, z)
    t = around(u)
    f = 1 + kurta_fold(u, z)
    x, y = superellipse(t, a * f - inset, b * f - inset, GROOM_KURTA["n"])
    if with_placket:
        m = placket_mask(x, y, z)
        y = y - 0.0025 * m
    return stack(GROOM_X + x, y, z)


def kurta_z(v):
    return KURTA_HEM + v * (GROOM_KURTA["z"][-1] - KURTA_HEM)


def piece_kurta(nu=120, nv=112):
    U, V = grid(nu, nv)
    return kurta_point(U, kurta_z(V))


def piece_kurta_inner(nu=120, nv=16):
    U, V = grid(nu, nv)
    z = KURTA_HEM + V * 0.33
    pts = kurta_point(U, z, inset=0.006, with_placket=False)
    close = 1 - smoothstep(0.35, 1.0, V)
    pts[..., 0] = GROOM_X + (pts[..., 0] - GROOM_X) * close
    pts[..., 1] *= close
    return pts


def kurta_front_y(z):
    a, b = torso_ab(GROOM_KURTA, z)
    return -b * (1 + kurta_fold(0.5, z)) - 0.0025


COLLAR = dict(z0=1.526, z1=1.568, gap_deg=7.0)


def collar_point(u, v, inset=0.0):
    gap = np.radians(COLLAR["gap_deg"])
    t = -np.pi / 2 + gap + u * (TAU - 2 * gap)  # starts right of the front opening, around the back
    z = COLLAR["z0"] + v * (COLLAR["z1"] - COLLAR["z0"])
    a = 0.073 - 0.006 * v - inset
    b = 0.067 - 0.006 * v - inset
    return stack(GROOM_X + a * np.cos(t), b * np.sin(t), z)


def piece_collar(nu=96, nv=8):
    U, V = grid(nu, nv)
    return collar_point(U, V), collar_point(U, V, inset=0.004)


GROOM_SLEEVE = dict(r0=0.070, r1=0.068, l0=-0.03, l1=0.062)


def groom_sleeve_axis(side):
    center = np.array([GROOM_X + side * 0.19, 0.0, 1.425])
    direction = np.array([side * 1.0, 0.0, -0.5])
    return center, direction / np.linalg.norm(direction)


LEG = dict(
    z=[0.0, 0.06, 0.12, 0.30, 0.38, 0.50, 0.65, 0.80, 0.98],
    r=[0.040, 0.036, 0.040, 0.052, 0.054, 0.056, 0.066, 0.080, 0.090],
)
_leg_noise = [periodic_noise(41), periodic_noise(42)]


def leg_v_to_z(v):
    """Dense rows in the churidar gathers (bottom 0.36 m)."""
    return np.where(v < 0.6, v / 0.6 * 0.36, 0.36 + (v - 0.6) / 0.4 * (0.98 - 0.36))


def piece_leg(side, nu=56, nv=110):
    U, V = grid(nu, nv)
    z = leg_v_to_z(V)
    r = hermite(LEG["z"], LEG["r"], z)
    t = around(U)
    wobble = _leg_noise[(side + 1) // 2](U)
    depth = 0.0046 * (0.6 + 0.4 * _leg_noise[1 - (side + 1) // 2](U + 0.37))
    phase = TAU * z / 0.030 + 3.2 * wobble + 1.6 * np.sin(37 * z + 2.0 * wobble)
    gathers = np.clip(np.sin(phase), 0, None) ** 1.3
    fade = smoothstep(0.02, 0.05, z) * (1 - smoothstep(0.30, 0.36, z))
    r = r + depth * gathers * fade
    cx = GROOM_X + side * 0.10
    return stack(cx + r * np.cos(t), 0.01 + 0.95 * r * np.sin(t), z)


def piece_leg_cap(side, nu=56, nv=6):
    cx = GROOM_X + side * 0.10
    return piece_disc([cx, 0.01, 0.0], [0, 0, -1], LEG["r"][0], squash=0.95, nu=nu, nv=nv, dome=0.0,
                      roll=np.pi / 2)


def button_positions(count=6):
    zs = np.linspace(1.48, 1.10, count)
    return [np.array([GROOM_X, kurta_front_y(z), z]) for z in zs]


def piece_button(center, radius=0.0068, height=0.0042, nu=16, nv=6):
    U, V = grid(nu, nv)
    t = TAU * U
    phi = V * np.pi / 2  # 0 at rim, pi/2 at the top
    x = radius * np.cos(phi) * np.cos(t)
    z = radius * np.cos(phi) * np.sin(t)
    y = -height * np.sin(phi) + 0.001
    return np.asarray(center) + stack(x, y, z)


def groom_stole():
    """Over the groom's left shoulder (+X): front fall down the chest, back fall down the back."""
    gx = GROOM_X
    ctrl, nrm, wid, cur, amp = [], [], [], [], []

    def add(p, n, w, r, a):
        ctrl.append(p)
        nrm.append(n)
        wid.append(w)
        cur.append(r)
        amp.append(a)

    def fy(z):
        return kurta_front_y(z) - 0.012

    add([gx + 0.125, fy(0.82), 0.82], [0.1, -1, 0], 0.17, 0.5, 0.004)
    add([gx + 0.125, fy(1.05), 1.05], [0.1, -1, 0], 0.16, 0.5, 0.004)
    add([gx + 0.125, fy(1.28) - 0.004, 1.28], [0.1, -1, 0.05], 0.14, 0.4, 0.004)
    add([gx + 0.125, -0.098, 1.452], [0.05, -0.75, 0.66], 0.10, 0.25, 0.003)
    add([gx + 0.125, -0.030, 1.533], [0, -0.15, 1], 0.08, 0.20, 0.003)
    add([gx + 0.125, 0.030, 1.533], [0, 0.15, 1], 0.08, 0.20, 0.003)
    add([gx + 0.125, 0.098, 1.452], [0.05, 0.75, 0.66], 0.10, 0.25, 0.003)
    add([gx + 0.125, 0.148, 1.28], [0.1, 1, 0.05], 0.15, 0.4, 0.004)
    add([gx + 0.128, 0.150, 1.05], [0.1, 1, 0], 0.17, 0.5, 0.004)
    add([gx + 0.130, 0.172, 0.80], [0.1, 1, 0], 0.18, 0.5, 0.004)
    P, N = drape(ctrl, nrm, wid, cur, n_s=150, n_c=20, pleats=3.0, pleat_amp=np.asarray(amp) * 2.2, seed=51)
    return P, N, np.interp(np.linspace(0, 1, P.shape[0]), np.linspace(0, 1, len(wid)), wid)


GROOM_NECK = dict(z=[1.53, 1.55, 1.61, 1.645, 1.657, 1.6645, 1.666], r=[0.070, 0.066, 0.060, 0.062, 0.056, 0.040, 0.0])
BRIDE_NECK = dict(z=[1.43, 1.445, 1.50, 1.535, 1.547, 1.5545, 1.556], r=[0.062, 0.058, 0.052, 0.054, 0.049, 0.036, 0.0])


# --------------------------------------------------------------------------------------------
# assembly

# colour of every piece (from the pink & sage reference): "pink" lehenga, "rose" choli,
# "dupatta" deeper pink, "sage" kurta & stole, "sage_light" churidar, "plaster" mannequin, "gold" buttons
def build_all():
    """All pieces: name -> dict(points, tex, facing, inside, bands, usplit, weight, color)."""
    out = {}

    def add(name, pts, tex=None, facing="out", inside=None, bands=None, usplit=1, weight=1.0, color="plaster"):
        out[name] = dict(points=np.asarray(pts, float), tex=tex, facing=facing, inside=inside,
                         bands=bands, usplit=usplit, weight=weight, color=color)

    # bride ------------------------------------------------------------------------------
    bc = np.array([BRIDE_X, 0, 0.6])
    sk = piece_skirt()
    add("skirt", sk, tex="skirt", inside=bc, bands=[0, 0.25, 0.5, 0.75, 1.0], usplit=4, color="pink")
    ski = piece_skirt_inner()
    add("skirt_inner", ski, facing="in", inside=bc, usplit=3, weight=0.25, color="pink")
    add("skirt_rim", piece_rim(sk[0], ski[0]), facing="any", inside=bc, usplit=4, weight=0.5, color="pink")
    add("bride_torso", piece_bride_torso(), tex="choli", inside=np.array([BRIDE_X, 0, 1.2]), usplit=2,
        color="choli")
    add("bride_neck", piece_neck(BRIDE_X, BRIDE_NECK["z"], BRIDE_NECK["r"]), inside=np.array([BRIDE_X, 0, 1.49]))
    for side, tag in ((-1, "r"), (1, "l")):
        c, d = bride_sleeve_axis(side)
        sl = BRIDE_SLEEVE
        add(f"bride_sleeve_{tag}", piece_tube(c, d, sl["l0"], sl["l1"], sl["r0"], sl["r1"]),
            tex="bride_sleeve", inside=c - d * 0.2, color="rose")
        add(f"bride_cap_{tag}", piece_disc(c + d * (sl["l1"] - 0.004), d, tube_radius_at(sl, sl["l1"] - 0.004)),
            inside=c - d * 0.3, weight=0.6)
    P, N, w = bride_dupatta()
    for k, g in sheet_pieces(P, N, 0.004).items():
        face = k in ("outer", "inner")
        add(f"dupatta_{k}", g, tex="dupatta" if face else None,
            facing={"outer": "out", "inner": "in"}.get(k, "any"), inside=bc,
            bands=[0, 0.25, 0.5, 0.75, 1.0] if face else None, usplit=3 if k.startswith("edge") else 1,
            weight=1.0 if face else 0.6, color="dupatta")

    # groom ------------------------------------------------------------------------------
    gc = np.array([GROOM_X, 0, 1.0])
    ku = piece_kurta()
    add("kurta", ku, tex="kurta", inside=gc, bands=[0, 0.3, 0.6, 1.0], usplit=2, color="sage")
    kui = piece_kurta_inner()
    add("kurta_inner", kui, facing="in", inside=gc, weight=0.25, color="sage")
    add("kurta_rim", piece_rim(ku[0], kui[0], bulge=0.002), facing="any", inside=gc, weight=0.5, color="sage")
    co, ci = piece_collar()
    neck_c = np.array([GROOM_X, 0, 1.55])
    add("collar_outer", co, tex="collar", inside=neck_c, color="sage")
    add("collar_inner", ci, facing="in", inside=neck_c, weight=0.5, color="sage")
    add("collar_top", np.stack([co[-1], ci[-1]]), facing="any", inside=neck_c, weight=0.5, color="sage")
    add("collar_end_a", np.stack([co[:, 0], ci[:, 0]]), facing="any", inside=neck_c, weight=0.5, color="sage")
    add("collar_end_b", np.stack([co[:, -1], ci[:, -1]]), facing="any", inside=neck_c, weight=0.5, color="sage")
    add("groom_neck", piece_neck(GROOM_X, GROOM_NECK["z"], GROOM_NECK["r"]), inside=np.array([GROOM_X, 0, 1.6]))
    for side, tag in ((-1, "r"), (1, "l")):
        c, d = groom_sleeve_axis(side)
        sl = GROOM_SLEEVE
        add(f"groom_sleeve_{tag}", piece_tube(c, d, sl["l0"], sl["l1"], sl["r0"], sl["r1"]),
            tex="groom_sleeve", inside=c - d * 0.2, color="sage")
        add(f"groom_cap_{tag}", piece_disc(c + d * (sl["l1"] - 0.004), d, tube_radius_at(sl, sl["l1"] - 0.004)),
            inside=c - d * 0.3, weight=0.6)
        add(f"leg_{tag}", piece_leg(side), inside=np.array([GROOM_X + side * 0.10, 0.01, 0.5]), color="sage_light")
        add(f"leg_cap_{tag}", piece_leg_cap(side), inside=np.array([GROOM_X + side * 0.10, 0.01, 0.5]),
            weight=0.4, color="sage_light")
    for i, p in enumerate(button_positions()):
        add(f"button_{i}", piece_button(p), inside=p + np.array([0, 0.05, 0]), weight=0.6, color="gold")
    P, N, w = groom_stole()
    for k, g in sheet_pieces(P, N, 0.0035).items():
        face = k in ("outer", "inner")
        add(f"stole_{k}", g, tex="stole" if face else None,
            facing={"outer": "out", "inner": "in"}.get(k, "any"), inside=gc,
            bands=[0, 0.34, 0.67, 1.0] if face else None, usplit=2 if k.startswith("edge") else 1,
            weight=1.0 if face else 0.6, color="stole")
    return out


def quad_count(pieces):
    return sum((p["points"].shape[0] - 1) * (p["points"].shape[1] - 1) for p in pieces.values())


if __name__ == "__main__":
    ps = build_all()
    q = quad_count(ps)
    print(f"{len(ps)} pieces, {q} quads, ~{2 * q} triangles")
    allp = np.concatenate([p["points"].reshape(-1, 3) for p in ps.values()])
    print("bounds", allp.min(0).round(3), allp.max(0).round(3))
