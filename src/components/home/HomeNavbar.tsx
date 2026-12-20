import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";

interface HomeNavbarProps {
  isAuthenticated: boolean;
  portalPath: string;
}

const SECTION_LINKS = [
  { id: "top", label: "Home", href: "#top" },
  { id: "challenge", label: "Challenge", href: "#challenge" },
  { id: "gateway", label: "µLearn", href: "#gateway" },
  { id: "leaderboard", label: "Leaderboard", href: "#leaderboard" },
] as const;

export function HomeNavbar({ isAuthenticated, portalPath }: HomeNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("top");
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sectionIds = ["leaderboard", "gateway", "challenge", "top"] as const;
    const handleScroll = () => {
      if (window.scrollY < 48) {
        setActiveSection("top");
        return;
      }
      const viewportProbe = window.scrollY + window.innerHeight * 0.32;
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rectTop = el.getBoundingClientRect().top + window.scrollY;
        if (viewportProbe >= rectTop) {
          setActiveSection(id);
          return;
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    setMobileOpen(false);
    if (sectionId === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const ctaPath = isAuthenticated ? portalPath : "/login";
  const ctaLabel = isAuthenticated ? "Dashboard" : "Register / Log In";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E7E0F0] bg-white">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto] items-center gap-4 px-4 md:grid-cols-[1fr_auto_1fr] md:px-6 lg:px-8">
          <Link
            to="/"
            onClick={() => scrollToSection("top")}
            className="font-heading inline-flex items-center justify-self-start rounded text-[20px] leading-[28px] font-semibold tracking-[-0.015em] text-[#181322] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
          >
            <span className="text-[#6D28D9]">µ</span>
            <span>MENT</span>
          </Link>

          <LayoutGroup id="home-public-nav">
            <nav
              aria-label="Public navigation"
              className="hidden items-center justify-self-center gap-1 rounded-[10px] border border-[#E7E0F0] bg-[#F9F7FD] px-1.5 py-1 md:flex"
            >
              {SECTION_LINKS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(item.id);
                    }}
                    className={`relative rounded-[7px] px-3.5 py-1.5 text-[12px] leading-[16px] font-semibold tracking-[0.01em] transition-colors duration-150 active:scale-[0.97] ${
                      isActive
                        ? "text-[#181322]"
                        : "text-[#625B70] hover:text-[#181322]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="home-nav-active-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 420, damping: 34 }
                        }
                        className="absolute inset-0 rounded-[7px] bg-white shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </a>
                );
              })}
              <Link
                to="/faq"
                className="relative rounded-[7px] px-3.5 py-1.5 text-[12px] leading-[16px] font-semibold tracking-[0.01em] text-[#625B70] transition-colors duration-150 hover:text-[#181322] active:scale-[0.97]"
              >
                FAQ
              </Link>
            </nav>
          </LayoutGroup>

          <div className="hidden items-center justify-self-end md:flex">
            <Link
              to={ctaPath}
              className="group inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#181322] px-4 py-2 text-[12px] leading-[16px] font-semibold tracking-[0.01em] text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)] active:translate-y-0 active:scale-[0.97]"
            >
              <span>{ctaLabel}</span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
          </div>

          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center justify-self-end rounded-[16px] border border-[#E7E0F0] bg-white text-[#181322] md:hidden"
          >
            <Menu className="h-[22px] w-[22px]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
          <div
            className="fixed inset-0 bg-[#181322]/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex min-h-screen w-72 max-w-full flex-col justify-between border-r border-[#E7E0F0] bg-white p-6">
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <span className="font-heading text-[20px] leading-[28px] font-semibold tracking-[-0.015em] text-[#181322]">
                  <span className="text-[#6D28D9]">µ</span>MENT
                </span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-[16px] border border-[#E7E0F0] text-[#625B70]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile navigation links" className="flex flex-col gap-2">
                {SECTION_LINKS.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection(item.id);
                      }}
                      className={`rounded-[16px] px-3 py-2 text-[14px] leading-[20px] font-semibold text-[#181322] transition-colors ${
                        isActive ? "bg-[#F3EEFC]" : "hover:bg-[#F3EEFC]"
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })}
                <Link
                  to="/faq"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-[16px] px-3 py-2 text-[14px] leading-[20px] font-semibold text-[#181322] transition-colors hover:bg-[#F3EEFC]"
                >
                  FAQ
                </Link>
              </nav>
            </div>

            <div className="border-t border-[#E7E0F0] pt-4">
              <Link
                to={ctaPath}
                onClick={() => setMobileOpen(false)}
                className="group flex w-full items-center justify-center gap-2 rounded-[16px] bg-[#181322] py-2.5 text-[14px] leading-[20px] font-semibold text-white transition-all duration-150 hover:bg-[#6D28D9] active:scale-[0.97]"
              >
                <span>{ctaLabel}</span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-200 group-hover:translate-x-1"
                >
                  →
                </span>
              </Link>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
