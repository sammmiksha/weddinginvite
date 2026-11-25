/**
 * The floral shower: one WebGL renderer drawing procedural 3D flowers (see geometry.ts) in three depth layers.
 *
 * - Background: small flowers on low-poly meshes, rendered at reduced resolution into a target and composited
 *   through a soft blur, so they read as out of focus and hazed by distance.
 * - Middle ground and foreground: full-detail meshes lit by a warm key, a hemisphere sky and a room environment,
 *   with sheen on the petals and soft contact shadows cast on the invitation behind them.
 *
 * Every species is one InstancedMesh per layer group; particles live in fixed pools and are swapped out of the
 * live range when they leave, so nothing is allocated while it runs. Motion is integrated on the CPU: relaxation
 * towards a terminal fall plus a slowly turning wind with gusts, per-flower flutter, multi-axis tumbling with
 * occasional kicks, drift around the pointer, scroll parallax, and keep-clear guards that fade and steer flowers
 * off the invitation's important parts.
 */
import {
  AmbientLight,
  CanvasTexture,
  Color,
  CustomBlending,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type BufferGeometry,
  type Material,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SPECIES, type SpeciesName } from "./geometry";

/** A part of the page flowers keep clear of: they fade to `alpha` over it and are steered out sideways. */
export interface Guard {
  el: Element;
  alpha: number;
}

type Layer = 0 | 1 | 2;
const BG: Layer = 0;
const FG: Layer = 2;

interface LayerDef {
  z: [number, number];
  /** Live flowers aimed for at full density. */
  count: number;
  scale: number;
  mix: [SpeciesName, number][];
}

/**
 * A shower of loose petals, as at a wedding: rose and marigold most, with jasmine, blossom and lotus. Petals
 * are small and light, so more of them fall than whole blooms did, and they flutter rather than drop.
 */
const LAYERS: LayerDef[] = [
  {
    z: [-13, -6],
    count: 34,
    scale: 0.95,
    mix: [["marigoldPetal", 0.3], ["rosePetal", 0.28], ["jasminePetal", 0.16], ["blossomPetal", 0.14], ["lotusPetal", 0.12]],
  },
  {
    z: [-3.5, 2.5],
    count: 24,
    scale: 1,
    mix: [["rosePetal", 0.3], ["marigoldPetal", 0.3], ["jasminePetal", 0.14], ["lotusPetal", 0.14], ["blossomPetal", 0.12]],
  },
  {
    z: [4.5, 7.5],
    count: 5,
    scale: 1.05,
    mix: [["rosePetal", 0.45], ["marigoldPetal", 0.25], ["lotusPetal", 0.15], ["blossomPetal", 0.15]],
  },
];

const CAM_Z = 12;
const FOV = 40;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const halfHeightAt = (z: number) => TAN * (CAM_Z - z);

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pickWeighted = <T>(mix: [T, number][]) => {
  let r = Math.random() * mix.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of mix) if ((r -= w) <= 0) return v;
  return mix[mix.length - 1][0];
};

interface Particle {
  layer: Layer;
  pos: Vector3;
  vel: Vector3;
  q: Quaternion;
  /** angular velocity (world axes, rad/s) and the rate it settles back to */
  w: Vector3;
  w0: Vector3;
  size: number;
  fall: number;
  sail: number;
  drag: number;
  flutterA: number;
  flutterF: number;
  flutterDir: number;
  phase: number;
  age: number;
  alpha: number;
  color: Color;
  /** burst flowers leave instead of recycling to the top */
  burst: boolean;
  /** seconds it lives; it fades out over the last 0.8 s */
  life: number;
}

/** One instanced mesh and its particle pool; live particles are items[0 .. n). */
interface Bin {
  species: SpeciesName;
  mesh: InstancedMesh;
  alpha: InstancedBufferAttribute;
  items: Particle[];
  n: number;
  main: boolean;
}

const newParticle = (): Particle => ({
  layer: 1,
  pos: new Vector3(),
  vel: new Vector3(),
  q: new Quaternion(),
  w: new Vector3(),
  w0: new Vector3(),
  size: 1,
  fall: 1,
  sail: 1,
  drag: 1,
  flutterA: 0,
  flutterF: 1,
  flutterDir: 0,
  phase: 0,
  age: 0,
  alpha: 0,
  color: new Color(),
  burst: false,
  life: 0,
});

/**
 * Adds per-instance alpha (fades, guards) and a per-vertex tint mask (palette colour on petals, natural colour on
 * hearts and sepals) to a stock material; `glow` adds a little light passing through thin petals.
 */
function extend(material: Material, opts: { tint: boolean; glow: number }) {
  material.customProgramCacheKey = () => `floral:${opts.tint}:${opts.glow}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader =
      `attribute float instanceAlpha;\nvarying float vAlpha;\n${opts.tint ? "attribute float tintMask;\n" : ""}` +
      shader.vertexShader.replace(
        "#include <color_vertex>",
        opts.tint
          ? `vColor = vec3(1.0);
#ifdef USE_COLOR
  vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor *= mix(vec3(1.0), instanceColor.rgb, tintMask);
#endif
vAlpha = instanceAlpha;`
          : "#include <color_vertex>\nvAlpha = instanceAlpha;",
      );
    shader.fragmentShader =
      "varying float vAlpha;\n" +
      shader.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vAlpha;")
        .replace(
          "#include <emissivemap_fragment>",
          opts.glow ? `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${opts.glow.toFixed(3)};` : "#include <emissivemap_fragment>",
        );
  };
}

/** Soft round shadow, dark at the centre and feathered to nothing. */
function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** Composites the background layer: blur, a little haze towards the page's cream, tone map, premultiply. */
const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tMap, vUv) * 0.2;
  c += texture2D(tMap, vUv + vec2(texel.x, 0.0)) * 0.12;
  c += texture2D(tMap, vUv - vec2(texel.x, 0.0)) * 0.12;
  c += texture2D(tMap, vUv + vec2(0.0, texel.y)) * 0.12;
  c += texture2D(tMap, vUv - vec2(0.0, texel.y)) * 0.12;
  c += texture2D(tMap, vUv + texel) * 0.08;
  c += texture2D(tMap, vUv - texel) * 0.08;
  c += texture2D(tMap, vUv + vec2(texel.x, -texel.y)) * 0.08;
  c += texture2D(tMap, vUv + vec2(-texel.x, texel.y)) * 0.08;
  vec3 rgb = c.a > 0.001 ? c.rgb / c.a : vec3(0.0);
  rgb = mix(rgb, vec3(1.0, 0.93, 0.82), 0.14);
  gl_FragColor = vec4(rgb, c.a * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

const BURSTS = {
  grand: [
    ["marigoldPetal", 55],
    ["rosePetal", 50],
    ["jasminePetal", 16],
    ["blossomPetal", 12],
    ["lotusPetal", 10],
  ],
  small: [
    ["rosePetal", 6],
    ["marigoldPetal", 5],
    ["jasminePetal", 3],
    ["blossomPetal", 2],
  ],
} satisfies Record<string, [SpeciesName, number][]>;
export type BurstSize = keyof typeof BURSTS;

export class FloralEngine {
  private renderer: WebGLRenderer;
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  private bgScene = new Scene();
  private mainScene = new Scene();
  private shadowScene = new Scene();
  private compositeScene = new Scene();
  private orthoCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private rt = new WebGLRenderTarget(1, 1);
  private composite: ShaderMaterial;
  private envTex: Texture;
  private shadowTex = shadowTexture();
  private shadows: InstancedMesh;
  private shadowAlpha: InstancedBufferAttribute;
  private bins: Bin[] = [];
  /** bins by layer group: [background bins, main bins] */
  private binOf = new Map<string, Bin>();

  private W = 1;
  private H = 1;
  private dpr = 1;
  private quality = 1;
  private density = 1;
  private active = false;
  private prewarmed = false;
  private raf = 0;
  private last = 0;
  private time = 0;
  /** ambient density multiplier: rises after the reveal, eases back to 1 */
  private boost = 1;
  private spawnDebt = [0, 0, 0];
  /** ambient (non-burst) flowers alive per layer, counted once per frame */
  private ambient = [0, 0, 0];
  private gust = 0;
  private gustDir = 1;
  private frameTimes: number[] = [];

  private pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: -1e4, fine: false };
  private scrollY = window.scrollY;
  private scrollDelta = 0;

  // scratch
  private m = new Matrix4();
  private v = new Vector3();
  private v2 = new Vector3();
  private qa = new Quaternion();
  private axis = new Vector3();
  private zAxis = new Vector3(0, 0, 1);

  constructor(
    private canvas: HTMLCanvasElement,
    private guards: () => Guard[],
    /** screen y (px) flowers fade out above, so the shower stays around the invitation instead of sinking down the page */
    private floor: () => number,
  ) {
    const dprRaw = window.devicePixelRatio || 1;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: dprRaw < 2, powerPreference: "high-performance", premultipliedAlpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.dpr = Math.min(dprRaw, coarse ? 1.75 : 2);
    this.pointer.fine = !coarse;
    const cores = navigator.hardwareConcurrency || 4;
    this.density = (coarse ? 0.85 : 1) * (cores <= 4 ? 0.75 : 1);

    const pmrem = new PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    for (const scene of [this.bgScene, this.mainScene]) {
      scene.environment = this.envTex;
      scene.environmentIntensity = 0.3;
      scene.add(new HemisphereLight(0xfff3df, 0xc89870, 0.7));
      scene.add(new AmbientLight(0xffffff, 0.15));
      const key = new DirectionalLight(0xfff0d4, 2.1);
      key.position.set(-4, 6, 8);
      scene.add(key);
      const fill = new DirectionalLight(0xffd6de, 0.55);
      fill.position.set(5, -3, 4);
      scene.add(fill);
    }

    // one material per layer group, shared by every species in it
    const mainMat = new MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.45,
      sheenColor: new Color(0xfff1e0),
      side: DoubleSide,
      // petals are thin shells: one pass, depth-tested, instead of three's back-then-front transparent passes
      forceSinglePass: true,
      transparent: true,
    });
    extend(mainMat, { tint: true, glow: 0.04 });
    const bgMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: DoubleSide, forceSinglePass: true, transparent: true });
    extend(bgMat, { tint: true, glow: 0.07 });

    const caps = this.capacities();
    for (const name of Object.keys(SPECIES) as SpeciesName[]) {
      for (const main of [false, true]) {
        const cap = main ? caps.main[name] : caps.bg[name];
        if (!cap) continue;
        const geo: BufferGeometry = SPECIES[name].build(main ? "hi" : "lo");
        const alpha = new InstancedBufferAttribute(new Float32Array(cap), 1);
        geo.setAttribute("instanceAlpha", alpha);
        const mesh = new InstancedMesh(geo, main ? mainMat : bgMat, cap);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        (main ? this.mainScene : this.bgScene).add(mesh);
        const bin: Bin = { species: name, mesh, alpha, items: Array.from({ length: cap }, newParticle), n: 0, main };
        this.bins.push(bin);
        this.binOf.set(`${name}:${main ? 1 : 0}`, bin);
      }
    }

    const shadowCap = this.bins.filter((b) => b.main).reduce((s, b) => s + b.items.length, 0);
    const shadowGeo = new PlaneGeometry(1, 1);
    this.shadowAlpha = new InstancedBufferAttribute(new Float32Array(shadowCap), 1);
    shadowGeo.setAttribute("instanceAlpha", this.shadowAlpha);
    const shadowMat = new MeshBasicMaterial({ map: this.shadowTex, color: 0x4a2410, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
    extend(shadowMat, { tint: false, glow: 0 });
    this.shadows = new InstancedMesh(shadowGeo, shadowMat, shadowCap);
    this.shadows.count = 0;
    this.shadows.frustumCulled = false;
    this.shadowScene.add(this.shadows);

    this.composite = new ShaderMaterial({
      uniforms: { tMap: { value: this.rt.texture }, texel: { value: new Vector2() } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: COMPOSITE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    this.compositeScene.add(new Mesh(new PlaneGeometry(2, 2), this.composite));

    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("scroll", this.onScroll, { passive: true });
    window.addEventListener("pointermove", this.onPointer, { passive: true });
    window.addEventListener("touchstart", this.onTouch, { passive: true });
    window.addEventListener("touchmove", this.onTouch, { passive: true });
    canvas.addEventListener("webglcontextlost", this.stop);
  }

  /** Pool sizes: enough for full ambient density in each layer plus a grand burst on top. */
  private capacities() {
    const bg: Partial<Record<SpeciesName, number>> = {};
    const main: Partial<Record<SpeciesName, number>> = {};
    const add = (rec: typeof bg, name: SpeciesName, n: number) => (rec[name] = (rec[name] ?? 0) + Math.ceil(n));
    LAYERS.forEach((L, li) => {
      const total = L.mix.reduce((s, [, w]) => s + w, 0);
      for (const [name, w] of L.mix) add(li === BG ? bg : main, name, (L.count * 2.2 * w) / total + 2);
    });
    for (const [name, n] of BURSTS.grand) {
      add(main, name, n * 0.9);
      add(bg, name, n * 0.2);
    }
    return { bg, main };
  }

  private resize = () => {
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.renderer.setPixelRatio(this.dpr * this.quality);
    this.renderer.setSize(this.W, this.H, false);
    this.camera.aspect = this.W / this.H;
    this.camera.updateProjectionMatrix();
    const s = 0.4 * this.dpr * this.quality;
    const rw = Math.max(1, Math.round(this.W * s));
    const rh = Math.max(1, Math.round(this.H * s));
    this.rt.setSize(rw, rh);
    this.composite.uniforms.texel.value.set(1.6 / rw, 1.6 / rh);
    // density follows screen area: a phone gets a lighter shower than a wide desktop
    this.areaScale = Math.min(1.25, Math.max(0.5, Math.sqrt((this.W * this.H) / (1280 * 800))));
  };
  private areaScale = 1;

  private onScroll = () => {
    const y = window.scrollY;
    this.scrollDelta += y - this.scrollY;
    this.scrollY = y;
  };

  private movePointer(x: number, y: number) {
    const now = performance.now();
    const dt = Math.max(8, now - this.pointer.t);
    if (now - this.pointer.t < 200) {
      // px per second, smoothed
      this.pointer.vx = this.pointer.vx * 0.6 + (((x - this.pointer.x) / dt) * 1000) * 0.4;
      this.pointer.vy = this.pointer.vy * 0.6 + (((y - this.pointer.y) / dt) * 1000) * 0.4;
    } else {
      this.pointer.vx = this.pointer.vy = 0;
    }
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.t = now;
  }
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || e.pointerType === "pen") this.movePointer(e.clientX, e.clientY);
  };
  private onTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) this.movePointer(t.clientX, t.clientY);
  };

  /**
   * Ambient shower on (spawning and recycling) or off: then every ambient flower fades out within a second
   * instead of finishing its fall, and rendering stops once they are gone.
   */
  setActive(on: boolean) {
    this.active = on;
    if (!on) {
      for (const b of this.bins) for (let i = 0; i < b.n; i++) b.items[i].life = Math.min(b.items[i].life, b.items[i].age + 1);
    }
    if (on && !this.prewarmed) {
      this.prewarmed = true;
      // start mid-shower: some flowers already spread down the screen, the rest arrive from above
      for (let li = 0; li < LAYERS.length; li++) {
        const n = Math.round(this.target(li as Layer) * 0.55);
        for (let i = 0; i < n; i++) this.spawnAmbient(li as Layer, true);
      }
    }
    this.start();
  }

  /** Flowers burst from a point on screen (viewport pixels). */
  burst(clientX: number, clientY: number, size: BurstSize) {
    const grand = size === "grand";
    const scale = Math.max(0.6, this.density * this.areaScale * this.quality);
    for (const [name, count] of BURSTS[size]) {
      const n = Math.max(1, Math.round(count * scale));
      for (let i = 0; i < n; i++) {
        const r = Math.random();
        const layer: Layer = grand ? (r < 0.14 ? BG : r < 0.88 ? 1 : FG) : r < 0.8 ? 1 : FG;
        const z = layer === FG ? rand(3, 5.5) : layer === BG ? rand(-8, -5) : rand(-1.5, 2.5);
        const p = this.spawn(name, layer, z);
        if (!p) continue;
        this.screenToWorld(clientX + rand(-10, 10), clientY + rand(-8, 8), z, p.pos);
        // speed scaled with depth so the burst spreads evenly on screen
        const k = halfHeightAt(z) / halfHeightAt(0);
        const angle = rand(0, Math.PI * 2);
        const speed = (grand ? rand(1.4, 4.4) : rand(0.8, 2)) * k;
        p.vel.set(Math.cos(angle) * speed, Math.sin(angle) * speed * 0.8 + (grand ? 1.6 : 1) * k, rand(-1, 1));
        p.drag = rand(1.1, 1.7) * (SPECIES[name].sail > 1 ? 1.25 : 1);
        p.w.set(rand(-5, 5), rand(-5, 5), rand(-5, 5));
        p.burst = true;
        p.alpha = 1;
        // a burst is a moment, not a second shower: it clears within a few seconds
        p.life = grand ? rand(2.8, 4.5) : rand(1.8, 2.6);
      }
    }
    if (grand) this.boost = 2;
    this.start();
  }

  private target(layer: Layer) {
    return LAYERS[layer].count * this.density * this.areaScale * this.quality * this.boost;
  }

  private spawn(name: SpeciesName, layer: Layer, z: number): Particle | null {
    const bin = this.binOf.get(`${name}:${layer === BG ? 0 : 1}`);
    if (!bin || bin.n >= bin.items.length) return null;
    const p = bin.items[bin.n++];
    const sp = SPECIES[name];
    p.layer = layer;
    p.pos.set(0, 0, z);
    p.vel.set(0, 0, 0);
    p.q.setFromAxisAngle(this.axis.randomDirection(), rand(0, Math.PI * 2));
    p.w0.randomDirection().multiplyScalar(sp.spin * rand(0.5, 1.4));
    p.w.copy(p.w0);
    p.size = sp.size * LAYERS[layer].scale * rand(0.8, 1.2);
    p.fall = rand(sp.fall[0], sp.fall[1]);
    p.sail = sp.sail * rand(0.8, 1.2);
    p.drag = rand(0.8, 1.2) * (sp.sail > 1 ? 1.6 : 1);
    p.flutterA = sp.sail * rand(0.12, 0.32);
    // swing rate in Hz: small petals flutter quickly, full heads sway slowly
    p.flutterF = rand(0.3, 0.65) * Math.sqrt(0.15 / sp.size);
    p.flutterDir = rand(0, Math.PI * 2);
    p.phase = rand(0, Math.PI * 2);
    p.age = 0;
    p.life = rand(5, 8);
    p.alpha = 0;
    p.burst = false;
    p.color.set(sp.palette[Math.floor(Math.random() * sp.palette.length)]);
    // a little variation within each tone
    p.color.offsetHSL(rand(-0.012, 0.012), rand(-0.05, 0.03), rand(-0.04, 0.04));
    return p;
  }

  private spawnAmbient(layer: Layer, spread = false) {
    const L = LAYERS[layer];
    const z = rand(L.z[0], L.z[1]);
    const p = this.spawn(pickWeighted(L.mix), layer, z);
    if (!p) return;
    const hh = halfHeightAt(z);
    const hw = hh * this.camera.aspect;
    p.pos.x = rand(-hw * 1.05, hw * 1.05) - this.windX() * 2.5;
    p.pos.y = spread ? rand(-hh, hh) : hh + p.size * 2 + rand(0, hh * 0.25);
    p.vel.y = -p.fall * (spread ? 1 : 0.2);
    if (spread) p.age = 1;
  }

  private screenToWorld(x: number, y: number, z: number, out: Vector3) {
    this.v.set((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1, 0.5).unproject(this.camera);
    this.v.sub(this.camera.position).normalize();
    const t = (z - this.camera.position.z) / this.v.z;
    out.copy(this.camera.position).addScaledVector(this.v, t);
  }

  /** Slowly turning breeze with the odd gust. */
  private windX() {
    const t = this.time;
    return 0.3 * Math.sin(t * 0.09) + 0.16 * Math.sin(t * 0.31 + 1.7) + 0.08 * Math.sin(t * 0.77 + 0.4) + this.gust * this.gustDir;
  }

  private start() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private stop = () => {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  private live() {
    return this.bins.reduce((s, b) => s + b.n, 0);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dtMs = Math.min(50, now - this.last);
    this.last = now;
    const dt = dtMs / 1000;
    this.time += dt;
    this.adapt(dtMs);

    // gusts come and go; after the reveal the shower eases back to its usual density
    this.gust *= Math.exp(-dt / 2.5);
    if (Math.random() < dt * 0.06) {
      this.gust = rand(0.25, 0.6);
      this.gustDir = Math.random() < 0.5 ? -1 : 1;
    }
    this.boost = 1 + (this.boost - 1) * Math.exp(-dt / 5);

    // ambient top-up: a steady arrival rate instead of everything at once
    this.ambient.fill(0);
    for (const b of this.bins) for (let i = 0; i < b.n; i++) if (!b.items[i].burst) this.ambient[b.items[i].layer]++;
    if (this.active) {
      for (let li = 0; li < 3; li++) {
        const want = this.target(li as Layer);
        if (this.ambient[li] < want) {
          this.spawnDebt[li] += dt * Math.max(0.6, want / 7);
          while (this.spawnDebt[li] >= 1) {
            this.spawnDebt[li] -= 1;
            this.spawnAmbient(li as Layer);
          }
        } else this.spawnDebt[li] = 0;
      }
    }

    this.step(dt);
    this.render();
    if (this.active || this.live() > 0) this.raf = requestAnimationFrame(this.frame);
  };

  /** Drops resolution and density if frames run long, so slower phones stay smooth. */
  private adapt(dtMs: number) {
    this.frameTimes.push(dtMs);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 24 && this.quality > 0.55) {
      this.quality = Math.max(0.55, this.quality - 0.15);
      this.resize();
    }
  }

  private step(dt: number) {
    const cam = this.camera;
    // gentle camera parallax with a fine pointer; flowers at different depths slide past each other
    const tx = this.pointer.fine && this.pointer.t > 0 ? ((this.pointer.x / this.W) * 2 - 1) * 0.35 : 0;
    const ty = this.pointer.fine && this.pointer.t > 0 ? -((this.pointer.y / this.H) * 2 - 1) * 0.25 : 0;
    cam.position.x += (tx - cam.position.x) * (1 - Math.exp(-dt * 2));
    cam.position.y += (ty - cam.position.y) * (1 - Math.exp(-dt * 2));
    cam.position.z = CAM_Z;
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();

    const wind = this.windX();
    const scroll = this.scrollDelta;
    this.scrollDelta = 0;
    const pointerLive = performance.now() - this.pointer.t < 1200;
    const rects = this.guards().map((g) => ({ r: g.el.getBoundingClientRect(), alpha: g.alpha }));
    const floorY = this.floor();
    const relax = (k: number) => 1 - Math.exp(-k * dt);
    let shadowN = 0;

    for (const bin of this.bins) {
      for (let i = bin.n - 1; i >= 0; i--) {
        const p = bin.items[i];
        p.age += dt;
        const hh = halfHeightAt(p.pos.z);
        const wpp = (2 * hh) / this.H; // world units per screen pixel at this depth

        // fall and wind with per-flower flutter: petals swing side to side and dip on each swing
        const f = p.flutterA * Math.sin(p.flutterF * p.age * Math.PI * 2 + p.phase);
        const tvx = wind * p.sail + f * Math.cos(p.flutterDir);
        const tvy = -p.fall - Math.abs(f) * 0.35;
        const tvz = f * Math.sin(p.flutterDir) * 0.4;
        const k = relax(p.drag);
        p.vel.x += (tvx - p.vel.x) * k;
        p.vel.y += (tvy - p.vel.y) * k;
        p.vel.z += (tvz - p.vel.z) * k;

        // screen position for the pointer and the guards
        this.v.copy(p.pos).project(cam);
        const sx = (this.v.x + 1) * 0.5 * this.W;
        const sy = (1 - this.v.y) * 0.5 * this.H;

        if (pointerLive) {
          const dx = sx - this.pointer.x;
          const dy = sy - this.pointer.y;
          const R = p.layer === FG ? 160 : p.layer === BG ? 80 : 120;
          const d = Math.hypot(dx, dy);
          if (d < R && d > 0.5) {
            const s = (1 - d / R) ** 2;
            const push = 900 * s * wpp * dt; // px/s² → world
            // flowers part around the touch, swirl a little, and are drawn along with its movement
            p.vel.x += (dx / d) * push + (-dy / d) * push * 0.3 + this.pointer.vx * wpp * s * dt * 1.4;
            p.vel.y -= (dy / d) * push - (dx / d) * push * 0.3 + this.pointer.vy * wpp * s * dt * 1.4;
            p.w.x += (dy / d) * s * dt * 6;
            p.w.y += (dx / d) * s * dt * 6;
          }
        }

        // fade in, and fade before sinking below the invitation (the end-of-life fade is applied exactly at write)
        let alphaTarget = Math.max(0, Math.min(1, p.age / 0.6, (floorY - sy) / 140));
        // keep clear of the lotus, the dates and the button: fade over them and drift out sideways. The test covers
        // the flower's own size on screen and where it will be shortly, so fast near flowers fade before they arrive.
        let guarded = false;
        const radiusPx = p.size / wpp;
        const aheadX = sx + (p.vel.x / wpp) * 0.4;
        const aheadY = sy - (p.vel.y / wpp) * 0.4;
        for (const { r, alpha } of rects) {
          const pad = 12 + radiusPx * 0.8;
          const l = r.left - pad;
          const rt = r.right + pad;
          const t = r.top - pad;
          const bt = r.bottom + pad;
          const now = sx > l && sx < rt && sy > t && sy < bt;
          if (now || (aheadX > l && aheadX < rt && aheadY > t && aheadY < bt)) {
            guarded = true;
            alphaTarget = Math.min(alphaTarget, p.layer === BG ? Math.max(alpha, 0.45) : alpha);
            if (now && p.layer !== BG) p.vel.x += Math.sign(sx - (r.left + r.right) / 2 || 1) * (p.layer === FG ? 1.6 : 0.9) * dt;
          }
        }
        p.alpha += (alphaTarget - p.alpha) * relax(guarded ? 9 : 4);

        p.pos.addScaledVector(p.vel, dt);
        // scroll parallax: near flowers travel with the page more than far ones
        p.pos.y += scroll * wpp * (p.layer === FG ? 0.9 : p.layer === BG ? 0.25 : 0.55);

        // tumbling: spin settles back to the flower's own rate, with an occasional kick
        if (Math.random() < dt * 0.08) p.w.add(this.v2.randomDirection().multiplyScalar(rand(1.5, 3.5)));
        p.w.lerp(p.w0, relax(0.5));
        const wl = p.w.length();
        if (wl > 1e-4) {
          this.qa.setFromAxisAngle(this.axis.copy(p.w).divideScalar(wl), wl * dt);
          p.q.premultiply(this.qa);
        }

        const hw = hh * cam.aspect;
        const out =
          p.pos.y < -hh - p.size * 3 ||
          Math.abs(p.pos.x) > hw * 1.6 ||
          p.pos.y > hh * 3 ||
          p.age >= p.life ||
          (sy > floorY && p.alpha < 0.03);
        if (out) {
          // back to the top while the shower runs, unless the layer is over density (after a burst)
          const recycle = this.active && !p.burst && this.ambient[p.layer] <= this.target(p.layer) + 0.5;
          if (recycle) {
            p.pos.x = rand(-hw * 1.05, hw * 1.05) - wind * 2.5;
            p.pos.y = hh + p.size * 2 + rand(0, hh * 0.2);
            p.vel.set(0, -p.fall * 0.2, 0);
            p.age = 0;
            p.life = rand(5, 8);
            p.alpha = 0;
          } else {
            if (!p.burst) this.ambient[p.layer]--;
            bin.items[i] = bin.items[bin.n - 1];
            bin.items[bin.n - 1] = p;
            bin.n--;
            continue;
          }
        }
      }

      // write instances
      for (let i = 0; i < bin.n; i++) {
        const p = bin.items[i];
        const shown = p.alpha * Math.min(1, Math.max(0, (p.life - p.age) / 0.8));
        this.m.compose(p.pos, p.q, this.v.setScalar(p.size));
        bin.mesh.setMatrixAt(i, this.m);
        bin.mesh.setColorAt(i, p.color);
        bin.alpha.setX(i, shown);
        if (bin.main) {
          // contact shadow on the page: offset away from the key light, squashed as the flower turns edge-on
          const n = this.v2.copy(this.zAxis).applyQuaternion(p.q);
          const near = p.layer === FG;
          const s = p.size * (near ? 1.9 : 1.35);
          const minor = s * Math.max(0.3, Math.abs(n.z));
          const off = p.size * (near ? 1.4 : 0.75);
          this.qa.setFromAxisAngle(this.zAxis, Math.atan2(n.y, n.x));
          this.v.set(p.pos.x + off * 0.55, p.pos.y - off, p.pos.z - 0.4);
          this.m.compose(this.v, this.qa, this.axis.set(minor, s, 1));
          this.shadows.setMatrixAt(shadowN, this.m);
          this.shadowAlpha.setX(shadowN, shown * (near ? 0.1 : 0.17));
          shadowN++;
        }
      }
      bin.mesh.count = bin.n;
      bin.mesh.instanceMatrix.needsUpdate = true;
      if (bin.mesh.instanceColor) bin.mesh.instanceColor.needsUpdate = true;
      bin.alpha.needsUpdate = true;
    }
    this.shadows.count = shadowN;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.shadowAlpha.needsUpdate = true;
  }

  private render() {
    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.bgScene, this.camera);
    r.setRenderTarget(null);
    r.clear();
    r.render(this.shadowScene, this.camera);
    r.render(this.compositeScene, this.orthoCam);
    r.clearDepth();
    r.render(this.mainScene, this.camera);
  }

  dispose() {
    this.stop();
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("scroll", this.onScroll);
    window.removeEventListener("pointermove", this.onPointer);
    window.removeEventListener("touchstart", this.onTouch);
    window.removeEventListener("touchmove", this.onTouch);
    this.canvas.removeEventListener("webglcontextlost", this.stop);
    const materials = new Set<Material>();
    for (const b of this.bins) {
      b.mesh.geometry.dispose();
      materials.add(b.mesh.material as Material);
      b.mesh.dispose();
    }
    materials.forEach((m) => m.dispose());
    this.shadows.geometry.dispose();
    (this.shadows.material as Material).dispose();
    this.shadows.dispose();
    this.shadowTex.dispose();
    this.composite.dispose();
    this.rt.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

