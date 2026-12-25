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

      <ScrollReveal className="relative z-10 mb-8 text-center md:mb-10">
        <h2 className="font-heading text-[34px] leading-[38px] font-bold tracking-[-0.035em] text-[#110D1B] sm:text-[42px] sm:leading-[46px] md:text-[50px] md:leading-[54px]">
          Beyond the
          <span className="block font-medium text-[#5A506B]">30 Days</span>
        </h2>
        <p className="mt-3 text-[14.5px] leading-[21px] font-normal text-[#5A506B] sm:text-[15.5px] sm:leading-[22px]">
          Make consistency count beyond the challenge.
        </p>
      </ScrollReveal>

      <div className="relative z-10">
        <InteractiveFeatureCard
          delay={0.08}
          className="rounded-[14px] border border-[#EAE3F5] bg-[#FCFAFF]"
        >
          <div className="grid grid-cols-1 items-stretch md:grid-cols-12">
            {/* Left IBS Software campus visual */}
            <div className="relative h-[240px] overflow-hidden bg-[#F4EFFC] sm:h-[290px] md:col-span-6 md:h-auto md:min-h-[372px]">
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

            {/* Right reward & IBS Software summary */}
            <div className="flex flex-col justify-between bg-[#FCFAFF] p-6 sm:p-7 md:col-span-6 md:p-8">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[13px] leading-[18px] font-medium text-[#625B70]">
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
                    className="h-[19px] w-auto object-contain select-none sm:h-[21px]"
                  />
                </div>

                <h3 className="mt-5 font-heading text-[24px] leading-[29px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[26px] sm:leading-[32px]">
                  An opportunity to visit IBS Software
                </h3>
                <p className="mt-2.5 text-[14px] leading-[21px] font-normal text-[#433C52]">
                  Eligible µMENT completers can earn the opportunity to visit IBS Software and gain
                  exposure to the technology industry.
                </p>

                <div className="mt-4 border-t border-[#ECE8F2] pt-4">
                  <h4 className="font-heading text-[14.5px] leading-[20px] font-semibold text-[#110D1B]">
                    About IBS Software
                  </h4>
                  <p className="mt-1 text-[13.5px] leading-[20px] font-normal text-[#433C52]">
                    A global technology company creating software for aviation, hospitality, cargo
                    and logistics.
                  </p>
                  <a
                    href="https://www.ibsplc.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] leading-[18px] font-semibold text-[#110D1B] underline decoration-[#110D1B]/45 underline-offset-4 transition-colors hover:text-[#6D28D9] hover:decoration-[#6D28D9]"
                  >
                    <span>Explore IBS Software</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>

              <p className="mt-5 border-t border-[#ECE8F2] pt-3.5 text-[12px] leading-[17px] italic text-[#625B70]">
                Office visit eligibility is subject to official µLearn SBC completion criteria.
              </p>
            </div>
          </div>
        </InteractiveFeatureCard>
      </div>
    </div>
  );
}
