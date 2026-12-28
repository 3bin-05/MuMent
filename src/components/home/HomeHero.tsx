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
      {/* Subtle mobile/tablet architectural grid spanning softly behind headline & µ */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 bottom-[76px] opacity-80 lg:hidden"
        style={{
          backgroundImage:
            "linear-gradient(to right, #F1EFF6 1px, transparent 1px), linear-gradient(to bottom, #F1EFF6 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 16%, black 88%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 16%, black 88%, transparent 100%)",
        }}
      />

      {/* Desktop wide, lower-profile 6-tier inverted stepped pixel-pyramid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 hidden h-[78%] min-h-[500px] max-h-[575px] justify-center overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_5%,black_95%,transparent_100%)] lg:flex"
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

          {/* Center column: Interactive glossy 3D µ centerpiece with mobile bottom-to-up staircase */}
          <div className="relative order-2 flex items-center justify-center pt-5 pb-2 lg:order-none lg:col-start-2 lg:row-start-1 lg:mt-0 lg:-translate-y-10 lg:self-center lg:justify-self-center lg:py-0">
            {/* Mobile & tablet bottom-to-up stepped purple staircase */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-1/2 flex h-[250px] w-screen max-w-[768px] -translate-x-1/2 items-end justify-center overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_8%,black_92%,transparent_100%)] sm:h-[290px] lg:hidden"
            >
              <svg
                className="h-full w-full"
                viewBox="0 0 560 280"
                fill="none"
                preserveAspectRatio="xMidYMax slice"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <linearGradient
                    id="mobileStaircaseUpGrad"
                    x1="280"
                    y1="280"
                    x2="280"
                    y2="36"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#EDE9FE" stopOpacity="0.22" />
                    <stop offset="18%" stopColor="#C084FC" stopOpacity="0.58" />
                    <stop offset="52%" stopColor="#A855F7" stopOpacity="0.62" />
                    <stop offset="82%" stopColor="#D8B4FE" stopOpacity="0.58" />
                    <stop offset="100%" stopColor="#F5EEFE" stopOpacity="0.24" />
                  </linearGradient>
                  <radialGradient id="mobileMuGlow" cx="50%" cy="62%" r="38%">
                    <stop offset="0%" stopColor="#9333EA" stopOpacity="0.38" />
                    <stop offset="58%" stopColor="#A855F7" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Symmetric bottom-to-up stepped purple staircase rising behind the µ icon */}
                <path
                  d="M0 280V240H40V200H80V160H120V120H160V80H200V40H360V80H400V120H440V160H480V200H520V240H560V280H0Z"
                  fill="url(#mobileStaircaseUpGrad)"
                />

                {/* Crisp translucent white pixel-block grid lines inside the stairs */}
                <g stroke="#FFFFFF" strokeOpacity="0.52" strokeWidth="1">
                  <line x1="40" y1="240" x2="40" y2="280" />
                  <line x1="80" y1="200" x2="80" y2="280" />
                  <line x1="120" y1="160" x2="120" y2="280" />
                  <line x1="160" y1="120" x2="160" y2="280" />
                  <line x1="200" y1="80" x2="200" y2="280" />
                  <line x1="240" y1="40" x2="240" y2="280" />
                  <line x1="280" y1="40" x2="280" y2="280" />
                  <line x1="320" y1="40" x2="320" y2="280" />
                  <line x1="360" y1="40" x2="360" y2="280" />
                  <line x1="400" y1="80" x2="400" y2="280" />
                  <line x1="440" y1="120" x2="440" y2="280" />
                  <line x1="480" y1="160" x2="480" y2="280" />
                  <line x1="520" y1="200" x2="520" y2="280" />
                  <line x1="40" y1="240" x2="520" y2="240" />
                  <line x1="80" y1="200" x2="480" y2="200" />
                  <line x1="120" y1="160" x2="440" y2="160" />
                  <line x1="160" y1="120" x2="400" y2="120" />
                  <line x1="200" y1="80" x2="360" y2="80" />
                </g>

                <rect x="80" y="60" width="400" height="220" fill="url(#mobileMuGlow)" />
              </svg>
            </div>

            <div className="relative z-10">
              <InteractiveHeroMu />
            </div>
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
