import { useCallback, useEffect, useRef } from "react";
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import step1Avif480 from "@/assets/optimized/onboarding-left-step1-480.avif";
import step1Avif880 from "@/assets/optimized/onboarding-left-step1-880.avif";
import step1Webp480 from "@/assets/optimized/onboarding-left-step1-480.webp";
import step1Webp880 from "@/assets/optimized/onboarding-left-step1-880.webp";
import step2Avif480 from "@/assets/optimized/onboarding-left-step2-480.avif";
import step2Avif880 from "@/assets/optimized/onboarding-left-step2-880.avif";
import step2Webp480 from "@/assets/optimized/onboarding-left-step2-480.webp";
import step2Webp880 from "@/assets/optimized/onboarding-left-step2-880.webp";
import step3Avif480 from "@/assets/optimized/onboarding-left-step3-480.avif";
import step3Avif880 from "@/assets/optimized/onboarding-left-step3-880.avif";
import step3Webp480 from "@/assets/optimized/onboarding-left-step3-480.webp";
import step3Webp880 from "@/assets/optimized/onboarding-left-step3-880.webp";
import step4Avif480 from "@/assets/optimized/onboarding-left-step4-480.avif";
import step4Avif880 from "@/assets/optimized/onboarding-left-step4-880.avif";
import step4Webp480 from "@/assets/optimized/onboarding-left-step4-480.webp";
import step4Webp880 from "@/assets/optimized/onboarding-left-step4-880.webp";

interface OnboardingIllustrationStageProps {
  step: number;
  rulesAcknowledged: boolean;
}

interface StepImageVariant {
  fallback: string;
  avifSrcSet: string;
  webpSrcSet: string;
}

const STEP_IMAGES: Record<number, StepImageVariant> = {
  1: {
    fallback: step1Webp880,
    avifSrcSet: `${step1Avif480} 480w, ${step1Avif880} 880w`,
    webpSrcSet: `${step1Webp480} 480w, ${step1Webp880} 880w`,
  },
  2: {
    fallback: step2Webp880,
    avifSrcSet: `${step2Avif480} 480w, ${step2Avif880} 880w`,
    webpSrcSet: `${step2Webp480} 480w, ${step2Webp880} 880w`,
  },
  3: {
    fallback: step3Webp880,
    avifSrcSet: `${step3Avif480} 480w, ${step3Avif880} 880w`,
    webpSrcSet: `${step3Webp480} 480w, ${step3Webp880} 880w`,
  },
  4: {
    fallback: step4Webp880,
    avifSrcSet: `${step4Avif480} 480w, ${step4Avif880} 880w`,
    webpSrcSet: `${step4Webp480} 480w, ${step4Webp880} 880w`,
  },
};

const STEP_ALT: Record<number, string> = {
  1: "Glossy lavender 3D student identity card with avatar and verification checkmark on lavender steps",
  2: "Glossy purple 3D interlocking chain links with contact card on lavender steps",
  3: "Glossy lavender 3D camera with photo card on purple steps",
  4: "Glossy lavender 3D checklist clipboard and verification shield on stepped platform",
};

const STEP_TRANSITION = { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };

export function OnboardingIllustrationStage({
  step,
  rulesAcknowledged,
}: OnboardingIllustrationStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const bounceControls = useAnimationControls();
  const prevAcceptedRef = useRef(rulesAcknowledged);

  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, { stiffness: 180, damping: 22 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 180, damping: 22 });

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === "touch") return;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
      tiltYRaw.set(nx * 2.5);
      tiltXRaw.set(-ny * 2.5);
    },
    [prefersReducedMotion, tiltXRaw, tiltYRaw],
  );

  const handlePointerLeave = useCallback(() => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  }, [tiltXRaw, tiltYRaw]);

  const triggerStepInteraction = useCallback(() => {
    if (prefersReducedMotion) return;
    void bounceControls.start({
      scale: [1, 1.025, 0.99, 1],
      transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
    });
  }, [bounceControls, prefersReducedMotion]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      triggerStepInteraction();
    }
  };

  useEffect(() => {
    if (step === 4 && rulesAcknowledged && !prevAcceptedRef.current && !prefersReducedMotion) {
      void bounceControls.start({
        scale: [1, 1.03, 0.995, 1],
        transition: { duration: 0.46, ease: [0.22, 1, 0.36, 1] },
      });
    }
    prevAcceptedRef.current = rulesAcknowledged;
  }, [bounceControls, prefersReducedMotion, rulesAcknowledged, step]);

  const activeImage = STEP_IMAGES[step] ?? STEP_IMAGES[1]!;
  const activeAlt = STEP_ALT[step] ?? STEP_ALT[1];

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ perspective: 1000 }}
      className="relative h-full w-full overflow-hidden select-none"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
          transition={STEP_TRANSITION}
          className="h-full w-full"
        >
          <motion.button
            type="button"
            aria-label={activeAlt}
            onClick={triggerStepInteraction}
            onKeyDown={handleKeyDown}
            style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
            animate={bounceControls}
            className="relative block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
          >
            <OptimizedPicture
              src={activeImage.fallback}
              avifSrcSet={activeImage.avifSrcSet}
              webpSrcSet={activeImage.webpSrcSet}
              sizes="(max-width: 1023px) 320px, 44vw"
              width={880}
              height={1320}
              decoding="async"
              alt={activeAlt}
              draggable={false}
              className="pointer-events-none h-full w-full object-cover object-bottom select-none"
            />
          </motion.button>
        </motion.div>
      </AnimatePresence>

      {/* Subtle right-edge white feather blending cleanly into the form column */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white via-white/45 to-transparent"
      />
    </div>
  );
}
