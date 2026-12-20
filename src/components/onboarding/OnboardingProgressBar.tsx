import { motion, useReducedMotion } from "motion/react";

export const ONBOARDING_STEPS = [
  { number: 1, label: "Personal details" },
  { number: 2, label: "Identity & contact" },
  { number: 3, label: "Profile photo" },
  { number: 4, label: "Rules" },
] as const;

interface OnboardingProgressBarProps {
  currentStep: number;
  onSelectPreviousStep?: (targetStep: number) => void;
  disabled?: boolean;
}

export function OnboardingProgressBar({
  currentStep,
  onSelectPreviousStep,
  disabled = false,
}: OnboardingProgressBarProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <nav aria-label="Registration steps" className="grid grid-cols-4 gap-3 sm:gap-4">
      {ONBOARDING_STEPS.map((item) => {
        const isCompletedOrActive = item.number <= currentStep;
        const isCurrent = item.number === currentStep;
        const canGoBack = !disabled && item.number < currentStep && Boolean(onSelectPreviousStep);

        return (
          <div key={item.number} className="flex flex-col gap-2">
            <div className="relative h-[5px] w-full overflow-hidden rounded-full bg-[#E7E0F0]">
              <motion.div
                initial={false}
                animate={{
                  scaleX: isCompletedOrActive ? 1 : 0,
                  opacity: isCompletedOrActive ? 1 : 0,
                }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
                }
                style={{ originX: 0 }}
                className="h-full w-full rounded-full bg-[#6D28D9]"
              />
            </div>

            {canGoBack ? (
              <button
                type="button"
                onClick={() => onSelectPreviousStep?.(item.number)}
                className="cursor-pointer text-left text-[10px] leading-[13px] font-medium text-[#181322] transition-colors hover:text-[#6D28D9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] sm:text-[12px] sm:leading-[15px]"
              >
                {item.label}
              </button>
            ) : (
              <span
                aria-current={isCurrent ? "step" : undefined}
                className={`text-[10px] leading-[13px] sm:text-[12px] sm:leading-[15px] ${
                  isCurrent
                    ? "font-semibold text-[#181322]"
                    : isCompletedOrActive
                      ? "font-medium text-[#4A4358]"
                      : "font-medium text-[#898394]"
                }`}
              >
                {item.label}
              </span>
            )}
          </div>
        );
      })}
    </nav>
  );
}
