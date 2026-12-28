import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import { InteractiveFeatureCard, ScrollReveal } from "./HomeMotionPrimitives";
import { InteractiveDailyCalendar } from "./InteractiveDailyCalendar";
import pcAvif520 from "@/assets/optimized/pc-520.avif";
import pcAvif1040 from "@/assets/optimized/pc-1040.avif";
import pcWebp520 from "@/assets/optimized/pc-520.webp";
import pcWebp1040 from "@/assets/optimized/pc-1040.webp";
import gtAvif520 from "@/assets/optimized/gt-520.avif";
import gtAvif1040 from "@/assets/optimized/gt-1040.avif";
import gtWebp520 from "@/assets/optimized/gt-520.webp";
import gtWebp1040 from "@/assets/optimized/gt-1040.webp";

function PixelClusterIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="currentColor"
      className="h-3 w-3 shrink-0 text-[#181322]"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="2.75" height="2.75" rx="0.4" />
      <rect x="4.5" y="0" width="2.75" height="2.75" rx="0.4" />
      <rect x="9" y="0" width="2.75" height="2.75" rx="0.4" />
      <rect x="0" y="4.5" width="2.75" height="2.75" rx="0.4" />
      <rect x="4.5" y="4.5" width="2.75" height="2.75" rx="0.4" />
      <rect x="0" y="9" width="2.75" height="2.75" rx="0.4" />
    </svg>
  );
}

export function HomeFeaturesBento() {
  return (
    <div className="relative overflow-hidden border-b border-[#ECE8F2] bg-white px-5 py-9 md:px-10 md:py-12">
      {/* Subtle centered lavender mist above heading */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-48 w-[580px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(167,139,250,0.14)_0%,transparent_72%)]"
      />

      <ScrollReveal className="relative z-10 mb-6 text-center md:mb-10">
        <h2 className="font-heading text-[32px] leading-[36px] font-extrabold tracking-[-0.035em] text-[#110D1B] sm:text-[42px] sm:leading-[46px] md:text-[50px] md:leading-[54px] md:font-bold">
          The Gateway to
          <span className="block font-extrabold text-[#6D28D9] md:font-medium md:text-[#5A506B]">
            Daily Growth
          </span>
        </h2>
      </ScrollReveal>

      <div className="relative z-10 grid grid-cols-1 items-stretch gap-3.5 md:grid-cols-2 md:gap-4">
        <InteractiveFeatureCard
          delay={0}
          wrapperClassName="h-full"
          borderGlowColor="rgba(167, 139, 250, 0.52)"
          surfaceGlowColor="rgba(139, 92, 246, 0.14)"
          className="min-h-[146px] rounded-[16px] border border-[#5B21B6] bg-gradient-to-br from-[#5B21B6] via-[#4C2882] to-[#3B1764] p-5 text-white md:min-h-[470px] md:rounded-[14px] md:border-[#583B7D] md:bg-[#452c63] md:bg-none md:p-8"
        >
          <div className="flex flex-1 flex-row items-center justify-between gap-3 md:flex-col md:items-stretch md:justify-start md:gap-0">
            <div className="flex max-w-[58%] flex-col gap-1.5 md:max-w-none md:gap-2">
              <h3 className="font-heading text-[19px] leading-[24px] font-bold tracking-[-0.02em] text-white md:text-[26px] md:leading-[32px] md:font-semibold">
                Daily Submission
              </h3>
              <p className="text-[12.5px] leading-[18px] font-normal text-[#ECE6F7] md:max-w-[300px] md:text-[15px] md:leading-[22px]">
                Log today’s activity, add your social post link, and complete the µLearn task for the
                day.
              </p>
            </div>
            <div className="flex shrink-0 items-center justify-end md:mt-4 md:flex-1 md:items-end md:justify-center md:pt-2">
              <InteractiveDailyCalendar />
            </div>
          </div>
        </InteractiveFeatureCard>

        <div className="flex h-full flex-col gap-3.5 md:gap-4">
          <InteractiveFeatureCard
            delay={0.09}
            wrapperClassName="flex-1"
            className="min-h-[136px] rounded-[16px] border border-[#E6DCF8] bg-[#EFE7FD] md:min-h-[227px] md:rounded-[14px] md:border-[#EAE3F5] md:bg-[#FAF8FE]"
          >
            <OptimizedPicture
              src={pcWebp1040}
              avifSrcSet={`${pcAvif520} 520w, ${pcAvif1040} 1040w`}
              webpSrcSet={`${pcWebp520} 520w, ${pcWebp1040} 1040w`}
              sizes="(max-width: 767px) calc(100vw - 40px), 520px"
              width={1040}
              height={585}
              loading="lazy"
              decoding="async"
              alt="Progress Calendar 3D lavender tile illustration"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right select-none transition-transform duration-500 ease-out group-hover/card:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[68%] bg-gradient-to-r from-[#EFE7FD]/95 via-[#EFE7FD]/70 to-transparent md:hidden"
            />
            <div className="relative z-10 flex h-full flex-1 flex-col justify-center p-5 md:justify-between md:p-7">
              <div className="hidden md:block">
                <PixelClusterIcon />
              </div>
              <div className="flex max-w-[58%] flex-col gap-1.5 md:mt-10 md:max-w-[56%]">
                <h3 className="font-heading text-[19px] leading-[24px] font-bold tracking-[-0.02em] text-[#110D1B] md:text-[22px] md:leading-[28px] md:font-semibold">
                  Progress Calendar
                </h3>
                <p className="text-[12.5px] leading-[18px] font-normal text-[#433C52] md:text-[14px] md:leading-[20px]">
                  View completed, pending, and under-review days at a glance.
                </p>
              </div>
            </div>
          </InteractiveFeatureCard>

          <InteractiveFeatureCard
            delay={0.18}
            wrapperClassName="flex-1"
            className="min-h-[136px] rounded-[16px] border border-[#E6DCF8] bg-[#EFE7FD] md:min-h-[227px] md:rounded-[14px] md:border-[#EAE3F5] md:bg-[#FAF8FE]"
          >
            <OptimizedPicture
              src={gtWebp1040}
              avifSrcSet={`${gtAvif520} 520w, ${gtAvif1040} 1040w`}
              webpSrcSet={`${gtWebp520} 520w, ${gtWebp1040} 1040w`}
              sizes="(max-width: 767px) calc(100vw - 40px), 520px"
              width={1040}
              height={585}
              loading="lazy"
              decoding="async"
              alt="Goal Tracking 3D purple target illustration"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right select-none transition-transform duration-500 ease-out group-hover/card:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[68%] bg-gradient-to-r from-[#EFE7FD]/95 via-[#EFE7FD]/70 to-transparent md:hidden"
            />
            <div className="relative z-10 flex h-full flex-1 flex-col justify-center p-5 md:justify-between md:p-7">
              <div className="hidden md:block">
                <PixelClusterIcon />
              </div>
              <div className="flex max-w-[58%] flex-col gap-1.5 md:mt-10 md:max-w-[54%]">
                <h3 className="font-heading text-[19px] leading-[24px] font-bold tracking-[-0.02em] text-[#110D1B] md:text-[22px] md:leading-[28px] md:font-semibold">
                  Goal Tracking
                </h3>
                <p className="text-[12.5px] leading-[18px] font-normal text-[#433C52] md:text-[14px] md:leading-[20px]">
                  Keep your 30-day personal goal visible and measurable throughout the challenge.
                </p>
              </div>
            </div>
          </InteractiveFeatureCard>
        </div>
      </div>
    </div>
  );
}
