import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Menu, X, ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { useAppAuth } from "@/providers/AuthProvider";

const NAV_LINKS = [
  { to: "/about", label: "About" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/rules", label: "Rules" },
  { to: "/faq", label: "FAQ" },
];

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, isAdmin, onboardingCompleted } = useAppAuth();

  const portalPath = isAdmin
    ? "/admin/dashboard"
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

          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E7E0F0] text-[#181322] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#E7E0F0] bg-[#F9F7FD] px-4 py-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? "bg-[#F3EEFC] text-[#6D28D9]" : "text-[#181322] hover:bg-white"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-[#E7E0F0] pt-3">
                {isAuthenticated ? (
                  <Button asChild>
                    <Link to={portalPath} onClick={() => setMobileOpen(false)}>
                      Dashboard
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild variant="outline">
                      <Link to="/login" onClick={() => setMobileOpen(false)}>
                        Sign In
                      </Link>
                    </Button>
                    <Button asChild>
                      <Link to="/register" onClick={() => setMobileOpen(false)}>
                        Register
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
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
