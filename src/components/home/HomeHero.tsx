import { Link } from "react-router-dom";
import { InteractiveHeroMu } from "./InteractiveHeroMu";

interface HomeHeroProps {
  programmeName: string;
  ctaPath: string;
  isAuthenticated: boolean;
}

export function HomeHero({ programmeName, ctaPath, isAuthenticated }: HomeHeroProps) {
  return (
    <section
      id="challenge"
      className="relative flex flex-col justify-between overflow-hidden bg-white lg:min-h-[calc(100dvh-4rem)]"
    >
      {/* Wide, lower-profile 6-tier stepped pixel-pyramid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[140px] flex h-[280px] justify-center overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_5%,black_95%,transparent_100%)] lg:top-0 lg:h-[78%] lg:min-h-[500px] lg:max-h-[575px]"
      >
        <svg
          className="h-full w-full"
          viewBox="0 0 1440 582"
          fill="none"
          preserveAspectRatio="xMidYMin slice"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="steppedPurpleGrad"
              x1="720"
              y1="0"
              x2="720"
              y2="542"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#F5EEFE" stopOpacity="0.18" />
              <stop offset="16%" stopColor="#F5EBFF" stopOpacity="0.54" />
              <stop offset="44%" stopColor="#D8B4FE" stopOpacity="0.72" />
              <stop offset="74%" stopColor="#A855F7" stopOpacity="0.68" />
              <stop offset="92%" stopColor="#C084FC" stopOpacity="0.44" />
              <stop offset="100%" stopColor="#EDE9FE" stopOpacity="0.18" />
            </linearGradient>
            <radialGradient id="centerGlow" cx="50%" cy="54%" r="34%">
              <stop offset="0%" stopColor="#9333EA" stopOpacity="0.46" />
              <stop offset="55%" stopColor="#A855F7" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle full-width architectural grid lines */}
          <g stroke="#F1EFF6" strokeWidth="1">
            <line x1="90" y1="0" x2="90" y2="582" />
            <line x1="180" y1="0" x2="180" y2="582" />
            <line x1="270" y1="0" x2="270" y2="582" />
            <line x1="360" y1="0" x2="360" y2="582" />
            <line x1="450" y1="0" x2="450" y2="582" />
            <line x1="540" y1="0" x2="540" y2="582" />
            <line x1="630" y1="0" x2="630" y2="582" />
            <line x1="720" y1="0" x2="720" y2="582" />
            <line x1="810" y1="0" x2="810" y2="582" />
            <line x1="900" y1="0" x2="900" y2="582" />
            <line x1="990" y1="0" x2="990" y2="582" />
            <line x1="1080" y1="0" x2="1080" y2="582" />
            <line x1="1170" y1="0" x2="1170" y2="582" />
            <line x1="1260" y1="0" x2="1260" y2="582" />
            <line x1="1350" y1="0" x2="1350" y2="582" />
            <line x1="0" y1="78" x2="1440" y2="78" />
            <line x1="0" y1="156" x2="1440" y2="156" />
            <line x1="0" y1="234" x2="1440" y2="234" />
            <line x1="0" y1="312" x2="1440" y2="312" />
            <line x1="0" y1="390" x2="1440" y2="390" />
            <line x1="0" y1="542" x2="1440" y2="542" />
          </g>

          {/* Inverted symmetric 6-tier stepped purple pixel-staircase stretched wider with reduced downward height */}
          <path
            d="M90 0H1350V78H1260V156H1170V234H990V312H900V390H810V542H630V390H540V312H450V234H270V156H180V78H90V0Z"
            fill="url(#steppedPurpleGrad)"
          />

          {/* Crisp translucent grid highlights inside the stepped purple blocks */}
          <g stroke="#FFFFFF" strokeOpacity="0.48" strokeWidth="1">
            <line x1="180" y1="0" x2="180" y2="78" />
            <line x1="270" y1="0" x2="270" y2="156" />
            <line x1="360" y1="0" x2="360" y2="234" />
            <line x1="450" y1="0" x2="450" y2="312" />
            <line x1="540" y1="0" x2="540" y2="390" />
            <line x1="630" y1="0" x2="630" y2="542" />
            <line x1="720" y1="0" x2="720" y2="542" />
            <line x1="810" y1="0" x2="810" y2="542" />
            <line x1="900" y1="0" x2="900" y2="390" />
            <line x1="990" y1="0" x2="990" y2="312" />
            <line x1="1080" y1="0" x2="1080" y2="234" />
            <line x1="1170" y1="0" x2="1170" y2="156" />
            <line x1="1260" y1="0" x2="1260" y2="78" />
            <line x1="90" y1="78" x2="1350" y2="78" />
            <line x1="180" y1="156" x2="1260" y2="156" />
            <line x1="270" y1="234" x2="1170" y2="234" />
            <line x1="450" y1="312" x2="990" y2="312" />
            <line x1="540" y1="390" x2="900" y2="390" />
          </g>

          <rect x="270" y="70" width="900" height="360" fill="url(#centerGlow)" />
        </svg>
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between px-5 pt-5 pb-7 md:px-8 md:pt-8 md:pb-8">
        <p className="text-center text-[13.5px] leading-[18px] font-bold tracking-[0.005em] text-[#110D1B] sm:text-[15px] lg:text-[16px] lg:leading-[22px]">
          {programmeName} • µLearn SBC
        </p>

        <div className="grid flex-1 grid-cols-1 items-center gap-y-4 pt-3 pb-1 lg:grid-cols-[1fr_auto_1fr] lg:grid-rows-[1fr_auto] lg:gap-x-10 lg:gap-y-4 xl:gap-x-14">
          {/* Headline & intro: centered top on mobile, bottom-left on desktop */}
          <div className="order-1 mx-auto flex w-full max-w-[340px] flex-col gap-2.5 text-center sm:max-w-md lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:w-[305px] lg:max-w-none lg:self-end lg:justify-self-start lg:gap-3 lg:pb-2 lg:text-left xl:pb-3">
            <h1 className="font-heading text-balance text-[34px] leading-[38px] font-extrabold tracking-[-0.035em] text-[#110D1B] sm:text-[38px] sm:leading-[42px] lg:text-[35px] lg:leading-[41px] lg:font-bold lg:tracking-[-0.03em]">
              30 Days of
              <br />
              Consistency,
              <br />
              <span className="text-[#6D28D9] lg:text-[#110D1B]">One Goal at a Time</span>
            </h1>
            <p className="text-[14.5px] leading-[21px] font-normal text-[#4A4358] sm:text-[15.5px] lg:text-[16px] lg:leading-[23px]">
              Set your personal goal, complete a daily µLearn task, and document your progress
              <span className="hidden lg:inline"> throughout the µMENT challenge</span>.
            </p>
          </div>

          {/* Center column: Interactive glossy 3D µ centerpiece */}
          <div className="order-2 flex items-center justify-center py-1 lg:order-none lg:col-start-2 lg:row-start-1 lg:mt-0 lg:-translate-y-10 lg:self-center lg:justify-self-center lg:py-0">
            <InteractiveHeroMu />
          </div>

          {/* CTA button: full-width dark pill on mobile, bottom-center pill on desktop */}
          <div className="order-3 flex flex-col items-center gap-2.5 lg:order-none lg:col-start-2 lg:row-start-2 lg:pt-12 xl:pt-16">
            <Link
              to={ctaPath}
              className="group inline-flex w-full max-w-[360px] items-center justify-center gap-2 rounded-[12px] bg-[#110D1B] px-8 py-3.5 text-[15px] leading-[20px] font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_12px_24px_-10px_rgba(109,40,217,0.5)] active:translate-y-0 active:scale-[0.97] lg:w-auto lg:max-w-none lg:py-4"
            >
              <span>{isAuthenticated ? "Dashboard" : "Start Your Journey"}</span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
            <p className="text-center text-[12.5px] leading-[18px] text-[#4A4358] lg:hidden">
              Track streaks, submissions and challenge completion.
            </p>
          </div>

          {/* Right column: desktop baseline feature summary */}
          <div className="hidden lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:flex lg:w-[290px] lg:flex-col lg:gap-3 lg:self-end lg:justify-self-end lg:pb-2 lg:text-left xl:pb-3">
            <h2 className="font-heading text-[35px] leading-[41px] font-bold tracking-[-0.03em] text-[#110D1B]">
              Daily Progress
            </h2>
            <p className="text-[16px] leading-[23px] font-normal text-[#4A4358]">
              Track streaks, submissions, and challenge completion in one focused platform.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
