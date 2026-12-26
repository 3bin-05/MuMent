import { Link } from "react-router-dom";
import { Check, Laptop, Target } from "lucide-react";
import { MotionConfig } from "motion/react";
import { HomeNavbar } from "@/components/home/HomeNavbar";
import { ScrollReveal } from "@/components/home/HomeMotionPrimitives";
import { OptimizedPicture } from "@/components/shared/OptimizedPicture";
import { useOptionalAppAuth } from "@/providers/AuthProvider";
import audereHeroAvif640 from "@/assets/optimized/audere-hero-ramp-640.avif";
import audereHeroAvif1140 from "@/assets/optimized/audere-hero-ramp-1140.avif";
import audereHeroWebp640 from "@/assets/optimized/audere-hero-ramp-640.webp";
import audereHeroWebp1140 from "@/assets/optimized/audere-hero-ramp-1140.webp";
import iconConsistencyAvif from "@/assets/optimized/audere-icon-consistency-220.avif";
import iconConsistencyWebp from "@/assets/optimized/audere-icon-consistency-220.webp";
import iconLearnAvif from "@/assets/optimized/audere-icon-learn-220.avif";
import iconLearnWebp from "@/assets/optimized/audere-icon-learn-220.webp";
import iconAccountableAvif from "@/assets/optimized/audere-icon-accountable-220.avif";
import iconAccountableWebp from "@/assets/optimized/audere-icon-accountable-220.webp";
import signinPanelAvif520 from "@/assets/optimized/signin-panel-mu-520.avif";
import signinPanelAvif960 from "@/assets/optimized/signin-panel-mu-960.avif";
import signinPanelWebp520 from "@/assets/optimized/signin-panel-mu-520.webp";
import signinPanelWebp960 from "@/assets/optimized/signin-panel-mu-960.webp";
import audereBuildingAvif540 from "@/assets/optimized/audere-beyond-building-540.avif";
import audereBuildingAvif1060 from "@/assets/optimized/audere-beyond-building-1060.avif";
import audereBuildingWebp540 from "@/assets/optimized/audere-beyond-building-540.webp";
import audereBuildingWebp1060 from "@/assets/optimized/audere-beyond-building-1060.webp";

const WHY_PILLARS = [
  {
    title: "Build consistency",
    description: "Show up every day and make steady progress.",
    avif: iconConsistencyAvif,
    webp: iconConsistencyWebp,
    alt: "3D purple calendar icon with a checkmark",
  },
  {
    title: "Learn by doing",
    description: "Develop practical skills through personal goals and µLearn tasks.",
    avif: iconLearnAvif,
    webp: iconLearnWebp,
    alt: "3D purple open book icon",
  },
  {
    title: "Stay accountable",
    description: "Document your work and reflect on your progress.",
    avif: iconAccountableAvif,
    webp: iconAccountableWebp,
    alt: "3D purple curved upward arrow icon",
  },
] as const;

const MUMENT_HIGHLIGHTS = [
  { icon: Target, text: "Commit to one personal goal" },
  { icon: Laptop, text: "Complete at least one µLearn task daily" },
  { icon: Check, text: "Share and submit your progress for verification" },
] as const;

export function AuderePage() {
  const auth = useOptionalAppAuth();
  const isAuthenticated = auth?.isAuthenticated ?? false;
  const isAdmin = auth?.isAdmin ?? false;
  const onboardingCompleted = auth?.onboardingCompleted ?? false;

  const portalPath = isAdmin
    ? "/admin/dashboard"
    : onboardingCompleted
      ? "/student/dashboard"
      : "/onboarding";

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-white text-[#181322] antialiased">
        <HomeNavbar isAuthenticated={isAuthenticated} portalPath={portalPath} />

        <main className="mx-auto w-full max-w-[1140px] flex-1 px-4 pb-10 md:px-8">
          <div className="border-x border-b border-[#ECE8F2] bg-white">
            {/* Hero Section */}
            <section className="relative overflow-hidden border-b border-[#ECE8F2] bg-white px-6 pt-6 pb-12 sm:min-h-[360px] md:px-10 md:pt-8 md:pb-14 lg:min-h-[405px]">
              <OptimizedPicture
                src={audereHeroWebp1140}
                avifSrcSet={`${audereHeroAvif640} 640w, ${audereHeroAvif1140} 1140w`}
                webpSrcSet={`${audereHeroWebp640} 640w, ${audereHeroWebp1140} 1140w`}
                sizes="(max-width: 1140px) 100vw, 1140px"
                width={1140}
                height={641}
                decoding="async"
                alt="3D ascending violet stepped curve representing consistent student growth"
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right select-none"
              />
              {/* Soft readability gradient behind hero typography on narrow screens */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-r from-white via-white/88 to-transparent md:w-[58%]"
              />

              <div className="relative z-10">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A4358] transition-colors hover:text-[#6D28D9]"
                >
                  <span aria-hidden="true">←</span>
                  <span>Back to home</span>
                </Link>

                <div className="mt-8 max-w-[490px] md:mt-10">
                  <p className="text-[13.5px] leading-[18px] font-medium text-[#433C52]">
                    µLearn SBC · Sree Buddha College of Engineering
                  </p>
                  <h1 className="font-heading mt-2 text-[44px] leading-[48px] font-extrabold tracking-[-0.04em] text-[#110D1B] sm:text-[54px] sm:leading-[58px] lg:text-[62px] lg:leading-[66px]">
                    AUDERE <span className="text-[#8B5CF6]">’26</span>
                  </h1>
                  <p className="font-heading mt-2 text-[21px] leading-[27px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[24px] sm:leading-[30px]">
                    Dare to begin. Grow every day.
                  </p>
                  <p className="mt-3 max-w-[420px] text-[14.5px] leading-[22px] font-normal text-[#433C52]">
                    A student-focused initiative that encourages consistent learning, personal
                    growth and practical skill development.
                  </p>
                </div>
              </div>
            </section>

            {/* Why AUDERE '26? */}
            <section className="border-b border-[#ECE8F2] bg-white px-6 py-10 md:px-10 md:py-12">
              <ScrollReveal className="text-center">
                <h2 className="font-heading text-[32px] leading-[38px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[38px] sm:leading-[44px]">
                  Why AUDERE ’26?
                </h2>
                <p className="mx-auto mt-2.5 max-w-[540px] text-[14.5px] leading-[22px] font-normal text-[#433C52]">
                  The goal is to turn learning into a daily habit, starting with the first-year CSE
                  and AI students of Sree Buddha College of Engineering.
                </p>
              </ScrollReveal>

              <div className="mt-9 grid grid-cols-1 divide-y divide-[#ECE8F2] md:grid-cols-3 md:divide-x md:divide-y-0">
                {WHY_PILLARS.map((item, idx) => (
                  <ScrollReveal
                    key={item.title}
                    delay={idx * 0.06}
                    className="flex flex-col items-center px-5 py-6 text-center md:px-7 md:py-2"
                  >
                    <OptimizedPicture
                      src={item.webp}
                      avifSrcSet={item.avif}
                      width={220}
                      height={220}
                      loading="lazy"
                      decoding="async"
                      alt={item.alt}
                      draggable={false}
                      className="h-24 w-24 object-contain select-none"
                    />
                    <h3 className="font-heading mt-3 text-[18px] leading-[24px] font-bold tracking-[-0.02em] text-[#110D1B]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 max-w-[235px] text-[13.5px] leading-[20px] font-normal text-[#433C52]">
                      {item.description}
                    </p>
                  </ScrollReveal>
                ))}
              </div>
            </section>

            {/* Meet µMENT */}
            <section className="relative overflow-hidden border-b border-[#ECE8F2] bg-[#FCFAFF] px-6 py-10 md:px-10 md:py-12">
              <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
                <ScrollReveal className="relative z-10 md:col-span-6 lg:col-span-7">
                  <h2 className="font-heading text-[34px] leading-[40px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[40px] sm:leading-[46px]">
                    Meet <span className="text-[#6D28D9]">µ</span>MENT
                  </h2>
                  <p className="mt-2.5 max-w-[390px] text-[14.5px] leading-[22px] font-normal text-[#433C52]">
                    The 30-day consistency and upskilling challenge introduced as part of AUDERE
                    ’26.
                  </p>

                  <ul className="mt-5 space-y-3">
                    {MUMENT_HIGHLIGHTS.map((highlight) => {
                      const Icon = highlight.icon;
                      return (
                        <li
                          key={highlight.text}
                          className="flex items-center gap-3 text-[14px] leading-[20px] font-medium text-[#181322]"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#EAE3F5] bg-[#F3EEFC] text-[#6D28D9]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span>{highlight.text}</span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-7 flex flex-wrap items-center gap-5">
                    <Link
                      to="/#challenge"
                      className="group inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#110D1B] px-5 py-2.5 text-[13.5px] leading-[18px] font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)] active:translate-y-0 active:scale-[0.97]"
                    >
                      <span>Explore the challenge</span>
                      <span
                        aria-hidden="true"
                        className="inline-block transition-transform duration-200 group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </Link>

                    <Link
                      to="/rules"
                      className="inline-flex items-center gap-1 text-[13.5px] leading-[18px] font-medium text-[#110D1B] underline decoration-[#110D1B]/45 underline-offset-4 transition-colors hover:text-[#6D28D9] hover:decoration-[#6D28D9]"
                    >
                      <span>View challenge rules</span>
                      <span aria-hidden="true">↗</span>
                    </Link>
                  </div>
                </ScrollReveal>

                <ScrollReveal
                  delay={0.08}
                  className="relative aspect-[4/3] overflow-hidden rounded-[14px] border border-[#EAE3F5] bg-[#EFE8FD] md:col-span-6 md:aspect-auto md:h-[310px] lg:col-span-5"
                >
                  <OptimizedPicture
                    src={signinPanelWebp960}
                    avifSrcSet={`${signinPanelAvif520} 520w, ${signinPanelAvif960} 960w`}
                    webpSrcSet={`${signinPanelWebp520} 520w, ${signinPanelWebp960} 960w`}
                    sizes="(max-width: 767px) calc(100vw - 48px), 440px"
                    width={960}
                    height={960}
                    loading="lazy"
                    decoding="async"
                    alt="Glossy purple 3D µMENT emblem standing on ascending lavender steps"
                    draggable={false}
                    className="h-full w-full object-cover object-center select-none"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#FCFAFF]/35 via-transparent to-white/25"
                  />
                </ScrollReveal>
              </div>
            </section>

            {/* Beyond the 30 days teaser card */}
            <section className="border-b border-[#ECE8F2] bg-white p-5 md:p-8">
              <ScrollReveal delay={0.06}>
                <div className="grid grid-cols-1 items-center overflow-hidden rounded-[14px] border border-[#EAE3F5] bg-white md:grid-cols-12">
                  <div className="relative h-[200px] overflow-hidden bg-[#FAF8FE] sm:h-[230px] md:col-span-7 md:h-[240px]">
                    <OptimizedPicture
                      src={audereBuildingWebp1060}
                      avifSrcSet={`${audereBuildingAvif540} 540w, ${audereBuildingAvif1060} 1060w`}
                      webpSrcSet={`${audereBuildingWebp540} 540w, ${audereBuildingWebp1060} 1060w`}
                      sizes="(max-width: 767px) calc(100vw - 40px), 620px"
                      width={1060}
                      height={596}
                      loading="lazy"
                      decoding="async"
                      alt="Minimalist 3D lavender-tinted modern office building"
                      draggable={false}
                      className="h-full w-full object-cover object-left select-none"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 hidden w-16 bg-gradient-to-r from-transparent to-white md:block"
                    />
                  </div>

                  <div className="bg-white p-6 md:col-span-5 md:px-7 md:py-8">
                    <h2 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[30px] sm:leading-[36px]">
                      Beyond the 30 days
                    </h2>
                    <p className="mt-2 text-[14px] leading-[21px] font-normal text-[#433C52]">
                      Eligible completers may earn the opportunity to visit IBS Software.
                    </p>
                    <p className="mt-1.5 text-[12.5px] leading-[18px] italic text-[#625B70]">
                      Subject to official completion criteria.
                    </p>
                    <Link
                      to="/#beyond-30-days"
                      className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] leading-[18px] font-semibold text-[#110D1B] underline decoration-[#110D1B]/45 underline-offset-4 transition-colors hover:text-[#6D28D9] hover:decoration-[#6D28D9]"
                    >
                      <span>Learn about the reward</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </div>
              </ScrollReveal>
            </section>

            {/* Bottom footer line */}
            <footer className="bg-white px-6 py-4 text-[12.5px] leading-[18px] font-medium text-[#433C52] md:px-10">
              µLearn SBC · AUDERE ’26 · µLearn Foundation
            </footer>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
