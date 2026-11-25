import { useRef, type ReactNode } from "react";
import { useInView } from "./Motion";

/** Fades/slides children in once they scroll into view; `x` slides in sideways instead of up. */
export function Reveal({
  children,
  delay = 0,
  x = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  x?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, 0.15);
  const hidden = x ? `translate3d(${x}px,0,0)` : "translate3d(0,34px,0) scale(0.985)";

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translate3d(0,0,0) scale(1)" : hidden,
        transition: "opacity 1s cubic-bezier(0.22,1,0.36,1), transform 1.1s cubic-bezier(0.22,1,0.36,1)",
        transitionDelay: `${delay}s`,
      }}
    >
      {children}
    </div>
  );
}
