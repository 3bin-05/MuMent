import { useCallback, useRef } from "react";
import {
  motion,
  useAnimationControls,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import signinMuImg from "@/assets/signin-mu-3d.png";
import signinStaircaseBgImg from "@/assets/signin-staircase-bg.png";

export function SignInIllustrationPanel() {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const bounceControls = useAnimationControls();

  // Mouse-responsive 3D tilt motion values for the floating µ logo only
  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);

  const tiltX = useSpring(tiltXRaw, { stiffness: 180, damping: 18 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 180, damping: 18 });

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === "touch") return;
      const el = panelRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

      tiltYRaw.set(nx * 12);
      tiltXRaw.set(-ny * 12);
    },
    [prefersReducedMotion, tiltXRaw, tiltYRaw],
  );

  const handlePointerLeave = useCallback(() => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  }, [tiltXRaw, tiltYRaw]);

  const handleLogoBounce = useCallback(() => {
    if (prefersReducedMotion) return;
    void bounceControls.start({
      scale: [1, 1.14, 0.93, 1.05, 1],
      rotate: [0, -4.5, 2.5, -1, 0],
      transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] },
    });
  }, [bounceControls, prefersReducedMotion]);

  const handleLogoKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleLogoBounce();
    }
  };

  return (
    <div
      ref={panelRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ containerType: "size" }}
      className="relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[24px] bg-[linear-gradient(155deg,#FFFFFF_0%,#F6F0FF_38%,#E4D2FF_74%,#B98CFF_100%)] select-none"
    >
      {/* Aspect-locked 905:842 cover stage so stationary staircase and interactive µ stay perfectly aligned across viewports */}
      <div
        aria-hidden="false"
        style={{
          width: "max(100cqw, calc(100cqh * 905 / 842))",
          height: "max(100cqh, calc(100cqw * 842 / 905))",
        }}
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        {/* Stationary purple 3D staircase, architectural grid lines & gradient backdrop */}
        <img
          src={signinStaircaseBgImg}
          alt="Ascending lavender-purple 3D staircase with architectural grid lines"
          draggable={false}
          className="pointer-events-none h-full w-full select-none"
        />

        {/* Soft contact shadow on staircase landing beneath floating µ */}
        <motion.div
          aria-hidden="true"
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  scaleX: [1, 0.9, 1],
                  opacity: [0.38, 0.24, 0.38],
                }
          }
          transition={
            prefersReducedMotion
              ? undefined
              : {
                  duration: 4.6,
                  repeat: Infinity,
                  ease: "easeInOut",
                }
          }
          className="pointer-events-none absolute top-[53.8%] left-[43.2%] h-[6.2%] w-[26.8%] -rotate-[12deg] rounded-full bg-[#5B21B6]/50 blur-lg"
        />

        {/* Independent glossy inflated 3D lavender-purple µ layer */}
        <div
          style={{ perspective: 900 }}
          className="pointer-events-auto absolute top-[24.703%] left-[42.32%] h-[34.204%] w-[27.624%]"
        >
          <motion.button
            type="button"
            aria-label="Interactive 3D µMENT icon — hover to tilt or click to bounce"
            onClick={handleLogoBounce}
            onKeyDown={handleLogoKeyDown}
            style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    y: [-5, 4, -5],
                    rotateZ: [-0.6, 0.6, -0.6],
                  }
            }
            transition={
              prefersReducedMotion
                ? undefined
                : {
                    duration: 4.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }
            }
            className="flex h-full w-full cursor-pointer items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] will-change-transform"
          >
            <motion.div
              animate={bounceControls}
              className="flex h-full w-full items-center justify-center"
            >
              <img
                src={signinMuImg}
                alt="Glossy inflated 3D lavender-purple µ symbol"
                draggable={false}
                className="pointer-events-none h-full w-full object-contain drop-shadow-[0_12px_18px_rgba(91,33,182,0.24)] select-none"
              />
            </motion.div>
          </motion.button>
        </div>
      </div>

      {/* Real HTML bottom-left motivational copy matching reference position & weights */}
      <div className="pointer-events-none relative z-20 px-6 pb-6 sm:px-9 sm:pb-8 lg:px-10 lg:pb-9">
        <p className="font-heading text-[22px] leading-[28px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[30px] sm:leading-[36px] xl:text-[36px] xl:leading-[42px]">
          Show up. Every day.
        </p>
        <p className="mt-1 text-[15px] leading-[22px] font-normal tracking-[-0.015em] text-[#181322] sm:mt-1.5 sm:text-[20px] sm:leading-[26px] xl:text-[24px] xl:leading-[30px]">
          30 days. <strong className="font-bold text-[#110D1B]">One goal.</strong>
        </p>
      </div>
    </div>
  );
}
