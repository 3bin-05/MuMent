import { useCallback, useEffect, useRef, useState } from "react";
import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import pinwheelBladesAvif220 from "@/assets/optimized/pinwheel-blades-220.avif";
import pinwheelBladesAvif440 from "@/assets/optimized/pinwheel-blades-440.avif";
import pinwheelBladesWebp220 from "@/assets/optimized/pinwheel-blades-220.webp";
import pinwheelBladesWebp440 from "@/assets/optimized/pinwheel-blades-440.webp";
import pinwheelPivotAvif220 from "@/assets/optimized/pinwheel-pivot-220.avif";
import pinwheelPivotAvif440 from "@/assets/optimized/pinwheel-pivot-440.avif";
import pinwheelPivotWebp220 from "@/assets/optimized/pinwheel-pivot-220.webp";
import pinwheelPivotWebp440 from "@/assets/optimized/pinwheel-pivot-440.webp";
import pinwheelStandAvif220 from "@/assets/optimized/pinwheel-stand-220.avif";
import pinwheelStandAvif440 from "@/assets/optimized/pinwheel-stand-440.avif";
import pinwheelStandWebp220 from "@/assets/optimized/pinwheel-stand-220.webp";
import pinwheelStandWebp440 from "@/assets/optimized/pinwheel-stand-440.webp";

const PIVOT_X_RATIO = 0.499512;
const PIVOT_Y_RATIO = 0.501465;
const PIVOT_ORIGIN = "49.9512% 50.1465%";

const FRICTION = 1.65;
const HOVER_TARGET_SPEED = 28;
const HOVER_ACCEL_RATE = 4.5;
const CLICK_BOOST_SPEED = 260;
const REDUCED_MOTION_STEP_DEG = 30;
const MAX_SPEED = 2200;
const STOP_EPSILON = 0.5;
const DRAG_THRESHOLD_PX = 6;
const RELEASE_STALE_MS = 120;

function normalizeDeltaDeg(delta: number): number {
  return ((delta + 540) % 360) - 180;
}

function clampSpeed(value: number): number {
  return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, value));
}

export function InteractivePinwheel() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bladesRef = useRef<HTMLImageElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);

  const angleRef = useRef(0);
  const velocityRef = useRef(0);
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const dragStartPosRef = useRef({ x: 0, y: 0 });
  const lastDragAngleRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const dragVelocityRef = useRef(0);
  const didDragRef = useRef(false);

  const applyRotation = useCallback((deg: number) => {
    const blades = bladesRef.current;
    if (!blades) return;
    blades.style.transform = `rotate(${deg.toFixed(3)}deg)`;
  }, []);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTimeRef.current = null;
    if (bladesRef.current) {
      bladesRef.current.style.willChange = "auto";
    }
  }, []);

  const stepFrame = useCallback(
    (now: number) => {
      const prevTime = lastFrameTimeRef.current ?? now;
      const dt = Math.min(Math.max((now - prevTime) / 1000, 0.001), 0.05);
      lastFrameTimeRef.current = now;

      if (!draggingRef.current) {
        let v = velocityRef.current;

        if (hoveredRef.current && !reducedMotionRef.current) {
          if (v >= HOVER_TARGET_SPEED) {
            v =
              HOVER_TARGET_SPEED +
              (v - HOVER_TARGET_SPEED) * Math.exp(-FRICTION * dt);
          } else {
            v +=
              (HOVER_TARGET_SPEED - v) *
              (1 - Math.exp(-HOVER_ACCEL_RATE * dt));
          }
        } else {
          v *= Math.exp(-FRICTION * dt);
        }

        if (
          !hoveredRef.current &&
          Math.abs(v) < STOP_EPSILON
        ) {
          velocityRef.current = 0;
          stopLoop();
          return;
        }

        velocityRef.current = v;
        angleRef.current = (angleRef.current + v * dt) % 360000;
        applyRotation(angleRef.current);
      }

      rafIdRef.current = window.requestAnimationFrame(stepFrame);
    },
    [applyRotation, stopLoop],
  );

  const startLoop = useCallback(() => {
    if (rafIdRef.current !== null || reducedMotionRef.current) return;
    if (bladesRef.current) {
      bladesRef.current.style.willChange = "transform";
    }
    lastFrameTimeRef.current = null;
    rafIdRef.current = window.requestAnimationFrame(stepFrame);
  }, [stepFrame]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mediaQuery.matches;

    const handleChange = (event: MediaQueryListEvent) => {
      reducedMotionRef.current = event.matches;
      if (event.matches) {
        velocityRef.current = 0;
        stopLoop();
      } else if (hoveredRef.current) {
        startLoop();
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, [startLoop, stopLoop]);

  useEffect(() => {
    return () => {
      stopLoop();
    };
  }, [stopLoop]);

  const getPointerAngleDeg = useCallback((clientX: number, clientY: number) => {
    const container = containerRef.current;
    if (!container) return 0;
    const rect = container.getBoundingClientRect();
    const pivotX = rect.left + rect.width * PIVOT_X_RATIO;
    const pivotY = rect.top + rect.height * PIVOT_Y_RATIO;
    return (Math.atan2(clientY - pivotY, clientX - pivotX) * 180) / Math.PI;
  }, []);

  const applyClickImpulse = useCallback(() => {
    if (reducedMotionRef.current) {
      angleRef.current = (angleRef.current + REDUCED_MOTION_STEP_DEG) % 360000;
      applyRotation(angleRef.current);
      return;
    }

    const direction = velocityRef.current < -30 ? -1 : 1;
    velocityRef.current = clampSpeed(
      velocityRef.current + direction * CLICK_BOOST_SPEED,
    );
    startLoop();
  }, [applyRotation, startLoop]);

  const handlePointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    hoveredRef.current = true;
    if (!reducedMotionRef.current) {
      startLoop();
    }
  };

  const handlePointerLeave = () => {
    hoveredRef.current = false;
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    draggingRef.current = true;
    setIsDragging(true);
    activePointerIdRef.current = event.pointerId;
    dragStartPosRef.current = { x: event.clientX, y: event.clientY };
    lastDragAngleRef.current = getPointerAngleDeg(event.clientX, event.clientY);
    lastMoveTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
    didDragRef.current = false;
    velocityRef.current = 0;

    if (bladesRef.current && !reducedMotionRef.current) {
      bladesRef.current.style.willChange = "transform";
    }

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events in test environments may not register an active pointer id.
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || event.pointerId !== activePointerIdRef.current) {
      return;
    }

    const distance = Math.hypot(
      event.clientX - dragStartPosRef.current.x,
      event.clientY - dragStartPosRef.current.y,
    );
    if (distance >= DRAG_THRESHOLD_PX) {
      didDragRef.current = true;
    }

    const now = performance.now();
    const currentAngle = getPointerAngleDeg(event.clientX, event.clientY);
    const delta = normalizeDeltaDeg(currentAngle - lastDragAngleRef.current);

    if (!Number.isFinite(delta)) return;

    if (delta !== 0) {
      angleRef.current = (angleRef.current + delta) % 360000;
      applyRotation(angleRef.current);
    }

    const elapsedSec = Math.max((now - lastMoveTimeRef.current) / 1000, 0.008);
    const instVel = clampSpeed(delta / elapsedSec);
    dragVelocityRef.current = dragVelocityRef.current * 0.45 + instVel * 0.55;

    lastDragAngleRef.current = currentAngle;
    lastMoveTimeRef.current = now;
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || event.pointerId !== activePointerIdRef.current) {
      return;
    }

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore synthetic capture errors.
    }

    draggingRef.current = false;
    setIsDragging(false);
    activePointerIdRef.current = null;

    if (reducedMotionRef.current) {
      if (bladesRef.current) {
        bladesRef.current.style.willChange = "auto";
      }
      return;
    }

    const isStale = performance.now() - lastMoveTimeRef.current > RELEASE_STALE_MS;
    const releaseVel = isStale ? 0 : clampSpeed(dragVelocityRef.current);

    if (Math.abs(releaseVel) >= STOP_EPSILON) {
      velocityRef.current = releaseVel;
      startLoop();
    } else if (hoveredRef.current) {
      startLoop();
    } else if (bladesRef.current) {
      bladesRef.current.style.willChange = "auto";
    }
  };

  const handleClick = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    applyClickImpulse();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      applyClickImpulse();
    }
  };

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label="Interactive µMENT pinwheel — click, hover, or drag to spin blades"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`relative h-48 w-48 select-none touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] focus-visible:ring-offset-2 md:h-52 md:w-52 ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      }`}
    >
      <OptimizedPicture
        src={pinwheelStandWebp440}
        avifSrcSet={`${pinwheelStandAvif220} 220w, ${pinwheelStandAvif440} 440w`}
        webpSrcSet={`${pinwheelStandWebp220} 220w, ${pinwheelStandWebp440} 440w`}
        sizes="(max-width: 767px) 192px, 208px"
        width={440}
        height={440}
        loading="lazy"
        decoding="async"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-contain select-none"
      />
      <OptimizedPicture
        ref={bladesRef}
        src={pinwheelBladesWebp440}
        avifSrcSet={`${pinwheelBladesAvif220} 220w, ${pinwheelBladesAvif440} 440w`}
        webpSrcSet={`${pinwheelBladesWebp220} 220w, ${pinwheelBladesWebp440} 440w`}
        sizes="(max-width: 767px) 192px, 208px"
        width={440}
        height={440}
        loading="lazy"
        decoding="async"
        alt="Glossy purple 3D six-petal abstract flower"
        draggable={false}
        style={{ transformOrigin: PIVOT_ORIGIN }}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain select-none"
      />
      <OptimizedPicture
        src={pinwheelPivotWebp440}
        avifSrcSet={`${pinwheelPivotAvif220} 220w, ${pinwheelPivotAvif440} 440w`}
        webpSrcSet={`${pinwheelPivotWebp220} 220w, ${pinwheelPivotWebp440} 440w`}
        sizes="(max-width: 767px) 192px, 208px"
        width={440}
        height={440}
        loading="lazy"
        decoding="async"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full object-contain select-none"
      />
    </div>
  );
}
