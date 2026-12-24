import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

const SUPPORTS_INTERSECTION_OBSERVER =
  typeof IntersectionObserver === "function";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

export function ScrollReveal({
  children,
  className = "",
  delay = 0,
  yOffset = 18,
}: ScrollRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion || !SUPPORTS_INTERSECTION_OBSERVER) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{
        duration: 0.5,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface InteractiveFeatureCardProps {
  children: ReactNode;
  className?: string;
  wrapperClassName?: string;
  delay?: number;
  borderGlowColor?: string;
  surfaceGlowColor?: string;
}

export function InteractiveFeatureCard({
  children,
  className = "",
  wrapperClassName = "",
  delay = 0,
  borderGlowColor = "rgba(109, 40, 217, 0.52)",
  surfaceGlowColor = "rgba(139, 92, 246, 0.10)",
}: InteractiveFeatureCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || event.pointerType === "touch") return;
    const node = cardRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    node.style.setProperty("--cursor-x", `${event.clientX - rect.left}px`);
    node.style.setProperty("--cursor-y", `${event.clientY - rect.top}px`);
    node.style.setProperty("--cursor-opacity", "1");
  };

  const handlePointerLeave = () => {
    const node = cardRef.current;
    if (!node) return;
    node.style.setProperty("--cursor-opacity", "0");
  };

  return (
    <ScrollReveal delay={delay} className={`flex flex-col ${wrapperClassName}`}>
      <article
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`group/card relative flex h-full flex-1 flex-col overflow-hidden transition-[transform,box-shadow] duration-300 ease-out will-change-transform hover:-translate-y-1 hover:shadow-[0_20px_38px_-14px_rgba(109,40,217,0.22)] ${className}`}
      >
        {/* Cursor-following border highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] p-[1.5px] transition-opacity duration-300"
          style={{
            opacity: "var(--cursor-opacity, 0)",
            background: `radial-gradient(260px circle at var(--cursor-x, 50%) var(--cursor-y, 50%), ${borderGlowColor}, transparent 70%)`,
            WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
          }}
        />
        {/* Subtle cursor ambient wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: "var(--cursor-opacity, 0)",
            background: `radial-gradient(340px circle at var(--cursor-x, 50%) var(--cursor-y, 50%), ${surfaceGlowColor}, transparent 70%)`,
          }}
        />
        <div className="relative z-10 flex h-full w-full flex-col justify-between">
          {children}
        </div>
      </article>
    </ScrollReveal>
  );
}
