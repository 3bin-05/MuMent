import { useCallback, useRef } from "react";
import {
  motion,
  useAnimationControls,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import signinPanelAvif520 from "@/assets/optimized/signin-panel-mu-520.avif";
import signinPanelAvif960 from "@/assets/optimized/signin-panel-mu-960.avif";
import signinPanelWebp520 from "@/assets/optimized/signin-panel-mu-520.webp";
import signinPanelWebp960 from "@/assets/optimized/signin-panel-mu-960.webp";

export function SignInIllustrationPanel() {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const bounceControls = useAnimationControls();

  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, { stiffness: 180, damping: 20 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 180, damping: 20 });

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === "touch") return;
      const el = panelRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

      tiltYRaw.set(nx * 3);
      tiltXRaw.set(-ny * 3);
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
      scale: [1, 1.03, 0.99, 1],
      transition: { duration: 0.46, ease: [0.22, 1, 0.36, 1] },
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
      style={{ perspective: 1000 }}
      className="relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[24px] bg-[#EFE8FD] select-none"
    >
      <motion.button
        type="button"
        aria-label="Interactive 3D µMENT icon — hover to tilt or click to bounce"
        onClick={handleLogoBounce}
        onKeyDown={handleLogoKeyDown}
        style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
        animate={bounceControls}
        className="absolute inset-0 h-full w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
      >
        <OptimizedPicture
          src={signinPanelWebp960}
          avifSrcSet={`${signinPanelAvif520} 520w, ${signinPanelAvif960} 960w`}
          webpSrcSet={`${signinPanelWebp520} 520w, ${signinPanelWebp960} 960w`}
          sizes="(max-width: 1023px) min(460px, calc(100vw - 32px)), 46vw"
          width={960}
          height={960}
          decoding="async"
          alt="Glossy violet 3D µ symbol standing on ascending lavender steps"
          draggable={false}
          className="pointer-events-none h-full w-full object-cover object-center select-none"
        />
      </motion.button>

      {/* Bottom-left motivational copy */}
      <div className="pointer-events-none relative z-20 px-6 pb-6 sm:px-9 sm:pb-8 lg:px-10 lg:pb-8">
        <p className="font-heading text-[22px] leading-[28px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[28px] sm:leading-[34px] xl:text-[34px] xl:leading-[40px]">
          Show up. Every day.
        </p>
        <p className="mt-1 text-[15px] leading-[22px] font-normal tracking-[-0.015em] text-[#181322] sm:mt-1.5 sm:text-[18px] sm:leading-[24px] xl:text-[22px] xl:leading-[28px]">
          30 days. <strong className="font-bold text-[#110D1B]">One goal.</strong>
        </p>
      </div>
    </div>
  );
}
