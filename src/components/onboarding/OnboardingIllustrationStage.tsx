import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import staircaseBgImg from "@/assets/onboarding-staircase-bg.png";
import step1CardImg from "@/assets/onboarding-step1-card.png";
import step2LinksImg from "@/assets/onboarding-step2-links.png";
import step3CameraImg from "@/assets/onboarding-step3-camera.png";
import step4ClipboardImg from "@/assets/onboarding-step4-clipboard.png";
import step4ShieldImg from "@/assets/onboarding-step4-shield.png";

interface OnboardingIllustrationStageProps {
  step: number;
  rulesAcknowledged: boolean;
}

const STEP_ALT: Record<number, string> = {
  1: "Glossy lavender 3D student identity card with avatar and verification checkmark",
  2: "Glossy purple 3D interlocking chain links with identity card",
  3: "Glossy lavender 3D camera with framed photo illustration",
  4: "Glossy lavender 3D checklist clipboard and purple verification shield",
};

const STEP_TRANSITION = { duration: 0.3, ease: [0.22, 1, 0.36, 1] as const };

export function OnboardingIllustrationStage({
  step,
  rulesAcknowledged,
}: OnboardingIllustrationStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const bounceControls = useAnimationControls();
  const shieldBounceControls = useAnimationControls();
  const shieldGlowControls = useAnimationControls();
  const [shutterCount, setShutterCount] = useState(0);
  const prevAcceptedRef = useRef(rulesAcknowledged);

  // Subtle pointer-driven 3D tilt (clamped to ~4 deg for smooth, non-distorting depth)
  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);

  const tiltX = useSpring(tiltXRaw, { stiffness: 180, damping: 20 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 180, damping: 20 });

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === "touch") return;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));

      tiltYRaw.set(nx * 4);
      tiltXRaw.set(-ny * 4);
    },
    [prefersReducedMotion, tiltXRaw, tiltYRaw],
  );

  const handlePointerLeave = useCallback(() => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  }, [tiltXRaw, tiltYRaw]);

  const triggerStepInteraction = useCallback(() => {
    if (prefersReducedMotion) return;

    if (step === 1) {
      void bounceControls.start({
        scale: [1, 1.06, 0.97, 1.02, 1],
        rotate: [0, -3, 2, 0],
        transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] },
      });
    } else if (step === 2) {
      void bounceControls.start({
        scale: [1, 0.95, 1.06, 0.99, 1],
        rotate: [0, -3.5, 2.5, 0],
        transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] },
      });
    } else if (step === 3) {
      void bounceControls.start({
        scale: [1, 0.95, 1.03, 1],
        rotate: [0, -1.5, 1, 0],
        transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
      });
      setShutterCount((c) => c + 1);
    } else if (step === 4) {
      void bounceControls.start({
        scale: [1, 1.025, 0.995, 1],
        transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
      });
      void shieldBounceControls.start({
        scale: [1, 1.08, 1.01, 1.03, 1],
        rotate: [0, -3, 1.5, 0],
        transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] },
      });
      void shieldGlowControls.start({
        scale: [0.82, 1.32],
        opacity: [0.65, 0],
        transition: { duration: 0.5, ease: "easeOut" },
      });
    }
  }, [
    bounceControls,
    prefersReducedMotion,
    shieldBounceControls,
    shieldGlowControls,
    step,
  ]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      triggerStepInteraction();
    }
  };

  // Confirmation bounce & subtle purple glow when the rules acceptance checkbox becomes checked
  useEffect(() => {
    if (
      step === 4 &&
      rulesAcknowledged &&
      !prevAcceptedRef.current &&
      !prefersReducedMotion
    ) {
      void shieldBounceControls.start({
        scale: [1, 1.1, 1.01, 1.03, 1],
        rotate: [0, -3, 1.5, 0],
        transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] },
      });
      void shieldGlowControls.start({
        scale: [0.75, 1.4],
        opacity: [0.75, 0],
        transition: { duration: 0.58, ease: "easeOut" },
      });
    }
    prevAcceptedRef.current = rulesAcknowledged;
  }, [prefersReducedMotion, rulesAcknowledged, shieldBounceControls, shieldGlowControls, step]);

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full aspect-square overflow-visible select-none"
    >
      {/* Completely stationary purple 3D staircase + architectural grid lines */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={staircaseBgImg}
          alt=""
          draggable={false}
          className="h-full w-full object-contain select-none"
        />
      </div>

      {/* Natural grounded contact shadow on top staircase landing */}
      <motion.div
        aria-hidden="true"
        animate={
          prefersReducedMotion
            ? undefined
            : {
              scaleX: [1, 0.94, 1],
              opacity: [0.3, 0.22, 0.3],
            }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : {
              duration: 5.0,
              repeat: Infinity,
              ease: "easeInOut",
            }
        }
        className="pointer-events-none absolute bottom-[25.5%] left-[25%] h-[6.5%] w-[48%] -rotate-[11deg] rounded-full bg-[#5B21B6]/35 blur-md"
      />

      {/* Unclipped foreground 3D illustrations aligned accurately on the staircase */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8, scale: 0.97 }}
          transition={STEP_TRANSITION}
          className="absolute inset-0 overflow-visible"
        >
          {step === 1 && (
            <div
              style={{ perspective: 900 }}
              className="absolute top-[19.66%] left-[25.17%] h-[51.55%] w-[58.79%]"
            >
              <motion.button
                type="button"
                aria-label={STEP_ALT[1]}
                onClick={triggerStepInteraction}
                onKeyDown={handleKeyDown}
                style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
                whileHover={prefersReducedMotion ? undefined : { y: -5, rotateZ: 2.2, scale: 1.02 }}
                transition={{ duration: 0.26, ease: "easeOut" }}
                className="relative flex h-full w-full cursor-pointer items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] will-change-transform"
              >
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                        y: [-4, 4, -4],
                        rotateZ: [-1.8, 1.8, -1.8],
                      }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 5.0, repeat: Infinity, ease: "easeInOut" }
                  }
                  className="relative h-full w-full"
                >
                  <motion.div animate={bounceControls} className="relative h-full w-full">
                    <img
                      src={step1CardImg}
                      alt={STEP_ALT[1]}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain drop-shadow-[0_14px_20px_rgba(91,33,182,0.18)] select-none"
                    />
                  </motion.div>
                </motion.div>
              </motion.button>
            </div>
          )}

          {step === 2 && (
            <div
              style={{ perspective: 900 }}
              className="absolute top-[16.90%] left-[26.90%] h-[52.59%] w-[58.62%]"
            >
              <motion.button
                type="button"
                aria-label={STEP_ALT[2]}
                onClick={triggerStepInteraction}
                onKeyDown={handleKeyDown}
                style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
                whileHover={prefersReducedMotion ? undefined : { y: -5, rotateY: 4, scale: 1.025 }}
                transition={{ duration: 0.26, ease: "easeOut" }}
                className="flex h-full w-full cursor-pointer items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] will-change-transform"
              >
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                        y: [-4, 4, -4],
                        rotateZ: [-2.4, 2.4, -2.4],
                      }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 5.2, repeat: Infinity, ease: "easeInOut" }
                  }
                  className="h-full w-full"
                >
                  <motion.div animate={bounceControls} className="h-full w-full">
                    <img
                      src={step2LinksImg}
                      alt={STEP_ALT[2]}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain drop-shadow-[0_14px_20px_rgba(91,33,182,0.18)] select-none"
                    />
                  </motion.div>
                </motion.div>
              </motion.button>
            </div>
          )}

          {step === 3 && (
            <div
              style={{ perspective: 900 }}
              className="absolute top-[19.66%] left-[26.90%] h-[50.34%] w-[61.03%]"
            >
              <motion.button
                type="button"
                aria-label={STEP_ALT[3]}
                onClick={triggerStepInteraction}
                onKeyDown={handleKeyDown}
                style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
                whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.02 }}
                transition={{ duration: 0.24, ease: "easeOut" }}
                className="relative flex h-full w-full cursor-pointer items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] will-change-transform"
              >
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                        y: [-4, 4, -4],
                        rotateZ: [-1.2, 1.2, -1.2],
                      }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 5.0, repeat: Infinity, ease: "easeInOut" }
                  }
                  className="relative h-full w-full"
                >
                  <motion.div animate={bounceControls} className="relative h-full w-full">
                    <img
                      src={step3CameraImg}
                      alt={STEP_ALT[3]}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain drop-shadow-[0_14px_20px_rgba(91,33,182,0.18)] select-none"
                    />
                    {/* Soft camera shutter flash & brief lens glow on click (strictly decorative) */}
                    {shutterCount > 0 && !prefersReducedMotion && (
                      <>
                        <motion.span
                          key={`ring-${shutterCount}`}
                          aria-hidden="true"
                          initial={{ scale: 0.55, opacity: 0.85 }}
                          animate={{ scale: 1.4, opacity: 0 }}
                          transition={{ duration: 0.44, ease: "easeOut" }}
                          className="pointer-events-none absolute top-[26%] left-[23.5%] h-[50.7%] w-[41.8%] rounded-full border-2 border-white/90 bg-[#DDD6FE]/45 shadow-[0_0_24px_rgba(139,92,246,0.45)]"
                        />
                        <motion.span
                          key={`flash-${shutterCount}`}
                          aria-hidden="true"
                          initial={{ opacity: 0.65 }}
                          animate={{ opacity: 0 }}
                          transition={{ duration: 0.22, ease: "easeOut" }}
                          className="pointer-events-none absolute top-[26%] left-[71%] h-[6.8%] w-[13%] rounded-full bg-white/90 blur-[2px]"
                        />
                      </>
                    )}
                  </motion.div>
                </motion.div>
              </motion.button>
            </div>
          )}

          {step === 4 && (
            <div style={{ perspective: 900 }} className="absolute inset-0 overflow-visible">
              <motion.button
                type="button"
                aria-label={STEP_ALT[4]}
                onClick={triggerStepInteraction}
                onKeyDown={handleKeyDown}
                style={prefersReducedMotion ? undefined : { rotateX: tiltX, rotateY: tiltY }}
                whileHover={prefersReducedMotion ? undefined : { y: -5, rotateZ: -1, scale: 1.02 }}
                transition={{ duration: 0.26, ease: "easeOut" }}
                className="relative h-full w-full cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] will-change-transform"
              >
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                        y: [-4, 4, -4],
                      }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : { duration: 5.2, repeat: Infinity, ease: "easeInOut" }
                  }
                  className="relative h-full w-full"
                >
                  {/* Clipboard layer */}
                  <motion.div
                    animate={bounceControls}
                    className="absolute top-[8.79%] left-[29.66%] h-[61.38%] w-[48.97%]"
                  >
                    <img
                      src={step4ClipboardImg}
                      alt=""
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain drop-shadow-[0_14px_20px_rgba(91,33,182,0.16)] select-none"
                    />
                  </motion.div>

                  {/* Verification Shield layer with subtle confirmation bounce & purple glow */}
                  <motion.div
                    animate={shieldBounceControls}
                    className="pointer-events-none absolute top-[44.48%] left-[61.21%] h-[26.03%] w-[24.14%]"
                  >
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.75, opacity: 0 }}
                      animate={shieldGlowControls}
                      className="pointer-events-none absolute -inset-2 rounded-full bg-[#8B5CF6]/35 blur-md"
                    />
                    <img
                      src={step4ShieldImg}
                      alt="Purple verification shield"
                      draggable={false}
                      className={`pointer-events-none relative h-full w-full object-contain select-none transition-[filter] duration-300 ${rulesAcknowledged
                          ? "drop-shadow-[0_10px_20px_rgba(109,40,217,0.45)]"
                          : "drop-shadow-[0_10px_14px_rgba(91,33,182,0.2)]"
                        }`}
                    />
                  </motion.div>
                </motion.div>
              </motion.button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
