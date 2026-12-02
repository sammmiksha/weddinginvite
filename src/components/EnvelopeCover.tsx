import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { assets, couple } from "../content";
import { GoldDust, SplitText } from "./Motion";
import { Ornament } from "./SectionHeading";

const GOLD_TEXT = "bg-[linear-gradient(180deg,#F8E7AE_0%,#E2B65A_45%,#B4842F_100%)] bg-clip-text text-transparent";
const EASE = "cubic-bezier(0.22,1,0.36,1)";

/** Gold swirl in each corner: one artwork, mirrored. */
const CORNERS = ["left-1.5 top-1.5", "right-1.5 top-1.5 -scale-x-100", "bottom-1.5 left-1.5 -scale-y-100", "bottom-1.5 right-1.5 rotate-180"];

/** Tilts the envelope toward the pointer (or the phone's tilt where the browser reports it without asking). */
function useTilt(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let frame = 0;
    let rx = 0;
    let ry = 0;
    const apply = () => {
      frame = 0;
      ref.current?.style.setProperty("--rx", `${rx}deg`);
      ref.current?.style.setProperty("--ry", `${ry}deg`);
    };
    const set = (x: number, y: number) => {
      ry = x * 14;
      rx = -y * 10;
      frame ||= requestAnimationFrame(apply);
    };
    const onPointer = (e: PointerEvent) => set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      set(Math.max(-1, Math.min(1, e.gamma / 30)) / 2, Math.max(-1, Math.min(1, (e.beta - 45) / 30)) / 2);
    };
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("deviceorientation", onTilt);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
    };
  }, [ref]);
}

/**
 * Opening screen: deep velvet with drifting gold dust, gold corner swirls and a fine gold frame, the title
 * lettering rising in, and the sealed envelope tilting with the guest's hand while light glides across it.
 * When `opening` turns true the seal pops off, the flap swings open, the invitation card slides up out of
 * the envelope and the view moves into the card, whose cream fills the screen as the pages take over.
 * The whole sequence runs `OPEN_MS` in App.tsx.
 */
export function EnvelopeCover({ opening }: { opening: boolean }) {
  const tiltRef = useRef<HTMLDivElement>(null);
  useTilt(tiltRef);

  return (
    <div
      className="palette-classic relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-6"
      style={{ backgroundColor: "#3B070F", backgroundImage: `url(${assets.cover.velvet})`, backgroundSize: "cover", backgroundPosition: "center" }}
    >
      {/* candle-warm light behind the envelope, darker edges */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_55%,rgba(255,190,110,0.16)_0%,transparent_42%),radial-gradient(ellipse_at_center,transparent_45%,rgba(12,1,4,0.7)_100%)]" />
      <GoldDust className="absolute inset-0 h-full w-full" count={42} />
      <div className="pointer-events-none absolute inset-3 rounded-[26px] border border-[#D9AC4E]/35 sm:inset-5" />
      <div className="pointer-events-none absolute inset-[17px] rounded-[22px] border border-[#D9AC4E]/15 sm:inset-[25px]" />
      {CORNERS.map((pos, i) => (
        <img
          key={pos}
          src={assets.cover.corner}
          alt=""
          className={`pointer-events-none absolute ${pos} w-[24vmin] min-w-[92px] max-w-[180px] animate-focus-in drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]`}
          style={{ animationDelay: `${0.1 + i * 0.12}s` }}
        />
      ))}

      <div className="relative flex flex-col items-center gap-[4vh]">
        <div
          className="text-center"
          style={{
            opacity: opening ? 0 : 1,
            transform: opening ? "translateY(-28px)" : "none",
            transition: `opacity 0.6s ease, transform 0.9s ${EASE}`,
          }}
        >
          <p className={`pb-2 font-swash text-[3.4rem] leading-[1.25] drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)] sm:text-7xl`}>
            <SplitText text="You are invited" show delay={0.4} stagger={0.14} pieceClassName={`${GOLD_TEXT} pr-[0.06em]`} />
          </p>
          <Ornament className="mt-4 text-[#D9AC4E]/85" show delay={1} />
          <SplitText text="to the wedding of" show delay={1.3} stagger={0.06} className="eyebrow mt-4 block text-[#E9CF8C]/75" />
          <p className="mt-2 font-display text-2xl uppercase tracking-[0.2em] text-[#EED9A0] sm:text-3xl">
            <SplitText text={`${couple.groom} & ${couple.bride}`} by="char" effect="blur" show delay={1.6} stagger={0.05} />
          </p>
        </div>

        <div className="animate-focus-in [animation-delay:0.9s] [perspective:900px]">
          <div
            ref={tiltRef}
            className="relative"
            style={{
              transform: opening ? "none" : "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
              transition: "transform 0.6s ease-out",
            }}
          >
            <Envelope opening={opening} />
          </div>
        </div>

        <div style={{ opacity: opening ? 0 : 1, transition: "opacity 0.4s ease" }}>
          <p className="eyebrow animate-rise text-[#E9CF8C]/85 [animation-delay:2.2s]">Tap the seal to open</p>
        </div>
      </div>

      {/* the card's cream filling the screen as the view moves into it, handing over to the pages */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cream"
        style={{ opacity: opening ? 1 : 0, transition: opening ? "opacity 0.6s ease 2.4s" : "none" }}
      />
    </div>
  );
}

/** Where the pieces sit on the envelope's 881x907 canvas (printed by cover/build_cover.py). */
const SEAL_BOX: CSSProperties = { left: "36.89%", top: "49.39%", width: "25.43%" };
const FLAP_HINGE = "50% 1.54%";
const layer = "pointer-events-none absolute inset-0 h-full w-full select-none";

/**
 * The envelope in its layers, back to front: dark inside, the card, the front pocket, the flap, the seal.
 * Opening: seal pops off (0-0.5s), flap swings up and over behind the card (0.35-1.25s), card rises clear
 * of the envelope (1-2s), then comes forward to fill the screen while the envelope sinks away (2-3s).
 */
function Envelope({ opening }: { opening: boolean }) {
  const { layers } = assets.cover;
  // the envelope's own layers sink and fade once the card is clear of it
  const sink: CSSProperties = opening
    ? { opacity: 0, translate: "0 30%", transition: "opacity 0.6s ease 2s, translate 0.8s cubic-bezier(0.7,0,0.84,0) 2s" }
    : {};
  return (
    <div className="relative aspect-[881/907] w-[min(66vw,320px)] sm:w-[340px]">
      <img src={layers.back} alt="" className={`${layer} drop-shadow-[0_30px_45px_rgba(0,0,0,0.55)]`} style={sink} />

      {/* the invitation card inside */}
      <div
        className="absolute inset-x-[8%] top-[7%] z-[3] h-[80%] rounded-[3px] bg-cream p-[5%] shadow-[0_-6px_18px_rgba(40,4,8,0.35)]"
        style={{ animation: opening ? "envelope-card 3s linear both" : "none" }}
      >
        {/* the name card: Shiv ji's hand with the lotus at the top, the names, Parvati ji's hand below; sized to the
         * card (container units) so it reads the same at every screen width */}
        <div className="@container relative h-full overflow-hidden border border-gold/70 outline outline-1 outline-offset-[-5px] outline-gold/40">
          <img src={assets.cover.nameCard.handShiva} alt="" className="absolute right-[-4%] top-[5%] w-[64%] select-none" />
          <p className="absolute inset-x-0 top-[42%] text-center font-swash text-[11cqw] leading-[1.05] text-maroon-deep">
            {couple.groom} <span className="text-[0.6em] text-gold-deep">&amp;</span> {couple.bride}
          </p>
          <img src={assets.cover.nameCard.handParvati} alt="" className="absolute left-[-4%] top-[64%] w-[60%] select-none" />
        </div>
      </div>

      <img
        src={layers.pocket}
        alt="Red velvet wedding envelope sealed with a gold monogram"
        className={`${layer} z-[4]`}
        style={sink}
      />

      {/*
       * The flap: front face, and its darker inside face turned to show once it swings past upright. The
       * wrapper carries the fade and the drop behind the card, so the swinging layer keeps its 3D faces.
       */}
      <div
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{ ...sink, perspective: "1100px", animation: opening ? "envelope-flap-behind 0.9s step-end 0.35s both" : "none" }}
      >
        <div
          className="absolute inset-0 [transform-style:preserve-3d]"
          style={{ transformOrigin: FLAP_HINGE, animation: opening ? "envelope-flap 0.9s linear 0.35s both" : "none" }}
        >
          <img src={layers.flap} alt="" className={`${layer} [backface-visibility:hidden]`} />
          <img src={layers.flapBack} alt="" className={`${layer} [backface-visibility:hidden] [transform:rotateY(180deg)]`} />
        </div>
      </div>

      <img
        src={layers.seal}
        alt=""
        className="pointer-events-none absolute z-[6] h-auto select-none drop-shadow-[0_4px_6px_rgba(30,4,6,0.55)]"
        style={{
          ...SEAL_BOX,
          opacity: opening ? 0 : 1,
          transform: opening ? "translateY(-30%) scale(1.35) rotate(-12deg)" : "none",
          filter: opening ? "brightness(1.6)" : "none",
          transition: opening ? `transform 0.5s ${EASE}, opacity 0.35s ease 0.15s, filter 0.3s ease` : "none",
        }}
      />

      {/* light gliding across the velvet, masked to the envelope's own silhouette; the seal breathes a warm glow */}
      <div className="pointer-events-none absolute inset-0 z-[7]" style={{ opacity: opening ? 0 : 1, transition: "opacity 0.3s ease" }}>
        <div
          className="absolute inset-0 animate-sheen bg-[linear-gradient(105deg,transparent_38%,rgba(255,236,190,0.28)_50%,transparent_62%)] bg-[length:250%_100%] mix-blend-screen"
          style={{
            maskImage: `url(${assets.cover.envelope})`,
            WebkitMaskImage: `url(${assets.cover.envelope})`,
            maskSize: "100% 100%",
            WebkitMaskSize: "100% 100%",
          }}
        />
        <div className="absolute left-1/2 top-[54%] h-24 w-24 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-[radial-gradient(circle,rgba(255,214,130,0.45),transparent_65%)] mix-blend-screen [animation-duration:2.8s]" />
      </div>
    </div>
  );
}
