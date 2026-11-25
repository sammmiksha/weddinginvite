"""Fit MPFB face targets to the couple's photos (system Python: numpy, scipy, mediapipe, Pillow).

Needs build/fit_<who>_prep.npz + fit_<who>_render.png from `blender -b --python humans.py -- prep`.
Detects MediaPipe face landmarks on the neutral MPFB render (to map landmarks to mesh vertices) and on
every usable photo of each person, then solves bounded least squares for target weights across all
photos at once (each photo with its own head rotation and 2D similarity).

Writes build/face_<who>.json: {"weights": {target: w}, "photos": [{"path", "s", "t", "R"}]}.
"""

import json
import os
import sys
import tempfile

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
from PIL import Image
from scipy.optimize import lsq_linear

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
PHOTOS = os.path.normpath(os.path.join(HERE, "..", "public", "assets", "album"))
MODEL = os.path.join(os.path.expanduser("~"), "mpfb_assets", "face_landmarker.task")

# (photo, face centre x, y, face width in pixels): which face in each photo belongs to whom
VIEWS = {
    "bride": [("couple-07.jpg", 524, 591, 103), ("couple-06.jpg", 660, 632, 108), ("couple-02.jpg", 479, 592, 195)],
    "groom": [("couple-09.jpg", 506, 582, 94), ("couple-07.jpg", 290, 484, 123), ("couple-01.jpg", 594, 581, 268),
              ("couple-03.jpg", 600, 667, 237)],
}
MAX_YAW = 60.0
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176,
             149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
INNER_LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]


def remove_tilak(path, pts, out_path):
    """Copy of the photo with the red tilak / sindoor on the forehead painted over with forehead skin."""
    im = np.asarray(Image.open(path).convert("RGB")).astype(float)
    brow_y = pts[[105, 334], 1].mean()
    top_y = pts[10, 1]
    cx = pts[[9, 151], 0].mean()
    half = np.ptp(pts[:, 0]) * 0.22
    y0, y1 = int(top_y - (brow_y - top_y) * 0.6), int(pts[168, 1])
    x0, x1 = int(cx - half), int(cx + half)
    reg = im[y0:y1, x0:x1]
    r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
    red = (r > 1.35 * g) & (r > 1.3 * b) & (r - g > 40)
    skin = reg[~red].reshape(-1, 3)
    if red.any() and len(skin):
        fill = np.median(skin, 0)
        grown = red.copy()
        for _ in range(2):  # dilate the mask a little
            pad = np.pad(grown, 3)
            grown = np.zeros_like(grown)
            for dy in range(7):
                for dx in range(7):
                    grown |= pad[dy:dy + red.shape[0], dx:dx + red.shape[1]].astype(bool)
        reg[grown] = fill + (reg[grown] - reg[grown].mean(0)) * 0.15
        im[y0:y1, x0:x1] = reg
    Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(out_path)


def landmarker():
    opts = vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=MODEL), num_faces=4,
                                        output_facial_transformation_matrixes=True)
    return vision.FaceLandmarker.create_from_options(opts)


def detect(lm, path, box=None, size=800):
    """Faces in an image region (rescaled so the face is large): list of (points px (478,3), rotation, yaw)."""
    im = Image.open(path).convert("RGB")
    ox, oy = 0, 0
    if box is not None:
        im = im.crop(box)
        ox, oy = box[0], box[1]
    k = size / max(im.width, im.height)
    big = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    tmp = os.path.join(tempfile.gettempdir(), "facefit_det.png")
    big.save(tmp)
    res = lm.detect(mp.Image.create_from_file(tmp))
    out = []
    for lms, M in zip(res.face_landmarks, res.facial_transformation_matrixes):
        pts = np.array([[p.x * big.width, p.y * big.height, p.z * big.width] for p in lms]) / k + [ox, oy, 0]
        R = np.array(M)[:3, :3]
        R = R / np.cbrt(np.linalg.det(R))
        out.append((pts, R, np.degrees(np.arctan2(R[0, 2], R[2, 2]))))
    return out


def correspond(lm, who):
    P = np.load(os.path.join(BUILD, f"fit_{who}_prep.npz"))
    pts, Rr, _ = detect(lm, os.path.join(BUILD, f"fit_{who}_render.png"))[0]
    hi = P["head_idx"]
    px, py, depth = P["px"][hi], P["py"][hi], P["base"][hi, 1]
    ids = []
    for u, v, _ in pts:
        d2 = (px - u) ** 2 + (py - v) ** 2
        near = np.nonzero(d2 < 9.0)[0]
        if len(near) == 0:
            near = np.argsort(d2)[:5]
        ids.append(near[np.argmin(depth[near])])
    return np.array(ids), Rr, P


def to_face(a):
    """Blender (x, y, z) -> face frame (x right, y up, z toward the camera)."""
    return np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)


def fit(who, lam=0.002, iters=6):
    lm = landmarker()
    ids, Rr, P = correspond(lm, who)
    base = to_face(P["base"][P["head_idx"]][ids])
    D = to_face(P["deltas"][:, ids, :])
    T = len(D)
    views = []
    for name, cx, cy, fw in VIEWS[who]:
        path = os.path.join(PHOTOS, name)
        half = int(fw * 1.3)
        box = (cx - half, cy - half, cx + half, cy + half)
        faces = [f for f in detect(lm, path, box) if abs(f[2]) < MAX_YAW]
        if not faces:
            print(who, name, "no face found")
            continue
        pts, R, yaw = min(faces, key=lambda f: abs(f[0][:, 0].mean() - cx))
        Rrel = R @ Rr.T
        clean = os.path.join(BUILD, f"photo_{who}_{os.path.splitext(name)[0]}.png")
        remove_tilak(path, pts, clean)
        views.append(dict(path=clean, tgt=np.stack([pts[:, 0], -pts[:, 1]], -1), R=Rrel, yaw=float(yaw),
                          B=base @ Rrel.T, D=D @ Rrel.T, oval=pts[FACE_OVAL, :2], mouth=pts[INNER_LIPS, :2]))
    w = np.zeros(T)
    for _ in range(iters):
        rows, rhs = [], []
        for v in views:
            cur = v["B"][:, :2] + np.tensordot(w, v["D"][..., :2], 1)
            mc, mt = cur.mean(0), v["tgt"].mean(0)
            s = np.sum((cur - mc) * (v["tgt"] - mt)) / np.sum((cur - mc) ** 2)
            t = mt - s * mc
            v["s"], v["t"] = s, t
            wt = 1.0 / (1.0 + abs(v["yaw"]) / 30.0)  # frontal views count more
            rows.append(wt * (s * v["D"][..., :2]).transpose(1, 2, 0).reshape(-1, T))
            rhs.append(wt * (v["tgt"] - t - s * v["B"][:, :2]).reshape(-1))
        A = np.vstack(rows)
        b = np.concatenate(rhs)
        scale = np.sqrt(lam * A.shape[0]) * np.mean([v["s"] for v in views]) * 0.05
        w = lsq_linear(np.vstack([A, scale * np.eye(T)]), np.concatenate([b, np.zeros(T)]), bounds=(0, 1)).x
    names = [str(n) for n in P["names"]]
    for v in views:
        cur = v["B"][:, :2] + np.tensordot(w, v["D"][..., :2], 1)
        err = np.linalg.norm(v["s"] * cur + v["t"] - v["tgt"], axis=1).mean() / v["s"]
        base_err = np.linalg.norm(v["s"] * v["B"][:, :2] + v["t"] - v["tgt"], axis=1).mean() / v["s"]
        print(f"{who} {os.path.basename(v['path'])} yaw {v['yaw']:.0f}: landmark error {base_err * 1000:.1f} -> {err * 1000:.1f} mm")
    out = dict(weights={n: float(x) for n, x in zip(names, w) if x > 0.01},
               photos=[dict(path=v["path"], s=float(v["s"]), t=[float(v["t"][0]), float(v["t"][1])], R=v["R"].tolist(),
                            yaw=v["yaw"], oval=v["oval"].tolist(), mouth=v["mouth"].tolist()) for v in views])
    with open(os.path.join(BUILD, f"face_{who}.json"), "w") as f:
        json.dump(out, f, indent=1)
    top = sorted(out["weights"].items(), key=lambda kv: -kv[1])[:12]
    print(who, "top targets:", ", ".join(f"{n}={x:.2f}" for n, x in top))


if __name__ == "__main__":
    for who in sys.argv[1:] or ("bride", "groom"):
        fit(who)
