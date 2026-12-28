import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { StaggeredMenu, type StaggeredMenuItem } from "@/components/shared/StaggeredMenu";

interface HomeNavbarProps {
  isAuthenticated: boolean;
  portalPath: string;
}

const SECTION_LINKS = [
  { id: "top", label: "Home", href: "#top" },
  { id: "challenge", label: "Challenge", href: "#challenge" },
  { id: "gateway", label: "µLearn", href: "#gateway" },
] as const;

const ROUTE_LINKS = [
  { to: "/audere", label: "AUDERE ’26", ariaLabel: "About AUDERE ’26" },
  { to: "/faq", label: "FAQ", ariaLabel: "Frequently asked questions" },
] as const;

export function HomeNavbar({ isAuthenticated, portalPath }: HomeNavbarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isHomePage = pathname === "/";
  const [activeSection, setActiveSection] = useState<string>(isHomePage ? "top" : "");
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isHomePage) {
      setActiveSection("");
      return;
    }
    setActiveSection("top");
    if (typeof window === "undefined") return;
    const sectionIds = ["gateway", "challenge", "top"] as const;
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
  }, [isHomePage]);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      if (!isHomePage) {
        navigate(sectionId === "top" ? "/" : `/#${sectionId}`);
        return;
      }
      setActiveSection(sectionId);
      if (sectionId === "top") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [isHomePage, navigate],
  );

  const ctaPath = isAuthenticated ? portalPath : "/login";
  const ctaLabel = isAuthenticated ? "Dashboard" : "Register / Log In";

  const mobileMenuItems = useMemo<StaggeredMenuItem[]>(
    () => [
      ...SECTION_LINKS.map((item) => ({
        label: item.label,
        ariaLabel: `Jump to ${item.label} section`,
        link: item.href,
        isActive: activeSection === item.id,
        onSelect: () => scrollToSection(item.id),
      })),
      ...ROUTE_LINKS.map((item) => ({
        label: item.label,
        ariaLabel: item.ariaLabel,
        link: item.to,
        isActive: pathname === item.to,
      })),
    ],
    [activeSection, pathname, scrollToSection]
  );

  const mobileQuickLinks = useMemo(
    () => [
      { label: "Rules", link: "/rules" },
      { label: "How It Works", link: "/how-it-works" },
      { label: "About µLearn SBC", link: "/about" },
      { label: "Status", link: "/status" },
    ],
    []
  );

  return (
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
              const isActive = isHomePage && activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.id === "top" ? "/" : `/#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className={`relative rounded-[7px] px-3.5 py-1.5 text-[12px] leading-[16px] font-semibold tracking-[0.01em] transition-colors duration-150 active:scale-[0.97] ${
                    isActive ? "text-[#181322]" : "text-[#625B70] hover:text-[#181322]"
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
            {ROUTE_LINKS.map((item) => {
              const isActive = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative rounded-[7px] px-3.5 py-1.5 text-[12px] leading-[16px] font-semibold tracking-[0.01em] transition-colors duration-150 active:scale-[0.97] ${
                    isActive ? "text-[#6D28D9]" : "text-[#625B70] hover:text-[#181322]"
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
                </Link>
              );
            })}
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

        <div className="justify-self-end md:hidden">
          <StaggeredMenu
            position="right"
            colors={["#F3EEFC", "#DDD6FE", "#6D28D9"]}
            accentColor="#6D28D9"
            menuButtonColor="#181322"
            openMenuButtonColor="#6D28D9"
            changeMenuColorOnOpen={true}
            displayItemNumbering={true}
            displaySocials={true}
            socialsHeading="Programme"
            items={mobileMenuItems}
            socialItems={mobileQuickLinks}
            footerAction={
              <Link
                to={ctaPath}
                className="group flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#181322] py-3 text-[14px] leading-[20px] font-semibold text-white transition-all duration-150 hover:bg-[#6D28D9] active:scale-[0.98]"
              >
                <span>{ctaLabel}</span>
                <span aria-hidden="true" className="inline-block transition-transform group-hover:translate-x-1">
                  →
                </span>
              </Link>
            }
          />
        </div>
      </div>
    </header>
  );
}
