"""Embroidery height maps for the statue (system Python: numpy + Pillow).

Each map is addressed by its piece's (u, v): image x = u, image y = v with v = 0 on the bottom row.
Values are 0..1 relief (scaled to millimetres by the bump node in Blender). Saved as 16-bit PNG.
"""

import os

import numpy as np
from PIL import Image, ImageDraw

import shapes as S

OUT = os.path.join(os.path.dirname(__file__), "build")
TAU = 2 * np.pi


# --------------------------------------------------------------------------------------------
# helpers


def texel_uv(w, h):
    u = (np.arange(w) + 0.5) / w
    v = 1 - (np.arange(h) + 0.5) / h
    return np.meshgrid(u, v)


def ridge(d, centre, width):
    return np.exp(-(((d - centre) / width) ** 2))


def blur(img, sigma, wrap_x=False):
    if sigma <= 0:
        return img
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    pad_x = np.pad(img, ((0, 0), (r, r)), mode="wrap" if wrap_x else "edge")
    out = np.apply_along_axis(lambda row: np.convolve(row, k, mode="valid"), 1, pad_x)
    pad_y = np.pad(out, ((r, r), (0, 0)), mode="edge")
    return np.apply_along_axis(lambda col: np.convolve(col, k, mode="valid"), 0, pad_y)


def save(name, h):
    os.makedirs(OUT, exist_ok=True)
    h = np.clip(h, 0, 1)
    Image.fromarray((h * 65535).astype(np.uint16)).save(os.path.join(OUT, f"h_{name}.png"))
    print(f"h_{name}.png {h.shape[1]}x{h.shape[0]} mean {h.mean():.3f}")


class Canvas:
    """Supersampled Pillow canvas; shapes are given in metres around a centre in pixels with
    separate x/y pixels-per-metre (param space is anisotropic). Wraps horizontally."""

    def __init__(self, w, h, ss=2, wrap=True):
        self.w, self.h, self.ss, self.wrap = w, h, ss, wrap
        self.img = Image.new("L", (w * ss, h * ss), 0)
        self.d = ImageDraw.Draw(self.img)

    def _xy(self, pts, cx, cy, sx, sy, ang):
        p = np.asarray(pts, float)
        c, s = np.cos(ang), np.sin(ang)
        x = p[:, 0] * c - p[:, 1] * s
        y = p[:, 0] * s + p[:, 1] * c
        return np.stack([(cx + x * sx) * self.ss, (cy - y * sy) * self.ss], -1)

    def _shifts(self, xy):
        if not self.wrap:
            return [0]
        W = self.w * self.ss
        out = [0]
        if xy[:, 0].min() < 0:
            out.append(W)
        if xy[:, 0].max() > W:
            out.append(-W)
        return out

    def poly(self, pts, cx, cy, sx, sy, ang=0.0, fill=None, outline=None, width=1):
        xy = self._xy(pts, cx, cy, sx, sy, ang)
        for dx in self._shifts(xy):
            q = [tuple(t) for t in (xy + [dx, 0])]
            if fill is not None:
                self.d.polygon(q, fill=fill)
            if outline is not None:
                self.d.line(q + [q[0]], fill=outline, width=max(1, int(width * self.ss)), joint="curve")

    def line(self, pts_px, fill, width):
        xy = np.asarray(pts_px, float) * self.ss
        for dx in self._shifts(xy):
            self.d.line([tuple(t) for t in (xy + [dx, 0])], fill=fill, width=max(1, int(width * self.ss)),
                        joint="curve")

    def result(self):
        small = self.img.resize((self.w, self.h), Image.BOX)
        return np.asarray(small, float) / 255.0


def closed_spline(ctrl, n=64):
    p = np.asarray(ctrl, float)
    m = len(p)
    out = []
    for i in range(m):
        p0, p1, p2, p3 = p[(i - 1) % m], p[i], p[(i + 1) % m], p[(i + 2) % m]
        for t in np.linspace(0, 1, n // m, endpoint=False):
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return np.array(out)


PAISLEY = closed_spline([(0, -0.5), (0.28, -0.42), (0.40, -0.18), (0.33, 0.08), (0.15, 0.25), (0.05, 0.42),
                         (0.14, 0.56), (0.0, 0.52), (-0.13, 0.36), (-0.30, 0.15), (-0.40, -0.12), (-0.30, -0.40)], 96)


def ellipse(rx, ry, n=24, cx=0.0, cy=0.0):
    t = np.linspace(0, TAU, n, endpoint=False)
    return np.stack([cx + rx * np.cos(t), cy + ry * np.sin(t)], -1)


def leaf(length, width, n=20):
    t = np.linspace(0, np.pi, n // 2)
    right = np.stack([width / 2 * np.sin(t), -length / 2 * np.cos(t)], -1)
    left = right[::-1] * [-1, 1]
    return np.vstack([right, left[1:-1]])


def draw_paisley(cv, cx, cy, sx, sy, size, ang=0.0):
    cv.poly(PAISLEY * size, cx, cy, sx, sy, ang, fill=170, outline=255, width=1.6)
    cv.poly(PAISLEY * size * 0.62 + [0, -0.06 * size], cx, cy, sx, sy, ang, outline=235, width=1.2)
    cv.poly(ellipse(0.09 * size, 0.09 * size, 16, 0, -0.18 * size), cx, cy, sx, sy, ang, fill=255)
    for k in range(7):  # beads around the outside
        t = k / 7
        p = PAISLEY[int(t * len(PAISLEY)) % len(PAISLEY)] * size * 1.18
        cv.poly(ellipse(0.035 * size, 0.035 * size, 10, *p), cx, cy, sx, sy, ang, fill=215)


def draw_flower(cv, cx, cy, sx, sy, r, petals=5, ang=0.0):
    for k in range(petals):
        a = ang + TAU * k / petals
        petal = ellipse(r * 0.32, r * 0.55, 18, 0, r * 0.55)
        cv.poly(petal, cx, cy, sx, sy, a, fill=190, outline=255, width=1.0)
    cv.poly(ellipse(r * 0.26, r * 0.26, 16), cx, cy, sx, sy, fill=255)


def draw_leaf(cv, cx, cy, sx, sy, length, width, ang):
    cv.poly(leaf(length, width), cx, cy, sx, sy, ang, fill=175, outline=240, width=1.0)
    cv.poly(np.array([[0, -length * 0.42], [0, length * 0.42]]), cx, cy, sx, sy, ang, outline=255, width=0.8)


def star_flower(dx, dy, r, petals=6, sharp=0.55):
    """Filled star/flower shape of radius r at offsets (dx, dy) in metres: 0..1 relief with a raised centre."""
    rr = np.hypot(dx, dy)
    ang = np.arctan2(dy, dx)
    edge = r * (sharp + (1 - sharp) * np.abs(np.cos(petals * ang / 2)) ** 1.5)
    body = np.clip((edge - rr) / (0.25 * r + 1e-9), 0, 1) ** 0.6
    outline = ridge(rr, edge * 0.98, 0.0007) * (rr < edge * 1.1)
    centre = np.clip(1 - rr / (0.28 * r), 0, 1) ** 0.5
    return np.clip(0.62 * body + 0.4 * outline + 0.5 * centre, 0, 1)


def scatter(across, along, step, fn, offset=True):
    """Staggered metric grid of motifs: fn(dx, dy, index) evaluated at the nearest grid point."""
    gi = np.round(along / step)
    off = (gi % 2) * step / 2 if offset else 0.0
    gx = np.round((across - off) / step) * step + off
    return fn(across - gx, along - gi * step, (gi.astype(int) + np.round(gx / step).astype(int)) % 2)


def band_ornament(t, s, B, period):
    """Embroidered border band: t = distance into the band from its outer edge, s = position along it (m)."""
    h = ridge(t, 0.0035, 0.0010) + ridge(t, B - 0.0035, 0.0010) + ridge(t, 0.0085, 0.0007) + ridge(t, B - 0.0085, 0.0007)
    mid = B / 2
    wave = mid + 0.30 * (B - 0.022) * np.sin(TAU * s / period)
    h += ridge(t, wave, 0.0009)
    ph = (s / period) % 1
    ds = (ph - 0.5) * period
    h += star_flower(ds, t - mid, np.clip(0.32 * (B - 0.02), 0.002, 0.012), petals=8) * ((t > 0.011) & (t < B - 0.011))
    for q in (0.0, 0.5):
        dq = ((ph - q + 0.5) % 1 - 0.5) * period
        side = 1 if q == 0 else -1
        h += 0.8 * ridge(np.hypot(dq, t - (mid + side * 0.27 * (B - 0.022))), 0.0, 0.0018)
    h += 0.9 * ridge(t, 0.0060, 0.0010) * (np.cos(TAU * s / 0.0048) > 0.2)  # bead row
    return np.clip(h, 0, 1) * (t < B)


def sheet_metrics(P, W, H):
    """Metric coordinates for every texel of a grid surface P[v, u]:
    along (m from the v = 0 row), length (column length), across (m from u = 0), width (row width)."""
    from scipy.ndimage import map_coordinates

    dv = np.linalg.norm(np.diff(P, axis=0), axis=-1)
    du = np.linalg.norm(np.diff(P, axis=1), axis=-1)
    Lv = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(dv, axis=0)], 0)
    Lu = np.concatenate([np.zeros((P.shape[0], 1)), np.cumsum(du, axis=1)], 1)
    U, V = texel_uv(W, H)
    coords = [V * (P.shape[0] - 1), U * (P.shape[1] - 1)]

    def sample(A):
        return map_coordinates(A, coords, order=1, mode="nearest")

    length = sample(np.broadcast_to(Lv[-1:], Lv.shape).copy())
    width = sample(np.broadcast_to(Lu[:, -1:], Lu.shape).copy())
    return sample(Lv), length, sample(Lu), width


def sheet_texture(P, W, H, edges, band, period, step, motif_r, petals=6, end_bands=None):
    """Cloth with ornate borders on the given edges ('v0', 'v1', 'u0', 'u1') and scattered motifs."""
    along, length, across, width = sheet_metrics(P, W, H)
    dist = {"v0": along, "v1": length - along, "u0": across, "u1": width - across}
    run = {"v0": across, "v1": across, "u0": along, "u1": along}
    h = np.zeros_like(along)
    inside = np.ones_like(along, bool)
    for e in edges:
        B = band if end_bands is None or e not in end_bands else end_bands[e]
        span = width if e in ("u0", "u1") else length
        B = np.minimum(B, 0.3 * span)  # narrow parts (gathered at a shoulder) don't overlap borders
        h = np.maximum(h, band_ornament(dist[e], run[e], B, period))
        inside &= dist[e] > B + 0.012

    def motif(dx, dy, parity):
        star = star_flower(dx, dy, motif_r, petals=petals, sharp=0.35)
        flower = star_flower(dx, dy, motif_r * 0.8, petals=5, sharp=0.75)
        return np.where(parity == 0, star, flower)

    h = np.maximum(h, scatter(across, along, step, motif) * inside)
    return blur(np.clip(h, 0, 1), 0.7)


# --------------------------------------------------------------------------------------------
# skirt (lehenga)


def skirt_circumference(z):
    """Measured around the fitted skirt grid (rows are evenly spaced in height, v = z / top)."""
    P = S.model()["pieces"]["skirt"]["points"]
    circ = np.linalg.norm(np.diff(P, axis=1), axis=-1).sum(1)
    return np.interp(z, np.linspace(0, S.skirt_top(), len(P)), circ)


def draw_arch(cv, cx, zc, w, hgt, sxf, sy, row):
    """Tall Mughal arch motif (outline, inner arch, paisley and flower inside)."""
    t = np.linspace(0, np.pi, 40)
    top = np.stack([-w / 2 * np.cos(t), hgt * 0.62 + hgt * 0.38 * np.sin(t) ** 1.6 * (1 - 0.35 * np.cos(2 * t) ** 2)], -1)
    arch = np.vstack([[[w / 2, 0.0]], top[::-1], [[-w / 2, 0.0]]]) - [0, hgt / 2]
    cv.poly(arch, cx, row(zc), sxf(zc), sy, fill=120, outline=255, width=1.8)
    cv.poly(arch * [0.78, 0.86] + [0, -0.004], cx, row(zc), sxf(zc), sy, outline=230, width=1.2)
    draw_paisley(cv, cx, row(zc + hgt * 0.10), sxf(zc), sy, min(w * 0.42, hgt * 0.34), ang=0.15)
    draw_flower(cv, cx, row(zc - hgt * 0.28), sxf(zc), sy, w * 0.16, petals=8)
    for k in range(9):  # beads following the arch
        p = top[int((k + 0.5) / 9 * len(top))] * 1.06 - [0, hgt / 2 - 0.003]
        cv.poly(ellipse(0.0024, 0.0024, 10, *p), cx, row(zc), sxf(zc), sy, fill=240)


def skirt_texture(W=6144, H=3072):
    top = S.skirt_top()
    sy = H / top

    def row(z):
        return (1 - z / top) * H

    def sx(z):
        return W / skirt_circumference(z)

    cv = Canvas(W, H)
    n_k = S.KALIS

    def hline(z, width_m, val=235):
        cv.line([(-10, row(z)), (W + 10, row(z))], fill=val, width=max(1.0, width_m * sy))

    def dots(z, r, n, val=235):
        for i in range(n):
            cv.poly(ellipse(r, r, 12), (i + 0.5) * W / n, row(z), sx(z), sy, fill=val)

    # hem border: five tiers ------------------------------------------------------------
    hline(0.006, 0.004, 245)
    dots(0.0135, 0.0032, 400)
    hline(0.020, 0.003)
    for i in range(n_k * 2):  # tier 1: scallops
        cx = (i + 0.5) * W / (n_k * 2)
        zc = 0.058
        wm = skirt_circumference(zc) / (n_k * 2) * 0.88
        t = np.linspace(0, np.pi, 28)
        arch = np.stack([-wm / 2 * np.cos(t), -0.032 + 0.062 * np.sin(t) ** 0.8], -1)
        arch = np.vstack([arch, [[wm / 2, -0.032]]])
        cv.poly(arch, cx, row(zc), sx(zc), sy, fill=150, outline=255, width=1.6)
        cv.poly(arch * [0.6, 0.62] + [0, -0.012], cx, row(zc), sx(zc), sy, outline=225, width=1.2)
        draw_flower(cv, cx, row(zc - 0.004), sx(zc), sy, 0.010, petals=6)
    hline(0.100, 0.004)
    dots(0.107, 0.0028, 360)
    hline(0.114, 0.003)
    zc = 0.142  # tier 2: vine
    period = W / (n_k * 2)
    xs = np.linspace(-20, W + 20, 4000)
    cv.line([(x, row(zc) - 0.015 * sy * np.sin(TAU * x / period)) for x in xs], fill=230, width=0.003 * sy)
    for i in range(n_k * 4):
        x = (i + 0.25) * period / 2
        y = row(zc) - 0.015 * sy * np.sin(TAU * x / period)
        side = 1 if i % 2 == 0 else -1
        draw_leaf(cv, x + side * 0.008 * sx(zc), y - side * 0.005 * sy, sx(zc), sy, 0.020, 0.008, side * 0.9)
    for i in range(n_k * 2):
        x = (i + 0.25) * period
        draw_flower(cv, x, row(zc + 0.016) + 0.002 * sy, sx(zc), sy, 0.009)
        draw_flower(cv, x + period / 2, row(zc - 0.016) - 0.002 * sy, sx(zc), sy, 0.009)
    hline(0.170, 0.003)
    dots(0.176, 0.0026, 380)
    hline(0.182, 0.004)
    for i in range(n_k):  # tier 3: one tall arch per kali
        zc = 0.255
        wm = skirt_circumference(zc) / n_k
        draw_arch(cv, (i + 0.5) * W / n_k, zc, wm * 0.70, 0.125, sx, sy, row)
        for j in (0, 1):
            x = (i + j) * W / n_k
            draw_flower(cv, x, row(zc + 0.03), sx(zc), sy, 0.010, petals=5)
            draw_leaf(cv, x, row(zc - 0.025), sx(zc), sy, 0.026, 0.009, 0.0)
    hline(0.328, 0.003)
    dots(0.335, 0.0030, 340)
    hline(0.342, 0.004)
    n_sc = n_k * 3  # tier 4: little crown scallops
    for i in range(n_sc):
        zc = 0.356
        wm = skirt_circumference(zc) / n_sc * 0.8
        t = np.linspace(0, np.pi, 18)
        sc = np.vstack([np.stack([-wm / 2 * np.cos(t), 0.012 * np.sin(t)], -1), [[wm / 2, 0]]]) - [0, 0.006]
        cv.poly(sc, (i + 0.5) * W / n_sc, row(zc), sx(zc), sy, fill=170, outline=245, width=1.2)

    # kali seams: double lines with beads, from the border to the waistband ------------------
    zs = np.linspace(0.372, top - 0.068, 600)
    for k in range(n_k):
        u0 = k / n_k * W
        for off in (-0.0045, 0.0045):
            cv.line(list(zip(u0 + off * sx(zs), row(zs))), fill=225, width=0.0018 * sy)
        for z in np.arange(0.38, top - 0.075, 0.016):
            cv.poly(ellipse(0.0022, 0.0022, 10), u0, row(z), sx(z), sy, fill=250)
    # scattered motifs in the upper panels
    for j, z in enumerate(np.arange(0.46, top - 0.10, 0.085)):
        panel = skirt_circumference(z) / n_k
        per = 2 if panel > 0.12 else 1
        for k in range(n_k):
            for m_ in range(per):
                if (j + m_ + k) % 2:
                    continue
                cx = (k + (m_ + 0.5) / per) / n_k * W
                size = 0.016 + 0.006 * (1 - z)
                if j % 2:
                    draw_flower(cv, cx, row(z), sx(z), sy, size * 0.6, petals=6)
                else:
                    for a in range(6):
                        ang = a * TAU / 6
                        draw_leaf(cv, cx + np.cos(ang) * size * 0.45 * sx(z), row(z) - np.sin(ang) * size * 0.45 * sy,
                                  sx(z), sy, size * 0.55, size * 0.25, np.pi / 2 - ang)
                    cv.poly(ellipse(0.003, 0.003, 10), cx, row(z), sx(z), sy, fill=255)

    # waistband ------------------------------------------------------------------------
    hline(top - 0.062, 0.004)
    hline(top - 0.006, 0.004)
    n_w = 64
    zw = top - 0.034
    for i in range(n_w):
        dia = np.array([[-1, 0], [0, 1], [1, 0], [0, -1]]) * [skirt_circumference(zw) / n_w * 0.3, 0.012]
        cv.poly(dia, (i + 0.5) * W / n_w, row(zw), sx(zw), sy, fill=180, outline=255, width=1.2)
    h = cv.result()
    return blur(h, 1.0, wrap_x=True)


# --------------------------------------------------------------------------------------------
# choli (bride torso)


def choli_texture(W=2048, H=1024):
    """Neckline border along the top edge, scattered motifs above the skirt's waistband (the hem is inside it)."""
    P = S.model()["pieces"]["choli"]["points"]
    along, length, across, width = sheet_metrics(P, W, H)
    from scipy.ndimage import map_coordinates

    U, V = texel_uv(W, H)
    z = map_coordinates(P[..., 2], [V * (P.shape[0] - 1), U * (P.shape[1] - 1)], order=1, mode="nearest")
    d_neck = length - along
    h = band_ornament(d_neck, across, 0.030, 0.026)
    field = (z > S.skirt_top() + 0.01) & (d_neck > 0.04)

    def motif(dx, dy, parity):
        return np.where(parity == 0, star_flower(dx, dy, 0.0075, 6, 0.4), star_flower(dx, dy, 0.0055, 5, 0.75))

    h = np.maximum(h, scatter(across, along, 0.021, motif) * field)
    return blur(np.clip(h, 0, 1), 0.8, wrap_x=True)


# --------------------------------------------------------------------------------------------
# sleeves, sherwani, collar


def sleeve_texture(name, W, H, motif_step, motif_r, cuff=0.05):
    """Embroidered cuff band at the wrist end and scattered motifs (the dome inside the shoulder is plain)."""
    P = S.model()["pieces"][name]["points"]
    dome = S.model()["info"][name]["dome_len"]
    s, total, across, _ = sheet_metrics(P, W, H)
    h = band_ornament(total - s, across, cuff, 0.024)

    def motif(dx, dy, parity):
        return np.where(parity == 0, star_flower(dx, dy, motif_r, 6, 0.4), star_flower(dx, dy, motif_r * 0.75, 5, 0.75))

    field = (s > dome + 0.01) & (s < total - cuff - 0.01)
    h = np.maximum(h, scatter(across, s, motif_step, motif) * field)
    return blur(np.clip(h, 0, 1), 0.7, wrap_x=True)


def sherwani_texture(W=4096, H=4096):
    """All-over paisleys and flowers, placket borders down the front (u = 0.5) and a hem band.
    Rows are laid out by their distance from the hem along the front."""
    P = S.model()["pieces"]["sherwani"]["points"]
    front = P[:, P.shape[1] // 2]
    Lv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(front, axis=0), axis=1))])
    widths = np.linalg.norm(np.diff(P, axis=1), axis=-1).sum(1)
    L = Lv[-1]
    sy = H / L

    def row(a):
        return (1 - a / L) * H

    def per(a):
        return float(np.interp(a, Lv, widths))

    def sx(a):
        return W / per(a)

    cv = Canvas(W, H)
    # all-over: alternating paisleys and flowers on a staggered grid, avoiding the placket
    for j, a0 in enumerate(np.arange(0.10, L - 0.06, 0.050)):
        p = per(a0)
        n = int(p / 0.050)
        for i in range(n):
            u = (i + 0.5 * (j % 2)) / n
            if abs(u - 0.5) * p < 0.040:
                continue
            cx = u * W
            if (i + j) % 2:
                draw_paisley(cv, cx, row(a0), sx(a0), sy, 0.026, ang=0.3 if i % 4 < 2 else -0.3)
            else:
                draw_flower(cv, cx, row(a0), sx(a0), sy, 0.011, petals=6)
                for k in range(4):
                    ang = k * TAU / 4 + 0.785
                    draw_leaf(cv, cx + np.cos(ang) * 0.016 * sx(a0), row(a0) - np.sin(ang) * 0.016 * sy, sx(a0), sy,
                              0.012, 0.005, np.pi / 2 - ang)
    h = cv.result()
    # placket borders and hem band
    along, _, across, width = sheet_metrics(P, W, H)
    ax = np.abs(across - width / 2)
    pl = ridge(ax, 0.0185, 0.0009) + ridge(ax, 0.0150, 0.0007) + ridge(ax, 0.0098 + 0.0016 * np.sin(TAU * along / 0.018), 0.0008)
    pl += ridge(ax, 0.0098, 0.0022) * np.clip((np.cos(TAU * along / 0.018 + np.pi / 2) - 0.6) / 0.4, 0, 1)
    hem = band_ornament(along, across, 0.055, 0.03)
    h = np.maximum(np.maximum(h * (1 - (ax < 0.024)), pl), hem)
    return blur(np.clip(h, 0, 1), 0.8, wrap_x=True)


def collar_texture(W=1024, H=160):
    P = S.model()["pieces"]["collar_outer"]["points"]
    s, hgt, across, circ = sheet_metrics(P, W, H)
    h = ridge(s, 0.0035, 0.0010) + ridge(s, hgt - 0.0035, 0.0010)
    wave = hgt / 2 + 0.009 * np.sin(TAU * across / 0.024)
    h += ridge(s, wave, 0.0010)
    blobs = np.clip((np.cos(TAU * across / 0.012) - 0.55) / 0.45, 0, 1)
    h += ridge(s, hgt / 2 + 0.0095 * np.sign(np.sin(TAU * across / 0.024)), 0.0030) * blobs
    return blur(np.clip(h, 0, 1), 0.6)


def main():
    sheets = S.model()["sheets"]
    save("skirt", skirt_texture())
    save("choli", choli_texture())
    save("bride_sleeve", sleeve_texture("bride_sleeve_r", 512, 1024, 0.020, 0.0055))
    save("groom_sleeve", sleeve_texture("groom_sleeve_r", 768, 2048, 0.040, 0.0090, cuff=0.06))
    save("sherwani", sherwani_texture())
    save("collar", collar_texture())
    save("veil", sheet_texture(sheets["veil"][0], 3072, 3072, ("v0", "u0", "u1", "v1"), 0.070, 0.045, 0.085, 0.013,
                               petals=6))
    save("dupatta", sheet_texture(sheets["dupatta"][0], 768, 3072, ("u0", "u1", "v1"), 0.080, 0.040, 0.050, 0.008,
                                  petals=8))
    save("shawl", sheet_texture(sheets["shawl"][0], 1024, 4096, ("u0", "u1", "v0", "v1"), 0.075, 0.042, 0.050, 0.0075,
                                petals=6))


if __name__ == "__main__":
    main()
