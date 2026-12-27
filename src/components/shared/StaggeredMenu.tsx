import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { gsap as GsapType } from "gsap";
import "./StaggeredMenu.css";

type GsapInstance = typeof GsapType;
let gsapPromise: Promise<GsapInstance> | null = null;
function loadGsap(): Promise<GsapInstance> {
  if (!gsapPromise) {
    gsapPromise = import("gsap").then((m) => m.gsap);
  }
  return gsapPromise;
}

export interface StaggeredMenuItem {
  label: string;
  ariaLabel?: string;
  link: string;
  isActive?: boolean;
  onSelect?: () => void;
}

export interface StaggeredMenuSocialItem {
  label: string;
  link: string;
  external?: boolean;
}

export interface StaggeredMenuProps {
  position?: "left" | "right";
  colors?: string[];
  items?: StaggeredMenuItem[];
  socialItems?: StaggeredMenuSocialItem[];
  displaySocials?: boolean;
  displayItemNumbering?: boolean;
  className?: string;
  brandWordmark?: ReactNode;
  menuButtonColor?: string;
  openMenuButtonColor?: string;
  accentColor?: string;
  changeMenuColorOnOpen?: boolean;
  closeOnClickAway?: boolean;
  footerAction?: ReactNode;
  socialsHeading?: string;
  onMenuOpen?: () => void;
  onMenuClose?: () => void;
}

export function StaggeredMenu({
  position = "right",
  colors = ["#F3EEFC", "#DDD6FE", "#6D28D9"],
  items = [],
  socialItems = [],
  displaySocials = true,
  displayItemNumbering = true,
  className,
  brandWordmark,
  menuButtonColor = "#181322",
  openMenuButtonColor = "#6D28D9",
  accentColor = "#6D28D9",
  changeMenuColorOnOpen = true,
  closeOnClickAway = true,
  footerAction,
  socialsHeading = "Explore",
  onMenuOpen,
  onMenuClose,
}: StaggeredMenuProps) {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const preLayersRef = useRef<HTMLDivElement | null>(null);
  const preLayerElsRef = useRef<HTMLElement[]>([]);
  const plusHRef = useRef<HTMLSpanElement | null>(null);
  const plusVRef = useRef<HTMLSpanElement | null>(null);
  const iconRef = useRef<HTMLSpanElement | null>(null);
  const textInnerRef = useRef<HTMLSpanElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const [textLines, setTextLines] = useState<string[]>(["Menu", "Close"]);

  const openTlRef = useRef<gsap.core.Timeline | null>(null);
  const closeTweenRef = useRef<gsap.core.Tween | null>(null);
  const spinTweenRef = useRef<gsap.core.Tween | null>(null);
  const textCycleAnimRef = useRef<gsap.core.Tween | null>(null);
  const colorTweenRef = useRef<gsap.core.Tween | null>(null);
  const gsapRef = useRef<GsapInstance | null>(null);

  const ensureGsap = useCallback(async (): Promise<GsapInstance> => {
    if (gsapRef.current) return gsapRef.current;
    const g = await loadGsap();
    gsapRef.current = g;
    return g;
  }, []);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const preContainer = preLayersRef.current;
    const plusH = plusHRef.current;
    const plusV = plusVRef.current;
    const icon = iconRef.current;
    const textInner = textInnerRef.current;
    if (!panel || !plusH || !plusV || !icon || !textInner) return;

    const preLayers = preContainer
      ? Array.from(preContainer.querySelectorAll<HTMLElement>(".sm-prelayer"))
      : [];
    preLayerElsRef.current = preLayers;

    const offscreen = position === "left" ? -100 : 100;
    for (const el of [panel, ...preLayers]) {
      el.style.transform = `translate3d(${offscreen}%, 0, 0)`;
      el.style.opacity = "1";
    }
    if (preContainer) {
      preContainer.style.transform = "translate3d(0, 0, 0)";
      preContainer.style.opacity = "1";
    }
    plusH.style.transformOrigin = "50% 50%";
    plusH.style.transform = "rotate(0deg)";
    plusV.style.transformOrigin = "50% 50%";
    plusV.style.transform = "rotate(90deg)";
    icon.style.transformOrigin = "50% 50%";
    icon.style.transform = "rotate(0deg)";
    textInner.style.transform = "translate3d(0, 0, 0)";
    if (toggleBtnRef.current) {
      toggleBtnRef.current.style.color = menuButtonColor;
    }
  }, [menuButtonColor, position]);

  const buildOpenTimeline = useCallback(
    (gsap: GsapInstance) => {
      const panel = panelRef.current;
      const layers = preLayerElsRef.current;
      if (!panel) return null;

      openTlRef.current?.kill();
      if (closeTweenRef.current) {
        closeTweenRef.current.kill();
        closeTweenRef.current = null;
      }

      const itemEls = Array.from(panel.querySelectorAll<HTMLElement>(".sm-panel-itemLabel"));
      const numberEls = Array.from(
        panel.querySelectorAll<HTMLElement>(".sm-panel-list[data-numbering] .sm-panel-item")
      );
      const socialTitle = panel.querySelector<HTMLElement>(".sm-socials-title");
      const socialLinks = Array.from(panel.querySelectorAll<HTMLElement>(".sm-socials-link"));

      const offscreen = position === "left" ? -100 : 100;
      const durScale = prefersReducedMotion ? 0 : 1;

      if (itemEls.length) {
        gsap.set(itemEls, { yPercent: 140 * durScale, rotate: 10 * durScale });
      }
      if (numberEls.length) {
        gsap.set(numberEls, { "--sm-num-opacity": prefersReducedMotion ? 1 : 0 });
      }
      if (socialTitle) {
        gsap.set(socialTitle, { opacity: prefersReducedMotion ? 1 : 0 });
      }
      if (socialLinks.length) {
        gsap.set(socialLinks, { y: 20 * durScale, opacity: prefersReducedMotion ? 1 : 0 });
      }

      const tl = gsap.timeline({ paused: true });

      layers.forEach((el, i) => {
        tl.fromTo(
          el,
          { xPercent: offscreen },
          { xPercent: 0, duration: 0.45 * durScale, ease: "power4.out" },
          i * 0.06 * durScale
        );
      });

      const lastTime = layers.length ? (layers.length - 1) * 0.06 * durScale : 0;
      const panelInsertTime = lastTime + (layers.length ? 0.07 * durScale : 0);
      const panelDuration = 0.58 * durScale;

      tl.fromTo(
        panel,
        { xPercent: offscreen },
        { xPercent: 0, duration: panelDuration, ease: "power4.out" },
        panelInsertTime
      );

      if (itemEls.length && !prefersReducedMotion) {
        const itemsStart = panelInsertTime + panelDuration * 0.16;
        tl.to(
          itemEls,
          {
            yPercent: 0,
            rotate: 0,
            duration: 0.85,
            ease: "power4.out",
            stagger: { each: 0.08, from: "start" },
          },
          itemsStart
        );
        if (numberEls.length) {
          tl.to(
            numberEls,
            {
              duration: 0.5,
              ease: "power2.out",
              "--sm-num-opacity": 1,
              stagger: { each: 0.07, from: "start" },
            },
            itemsStart + 0.08
          );
        }
      }

      if ((socialTitle || socialLinks.length) && !prefersReducedMotion) {
        const socialsStart = panelInsertTime + panelDuration * 0.38;
        if (socialTitle) {
          tl.to(socialTitle, { opacity: 1, duration: 0.4, ease: "power2.out" }, socialsStart);
        }
        if (socialLinks.length) {
          tl.to(
            socialLinks,
            {
              y: 0,
              opacity: 1,
              duration: 0.45,
              ease: "power3.out",
              stagger: { each: 0.06, from: "start" },
              onComplete: () => {
                gsap.set(socialLinks, { clearProps: "opacity" });
              },
            },
            socialsStart + 0.04
          );
        }
      }

      openTlRef.current = tl;
      return tl;
    },
    [position, prefersReducedMotion]
  );

  const playOpen = useCallback(() => {
    void ensureGsap().then((gsap) => {
      if (!openRef.current) return;
      const tl = buildOpenTimeline(gsap);
      tl?.play(0);
    });
  }, [buildOpenTimeline, ensureGsap]);

  const playClose = useCallback(() => {
    openTlRef.current?.kill();
    openTlRef.current = null;

    const panel = panelRef.current;
    const layers = preLayerElsRef.current;
    if (!panel) return;

    const gsap = gsapRef.current;
    const offscreen = position === "left" ? -100 : 100;
    if (!gsap) {
      for (const el of [...layers, panel]) {
        el.style.transform = `translate3d(${offscreen}%, 0, 0)`;
      }
      return;
    }

    const all = [...layers, panel];
    closeTweenRef.current?.kill();
    closeTweenRef.current = gsap.to(all, {
      xPercent: offscreen,
      duration: prefersReducedMotion ? 0 : 0.28,
      ease: "power3.in",
      overwrite: "auto",
      onComplete: () => {
        const itemEls = Array.from(panel.querySelectorAll<HTMLElement>(".sm-panel-itemLabel"));
        if (itemEls.length) {
          gsap.set(itemEls, { yPercent: 140, rotate: 10 });
        }
        const numberEls = Array.from(
          panel.querySelectorAll<HTMLElement>(".sm-panel-list[data-numbering] .sm-panel-item")
        );
        if (numberEls.length) {
          gsap.set(numberEls, { "--sm-num-opacity": 0 });
        }
        const socialTitle = panel.querySelector<HTMLElement>(".sm-socials-title");
        const socialLinks = Array.from(panel.querySelectorAll<HTMLElement>(".sm-socials-link"));
        if (socialTitle) gsap.set(socialTitle, { opacity: 0 });
        if (socialLinks.length) gsap.set(socialLinks, { y: 20, opacity: 0 });
      },
    });
  }, [position, prefersReducedMotion]);

  const animateIcon = useCallback(
    (opening: boolean) => {
      const icon = iconRef.current;
      if (!icon) return;
      void ensureGsap().then((gsap) => {
        spinTweenRef.current?.kill();
        const dur = prefersReducedMotion ? 0 : opening ? 0.7 : 0.3;
        spinTweenRef.current = gsap.to(icon, {
          rotate: opening ? 225 : 0,
          duration: dur,
          ease: opening ? "power4.out" : "power3.inOut",
          overwrite: "auto",
        });
      });
    },
    [ensureGsap, prefersReducedMotion]
  );

  const animateColor = useCallback(
    (opening: boolean) => {
      const btn = toggleBtnRef.current;
      if (!btn) return;
      const targetColor = changeMenuColorOnOpen && opening ? openMenuButtonColor : menuButtonColor;
      const gsap = gsapRef.current;
      if (!gsap) {
        btn.style.color = targetColor;
        return;
      }
      colorTweenRef.current?.kill();
      if (changeMenuColorOnOpen) {
        colorTweenRef.current = gsap.to(btn, {
          color: targetColor,
          delay: prefersReducedMotion ? 0 : 0.14,
          duration: prefersReducedMotion ? 0 : 0.25,
          ease: "power2.out",
        });
      } else {
        gsap.set(btn, { color: menuButtonColor });
      }
    },
    [changeMenuColorOnOpen, menuButtonColor, openMenuButtonColor, prefersReducedMotion]
  );

  useEffect(() => {
    if (toggleBtnRef.current) {
      const targetColor =
        changeMenuColorOnOpen && openRef.current ? openMenuButtonColor : menuButtonColor;
      toggleBtnRef.current.style.color = targetColor;
    }
  }, [changeMenuColorOnOpen, menuButtonColor, openMenuButtonColor]);

  const animateText = useCallback(
    (opening: boolean) => {
      const inner = textInnerRef.current;
      if (!inner) return;
      textCycleAnimRef.current?.kill();

      if (prefersReducedMotion) {
        setTextLines([opening ? "Close" : "Menu"]);
        inner.style.transform = "translate3d(0, 0, 0)";
        return;
      }

      const currentLabel = opening ? "Menu" : "Close";
      const targetLabel = opening ? "Close" : "Menu";
      const seq = [currentLabel];
      let last = currentLabel;
      for (let i = 0; i < 3; i++) {
        last = last === "Menu" ? "Close" : "Menu";
        seq.push(last);
      }
      if (last !== targetLabel) seq.push(targetLabel);
      seq.push(targetLabel);
      setTextLines(seq);

      inner.style.transform = "translate3d(0, 0, 0)";
      const lineCount = seq.length;
      const finalShift = ((lineCount - 1) / lineCount) * 100;
      void ensureGsap().then((gsap) => {
        textCycleAnimRef.current = gsap.to(inner, {
          yPercent: -finalShift,
          duration: 0.42 + lineCount * 0.06,
          ease: "power4.out",
        });
      });
    },
    [ensureGsap, prefersReducedMotion]
  );

  const closeMenu = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
    onMenuClose?.();
    playClose();
    animateIcon(false);
    animateColor(false);
    animateText(false);
  }, [animateColor, animateIcon, animateText, onMenuClose, playClose]);

  const toggleMenu = useCallback(() => {
    const target = !openRef.current;
    openRef.current = target;
    setOpen(target);
    if (target) {
      onMenuOpen?.();
      playOpen();
    } else {
      onMenuClose?.();
      playClose();
    }
    animateIcon(target);
    animateColor(target);
    animateText(target);
  }, [animateColor, animateIcon, animateText, onMenuClose, onMenuOpen, playClose, playOpen]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (!closeOnClickAway) return;
      const target = event.target as Node | null;
      if (
        target &&
        panelRef.current &&
        !panelRef.current.contains(target) &&
        toggleBtnRef.current &&
        !toggleBtnRef.current.contains(target)
      ) {
        closeMenu();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [closeMenu, closeOnClickAway, open]);

  const rawColors = colors.length ? colors.slice(0, 4) : ["#F3EEFC", "#DDD6FE", "#6D28D9"];
  const preLayerColors = [...rawColors];
  if (preLayerColors.length >= 4) {
    preLayerColors.splice(Math.floor(preLayerColors.length / 2), 1);
  }

  return (
    <div
      className={`${className ? `${className} ` : ""}staggered-menu-wrapper`}
      style={accentColor ? ({ "--sm-accent": accentColor } as CSSProperties) : undefined}
      data-position={position}
      data-open={open || undefined}
    >
      <button
        ref={toggleBtnRef}
        className="sm-toggle"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        aria-controls="staggered-menu-panel"
        onClick={toggleMenu}
        type="button"
      >
        <span className="sm-toggle-textWrap" aria-hidden="true">
          <span ref={textInnerRef} className="sm-toggle-textInner">
            {textLines.map((line, i) => (
              <span className="sm-toggle-line" key={`${line}-${i}`}>
                {line}
              </span>
            ))}
          </span>
        </span>
        <span ref={iconRef} className="sm-icon" aria-hidden="true">
          <span ref={plusHRef} className="sm-icon-line" />
          <span ref={plusVRef} className="sm-icon-line sm-icon-line-v" />
        </span>
      </button>

      {open && <div className="sm-backdrop" aria-hidden="true" onClick={closeMenu} />}

      <div ref={preLayersRef} className="sm-prelayers" aria-hidden="true">
        {preLayerColors.map((c, i) => (
          <div key={`${c}-${i}`} className="sm-prelayer" style={{ background: c }} />
        ))}
      </div>

      <aside
        id="staggered-menu-panel"
        ref={panelRef}
        className="staggered-menu-panel"
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? "Mobile navigation" : undefined}
        aria-hidden={!open}
      >
        <div className="sm-panel-top">
          {brandWordmark ?? (
            <span className="font-heading text-[20px] leading-[28px] font-semibold tracking-[-0.015em] text-[#181322]">
              <span className="text-[#6D28D9]">µ</span>MENT
            </span>
          )}
        </div>

        <div className="sm-panel-inner">
          <ul className="sm-panel-list" role="list" data-numbering={displayItemNumbering || undefined}>
            {items.map((it, idx) => (
              <li className="sm-panel-itemWrap" key={`${it.label}-${idx}`}>
                {it.onSelect ? (
                  <a
                    href={it.link}
                    className="sm-panel-item"
                    aria-label={it.ariaLabel ?? it.label}
                    data-active={it.isActive || undefined}
                    tabIndex={open ? 0 : -1}
                    onClick={(e) => {
                      e.preventDefault();
                      it.onSelect?.();
                      closeMenu();
                    }}
                  >
                    <span className="sm-panel-itemLabel">{it.label}</span>
                  </a>
                ) : (
                  <Link
                    to={it.link}
                    className="sm-panel-item"
                    aria-label={it.ariaLabel ?? it.label}
                    data-active={it.isActive || undefined}
                    tabIndex={open ? 0 : -1}
                    onClick={() => closeMenu()}
                  >
                    <span className="sm-panel-itemLabel">{it.label}</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>

          {(footerAction || (displaySocials && socialItems.length > 0)) && (
            <div className="sm-panel-footer">
              {footerAction && (
                <div onClick={() => closeMenu()}>{footerAction}</div>
              )}

              {displaySocials && socialItems.length > 0 && (
                <div className="sm-socials" aria-label="Quick links">
                  <h3 className="sm-socials-title">{socialsHeading}</h3>
                  <ul className="sm-socials-list" role="list">
                    {socialItems.map((s, i) => (
                      <li key={`${s.label}-${i}`} className="sm-socials-item">
                        {s.external ? (
                          <a
                            href={s.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="sm-socials-link"
                            tabIndex={open ? 0 : -1}
                          >
                            {s.label}
                          </a>
                        ) : (
                          <Link
                            to={s.link}
                            className="sm-socials-link"
                            tabIndex={open ? 0 : -1}
                            onClick={() => closeMenu()}
                          >
                            {s.label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

export default StaggeredMenu;
