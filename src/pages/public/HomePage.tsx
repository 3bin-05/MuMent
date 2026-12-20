import { MotionConfig } from "motion/react";
import { HomeFeaturesBento } from "@/components/home/HomeFeaturesBento";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeNavbar } from "@/components/home/HomeNavbar";
import { HomeRegistrationFooter } from "@/components/home/HomeRegistrationFooter";
import { usePublicChallenge } from "@/hooks/usePublicChallenge";
import { useOptionalAppAuth } from "@/providers/AuthProvider";

export function HomePage() {
  const { data } = usePublicChallenge();
  const auth = useOptionalAppAuth();

  const isAuthenticated = auth?.isAuthenticated ?? false;
  const isAdmin = auth?.isAdmin ?? false;
  const onboardingCompleted = auth?.onboardingCompleted ?? false;

  const portalPath = isAdmin
    ? "/admin/dashboard"
    : onboardingCompleted
      ? "/student/dashboard"
      : "/onboarding";

  const registerOrPortalPath = isAuthenticated ? portalPath : "/register";
  const programmeName = data?.challenge.name ?? "AUDERE ’26";

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-white text-[#181322] antialiased">
      <HomeNavbar isAuthenticated={isAuthenticated} portalPath={portalPath} />

      <main id="top" className="flex-1 bg-white">
        <HomeHero
          programmeName={programmeName}
          ctaPath={registerOrPortalPath}
          isAuthenticated={isAuthenticated}
        />

        <section id="gateway" className="mx-auto max-w-5xl px-4 pb-10 md:px-6">
          <div className="overflow-hidden rounded-[22px] border border-[#E7E0F0] bg-white">
            <HomeFeaturesBento />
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
