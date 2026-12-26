import { Link } from "react-router-dom";
import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import { ScrollReveal } from "./HomeMotionPrimitives";
import { InteractivePinwheel } from "./InteractivePinwheel";
import ibsLogoAvif from "@/assets/optimized/ibs-logo-360.avif";
import ibsLogoWebp from "@/assets/optimized/ibs-logo-360.webp";

interface HomeRegistrationFooterProps {
  ctaPath: string;
  isAuthenticated: boolean;
}

export function HomeRegistrationFooter({
  ctaPath,
  isAuthenticated,
}: HomeRegistrationFooterProps) {
  return (
    <>
      <ScrollReveal>
        <div
          id="leaderboard"
          className="grid grid-cols-1 items-center border-b border-[#ECE8F2] bg-white md:grid-cols-12"
        >
          <div className="flex flex-col items-start gap-4 border-[#ECE8F2] p-7 md:col-span-8 md:border-r md:px-10 md:py-11">
            <h2 className="font-heading text-[28px] leading-[34px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[32px] sm:leading-[38px] lg:text-[37px] lg:leading-[43px]">
              Built for the µMENT Challenge
            </h2>
            <p className="max-w-[440px] text-[15px] leading-[23px] font-normal text-[#433C52] sm:text-[16px] sm:leading-[24px]">
              Monitor your consistency, celebrate your streak, and stay accountable for 30 days.
            </p>
            <Link
              to={ctaPath}
              className="group mt-1.5 inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#110D1B] px-7 py-3.5 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)] active:translate-y-0 active:scale-[0.97]"
            >
              <span>{isAuthenticated ? "Go to Dashboard" : "Register Now"}</span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
          </div>

          <div className="flex items-center justify-center p-6 md:col-span-4 md:p-8">
            <InteractivePinwheel />
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <footer id="faq" className="bg-white px-6 py-6 md:px-10 md:py-7">
        <p className="mb-4 text-center text-[12.5px] leading-[16px] font-medium text-[#625B70]">
          Powered by
        </p>
        <div className="grid grid-cols-2 items-center gap-y-2 text-center md:grid-cols-4 md:gap-y-0 md:divide-x md:divide-[#ECE8F2]">
          <a
            href="https://mulearn-sbc.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center py-2 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-[#110D1B] transition-colors hover:text-[#6D28D9] md:text-[15px]"
          >
            µLearn SBC
          </a>

          <Link
            to="/audere"
            className="flex items-center justify-center py-2 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-[#110D1B] transition-colors hover:text-[#6D28D9] md:text-[15px]"
          >
            AUDERE ’26
          </Link>

          <a
            href="https://www.ibsplc.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="IBS Software"
            className="flex items-center justify-center py-2 transition-opacity hover:opacity-80"
          >
            <OptimizedPicture
              src={ibsLogoWebp}
              avifSrcSet={ibsLogoAvif}
              width={360}
              height={50}
              loading="lazy"
              decoding="async"
              alt="IBS Software"
              draggable={false}
              className="h-[22px] w-auto object-contain select-none md:h-[24px]"
            />
          </a>

          <a
            href="https://www.mulearn.org"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center py-2 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-[#110D1B] transition-colors hover:text-[#6D28D9] md:text-[15px]"
          >
            µLearn Foundation
          </a>
        </div>
        </footer>
      </ScrollReveal>
    </>
  );
}
