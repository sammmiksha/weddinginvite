import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useReducedMotion } from "../useScrollProgress";

const EASE = "cubic-bezier(0.22,1,0.36,1)";

/** True once the element has scrolled into view (stays true). */
export function useInView(ref: RefObject<Element | null>, threshold = 0.2) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), {
      threshold,
      rootMargin: "0px 0px -6% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold, seen]);
  return seen;
}

/**
 * Text revealed piece by piece (words or letters) once in view, or when `show` turns true. "rise" lifts each
 * piece out of a mask; "blur" brings it into focus. Words never break apart. Screen readers get the plain text.
 */
export function SplitText({
  text,
  by = "word",
  effect = "rise",
  delay = 0,
  stagger = by === "char" ? 0.035 : 0.06,
  show,
  className,
  pieceClassName = "",
}: {
  text: string;
  by?: "word" | "char";
  effect?: "rise" | "blur";
  delay?: number;
  stagger?: number;
  show?: boolean;
  className?: string;
  /** Classes for each animated piece; needed for effects like gradient text that don't pass through transforms. */
  pieceClassName?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const visible = show ?? inView;
  let n = 0;

  const piece = (content: string) => {
    const at = delay + n++ * stagger;
    if (effect === "blur")
      return (
        <span
          key={n}
          className={`inline-block ${pieceClassName}`}
          style={{
            opacity: visible ? 1 : 0,
            filter: visible ? "blur(0)" : "blur(10px)",
            transform: visible ? "translateY(0)" : "translateY(0.3em)",
            transition: `opacity 1s ease ${at}s, filter 1.2s ease ${at}s, transform 1.2s ${EASE} ${at}s`,
          }}
        >
          {content}
        </span>
      );
    // the mask only clips below the line: ascenders, italic overhangs and swashes stay whole
    return (
      <span key={n} className="inline-block pb-[0.28em] align-top [margin-bottom:-0.28em]" style={{ clipPath: "inset(-80% -60% 0 -60%)" }}>
        <span
          className={`inline-block ${pieceClassName}`}
          style={{
            transform: visible ? "translateY(0)" : "translateY(135%)",
            opacity: visible ? 1 : 0,
            transition: `transform 1.1s ${EASE} ${at}s, opacity 0.8s ease ${at}s`,
          }}
        >
          {content}
        </span>
      </span>
    );
  };

  const words = text.split(" ");
  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, w) => (
          <span key={w}>
            <span className="inline-block whitespace-nowrap">{by === "char" ? Array.from(word).map(piece) : piece(word)}</span>
            {w < words.length - 1 && " "}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Script lettering "written" left to right by an expanding clip. `progress` (0–1) drives it directly;
 * without it the stroke plays once in view.
 */
export function WriteOn({
  children,
  progress,
  delay = 0,
  duration = 1.8,
  className,
}: {
  children: ReactNode;
  progress?: number;
  delay?: number;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const t = progress ?? (inView ? 1 : 0);
  // huge negative insets everywhere but the wiping edge, so swashes far outside the line box are never cut
  // and the finished name is not clipped at all
  const right = -100 + (1 - t) * 212;
  return (
    // observed wrapper stays unclipped: a fully clipped target never reports as intersecting
    <span ref={ref} className="inline-block">
      <span
        className={`inline-block ${className ?? ""}`}
        style={{
          clipPath: `inset(-100% ${right}% -100% -100%)`,
          transition: progress === undefined ? `clip-path ${duration}s cubic-bezier(0.65,0,0.35,1) ${delay}s` : undefined,
        }}
      >
        {children}
      </span>
    </span>
  );
}

/** Counts from 0 up to `to` once in view. */
export function CountUp({ to, duration = 1600, className }: { to: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, to, duration]);

  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}

/** Slow, twinkling motes of gold light drifting upward across the canvas. */
export function GoldDust({ count = 36, rgb = "255,222,150", className }: { count?: number; rgb?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || reduced) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const motes = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.5,
      vx: (Math.random() - 0.5) * 0.00002,
      vy: -(0.000008 + Math.random() * 0.00002),
      phase: Math.random() * Math.PI * 2,
      speed: 0.0008 + Math.random() * 0.0016,
    }));

    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.phase += m.speed * dt;
        if (m.y < -0.03) {
          m.y = 1.03;
          m.x = Math.random();
        }
        if (m.x < -0.03) m.x = 1.03;
        else if (m.x > 1.03) m.x = -0.03;
        const alpha = 0.15 + 0.6 * (0.5 + 0.5 * Math.sin(m.phase));
        const px = m.x * w;
        const py = m.y * h;
        const glow = ctx.createRadialGradient(px, py, 0, px, py, m.r * 4);
        glow.addColorStop(0, `rgba(${rgb},${alpha})`);
        glow.addColorStop(0.35, `rgba(${rgb},${alpha * 0.45})`);
        glow.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, m.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [count, rgb, reduced]);

  return <canvas ref={ref} className={`pointer-events-none ${className ?? ""}`} aria-hidden="true" />;
}

/** Hairline gold thread across the top of the screen that fills as the page is read. */
export function ScrollThread() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (ref.current) ref.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[65] h-[2px] origin-left bg-[linear-gradient(90deg,var(--gold-deep),var(--gold-light),var(--gold))]"
      style={{ transform: "scaleX(0)" }}
    />
  );
}
