import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import goalTargetBoardImg from "@/assets/goal-target-board.png";
import goalTargetArrowImg from "@/assets/goal-target-arrow.png";

export function InteractiveGoalTarget() {
  const prefersReducedMotion = useReducedMotion();
  const [strikeKey, setStrikeKey] = useState(0);
  const [isStriking, setIsStriking] = useState(false);
  const strikeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (strikeTimerRef.current !== null) {
        window.clearTimeout(strikeTimerRef.current);
      }
    };
  }, []);

  const triggerArrowStrike = useCallback(() => {
    if (prefersReducedMotion) return;
    setIsStriking(true);
    setStrikeKey((k) => k + 1);
    if (strikeTimerRef.current !== null) {
      window.clearTimeout(strikeTimerRef.current);
    }
    strikeTimerRef.current = window.setTimeout(() => {
      setIsStriking(false);
    }, 760);
  }, [prefersReducedMotion]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      triggerArrowStrike();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Interactive 3D goal target — click or tap to launch arrow into bullseye"
      onClick={triggerArrowStrike}
      onKeyDown={handleKeyDown}
      className="group/target relative flex h-36 w-36 cursor-pointer items-center justify-center rounded-full select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] sm:h-40 sm:w-40"
    >
      {/* Soft lavender ambient glow matching reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.22)_0%,transparent_72%)] blur-md"
      />
      {/* Target board with impact recoil bounce */}
      <motion.img
        key={`board-${strikeKey}`}
        src={goalTargetBoardImg}
        alt="Glossy purple and white 3D target with arrow"
        draggable={false}
        initial={false}
        animate={
          isStriking && !prefersReducedMotion
            ? {
                scale: [1, 1, 0.94, 1.04, 0.99, 1],
                x: [0, 0, -4, 2, -1, 0],
              }
            : { scale: 1, x: 0 }
        }
        transition={{
          duration: 0.56,
          times: [0, 0.3, 0.44, 0.64, 0.82, 1],
          ease: "easeOut",
        }}
        className="pointer-events-none h-full w-full object-contain transition-transform duration-200 group-hover/target:scale-[1.03] select-none"
      />

      {/* Bullseye impact ripple tilted to match target plane */}
      {isStriking && !prefersReducedMotion && (
        <span
          aria-hidden="true"
          style={{
            transform: "translate(-50%, -50%) perspective(400px) rotateY(-24deg)",
          }}
          className="pointer-events-none absolute top-[49.7%] left-[50.1%] z-10 flex h-14 w-14 items-center justify-center"
        >
          <motion.span
            key={`ripple-${strikeKey}`}
            initial={{ scale: 0.15, opacity: 0 }}
            animate={{ scale: [0.15, 0.15, 1.85], opacity: [0, 0.85, 0] }}
            transition={{
              duration: 0.65,
              times: [0, 0.28, 1],
              ease: "easeOut",
            }}
            className="block h-full w-full rounded-full border-2 border-[#7C3AED] shadow-[0_0_16px_rgba(124,58,237,0.45)]"
          />
        </span>
      )}

      {/* Separated 3D silver arrow animating straight along shaft trajectory into bullseye */}
      <motion.img
        key={`arrow-${strikeKey}`}
        src={goalTargetArrowImg}
        alt=""
        aria-hidden="true"
        draggable={false}
        initial={false}
        animate={
          isStriking && !prefersReducedMotion
            ? {
                x: ["0%", "34%", "-2%", "0.6%", "0%"],
                y: ["0%", "-27.2%", "1.6%", "-0.5%", "0%"],
                scale: [1, 1.06, 0.99, 1.01, 1],
                opacity: [1, 0.2, 1, 1, 1],
              }
            : { x: "0%", y: "0%", scale: 1, opacity: 1 }
        }
        transition={{
          duration: 0.56,
          times: [0, 0.16, 0.34, 0.58, 1],
          ease: [0.22, 1, 0.36, 1],
        }}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full object-contain transition-transform duration-200 group-hover/target:translate-x-[3%] group-hover/target:-translate-y-[2.4%] select-none"
      />
    </div>
  );
}
