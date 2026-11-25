import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import type { SideContent } from "../content";
import { useReducedMotion } from "../useScrollProgress";
import { useInView } from "./Motion";

/** A line with its *starred* family phrases set in the script face. */
function Phrase({ text }: { text: string }) {
  return text
    .split(/(\*[^*]+\*)/)
    .filter(Boolean)
    .map((part, i) =>
      part.startsWith("*") ? (
        <span key={i} className="fam-script">
          {part.slice(1, -1)}
        </span>
      ) : (
        part
      ),
    );
}

/** "Husband - Wife" lines wrap only after the dash, never inside a name; other lines wrap normally. */
function Names({ line }: { line: string }) {
  const parts = line.split(" - ");
  if (parts.length === 1) return <Phrase text={line} />;
  return parts.map((name, i) => (
    <Fragment key={name}>
      {i > 0 && " "}
      <span className="whitespace-nowrap">
        <Phrase text={name} />
        {i < parts.length - 1 && " –"}
      </span>
    </Fragment>
  ));
}

/** A Mughal corner spray, drawn for the top-left corner; CSS mirrors it into the other three. */
function Corner({ at }: { at: "tl" | "tr" | "bl" | "br" }) {
  return (
    <svg viewBox="0 0 56 56" className={`fam-corner fam-corner--${at}`} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
        {/* tendrils running out along both edges, each ending in a curl */}
        <path d="M19 9.5C26 6 31 12 38 8.5S48 5 52 9c1.6 2.6-.6 5.2-3.2 4" />
        <path d="M9.5 19C6 26 12 31 8.5 38S5 48 9 52c2.6 1.6 5.2-.6 4-3.2" />
        <path d="M19.5 15.5c3.5-1 6 0 7.5 2.5M15.5 19.5c-1 3.5 0 6 2.5 7.5" opacity="0.7" />
        <circle cx="10" cy="10" r="8.6" opacity="0.45" />
      </g>
      <g fill="currentColor">
        {/* an eight-petal rosette in the corner: long petals to the edges, short ones between */}
        {[0, 90, 180, 270].map((r) => (
          <path key={r} d="M10 10c-1.7-2.2-1.9-5.2 0-7.4 1.9 2.2 1.7 5.2 0 7.4z" transform={`rotate(${r} 10 10)`} />
        ))}
        {[45, 135, 225, 315].map((r) => (
          <path key={r} d="M10 10c-1.2-1.6-1.3-3.6 0-5.2 1.3 1.6 1.2 3.6 0 5.2z" transform={`rotate(${r} 10 10)`} opacity="0.75" />
        ))}
        <circle cx="10" cy="10" r="1.7" />
        {/* a leaf reaching in along the diagonal, and seed dots along each edge */}
        <path d="M16.5 16.5c6 .8 10 4.6 12 11.2-6.6-2-10.4-6-12-11.2z" opacity="0.5" />
        <circle cx="30" cy="13" r="1" />
        <circle cx="13" cy="30" r="1" />
      </g>
    </svg>
  );
}

/** The small lotus that sits on each divider and on the flourishes above and below the panel. */
function Lotus({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 16" className={className} fill="currentColor" aria-hidden="true">
      <path d="M14 1c2.6 3 3.4 7 0 12-3.4-5-2.6-9 0-12z" />
      <path d="M13 13c-3-1-6.5-3.5-8-8 3.5.5 6.5 3 8 8zM15 13c3-1 6.5-3.5 8-8-3.5.5-6.5 3-8 8z" opacity="0.7" />
      <path d="M6 14.6h16" fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" />
    </svg>
  );
}

/** A four-petal flower either side of a section heading. */
function Quatrefoil() {
  return (
    <svg viewBox="0 0 12 12" className="fam-quatrefoil" fill="currentColor" aria-hidden="true">
      {[0, 90, 180, 270].map((r) => (
        <path key={r} d="M6 6c-1.4-1-1.6-3.4 0-4.8 1.6 1.4 1.4 3.8 0 4.8z" transform={`rotate(${r} 6 6)`} />
      ))}
    </svg>
  );
}

/** Scrolling arms around a lotus, crowning the panel (and, turned over, under it). */
function Flourish({ under = false }: { under?: boolean }) {
  return (
    <svg viewBox="0 0 168 26" className={`fam-flourish ${under ? "fam-flourish--under" : ""}`} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
        <path d="M70 21C58 21 52 11 40 13S22 23 10 17c-3-1.6-3-5 0-5.6 2.4-.4 3.4 2.2 1.8 3.4" />
        <path d="M98 21c12 0 18-10 30-8s18 10 30 4c3-1.6 3-5 0-5.6-2.4-.4-3.4 2.2-1.8 3.4" />
        <path d="M52 15.5c-3-4-1-8 3-8M116 15.5c3-4 1-8-3-8" opacity="0.7" />
      </g>
      <g fill="currentColor">
        <circle cx="30" cy="16.5" r="1" />
        <circle cx="138" cy="16.5" r="1" />
      </g>
      <svg x="70" y="4" width="28" height="18" viewBox="0 0 28 16">
        <path d="M14 1c2.6 3 3.4 7 0 12-3.4-5-2.6-9 0-12z" fill="currentColor" />
        <path d="M13 13c-3-1-6.5-3.5-8-8 3.5.5 6.5 3 8 8zM15 13c3-1 6.5-3.5 8-8-3.5.5-6.5 3-8 8z" fill="currentColor" opacity="0.7" />
      </svg>
    </svg>
  );
}

/**
 * The families' welcome as a royal invitation panel: deep burgundy with a double gold rule, Mughal corner sprays,
 * and each group (Welcome By, Special Request, Maternal Side…) under a small-caps heading, parted by gold rules
 * with a lotus at their centre. The panel fades up once it's reached; then the groups come in one after another as
 * each scrolls into view: the rule draws out from its lotus, the heading settles, the names rise line by line.
 */
export function Regards({ side }: { side: SideContent }) {
  const groups = side.regards;
  const reduced = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const panelIn = useInView(panelRef, 0.08) || reduced;
  const groupRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [seen, setSeen] = useState(() => groups.map(() => false));
  /** How many groups have been revealed; each waits for the one before it and for itself to be in view. */
  const [shown, setShown] = useState(reduced ? groups.length : 0);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = groupRefs.current.indexOf(e.target as HTMLDivElement);
          setSeen((s) => (s[i] ? s : s.map((v, k) => v || k === i)));
          io.unobserve(e.target);
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -8% 0px" },
    );
    for (const el of groupRefs.current) if (el) io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (shown >= groups.length || !panelIn || !seen[shown]) return;
    // the next group starts as the last one's names are finishing
    const wait = shown === 0 ? 450 : 300 + groups[shown - 1].lines.length * 110;
    const t = setTimeout(() => setShown((s) => s + 1), wait);
    return () => clearTimeout(t);
  }, [shown, seen, panelIn, groups]);

  const large = side.regardsVariant === "large";

  return (
    <section id="warm-regards" className={`fam relative z-10 mx-auto w-full max-w-[42rem] px-[max(1.25rem,5.5vw)] pb-20 pt-6 sm:px-10 ${panelIn ? "is-in" : ""}`}>
      <Flourish />
      <div ref={panelRef} className="fam-panel">
        <Corner at="tl" />
        <Corner at="tr" />
        <Corner at="bl" />
        <Corner at="br" />
        <div className="relative px-7 py-16 text-center sm:px-16 sm:py-[4.5rem]">
          {groups.map((group, i) => (
            <div
              key={group.title}
              ref={(el) => {
                groupRefs.current[i] = el;
              }}
              className={`fam-group ${i < shown ? "is-in" : ""}`}
            >
              {i > 0 && (
                <div className="fam-divider" aria-hidden="true">
                  <span className="fam-divider__line fam-divider__line--l" />
                  <Lotus className="fam-divider__lotus fam-reveal" />
                  <span className="fam-divider__line fam-divider__line--r" />
                </div>
              )}
              <h3 className="fam-heading fam-reveal" style={{ "--d": i > 0 ? "0.25s" : "0s" } as CSSProperties}>
                <Quatrefoil />
                <span>{group.title}</span>
                <Quatrefoil />
              </h3>
              <ul className={`fam-names ${large ? "fam-names--large" : ""}`}>
                {group.lines.map((line, j) => (
                  <li key={line} className="fam-reveal" style={{ "--d": `${(i > 0 ? 0.45 : 0.2) + j * 0.11}s` } as CSSProperties}>
                    <Names line={line} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <Flourish under />
    </section>
  );
}
