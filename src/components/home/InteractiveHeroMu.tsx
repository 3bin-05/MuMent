import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import heroMuImg from "@/assets/mainmu.png";

export function InteractiveHeroMu() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bounceTimeoutRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [bounceCount, setBounceCount] = useState(0);
  const [isBouncing, setIsBouncing] = useState(false);

  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);
  const rotateX = useSpring(rotateXRaw, { stiffness: 180, damping: 18, mass: 0.6 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 180, damping: 18, mass: 0.6 });

  useEffect(() => {
    return () => {
      if (bounceTimeoutRef.current !== null) {
        window.clearTimeout(bounceTimeoutRef.current);
      }
    };
  }, []);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === "touch") return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const normX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const normY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      rotateYRaw.set(normX * 14);
      rotateXRaw.set(-normY * 14);
    },
    [prefersReducedMotion, rotateXRaw, rotateYRaw],
  );

  const handlePointerLeave = useCallback(() => {
    rotateXRaw.set(0);
    rotateYRaw.set(0);
  }, [rotateXRaw, rotateYRaw]);

  const triggerBounce = useCallback(() => {
    if (prefersReducedMotion) return;
    setIsBouncing(true);
    setBounceCount((c) => c + 1);
    if (bounceTimeoutRef.current !== null) {
      window.clearTimeout(bounceTimeoutRef.current);
    }
    bounceTimeoutRef.current = window.setTimeout(() => {
      setIsBouncing(false);
    }, 520);
  }, [prefersReducedMotion]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      triggerBounce();
    }
  };

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label="Interactive 3D µMENT icon — move pointer to tilt or click to bounce"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={triggerBounce}
      onKeyDown={handleKeyDown}
      style={{ perspective: 900 }}
      className="flex h-60 w-60 cursor-pointer items-center justify-center rounded-full p-2.5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] sm:h-72 sm:w-72 sm:p-3 lg:h-[300px] lg:w-[300px] lg:p-3.5"
    >
      <motion.div
        style={prefersReducedMotion ? undefined : { rotateX, rotateY }}
        animate={
          prefersReducedMotion
            ? undefined
            : {
                y: [-6, 6, -6],
                rotateZ: [-0.8, 0.8, -0.8],
              }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : {
                duration: 4.8,
                repeat: Infinity,
                ease: "easeInOut",
              }
        }
        className="flex h-full w-full items-center justify-center will-change-transform"
      >
        <motion.div
          key={bounceCount}
          initial={isBouncing ? { scale: 1, rotate: 0 } : false}
          animate={
            isBouncing
              ? {
                  scale: [1, 1.13, 0.94, 1.04, 1],
                  rotate: [0, -4, 3, -1, 0],
                }
              : { scale: 1, rotate: 0 }
          }
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full w-full items-center justify-center"
        >
          <img
            src={heroMuImg}
            alt="Glossy inflated 3D purple µ symbol"
            draggable={false}
            className="pointer-events-none h-full w-full -translate-x-[1.5%] object-contain drop-shadow-[0_18px_28px_rgba(109,40,217,0.28)] select-none"
          />
        </motion.div>
      </motion.div>
    </div>
  );
}
