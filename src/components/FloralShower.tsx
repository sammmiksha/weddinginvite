import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { BurstSize, FloralEngine, Guard } from "../floral/engine";

export interface FloralShowerHandle {
  /** Flowers burst from a point on screen (viewport pixels). */
  burst(x: number, y: number, size: BurstSize): void;
}

/** Petals and marigolds for the fallback shower: blush and rose petals, saffron and marigold blooms. */
const FALLBACK_TONES = ["#F2C4C6", "#E7A9B1", "#D9708A", "#F7DCD9", "#F7B24A", "#F28C1B"];
/** The fallback's gentle ambient fall while the card is on screen: CSS only, a handful at a time. */
const AMBIENT = Array.from({ length: 10 }, (_, i) => ({
  left: (i * 41 + 7) % 100,
  size: 10 + ((i * 7) % 8),
  duration: 9 + ((i * 5) % 7),
  delay: -((i * 1.9) % 10),
  sway: 16 + ((i * 13) % 24),
  tone: FALLBACK_TONES[i % FALLBACK_TONES.length],
}));

/**
 * Without WebGL (some phones, emulators and in-app browsers), or once the GPU drops the context, flowers are
 * plain DOM petals: each burst throws petals and marigolds out of the point and lets them flutter down.
 */
function domBurst(layer: HTMLElement, x: number, y: number, size: BurstSize) {
  const count = size === "grand" ? 42 : 9;
  const reach = size === "grand" ? Math.min(window.innerWidth, 520) * 0.55 : 90;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const dist = reach * (0.45 + Math.random() * 0.55);
    const marigold = i % 5 === 4;
    const s = marigold ? 11 + Math.random() * 6 : 9 + Math.random() * 9;
    el.className = marigold ? "fallback-bloom" : "fallback-petal";
    el.style.cssText = [
      `left:${x}px`,
      `top:${y}px`,
      `width:${s}px`,
      `height:${marigold ? s : s * 0.72}px`,
      `background:${marigold ? FALLBACK_TONES[4 + (i % 2)] : FALLBACK_TONES[i % 4]}`,
      `--dx:${(Math.cos(angle) * dist).toFixed(1)}px`,
      `--dy:${(Math.sin(angle) * dist * 0.6 - reach * 0.35).toFixed(1)}px`,
      `--fall:${(window.innerHeight * (0.35 + Math.random() * 0.3)).toFixed(0)}px`,
      `--spin:${(Math.random() * 720 - 360).toFixed(0)}deg`,
      `animation-duration:${(2.6 + Math.random() * 1.8).toFixed(2)}s`,
      `animation-delay:${(Math.random() * 0.15).toFixed(2)}s`,
    ].join(";");
    el.addEventListener("animationend", () => el.remove(), { once: true });
    layer.appendChild(el);
  }
}

/**
 * Full-screen 3D floral shower over the page, one WebGL canvas. The engine (and three.js) loads on mount as its
 * own chunk, so the opening screens never pay for it. The ambient shower runs while `area` is on screen and
 * winds down when it scrolls away; `guards` are re-read every frame so flowers keep clear of them wherever the
 * page has moved. Where WebGL is missing or its context is lost, a light DOM shower takes over (see domBurst).
 * Both are portalled to <body>: the invitation sits inside transformed (animated) wrappers, which would
 * otherwise capture `position: fixed` and clip the shower to the card.
 */
export function FloralShower({
  area,
  guards,
  handle,
}: {
  area: RefObject<HTMLElement | null>;
  guards: () => Guard[];
  handle: RefObject<FloralShowerHandle | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const guardsRef = useRef(guards);
  guardsRef.current = guards;
  const [fallback, setFallback] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let engine: FloralEngine | null = null;
    let disposed = false;
    let dom = false;
    let shown = false;
    const queued: [number, number, BurstSize][] = [];
    const canvas = canvasRef.current;

    const toDom = () => {
      if (dom) return;
      dom = true;
      engine?.dispose();
      engine = null;
      setFallback(true);
    };
    canvas?.addEventListener("webglcontextlost", toDom);

    import("../floral/engine").then(({ FloralEngine }) => {
      if (disposed || !canvas || dom) return;
      try {
        // flowers fade out before they sink below the invitation card
        const floor = () => Math.min(window.innerHeight, area.current?.getBoundingClientRect().bottom ?? window.innerHeight);
        engine = new FloralEngine(canvas, () => guardsRef.current(), floor);
      } catch {
        toDom();
      }
      engine?.setActive(shown);
      for (const [x, y, size] of queued.splice(0)) handle.current?.burst(x, y, size);
    }, toDom);

    handle.current = {
      burst: (x, y, size) => {
        if (dom && layerRef.current) domBurst(layerRef.current, x, y, size);
        else if (engine) engine.burst(x, y, size);
        else queued.push([x, y, size]);
      },
    };
    // the shower runs while a good part of the card is on screen and fades away as it scrolls off
    const io = new IntersectionObserver(
      ([entry]) => {
        shown = entry.intersectionRatio >= 0.3;
        setVisible(shown);
        engine?.setActive(shown);
      },
      { threshold: [0, 0.3] },
    );
    if (area.current) io.observe(area.current);

    return () => {
      disposed = true;
      io.disconnect();
      canvas?.removeEventListener("webglcontextlost", toDom);
      handle.current = null;
      engine?.dispose();
    };
  }, [area, handle]);

  return createPortal(
    <>
      <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none fixed inset-0 z-[45] h-full w-full ${fallback ? "hidden" : ""}`} />
      <div ref={layerRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] overflow-hidden">
        {fallback &&
          visible &&
          AMBIENT.map((p, i) => (
            <span
              key={i}
              className="petal"
              style={
                {
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.size * 0.72,
                  background: p.tone,
                  animationDuration: `${p.duration}s`,
                  animationDelay: `${p.delay}s`,
                  "--sway": `${p.sway}px`,
                } as CSSProperties
              }
            />
          ))}
      </div>
    </>,
    document.body,
  );
}
