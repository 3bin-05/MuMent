import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { HomeBeyondThirtyDays } from "@/components/home/HomeBeyondThirtyDays";
import { HomeFeaturesBento } from "@/components/home/HomeFeaturesBento";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeNavbar } from "@/components/home/HomeNavbar";
import { HomeRegistrationFooter } from "@/components/home/HomeRegistrationFooter";
import { usePublicChallenge } from "@/hooks/usePublicChallenge";
import { useOptionalAppAuth } from "@/providers/AuthProvider";

export function HomePage() {
  const { hash } = useLocation();
  const { data } = usePublicChallenge();
  const auth = useOptionalAppAuth();

  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [hash]);

  const isAuthenticated = auth?.isAuthenticated ?? false;
  const isAdmin = auth?.isAdmin ?? false;
  const isMentor = auth?.isMentor ?? false;
  const onboardingCompleted = auth?.onboardingCompleted ?? false;

  const portalPath = isAdmin
    ? "/admin/dashboard"
    : isMentor
      ? "/mentor"
      : onboardingCompleted
        ? "/student/dashboard"
        : "/onboarding";

  const loginOrPortalPath = isAuthenticated ? portalPath : "/login";
  const registerOrPortalPath = isAuthenticated ? portalPath : "/register";
  const programmeName = data?.challenge.name ?? "AUDERE ’26";

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-white text-[#181322] antialiased">
      <HomeNavbar isAuthenticated={isAuthenticated} portalPath={portalPath} />

      <main id="top" className="flex-1 bg-white">
        <HomeHero
          programmeName={programmeName}
          ctaPath={loginOrPortalPath}
          isAuthenticated={isAuthenticated}
        />

        <section id="gateway" className="mx-auto max-w-[1140px] px-0 pb-8 md:px-8 md:pb-12">
          <div className="border-y border-[#ECE8F2] bg-white md:border-x">
            <HomeFeaturesBento />
            <HomeBeyondThirtyDays />
            <HomeRegistrationFooter
              ctaPath={registerOrPortalPath}
              isAuthenticated={isAuthenticated}
            />
          </div>
        </section>
      </main>
      </div>
    </MotionConfig>
  );
}
