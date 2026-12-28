import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import { InteractiveFeatureCard, ScrollReveal } from "./HomeMotionPrimitives";
import ibsCampusAvif from "@/assets/optimized/ibs-campus-680.avif";
import ibsCampusWebp from "@/assets/ibs.webp";
import ibsLogoAvif from "@/assets/optimized/ibs-logo-360.avif";
import ibsLogoWebp from "@/assets/optimized/ibs-logo-360.webp";

export function HomeBeyondThirtyDays() {
  return (
    <div
      id="beyond-30-days"
      className="relative overflow-hidden border-b border-[#ECE8F2] bg-white px-5 py-9 md:px-10 md:py-12"
    >
      {/* Subtle centered lavender mist above heading */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-48 w-[580px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(167,139,250,0.12)_0%,transparent_72%)]"
      />

      <ScrollReveal className="relative z-10 mb-6 text-center md:mb-10">
        <h2 className="font-heading text-[32px] leading-[36px] font-extrabold tracking-[-0.035em] text-[#110D1B] sm:text-[42px] sm:leading-[46px] md:text-[50px] md:leading-[54px] md:font-bold">
          Beyond the{" "}
          <span className="font-extrabold text-[#6D28D9] md:block md:font-medium md:text-[#5A506B]">
            30 Days
          </span>
        </h2>
        <p className="mt-2.5 text-[14px] leading-[20px] font-normal text-[#5A506B] sm:text-[15.5px] sm:leading-[22px] md:mt-3">
          Make consistency count beyond the challenge.
        </p>
      </ScrollReveal>

      <div className="relative z-10">
        <InteractiveFeatureCard
          delay={0.08}
          className="overflow-hidden rounded-[16px] border border-[#E6DCF8] bg-[#F4EEFC] md:rounded-[14px] md:border-[#EAE3F5] md:bg-[#FCFAFF]"
        >
          <div className="grid grid-cols-1 items-stretch md:grid-cols-12">
            {/* Left / Top IBS Software campus visual */}
            <div className="relative h-[196px] overflow-hidden bg-[#F4EFFC] sm:h-[260px] md:col-span-6 md:h-auto md:min-h-[372px]">
              <OptimizedPicture
                src={ibsCampusWebp}
                avifSrcSet={ibsCampusAvif}
                sizes="(max-width: 767px) calc(100vw - 40px), 540px"
                width={680}
                height={850}
                loading="lazy"
                decoding="async"
                alt="IBS Software corporate campus building"
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover object-[50%_58%] select-none transition-transform duration-500 ease-out group-hover/card:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 hidden w-8 bg-gradient-to-r from-transparent to-[#FCFAFF]/50 md:block"
              />
            </div>

            {/* Right / Bottom reward & IBS Software summary */}
            <div className="flex flex-col justify-between bg-[#F4EEFC] p-5 sm:p-7 md:col-span-6 md:bg-[#FCFAFF] md:p-8">
              <div>
                <div className="flex items-center justify-start gap-4 md:justify-between">
                  <span className="hidden text-[13px] leading-[18px] font-medium text-[#625B70] md:inline">
                    The reward
                  </span>
                  <OptimizedPicture
                    src={ibsLogoWebp}
                    avifSrcSet={ibsLogoAvif}
                    width={360}
                    height={50}
                    loading="lazy"
                    decoding="async"
                    alt="IBS Software logo"
                    draggable={false}
                    className="h-[22px] w-auto object-contain select-none md:h-[21px]"
                  />
                </div>

                <h3 className="mt-3.5 font-heading text-[21px] leading-[27px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[25px] sm:leading-[31px] md:mt-5 md:text-[26px] md:leading-[32px]">
                  An opportunity to visit IBS Software
                </h3>
                <p className="mt-2 text-[13.5px] leading-[20px] font-normal text-[#433C52] md:mt-2.5 md:text-[14px] md:leading-[21px]">
                  Eligible µMENT completers can earn the opportunity to visit IBS Software and gain
                  exposure to the technology industry.
                </p>

                <div className="mt-4 border-t border-[#E2D6F6] pt-3.5 md:border-[#ECE8F2] md:pt-4">
                  <h4 className="font-heading text-[14px] leading-[20px] font-bold text-[#110D1B] md:text-[14.5px] md:font-semibold">
                    About IBS Software
                  </h4>
                  <p className="mt-1 text-[13px] leading-[19px] font-normal text-[#433C52] md:text-[13.5px] md:leading-[20px]">
                    A global technology company creating software for aviation, hospitality, cargo
                    and logistics.
                  </p>
                  <a
                    href="https://www.ibsplc.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-[13px] leading-[18px] font-semibold text-[#6D28D9] underline decoration-[#6D28D9]/45 underline-offset-4 transition-colors hover:text-[#5B21B6] md:text-[13.5px] md:text-[#110D1B] md:decoration-[#110D1B]/45 md:hover:text-[#6D28D9] md:hover:decoration-[#6D28D9]"
                  >
                    <span>Explore IBS Software</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>

              <p className="mt-4 border-t border-[#E2D6F6] pt-3 text-[11.5px] leading-[16.5px] italic text-[#625B70] md:mt-5 md:border-[#ECE8F2] md:pt-3.5 md:text-[12px] md:leading-[17px]">
                Office visit eligibility is subject to official µLearn SBC completion criteria.
              </p>
            </div>
          </div>
        </InteractiveFeatureCard>
      </div>
    </div>
  );
}
