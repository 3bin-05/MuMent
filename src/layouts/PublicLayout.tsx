import { Suspense } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/shared/BrandMark";
import { StaggeredMenu } from "@/components/shared/StaggeredMenu";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useAppAuth } from "@/providers/AuthProvider";

const NAV_LINKS = [
  { to: "/about", label: "About" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/rules", label: "Rules" },
  { to: "/audere", label: "AUDERE ’26" },
  { to: "/faq", label: "FAQ" },
];

export function PublicLayout() {
  const { pathname } = useLocation();
  const { isAuthenticated, isAdmin, isMentor, onboardingCompleted } = useAppAuth();

  const portalPath = isAdmin
    ? "/admin/dashboard"
    : isMentor
      ? "/mentor"
      : onboardingCompleted
        ? "/student/dashboard"
        : "/onboarding";

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#181322]">
      <header className="sticky top-0 z-40 border-b border-[#E7E0F0] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandMark subtitle="µLearn SBC · AUDERE ’26" />

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-sm font-medium transition-colors ${
                    isActive ? "text-[#6D28D9]" : "text-[#625B70] hover:text-[#181322]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            {isAuthenticated ? (
              <Button asChild size="sm">
                <Link to={portalPath}>
                  Dashboard
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Sign In</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">Register</Link>
                </Button>
              </>
            )}
          </div>

          <div className="md:hidden">
            <StaggeredMenu
              position="right"
              colors={["#F3EEFC", "#DDD6FE", "#6D28D9"]}
              accentColor="#6D28D9"
              menuButtonColor="#181322"
              openMenuButtonColor="#6D28D9"
              changeMenuColorOnOpen={true}
              displayItemNumbering={true}
              displaySocials={true}
              socialsHeading="Governance & Support"
              brandWordmark={<BrandMark subtitle="µLearn SBC · AUDERE ’26" />}
              items={[
                { label: "Home", link: "/", isActive: pathname === "/" },
                ...NAV_LINKS.map((item) => ({
                  label: item.label,
                  link: item.to,
                  isActive: pathname === item.to,
                })),
              ]}
              socialItems={[
                { label: "Status", link: "/status" },
                { label: "Contact", link: "/contact" },
                { label: "Privacy", link: "/privacy" },
                { label: "Terms", link: "/terms" },
              ]}
              footerAction={
                isAuthenticated ? (
                  <Button asChild className="w-full">
                    <Link to={portalPath}>
                      Dashboard
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Button asChild variant="outline" className="w-full">
                      <Link to="/login">Sign In</Link>
                    </Button>
                    <Button asChild className="w-full">
                      <Link to="/register">Register</Link>
                    </Button>
                  </div>
                )
              }
            />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl space-y-4 px-4 py-12 sm:px-6">
              <Skeleton className="h-10 w-64 rounded-lg" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <footer className="border-t border-[#E7E0F0] bg-[#F9F7FD]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <BrandMark subtitle="AUDERE ’26 Initiative" />
              <p className="mt-3 text-sm leading-relaxed text-[#625B70]">
                µMENT is a 30-day consistency and upskilling platform by{" "}
                <strong className="font-medium text-[#181322]">µLearn SBC</strong>, the campus
                chapter of µLearn Foundation at Sree Buddha College of Engineering.
              </p>
            </div>

            <div>
              <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#625B70]">
                Programme
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-[#625B70]">
                <li>
                  <Link to="/about" className="hover:text-[#6D28D9]">
                    About µMENT
                  </Link>
                </li>
                <li>
                  <Link to="/how-it-works" className="hover:text-[#6D28D9]">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link to="/rules" className="hover:text-[#6D28D9]">
                    Challenge Rules
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-[#6D28D9]">
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#625B70]">
                Participation
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-[#625B70]">
                {isAuthenticated ? (
                  <li>
                    <Link to={portalPath} className="hover:text-[#6D28D9]">
                      Dashboard
                    </Link>
                  </li>
                ) : (
                  <>
                    <li>
                      <Link to="/login" className="hover:text-[#6D28D9]">
                        Sign In
                      </Link>
                    </li>
                    <li>
                      <Link to="/register" className="hover:text-[#6D28D9]">
                        Student Registration
                      </Link>
                    </li>
                  </>
                )}
                <li>
                  <Link to="/status" className="hover:text-[#6D28D9]">
                    Platform Status
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#6D28D9]">
                    Contact µLearn SBC
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#625B70]">
                Governance
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-[#625B70]">
                <li>
                  <Link to="/privacy" className="hover:text-[#6D28D9]">
                    Privacy &amp; Data Handling
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-[#6D28D9]">
                    Participation Terms
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#E7E0F0] pt-6 text-xs text-[#898394] sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} µLearn SBC · Sree Buddha College of Engineering</p>
            <p>All challenge submission windows follow Asia/Kolkata (IST) server time.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
