import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { BurstSize, FloralEngine, Guard } from "../floral/engine";

export interface FloralShowerHandle {
  /** Flowers burst from a point on screen (viewport pixels). */
  burst(x: number, y: number, size: BurstSize): void;
}

/**
 * Full-screen 3D floral shower over the page, one WebGL canvas. The engine (and three.js) loads on mount as its
 * own chunk, so the opening screens never pay for it. The ambient shower runs while `area` is on screen and
 * winds down when it scrolls away; `guards` are re-read every frame so flowers keep clear of them wherever the
 * page has moved. Without WebGL there is simply no shower; the invitation underneath is unaffected. The canvas
 * is portalled to <body>: the invitation sits inside transformed (animated) wrappers, which would otherwise
 * capture `position: fixed` and clip the shower to the card.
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
  const guardsRef = useRef(guards);
  guardsRef.current = guards;

  useEffect(() => {
    let engine: FloralEngine | null = null;
    let disposed = false;
    let visible = false;
    const queued: [number, number, BurstSize][] = [];

    import("../floral/engine").then(({ FloralEngine }) => {
      const canvas = canvasRef.current;
      if (disposed || !canvas) return;
      try {
        // flowers fade out before they sink below the invitation card
        const floor = () => Math.min(window.innerHeight, area.current?.getBoundingClientRect().bottom ?? window.innerHeight);
        engine = new FloralEngine(canvas, () => guardsRef.current(), floor);
      } catch {
        return; // WebGL unavailable: the page goes on without flowers
      }
      engine.setActive(visible);
      for (const [x, y, size] of queued) engine.burst(x, y, size);
    });

    handle.current = {
      burst: (x, y, size) => (engine ? engine.burst(x, y, size) : queued.push([x, y, size])),
    };
    // the shower runs while a good part of the card is on screen and fades away as it scrolls off
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.3;
        engine?.setActive(visible);
      },
      { threshold: [0, 0.3] },
    );
    if (area.current) io.observe(area.current);

    return () => {
      disposed = true;
      io.disconnect();
      handle.current = null;
      engine?.dispose();
    };
  }, [area, handle]);
  return createPortal(
    <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] h-full w-full" />,
    document.body,
  );
}
