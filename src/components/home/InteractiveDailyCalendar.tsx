import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import dailyCalAvif300 from "@/assets/optimized/daily-calendar-3d-300.avif";
import dailyCalAvif600 from "@/assets/optimized/daily-calendar-3d-600.avif";
import dailyCalWebp300 from "@/assets/optimized/daily-calendar-3d-300.webp";
import dailyCalWebp600 from "@/assets/optimized/daily-calendar-3d-600.webp";
import dailyCheckBadgeAvif from "@/assets/optimized/daily-check-badge-144.avif";
import dailyCheckBadgeWebp from "@/assets/optimized/daily-check-badge-144.webp";

interface CalendarSlot {
  id: string;
  label: string;
  leftPct: number;
  topPct: number;
}

const CALENDAR_SLOTS: readonly CalendarSlot[] = [
  { id: "r0c0", label: "Day 1", leftPct: 33.79, topPct: 49.61 },
  { id: "r0c1", label: "Day 2", leftPct: 50.78, topPct: 47.95 },
  { id: "r0c2", label: "Day 3", leftPct: 67.77, topPct: 46.29 },
  { id: "r1c0", label: "Day 4", leftPct: 35.45, topPct: 66.8 },
  { id: "r1c1", label: "Day 5", leftPct: 52.44, topPct: 65.14 },
  { id: "r1c2", label: "Day 6", leftPct: 69.43, topPct: 63.48 },
];

const INITIAL_CHECKED_SLOTS: Record<string, boolean> = {
  r0c0: false,
  r0c1: false,
  r0c2: false,
  r1c0: false,
  r1c1: false,
  r1c2: true,
};

const SLOT_W_PCT = 14.2;
const SLOT_H_PCT = 14.0;

export function InteractiveDailyCalendar() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const celebrateTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const [checkedSlots, setCheckedSlots] = useState<Record<string, boolean>>(INITIAL_CHECKED_SLOTS);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const celebrateControls = useAnimationControls();

  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const rotateX = useSpring(rotateXRaw, { stiffness: 190, damping: 18, mass: 0.6 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 190, damping: 18, mass: 0.6 });

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
    };
  }, []);

  const triggerAllCheckedBounce = useCallback(() => {
    if (prefersReducedMotion) return;
    setIsCelebrating(true);
    void celebrateControls.start({
      scale: [1, 1.07, 0.96, 1.025, 1],
      rotate: [0, -2.5, 1.8, -0.6, 0],
      transition: { duration: 0.58, ease: [0.22, 1, 0.36, 1] },
    });
    if (celebrateTimerRef.current !== null) {
      window.clearTimeout(celebrateTimerRef.current);
    }
    celebrateTimerRef.current = window.setTimeout(() => {
      setIsCelebrating(false);
    }, 620);
  }, [celebrateControls, prefersReducedMotion]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === "touch") return;
      const node = wrapperRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      rotateYRaw.set(nx * 7);
      rotateXRaw.set(-ny * 7);
    },
    [prefersReducedMotion, rotateXRaw, rotateYRaw],
  );

  const handlePointerLeave = useCallback(() => {
    rotateXRaw.set(0);
    rotateYRaw.set(0);
  }, [rotateXRaw, rotateYRaw]);

  const toggleSlot = useCallback(
    (slotId: string) => {
      setHasInteracted(true);
      setCheckedSlots((prev) => {
        const nextChecked = !prev[slotId];
        const next = {
          ...prev,
          [slotId]: nextChecked,
        };
        const totalChecked = Object.values(next).filter(Boolean).length;
        if (nextChecked && totalChecked === CALENDAR_SLOTS.length) {
          triggerAllCheckedBounce();
        }
        return next;
      });
    },
    [triggerAllCheckedBounce],
  );

  const activeCheckedCount = Object.values(checkedSlots).filter(Boolean).length;
  const glowOpacity = hasInteracted
    ? Math.min(0.82, 0.25 + activeCheckedCount * 0.09)
    : 0.22;

  return (
    <div
      ref={wrapperRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ perspective: 900 }}
      className="relative flex w-full items-center justify-center"
    >
      {/* Floating & 3D mouse-tilt wrapper moving base calendar + all 6 tile overlays together */}
      <motion.div
        style={prefersReducedMotion ? undefined : { rotateX, rotateY }}
        animate={
          prefersReducedMotion
            ? undefined
            : {
                y: [-5, 5, -5],
                rotateZ: [-0.6, 0.6, -0.6],
              }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : {
                duration: 5.2,
                repeat: Infinity,
                ease: "easeInOut",
              }
        }
        className="relative aspect-square w-full max-w-[132px] select-none will-change-transform md:max-w-[260px] lg:max-w-[285px]"
      >
        <motion.div
          animate={celebrateControls}
          className="relative h-full w-full"
        >
          {/* Ambient purple glow halo */}
          <motion.div
            aria-hidden="true"
            animate={{
              opacity: glowOpacity,
              scale: isCelebrating ? 1.14 : 1,
            }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="pointer-events-none absolute top-[34%] left-[24%] h-[52%] w-[56%] rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.52)_0%,rgba(139,92,246,0.2)_55%,transparent_78%)] blur-xl"
          />

          {/* Original rounded glossy lavender 3D calendar base (6 recessed slots) */}
          <OptimizedPicture
            src={dailyCalWebp600}
            avifSrcSet={`${dailyCalAvif300} 300w, ${dailyCalAvif600} 600w`}
            webpSrcSet={`${dailyCalWebp300} 300w, ${dailyCalWebp600} 600w`}
            sizes="(max-width: 639px) 260px, 285px"
            width={600}
            height={600}
            loading="lazy"
            decoding="async"
            alt="Glossy purple 3D calendar illustration with a checkmark"
            draggable={false}
            className="pointer-events-none h-full w-full object-contain drop-shadow-[0_18px_28px_rgba(76,29,149,0.24)] select-none"
          />

          {/* All 6 individually interactive calendar date tiles */}
          {CALENDAR_SLOTS.map((slot) => {
            const isChecked = Boolean(checkedSlots[slot.id]);
            const boxLeftPct = slot.leftPct - SLOT_W_PCT / 2;
            const boxTopPct = slot.topPct - SLOT_H_PCT / 2;

            return (
              <motion.button
                key={slot.id}
                type="button"
                aria-pressed={isChecked}
                aria-label={`Toggle check on ${slot.label} tile`}
                onClick={() => toggleSlot(slot.id)}
                whileHover={
                  prefersReducedMotion
                    ? undefined
                    : {
                        y: -3.5,
                        scale: 1.06,
                      }
                }
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
                style={{
                  left: `${boxLeftPct}%`,
                  top: `${boxTopPct}%`,
                  width: `${SLOT_W_PCT}%`,
                  height: `${SLOT_H_PCT}%`,
                }}
                className="group/tile absolute z-10 cursor-pointer rounded-[24%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white hover:z-20"
              >
                {/* Subtle recessed hover glow without duplicate tiles or sharp borders */}
                {!isChecked && (
                  <span
                    aria-hidden="true"
                    style={{ transform: "rotate(-5.5deg)" }}
                    className="pointer-events-none block h-full w-full scale-[0.86] rounded-[22%] bg-[#8B5CF6]/0 transition-[background-color,box-shadow] duration-150 group-hover/tile:bg-[#8B5CF6]/18 group-hover/tile:shadow-[0_6px_14px_rgba(91,33,182,0.18)]"
                  />
                )}

                {/* Checked 3D glossy purple tile with white checkmark (spring pop in/out) */}
                <AnimatePresence initial={false}>
                  {isChecked && (
                    <picture className="contents">
                      <source type="image/avif" srcSet={dailyCheckBadgeAvif} />
                      <motion.img
                        key="checked-badge"
                        src={dailyCheckBadgeWebp}
                        width={144}
                        height={145}
                        loading="lazy"
                        decoding="async"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1, scale: 1 }
                          : { opacity: 0, scale: 0.42, y: 4 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.45, y: 3 }
                      }
                      transition={{ type: "spring", stiffness: 520, damping: 24 }}
                      style={{
                        width: "125%",
                        height: "127%",
                        left: "-7%",
                        top: "-8.5%",
                        maxWidth: "none",
                      }}
                      className="pointer-events-none absolute object-contain drop-shadow-[0_8px_14px_rgba(91,33,182,0.28)] select-none"
                      />
                    </picture>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </motion.div>
      </motion.div>
    </div>
  );
}
