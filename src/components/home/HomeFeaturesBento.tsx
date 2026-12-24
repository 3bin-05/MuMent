import { LayoutGrid } from "lucide-react";
import { InteractiveFeatureCard, ScrollReveal } from "./HomeMotionPrimitives";
import { InteractiveDailyCalendar } from "./InteractiveDailyCalendar";
import { InteractiveProgressCalendar } from "./InteractiveProgressCalendar";
import { InteractiveGoalTarget } from "./InteractiveGoalTarget";

export function HomeFeaturesBento() {
  return (
    <div className="border-b border-[#E7E0F0] p-6 md:p-8">
      <ScrollReveal className="mb-7 text-center">
        <h2 className="font-heading text-[30px] leading-[36px] font-bold tracking-[-0.03em] text-[#181322] md:text-[38px] md:leading-[44px]">
          The Gateway to
          <span className="block text-[#625B70]">Daily Growth</span>
        </h2>
      </ScrollReveal>

      <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2">
        <InteractiveFeatureCard
          delay={0}
          wrapperClassName="h-full"
          borderGlowColor="rgba(255, 255, 255, 0.72)"
          surfaceGlowColor="rgba(255, 255, 255, 0.14)"
          className="rounded-[20px] border border-[#B99AE9]/50 bg-[linear-gradient(145deg,#C4A5F2_0%,#B99AE9_50%,#A88AD9_100%)] p-6 text-[#23005C] md:p-7"
        >
          <div className="flex flex-col gap-1.5">
            <h3 className="font-heading text-[20px] leading-[26px] font-semibold tracking-[-0.015em] text-[#23005C]">
              Daily Submission
            </h3>
            <p className="max-w-xs text-[13px] leading-[19px] font-normal text-[#3B1D6E]">
              Log today’s activity, add your social post link, and complete the µLearn task for the
              day.
            </p>
          </div>
          <div className="mt-4 flex flex-1 items-center justify-center">
            <InteractiveDailyCalendar />
          </div>
        </InteractiveFeatureCard>

        <div className="flex h-full flex-col gap-5">
          <InteractiveFeatureCard
            delay={0.09}
            wrapperClassName="flex-1"
            className="min-h-[190px] rounded-[20px] border border-[#E7E0F0] bg-gradient-to-br from-[#F9F7FD] via-[#F4EEFD] to-[#ECE2FC] p-5 md:p-6"
          >
            <div className="grid h-full grid-cols-1 items-center gap-3 sm:grid-cols-12">
              <div className="flex h-full flex-col justify-between gap-4 sm:col-span-6">
                <LayoutGrid className="h-[18px] w-[18px] text-[#625B70]" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-[18px] leading-[24px] font-semibold tracking-[-0.015em] text-[#181322]">
                    Progress Calendar
                  </h3>
                  <p className="text-[12px] leading-[16px] font-normal text-[#625B70]">
                    View completed, pending, and under-review days at a glance.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-center sm:col-span-6 sm:justify-end">
                <InteractiveProgressCalendar />
              </div>
            </div>
          </InteractiveFeatureCard>

          <InteractiveFeatureCard
            delay={0.18}
            wrapperClassName="flex-1"
            className="min-h-[190px] rounded-[20px] border border-[#E7E0F0] bg-gradient-to-br from-[#F9F7FD] via-[#F4EEFD] to-[#ECE2FC] p-5 md:p-6"
          >
            <div className="grid h-full grid-cols-1 items-center gap-3 sm:grid-cols-12">
              <div className="flex h-full flex-col justify-between gap-4 sm:col-span-6">
                <LayoutGrid className="h-[18px] w-[18px] text-[#625B70]" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-[18px] leading-[24px] font-semibold tracking-[-0.015em] text-[#181322]">
                    Goal Tracking
                  </h3>
                  <p className="text-[12px] leading-[16px] font-normal text-[#625B70]">
                    Keep your 30-day personal goal visible and measurable throughout the challenge.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-center sm:col-span-6 sm:justify-end">
                <InteractiveGoalTarget />
              </div>
            </div>
          </InteractiveFeatureCard>
        </div>
      </div>
    </div>
  );
}
