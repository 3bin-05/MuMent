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
          <div className="order-2 flex flex-col items-center gap-3 border-[#ECE8F2] px-5 pt-1 pb-8 text-center md:order-1 md:col-span-8 md:items-start md:gap-4 md:border-r md:px-10 md:py-11 md:text-left">
            <h2 className="font-heading text-[28px] leading-[33px] font-extrabold tracking-[-0.03em] text-[#110D1B] sm:text-[32px] sm:leading-[38px] md:font-bold lg:text-[37px] lg:leading-[43px]">
              Built for the{" "}
              <span className="text-[#6D28D9] md:text-[#110D1B]">
                µMENT
                <br className="md:hidden" /> Challenge
              </span>
            </h2>
            <p className="max-w-[340px] text-[14px] leading-[21px] font-normal text-[#433C52] sm:text-[15.5px] md:max-w-[440px] md:text-[16px] md:leading-[24px]">
              Monitor your consistency, celebrate your streak, and stay accountable for 30 days.
            </p>
            <Link
              to={ctaPath}
              className="group mt-2 inline-flex w-full max-w-[360px] items-center justify-center gap-2 rounded-[12px] bg-[#110D1B] px-7 py-3.5 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)] active:translate-y-0 active:scale-[0.97] md:mt-1.5 md:w-auto md:max-w-none"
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

          <div className="order-1 flex items-center justify-center px-6 pt-7 pb-2 md:order-2 md:col-span-4 md:p-8">
            <InteractivePinwheel />
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <footer id="faq" className="bg-white px-5 py-6 md:px-10 md:py-7">
        <p className="mb-4 text-center text-[12px] leading-[16px] font-medium text-[#625B70] md:text-[12.5px]">
          Powered by
        </p>
        <div className="grid grid-cols-2 items-center text-center md:grid-cols-4 md:gap-y-0 md:divide-x md:divide-[#ECE8F2]">
          <a
            href="https://mulearn-sbc.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center border-r border-b border-[#ECE8F2] py-3 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-[#6D28D9] transition-colors hover:text-[#5B21B6] md:border-r-0 md:border-b-0 md:py-2 md:text-[15px] md:text-[#110D1B] md:hover:text-[#6D28D9]"
          >
            µLearn SBC
          </a>

          <Link
            to="/audere"
            className="flex items-center justify-center border-b border-[#ECE8F2] py-3 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-[#110D1B] transition-colors hover:text-[#6D28D9] md:border-b-0 md:py-2 md:text-[15px]"
          >
            AUDERE ’26
          </Link>

          <a
            href="https://www.ibsplc.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="IBS Software"
            className="flex items-center justify-center border-r border-[#ECE8F2] py-3 transition-opacity hover:opacity-80 md:border-r-0 md:py-2"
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
              className="h-[20px] w-auto object-contain select-none md:h-[24px]"
            />
          </a>

          <a
            href="https://www.mulearn.org"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center py-3 text-[14px] leading-[18px] font-semibold tracking-[0.005em] text-[#110D1B] transition-colors hover:text-[#6D28D9] md:py-2 md:text-[15px]"
          >
            µLearn Foundation
          </a>
        </div>
        </footer>
      </ScrollReveal>
    </>
  );
}
