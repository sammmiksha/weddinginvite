/**
 * Procedural flower geometry for the floral shower. Every flower is assembled from real petal shells: a curved
 * surface (width profile, cupping across, curl along, ruffled or notched tips) with a back face set off by the
 * petal's thickness and a rim joining the two, merged with spheres/cylinders for hearts, pods and stamens.
 *
 * Each geometry carries:
 * - `color`: the petal's shading pattern (light tips, darker bases, baked ambient occlusion on inner rings), or a
 *   finished colour for parts that keep their own (hearts, sepals);
 * - `tintMask`: how much of the instance's palette colour multiplies in (1 on petals, 0 on hearts and sepals, in
 *   between where a petal pales towards its base).
 * Flowers are built to a radius of about 1 around the origin, facing +Z; loose petals are centred.
 */
import { BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, Quaternion, SphereGeometry, Vector3 } from "three";

export type Lod = "hi" | "lo";
/** Linear RGB plus tint mask. */
type Shade = [number, number, number, number];

const DEG = Math.PI / 180;
const lin = (hex: string): [number, number, number] => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

/** Small deterministic PRNG so every build of a species comes out the same. */
function rng(seed: number) {
  let s = seed >>> 0;
  return (a = 0, b = 1) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a);
  };
}

class Builder {
  pos: number[] = [];
  col: number[] = [];
  tint: number[] = [];
  idx: number[] = [];

  /** Appends raw vertices (already in part space) under `m`. */
  push(p: number[], shades: Shade[], idx: number[], m: Matrix4) {
    const base = this.pos.length / 3;
    const v = new Vector3();
    for (let i = 0; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      const s = shades[i / 3];
      this.col.push(s[0], s[1], s[2]);
      this.tint.push(s[3]);
    }
    for (const i of idx) this.idx.push(base + i);
  }

  /** Appends a three.js primitive (always indexed) in one flat shade. */
  solid(geo: BufferGeometry, m: Matrix4, shade: () => Shade) {
    const pa = geo.getAttribute("position");
    const shades = Array.from({ length: pa.count }, shade);
    this.push(Array.from(pa.array), shades, Array.from(geo.index!.array), m);
    geo.dispose();
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.col, 3));
    g.setAttribute("tintMask", new Float32BufferAttribute(this.tint, 1));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

interface PetalSpec {
  length: number;
  /** Half width at the widest point. */
  width: number;
  /** Half-width factor along the petal, u 0 (base) → 1 (tip). */
  profile: (u: number) => number;
  /** Length factor across the petal, v −1 → 1: rounds, points, notches or frills the tip. */
  tip?: (v: number) => number;
  /** Edges lift towards the inner face (fraction of width). */
  cup?: number;
  /** Total bend along the length in radians; + curls towards the inner face, − rolls back. */
  curl?: number;
  ruffle?: number;
  ruffleFreq?: number;
  ruffleSeed?: number;
  thickness?: number;
  nu: number;
  nv: number;
  shade: (u: number, v: number, back: boolean) => Shade;
}

/** A petal shell in its own frame: base at the origin, growing along +Y, inner face towards +Z. */
function petal(b: Builder, s: PetalSpec, m: Matrix4) {
  const { nu, nv } = s;
  const cup = s.cup ?? 0;
  const curl = s.curl ?? 0;
  const ruffle = s.ruffle ?? 0;
  const freq = s.ruffleFreq ?? 3;
  const seed = s.ruffleSeed ?? 0;
  const thick = s.thickness ?? 0.02;
  // centre line as an arc: integrate the bend so the petal keeps its length as it curls
  const N = 32;
  const ay = [0];
  const az = [0];
  for (let k = 1; k <= N; k++) {
    const th = curl * Math.pow((k - 0.5) / N, 1.3);
    ay.push(ay[k - 1] + Math.cos(th) / N);
    az.push(az[k - 1] + Math.sin(th) / N);
  }
  const arc = (u: number) => {
    const f = Math.min(N, Math.max(0, u * N));
    const k = Math.min(N - 1, Math.floor(f));
    const t = f - k;
    return { y: ay[k] + (ay[k + 1] - ay[k]) * t, z: az[k] + (az[k + 1] - az[k]) * t, th: curl * Math.pow(Math.min(1, u), 1.3) };
  };

  const p: number[] = [];
  const shades: Shade[] = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const u = i / nu;
        const v = -1 + (2 * j) / nv;
        const ue = u * (s.tip ? s.tip(v) : 1);
        const hw = s.width * s.profile(ue);
        const x = v * hw;
        const lift = cup * s.width * v * v * Math.min(1, ue * 3) + ruffle * s.width * Math.sin(v * freq * Math.PI + seed) * ue * ue * ue;
        const a = arc(ue);
        const ny = -Math.sin(a.th);
        const nz = Math.cos(a.th);
        let y = a.y * s.length + ny * lift;
        let z = a.z * s.length + nz * lift;
        if (side === 1) {
          const t = thick * (1 - 0.6 * ue);
          y -= ny * t;
          z -= nz * t;
        }
        p.push(x, y, z);
        shades.push(s.shade(ue, v, side === 1));
      }
    }
  }
  const row = nv + 1;
  const g = (side: number, i: number, j: number) => side * (nu + 1) * row + i * row + j;
  const idx: number[] = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [a, bb, c, d] = [g(0, i, j), g(0, i + 1, j), g(0, i + 1, j + 1), g(0, i, j + 1)];
      idx.push(a, c, bb, a, d, c);
      const [a2, b2, c2, d2] = [g(1, i, j), g(1, i + 1, j), g(1, i + 1, j + 1), g(1, i, j + 1)];
      idx.push(a2, b2, c2, a2, c2, d2);
    }
  }
  // rim: walk the border and join front to back, giving the petal its thickness
  const loop: [number, number][] = [];
  for (let i = 0; i < nu; i++) loop.push([i, 0]);
  for (let j = 0; j < nv; j++) loop.push([nu, j]);
  for (let i = nu; i > 0; i--) loop.push([i, nv]);
  for (let j = nv; j > 0; j--) loop.push([0, j]);
  for (let k = 0; k < loop.length; k++) {
    const [i0, j0] = loop[k];
    const [i1, j1] = loop[(k + 1) % loop.length];
    const fp = g(0, i0, j0);
    const fq = g(0, i1, j1);
    const bq = g(1, i1, j1);
    const bp = g(1, i0, j0);
    idx.push(fp, fq, bq, fp, bq, bp);
  }
  b.push(p, shades, idx, m);
}

// ---- petal outlines ----
const fan = (u: number) => (0.28 + 0.72 * Math.pow(u, 0.6)) * (u > 0.86 ? Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)) * 0.6 + 0.4 : 1);
const round = (u: number) => (0.22 + 0.78 * Math.sin(Math.min(1, u * 1.35) * (Math.PI / 2))) * (u > 0.8 ? Math.sqrt(Math.max(0, 1 - ((u - 0.8) / 0.2) ** 2)) : 1);
const pointed = (u: number) => Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, u), 0.85)), 0.8);
const ellipse = (u: number) => Math.pow(Math.sin(Math.PI * Math.min(1, u)), 0.7);
const strap = (u: number) => Math.sqrt(Math.min(1, u * 6)) * (u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) * 0.7 + 0.3 : 1);

const roundTip = (v: number) => Math.sqrt(1 - 0.3 * v * v);
const frill = (seed: number) => (v: number) => 1 - 0.07 * (0.5 + 0.5 * Math.cos(v * 3.5 * Math.PI + seed));
const notch = (v: number) => 1 - 0.12 * Math.exp(-((v / 0.22) ** 2));
const teeth = (v: number) => 1 - 0.05 * (0.5 + 0.5 * Math.cos(v * 3 * Math.PI));

/** Petal placement: azimuth around the flower axis, radial offset, height, elevation (0 flat → 90° upright), roll. */
function place(az: number, r: number, h: number, elev: number, roll = 0) {
  return new Matrix4()
    .makeRotationZ(az)
    .multiply(new Matrix4().makeTranslation(0, r, h))
    .multiply(new Matrix4().makeRotationX(elev))
    .multiply(new Matrix4().makeRotationY(roll));
}
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));

/** Tintable petal shading: base `low` → tip 1, back face a touch flatter, ambient occlusion towards the base. */
function petalShade(low: number, ao: number, warm: [number, number, number] = [1, 1, 1], backTint = 1, baseTint = 1) {
  return (u: number, v: number, back: boolean): Shade => {
    const lum = (low + (1 - low) * Math.pow(u, 0.8)) * (1 - 0.45 * (1 - u) ** 2) * ao * (back ? 0.86 : 1) * (1 - 0.06 * Math.abs(v));
    const w = 1 - u;
    const tint = (baseTint + (1 - baseTint) * Math.min(1, u * 1.6)) * (back ? backTint : 1);
    return [lum * (1 - w * (1 - warm[0])), lum * (1 - w * (1 - warm[1])), lum * (1 - w * (1 - warm[2])), tint];
  };
}
const flat = (hex: string, tint = 0, k = 1): (() => Shade) => {
  const [r, g, b] = lin(hex);
  return () => [r * k, g * k, b * k, tint];
};

const LOD = { hi: { nu: 6, nv: 6 }, lo: { nu: 3, nv: 3 } };

// ---- species ----

function marigold(lod: Lod) {
  const b = new Builder();
  const r = rng(11);
  const { nu, nv } = LOD[lod];
  const k = lod === "hi" ? 1 : 0.55;
  const rings = [
    { n: 15, elev: 10, len: 0.62, r0: 0.3, h: 0, curl: -0.35, ao: 1 },
    { n: 14, elev: 28, len: 0.56, r0: 0.24, h: 0.04, curl: -0.1, ao: 0.92 },
    { n: 12, elev: 46, len: 0.48, r0: 0.17, h: 0.08, curl: 0.2, ao: 0.82 },
    { n: 10, elev: 63, len: 0.4, r0: 0.1, h: 0.12, curl: 0.45, ao: 0.72 },
    { n: 8, elev: 80, len: 0.28, r0: 0.04, h: 0.16, curl: 0.6, ao: 0.62 },
    { n: 5, elev: 88, len: 0.2, r0: 0.01, h: 0.2, curl: 0.7, ao: 0.55 },
  ];
  rings.forEach((ring, ri) => {
    const n = Math.max(4, Math.round(ring.n * k));
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + ri * 0.37 + r(-0.12, 0.12);
      const len = ring.len * r(0.88, 1.08);
      petal(
        b,
        {
          length: len,
          width: len * 0.46,
          profile: fan,
          tip: frill(r(0, 6)),
          cup: 0.3,
          curl: ring.curl + r(-0.15, 0.15),
          ruffle: 0.22,
          ruffleFreq: 3,
          ruffleSeed: r(0, 6),
          thickness: 0.018,
          nu,
          nv,
          shade: petalShade(0.62, ring.ao, [1, 0.8, 0.62]),
        },
        place(az, ring.r0, ring.h, (ring.elev + r(-6, 6)) * DEG, r(-0.15, 0.15)),
      );
    }
  });
  // tight heart of tiny florets in the petals' own colour, deepened
  b.solid(new SphereGeometry(0.11, 8, 6), at(0, 0, 0.16), () => [0.45, 0.32, 0.2, 1]);
  // green calyx cupping the head from behind, seen as it tumbles
  b.solid(new SphereGeometry(0.17, 10, 6), at(0, 0, -0.13, 0, 0, 0, 1, 1, 0.4), flat("#5F6E26", 0, 0.9));
  return b.build();
}

function rose(lod: Lod) {
  const b = new Builder();
  const r = rng(23);
  const { nu, nv } = LOD[lod];
  const N = lod === "hi" ? 15 : 9;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const len = 0.36 + 0.52 * t;
    petal(
      b,
      {
        length: len,
        width: len * (0.78 - 0.18 * t),
        profile: round,
        tip: roundTip,
        cup: 0.6 - 0.25 * t,
        curl: 0.3 - 0.9 * t + r(-0.1, 0.1),
        thickness: 0.022,
        nu,
        nv,
        shade: petalShade(0.55, 0.62 + 0.38 * t, [1, 0.92, 0.85], 0.85),
      },
      place(i * 137.5 * DEG, 0.02 + 0.12 * t, 0.14 * (1 - t), (84 - 58 * Math.pow(t, 0.8) + r(-4, 4)) * DEG, r(-0.1, 0.1)),
    );
  }
  for (let i = 0; i < 5; i++) {
    petal(
      b,
      {
        length: 0.42,
        width: 0.09,
        profile: pointed,
        cup: 0.2,
        curl: -0.4,
        thickness: 0.015,
        nu: Math.max(3, nu - 2),
        nv: 2,
        shade: flat("#4E6B2E"),
      },
      place((i / 5) * Math.PI * 2 + 0.3, 0.06, -0.12, -22 * DEG),
    );
  }
  b.solid(new SphereGeometry(0.12, 8, 6), at(0, 0, -0.12), flat("#56732F"));
  return b.build();
}

function lotus(lod: Lod) {
  const b = new Builder();
  const r = rng(37);
  const { nu, nv } = LOD[lod];
  const layers =
    lod === "hi"
      ? [
          { n: 8, elev: 20, len: 0.95, off: 0 },
          { n: 8, elev: 40, len: 0.86, off: 0.39 },
          { n: 6, elev: 62, len: 0.7, off: 0.2 },
        ]
      : [
          { n: 7, elev: 24, len: 0.95, off: 0 },
          { n: 5, elev: 52, len: 0.78, off: 0.4 },
        ];
  const cream = lin("#FFF3EA");
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++) {
      const len = L.len * r(0.92, 1.05);
      const ao = 1 - li * 0.1;
      petal(
        b,
        {
          length: len,
          width: len * 0.3,
          profile: pointed,
          cup: 0.62,
          curl: 0.35 + r(-0.1, 0.1),
          thickness: 0.024,
          nu,
          nv,
          // pale cream at the base flushing to the palette colour at the tip
          shade: (u, v, back) => {
            const l = (0.82 + 0.18 * u) * ao * (back ? 0.9 : 1) * (1 - 0.3 * (1 - u) ** 3);
            return [cream[0] * l, cream[1] * l, cream[2] * l, (0.15 + 0.85 * Math.pow(u, 1.4)) * (back ? 0.85 : 1) * (1 - 0.08 * Math.abs(v))];
          },
        },
        place((i / L.n) * Math.PI * 2 + L.off, 0.12, 0.04 * li, (L.elev + r(-5, 5)) * DEG, r(-0.08, 0.08)),
      );
    }
  });
  b.solid(new CylinderGeometry(0.17, 0.13, 0.14, lod === "hi" ? 14 : 8), at(0, 0, 0.12, Math.PI / 2), flat("#C3BB45"));
  if (lod === "hi") {
    for (let i = 0; i < 18; i++) {
      const az = (i / 18) * Math.PI * 2;
      b.solid(new CylinderGeometry(0.012, 0.012, 0.2, 4), place(az, 0.17, 0.1, 55 * DEG).multiply(at(0, 0.1, 0)), flat("#F0C23C"));
    }
  }
  return b.build();
}

function jasmine(lod: Lod) {
  const b = new Builder();
  const r = rng(41);
  const { nu, nv } = LOD[lod];
  const n = 6;
  for (let i = 0; i < n; i++) {
    petal(
      b,
      {
        length: 0.82 * r(0.92, 1.05),
        width: 0.22,
        profile: ellipse,
        cup: 0.15,
        curl: -0.25,
        thickness: 0.02,
        nu,
        nv,
        shade: petalShade(0.82, 1, [0.95, 1, 0.82]),
      },
      place((i / n) * Math.PI * 2 + r(-0.08, 0.08), 0.05, 0, (6 + r(-4, 4)) * DEG, r(-0.2, 0.2)),
    );
  }
  // long slender corolla tube behind the star of petals
  b.solid(new CylinderGeometry(0.055, 0.04, 0.6, lod === "hi" ? 8 : 5), at(0, 0, -0.3, Math.PI / 2), flat("#E9E6C6"));
  b.solid(new SphereGeometry(0.05, 6, 4), at(0, 0, 0.03), flat("#E1C35A"));
  return b.build();
}

function chrysanthemum(lod: Lod) {
  const b = new Builder();
  const r = rng(53);
  const { nu } = LOD[lod];
  const k = lod === "hi" ? 1 : 0.5;
  const rings = [
    { n: 18, elev: 14, len: 0.85, ao: 1 },
    { n: 16, elev: 36, len: 0.7, ao: 0.9 },
    { n: 12, elev: 60, len: 0.5, ao: 0.78 },
    { n: 8, elev: 80, len: 0.3, ao: 0.66 },
  ];
  rings.forEach((ring, ri) => {
    const n = Math.max(5, Math.round(ring.n * k));
    for (let i = 0; i < n; i++) {
      const len = ring.len * r(0.9, 1.06);
      petal(
        b,
        {
          length: len,
          width: len * 0.13,
          profile: strap,
          tip: roundTip,
          cup: 0.55,
          curl: 0.1 + ri * 0.15 + r(-0.15, 0.15),
          thickness: 0.016,
          nu: Math.max(3, nu - 1),
          nv: 2,
          shade: petalShade(0.66, ring.ao, [1, 0.9, 0.7]),
        },
        place((i / n) * Math.PI * 2 + ri * 0.5, 0.06, ri * 0.03, (ring.elev + r(-6, 6)) * DEG),
      );
    }
  });
  b.solid(new SphereGeometry(0.08, 6, 5), at(0, 0, 0.12), () => [0.55, 0.4, 0.05, 1]);
  return b.build();
}

function blossom(lod: Lod) {
  const b = new Builder();
  const r = rng(67);
  const { nu, nv } = LOD[lod];
  const white = lin("#FFF6F4");
  for (let i = 0; i < 5; i++) {
    petal(
      b,
      {
        length: 0.68,
        width: 0.36,
        profile: round,
        tip: notch,
        cup: 0.35,
        curl: 0.15,
        thickness: 0.02,
        nu,
        nv,
        // white at the heart flushing pink towards the rim
        shade: (u, _v, back) => {
          const l = (0.86 + 0.14 * u) * (back ? 0.9 : 1);
          return [white[0] * l, white[1] * l, white[2] * l, 0.2 + 0.8 * Math.pow(u, 0.9)];
        },
      },
      place((i / 5) * Math.PI * 2 + r(-0.06, 0.06), 0.04, 0, (18 + r(-5, 5)) * DEG, r(-0.1, 0.1)),
    );
  }
  b.solid(new SphereGeometry(0.07, 6, 4), at(0, 0, 0.03), flat("#D99A3A"));
  if (lod === "hi") {
    for (let i = 0; i < 10; i++) {
      const m = place((i / 10) * Math.PI * 2, 0.03, 0.02, 58 * DEG);
      b.solid(new CylinderGeometry(0.01, 0.01, 0.26, 4), m.clone().multiply(at(0, 0.13, 0)), flat("#F3E9D8"));
      b.solid(new SphereGeometry(0.026, 5, 4), m.clone().multiply(at(0, 0.27, 0)), flat("#E6B43E"));
    }
  }
  return b.build();
}

function calendula(lod: Lod) {
  const b = new Builder();
  const r = rng(79);
  const { nu, nv } = LOD[lod];
  const k = lod === "hi" ? 1 : 0.55;
  const rings = [
    { n: 16, elev: 6, len: 0.72, ao: 1 },
    { n: 14, elev: 18, len: 0.62, ao: 0.9 },
    { n: 10, elev: 34, len: 0.45, ao: 0.8 },
  ];
  rings.forEach((ring, ri) => {
    const n = Math.max(6, Math.round(ring.n * k));
    for (let i = 0; i < n; i++) {
      const len = ring.len * r(0.92, 1.05);
      petal(
        b,
        {
          length: len,
          width: len * 0.17,
          profile: strap,
          tip: teeth,
          cup: 0.2,
          curl: -0.12 + ri * 0.1,
          ruffle: 0.08,
          ruffleSeed: r(0, 6),
          thickness: 0.016,
          nu,
          nv: Math.max(2, nv - 2),
          shade: petalShade(0.6, ring.ao, [1, 0.85, 0.7]),
        },
        place((i / n) * Math.PI * 2 + ri * 0.31, 0.2, ri * 0.02, (ring.elev + r(-4, 4)) * DEG),
      );
    }
  });
  b.solid(new SphereGeometry(0.24, lod === "hi" ? 14 : 8, 6), at(0, 0, 0.04, 0, 0, 0, 1, 1, 0.42), flat("#7E4212"));
  return b.build();
}

function bud(lod: Lod) {
  const b = new Builder();
  const r = rng(97);
  const { nu, nv } = LOD[lod];
  for (let i = 0; i < 5; i++) {
    petal(
      b,
      {
        length: 0.85,
        width: 0.3,
        profile: pointed,
        cup: 0.95,
        curl: 0.45,
        thickness: 0.02,
        nu,
        nv,
        shade: petalShade(0.7, 0.9, [0.95, 1, 0.85]),
      },
      place((i / 5) * Math.PI * 2 + r(-0.1, 0.1), 0.02, 0, (84 + r(-3, 3)) * DEG),
    );
  }
  for (let i = 0; i < 5; i++) {
    petal(
      b,
      { length: 0.34, width: 0.1, profile: pointed, cup: 0.5, curl: 0.2, thickness: 0.015, nu: 3, nv: 2, shade: flat("#5C7A34") },
      place((i / 5) * Math.PI * 2 + 0.6, 0.03, -0.02, 62 * DEG),
    );
  }
  b.solid(new CylinderGeometry(0.035, 0.035, 0.3, 5), at(0, 0, -0.15, Math.PI / 2), flat("#557130"));
  // centred on the bud's body so it tumbles about its middle
  b.pos.forEach((_, i) => {
    if (i % 3 === 2) b.pos[i] -= 0.35;
  });
  return b.build();
}

/** A single loose petal, centred so it spins about its middle. */
function loose(spec: Omit<PetalSpec, "nu" | "nv" | "length">, lod: Lod) {
  const b = new Builder();
  const { nu, nv } = LOD[lod];
  petal(b, { ...spec, length: 1, nu: nu + 1, nv: nv + 1 }, at(0, -0.5, 0));
  return b.build();
}

const rosePetal = (lod: Lod) =>
  loose({ width: 0.62, profile: round, tip: roundTip, cup: 0.45, curl: -0.45, thickness: 0.025, shade: petalShade(0.7, 1, [1, 0.95, 0.82], 0.88) }, lod);
const marigoldPetal = (lod: Lod) =>
  loose({ width: 0.5, profile: fan, tip: frill(1.3), cup: 0.3, curl: -0.25, ruffle: 0.25, ruffleSeed: 2, thickness: 0.025, shade: petalShade(0.62, 1, [1, 0.82, 0.62]) }, lod);
const lotusPetal = (lod: Lod) => {
  const cream = lin("#FFF3EA");
  return loose(
    {
      width: 0.32,
      profile: pointed,
      cup: 0.55,
      curl: 0.3,
      thickness: 0.026,
      shade: (u, _v, back) => {
        const l = (0.84 + 0.16 * u) * (back ? 0.9 : 1);
        return [cream[0] * l, cream[1] * l, cream[2] * l, 0.15 + 0.85 * Math.pow(u, 1.3)];
      },
    },
    lod,
  );
};
/** A slender jasmine petal, faintly green-cream at its base. */
const jasminePetal = (lod: Lod) =>
  loose({ width: 0.3, profile: ellipse, cup: 0.25, curl: -0.3, thickness: 0.022, shade: petalShade(0.84, 1, [0.95, 1, 0.84]) }, lod);
/** A round blossom petal with a notched tip, white at the base flushing pink. */
const blossomPetal = (lod: Lod) => {
  const white = lin("#FFF6F4");
  return loose(
    {
      width: 0.55,
      profile: round,
      tip: notch,
      cup: 0.35,
      curl: -0.2,
      thickness: 0.022,
      shade: (u, _v, back) => {
        const l = (0.88 + 0.12 * u) * (back ? 0.9 : 1);
        return [white[0] * l, white[1] * l, white[2] * l, 0.25 + 0.75 * Math.pow(u, 0.9)];
      },
    },
    lod,
  );
};

export interface Species {
  name: string;
  build: (lod: Lod) => BufferGeometry;
  /** World radius before per-instance variation. */
  size: number;
  /** Terminal fall speed range, world units per second. */
  fall: [number, number];
  /** How strongly wind and flutter carry it: loose petals are all sail, full roses are heavy. */
  sail: number;
  /** Base tumble rate, radians per second. */
  spin: number;
  /** Palette tints, sRGB hex. */
  palette: string[];
}

/**
 * Coordinated royal palette: saffron to gold, rose to burgundy, blush lotus, ivory jasmine. The shower uses the
 * loose petals (engine.ts LAYERS and BURSTS); the whole blooms stay available to mix back in there.
 */
export const SPECIES = {
  marigold: { name: "marigold", build: marigold, size: 0.32, fall: [0.75, 1.15], sail: 0.55, spin: 0.7, palette: ["#E8590C", "#F57C00", "#F2A81D", "#C8430A"] },
  rose: { name: "rose", build: rose, size: 0.36, fall: [0.95, 1.35], sail: 0.4, spin: 0.5, palette: ["#C98B93", "#C2416A", "#F2B49B", "#7A1E30"] },
  lotus: { name: "lotus", build: lotus, size: 0.42, fall: [0.85, 1.2], sail: 0.45, spin: 0.4, palette: ["#F3B6C2", "#C2307A", "#F6C1A6", "#D94F7C"] },
  jasmine: { name: "jasmine", build: jasmine, size: 0.17, fall: [0.5, 0.8], sail: 0.85, spin: 1.1, palette: ["#FBF6E9", "#F3E7C9", "#F6EBB0"] },
  chrysanthemum: { name: "chrysanthemum", build: chrysanthemum, size: 0.17, fall: [0.6, 0.9], sail: 0.7, spin: 0.9, palette: ["#F2C230", "#E9B21E", "#F5CF4A"] },
  blossom: { name: "blossom", build: blossom, size: 0.16, fall: [0.45, 0.75], sail: 0.9, spin: 1.2, palette: ["#F4A7B9", "#EC8FA8", "#F7B9C4"] },
  calendula: { name: "calendula", build: calendula, size: 0.24, fall: [0.7, 1.0], sail: 0.6, spin: 0.8, palette: ["#F28A1A", "#EE7B10", "#F59B2A"] },
  bud: { name: "bud", build: bud, size: 0.13, fall: [0.7, 1.0], sail: 0.6, spin: 1.3, palette: ["#FBF4E2", "#C2416A", "#F08A1C"] },
  rosePetal: { name: "rosePetal", build: rosePetal, size: 0.13, fall: [0.32, 0.55], sail: 1.2, spin: 2.2, palette: ["#C98B93", "#C2416A", "#F2B49B", "#7A1E30", "#D9677F"] },
  marigoldPetal: { name: "marigoldPetal", build: marigoldPetal, size: 0.1, fall: [0.35, 0.6], sail: 1.2, spin: 2.6, palette: ["#E8590C", "#F57C00", "#F2A81D", "#C8430A"] },
  lotusPetal: { name: "lotusPetal", build: lotusPetal, size: 0.17, fall: [0.4, 0.62], sail: 1.1, spin: 1.8, palette: ["#F3B6C2", "#C2307A", "#F6C1A6", "#D94F7C"] },
  jasminePetal: { name: "jasminePetal", build: jasminePetal, size: 0.1, fall: [0.36, 0.58], sail: 1.25, spin: 2.4, palette: ["#FBF6E9", "#F3E7C9", "#F6EBB0"] },
  blossomPetal: { name: "blossomPetal", build: blossomPetal, size: 0.1, fall: [0.34, 0.56], sail: 1.25, spin: 2.3, palette: ["#F4A7B9", "#EC8FA8", "#F7B9C4"] },
} satisfies Record<string, Species>;

export type SpeciesName = keyof typeof SPECIES;
