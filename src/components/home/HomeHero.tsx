import { Link } from "react-router-dom";
import { InteractiveHeroMu } from "./InteractiveHeroMu";

interface HomeHeroProps {
  programmeName: string;
  ctaPath: string;
  isAuthenticated: boolean;
}

export function HomeHero({ programmeName, ctaPath, isAuthenticated }: HomeHeroProps) {
  return (
    <section id="challenge" className="relative overflow-hidden bg-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 flex h-[430px] justify-center overflow-hidden [mask-image:linear-gradient(to_right,transparent_2%,black_12%,black_88%,transparent_98%)]"
      >
        <svg
          className="h-full w-full max-w-7xl"
          viewBox="0 0 1280 430"
          fill="none"
          preserveAspectRatio="xMidYMin slice"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="steppedPurpleGrad"
              x1="640"
              y1="0"
              x2="640"
              y2="400"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="16%" stopColor="#EFE4FF" stopOpacity="0.65" />
              <stop offset="56%" stopColor="#A96BFF" stopOpacity="0.56" />
              <stop offset="86%" stopColor="#9B5CFF" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#F4ECFF" stopOpacity="0.06" />
            </linearGradient>
            <radialGradient id="centerGlow" cx="50%" cy="54%" r="34%">
              <stop offset="0%" stopColor="#8F4DFF" stopOpacity="0.34" />
              <stop offset="65%" stopColor="#B88CFF" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#9B5CFF" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g stroke="#EEEEEE" strokeWidth="1">
            <line x1="80" y1="0" x2="80" y2="440" />
            <line x1="160" y1="0" x2="160" y2="440" />
            <line x1="240" y1="0" x2="240" y2="440" />
            <line x1="320" y1="0" x2="320" y2="440" />
            <line x1="400" y1="0" x2="400" y2="440" />
            <line x1="480" y1="0" x2="480" y2="440" />
            <line x1="560" y1="0" x2="560" y2="440" />
            <line x1="640" y1="0" x2="640" y2="440" />
            <line x1="720" y1="0" x2="720" y2="440" />
            <line x1="800" y1="0" x2="800" y2="440" />
            <line x1="880" y1="0" x2="880" y2="440" />
            <line x1="960" y1="0" x2="960" y2="440" />
            <line x1="1040" y1="0" x2="1040" y2="440" />
            <line x1="1120" y1="0" x2="1120" y2="440" />
            <line x1="1200" y1="0" x2="1200" y2="440" />
            <line x1="0" y1="80" x2="1280" y2="80" />
            <line x1="0" y1="160" x2="1280" y2="160" />
            <line x1="0" y1="240" x2="1280" y2="240" />
            <line x1="0" y1="320" x2="1280" y2="320" />
            <line x1="0" y1="400" x2="1280" y2="400" />
          </g>

          <path
            d="M80 0H1200V80H1040V160H960V240H800V320H720V400H560V320H480V240H320V160H240V80H80V0Z"
            fill="url(#steppedPurpleGrad)"
          />

          <g stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1">
            <line x1="160" y1="0" x2="160" y2="80" />
            <line x1="240" y1="0" x2="240" y2="160" />
            <line x1="320" y1="0" x2="320" y2="240" />
            <line x1="400" y1="0" x2="400" y2="240" />
            <line x1="480" y1="0" x2="480" y2="320" />
            <line x1="560" y1="0" x2="560" y2="400" />
            <line x1="640" y1="0" x2="640" y2="400" />
            <line x1="720" y1="0" x2="720" y2="400" />
            <line x1="800" y1="0" x2="800" y2="320" />
            <line x1="880" y1="0" x2="880" y2="240" />
            <line x1="960" y1="0" x2="960" y2="240" />
            <line x1="1040" y1="0" x2="1040" y2="160" />
            <line x1="1120" y1="0" x2="1120" y2="80" />
            <line x1="80" y1="80" x2="1200" y2="80" />
            <line x1="240" y1="160" x2="1040" y2="160" />
            <line x1="320" y1="240" x2="960" y2="240" />
            <line x1="480" y1="320" x2="800" y2="320" />
          </g>

          <rect x="240" y="40" width="800" height="360" fill="url(#centerGlow)" />
        </svg>
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-7 pb-10 md:px-6 lg:px-8">
        <p className="mb-3 text-center text-[12px] leading-[16px] font-semibold tracking-[0.01em] text-[#181322]">
          {programmeName} • µLearn SBC
        </p>

        <div className="grid grid-cols-1 items-center gap-y-6 lg:grid-cols-[1fr_auto_1fr] lg:gap-x-10 lg:gap-y-2 xl:gap-x-14">
          <div className="order-3 flex w-full flex-col gap-2 text-left sm:max-w-sm lg:order-none lg:col-start-1 lg:row-start-1 lg:w-[270px] lg:max-w-none lg:self-center lg:justify-self-start lg:pt-8">
            <h1 className="font-heading text-balance text-[25px] leading-[31px] font-bold tracking-[-0.025em] text-[#181322]">
              30 Days of
              <br />
              Consistency,
              <br />
              One Goal at a Time
            </h1>
            <p className="text-[13px] leading-[19px] font-normal text-[#625B70]">
              Set your personal goal, complete a daily µLearn task, and document your progress
              throughout the µMENT challenge.
            </p>
          </div>

          <div className="order-1 flex items-center justify-center lg:order-none lg:col-start-2 lg:row-start-1 lg:self-center lg:justify-self-center">
            <InteractiveHeroMu />
          </div>

          <div className="order-2 flex flex-col items-center justify-self-center lg:order-none lg:col-start-2 lg:row-start-2">
            <Link
              to={ctaPath}
              className="group inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#181322] px-6 py-2.5 text-[13px] leading-[18px] font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_12px_24px_-10px_rgba(109,40,217,0.5)] active:translate-y-0 active:scale-[0.97]"
            >
              <span>{isAuthenticated ? "Open Dashboard" : "Start Your Journey"}</span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover:translate-x-1"
              >
                →
              </span>
            </Link>

            <div className="mt-5 flex items-center justify-center gap-3" aria-hidden="true">
              <svg width="10" height="6" viewBox="0 0 10 6" fill="none" className="text-[#181322]">
                <path d="M0 0.5L5 5.5L10 0.5H0Z" fill="currentColor" />
              </svg>
              <span className="h-1.5 w-1.5 rounded-full bg-[#E7E0F0]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#E7E0F0]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#E7E0F0]" />
            </div>
          </div>

          <div className="order-4 flex w-full flex-col gap-2 text-left sm:max-w-sm lg:order-none lg:col-start-3 lg:row-start-1 lg:w-[270px] lg:max-w-none lg:self-center lg:justify-self-end lg:pt-8">
            <h2 className="font-heading text-[25px] leading-[31px] font-bold tracking-[-0.025em] text-[#181322]">
              Daily Progress
            </h2>
            <p className="text-[13px] leading-[19px] font-normal text-[#625B70]">
              Track streaks, submissions, and challenge completion in one focused platform.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
