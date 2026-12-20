import { Link } from "react-router-dom";
import { ScrollReveal } from "./HomeMotionPrimitives";
import { InteractivePinwheel } from "./InteractivePinwheel";

interface HomeRegistrationFooterProps {
  ctaPath: string;
  isAuthenticated: boolean;
}

const FOOTER_ITEMS = [
  { label: "µLearn SBC", to: "/about" },
  { label: "AUDERE ’26", to: "/rules" },
  { label: "Student Challenge", to: "/how-it-works" },
  { label: "Community Growth", to: "/faq" },
] as const;

export function HomeRegistrationFooter({
  ctaPath,
  isAuthenticated,
}: HomeRegistrationFooterProps) {
  return (
    <>
      <ScrollReveal>
        <div
          id="leaderboard"
          className="grid grid-cols-1 items-center border-b border-[#E7E0F0] bg-white md:grid-cols-12"
        >
          <div className="flex flex-col items-start gap-3.5 border-[#E7E0F0] p-6 md:col-span-7 md:border-r md:p-9">
            <h2 className="font-heading text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#181322]">
              Built for the µMENT Challenge
            </h2>
            <p className="max-w-md text-[13px] leading-[19px] font-normal text-[#625B70]">
              Monitor your consistency, celebrate your streak, and stay accountable for 30 days.
            </p>
            <Link
              to={ctaPath}
              className="group mt-1 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#181322] px-5 py-2.5 text-[12px] leading-[16px] font-semibold tracking-[0.01em] text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)] active:translate-y-0 active:scale-[0.97]"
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

          <div className="flex items-center justify-center p-5 md:col-span-5">
            <InteractivePinwheel />
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <footer id="faq" className="bg-white px-6 py-5 md:px-8">
        <p className="mb-3 text-center text-[11px] leading-[14px] font-normal text-[#625B70]">
          Powered by
        </p>
        <div className="grid grid-cols-2 gap-y-2 text-center md:grid-cols-4 md:gap-y-0 md:divide-x md:divide-[#E7E0F0]">
          {FOOTER_ITEMS.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="py-2 text-[12px] leading-[16px] font-semibold tracking-[0.01em] text-[#181322] transition-colors hover:text-[#6D28D9]"
            >
              {item.label}
            </Link>
          ))}
        </div>
        </footer>
      </ScrollReveal>
    </>
  );
}
