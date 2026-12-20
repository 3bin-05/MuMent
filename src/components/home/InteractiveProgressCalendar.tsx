import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import progressCalendarImg from "@/assets/progress-calendar-3d.png";
import progressCheckTileImg from "@/assets/progress-check-tile.png";

const SUPPORTS_INTERSECTION_OBSERVER = typeof IntersectionObserver === "function";

interface ProgressTileSpec {
  id: string;
  label: string;
  cxPct: number;
  cyPct: number;
  order: number;
}

const PROGRESS_TILES: readonly ProgressTileSpec[] = [
  { id: "t-0-2", label: "Calendar day 1", cxPct: 42.1, cyPct: 24.54, order: 0 },
  { id: "t-0-3", label: "Calendar day 2", cxPct: 53.88, cyPct: 26.42, order: 1 },
  { id: "t-0-4", label: "Calendar day 3", cxPct: 65.66, cyPct: 28.31, order: 2 },
  { id: "t-0-5", label: "Calendar day 4", cxPct: 77.44, cyPct: 30.2, order: 3 },
  { id: "t-1-1", label: "Calendar day 5", cxPct: 27.63, cyPct: 38.22, order: 4 },
  { id: "t-1-2", label: "Calendar day 6", cxPct: 39.41, cyPct: 40.1, order: 5 },
  { id: "t-1-4", label: "Calendar day 7", cxPct: 62.97, cyPct: 43.88, order: 6 },
  { id: "t-1-5", label: "Calendar day 8", cxPct: 74.75, cyPct: 45.76, order: 7 },
  { id: "t-2-1", label: "Calendar day 9", cxPct: 24.94, cyPct: 53.78, order: 8 },
  { id: "t-2-2", label: "Calendar day 10", cxPct: 36.72, cyPct: 55.67, order: 9 },
  { id: "t-2-4", label: "Calendar day 11", cxPct: 60.28, cyPct: 59.44, order: 10 },
  { id: "t-2-5", label: "Calendar day 12", cxPct: 72.06, cyPct: 61.33, order: 11 },
  { id: "t-3-1", label: "Calendar day 13", cxPct: 22.25, cyPct: 69.35, order: 12 },
  { id: "t-3-2", label: "Calendar day 14", cxPct: 34.03, cyPct: 71.24, order: 13 },
  { id: "t-3-3", label: "Calendar day 15", cxPct: 45.81, cyPct: 73.12, order: 14 },
  { id: "t-3-4", label: "Calendar day 16", cxPct: 57.59, cyPct: 75.01, order: 15 },
];

const TILE_W_PCT = 10.6;
const TILE_H_PCT = 14.1;

export function InteractiveProgressCalendar() {
  const prefersReducedMotion = useReducedMotion();
  const [checkedTiles, setCheckedTiles] = useState<Record<string, boolean>>({});
  const [heroChecked, setHeroChecked] = useState(true);

  const toggleTile = (id: string) => {
    setCheckedTiles((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const staggerEnabled = !prefersReducedMotion && SUPPORTS_INTERSECTION_OBSERVER;
  const containerViewProps = staggerEnabled
    ? {
        initial: "hidden" as const,
        whileInView: "visible" as const,
        viewport: { once: true, amount: 0.2 },
      }
    : {};

  return (
    <motion.div
      {...containerViewProps}
      className="relative aspect-[4/3] w-full max-w-[228px] select-none sm:max-w-[250px]"
    >
      {/* Original 3D calendar base illustration */}
      <motion.img
        src={progressCalendarImg}
        alt="Glossy 3D calendar tiles with purple checkmark"
        draggable={false}
        variants={{
          hidden: { opacity: 0, scale: 0.94, y: 10 },
          visible: {
            opacity: 1,
            scale: 1,
            y: 0,
            transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
          },
        }}
        className="pointer-events-none h-full w-full object-contain drop-shadow-[0_12px_20px_rgba(109,40,217,0.12)] select-none"
      />

      {/* Individual interactive calendar tiles with stagger enter, hover lift & purple check toggle */}
      {PROGRESS_TILES.map((tile) => {
        const isChecked = Boolean(checkedTiles[tile.id]);
        const boxLeftPct = tile.cxPct - TILE_W_PCT / 2;
        const boxTopPct = tile.cyPct - TILE_H_PCT / 2;

        return (
          <motion.button
            key={tile.id}
            type="button"
            aria-pressed={isChecked}
            aria-label={`Toggle ${tile.label}`}
            onClick={() => toggleTile(tile.id)}
            variants={{
              hidden: { opacity: 0, y: 12, scale: 0.9 },
              visible: {
                opacity: 1,
                y: 0,
                scale: 1,
                transition: {
                  duration: 0.35,
                  delay: 0.04 + tile.order * 0.028,
                  ease: [0.22, 1, 0.36, 1],
                },
              },
            }}
            whileHover={
              prefersReducedMotion
                ? undefined
                : {
                    y: -5,
                    scale: 1.08,
                  }
            }
            whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
            style={{
              left: `${boxLeftPct}%`,
              top: `${boxTopPct}%`,
              width: `${TILE_W_PCT}%`,
              height: `${TILE_H_PCT}%`,
            }}
            className="group/ptile absolute z-10 cursor-pointer rounded-[22%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] hover:z-30"
          >
            {isChecked ? (
              <motion.img
                src={progressCheckTileImg}
                alt=""
                aria-hidden="true"
                draggable={false}
                initial={prefersReducedMotion ? false : { scale: 0.65, opacity: 0 }}
                animate={{ scale: 1.1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 460, damping: 24 }}
                className="pointer-events-none h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(109,40,217,0.34)] select-none"
              />
            ) : (
              <div
                aria-hidden="true"
                className="relative h-full w-full overflow-hidden rounded-[22%] opacity-0 transition-[opacity,filter] duration-150 group-hover/ptile:opacity-100 group-hover/ptile:drop-shadow-[0_8px_14px_rgba(109,40,217,0.28)]"
              >
                <img
                  src={progressCalendarImg}
                  alt=""
                  draggable={false}
                  style={{
                    width: `${(100 / TILE_W_PCT) * 100}%`,
                    height: `${(100 / TILE_H_PCT) * 100}%`,
                    left: `${(-boxLeftPct / TILE_W_PCT) * 100}%`,
                    top: `${(-boxTopPct / TILE_H_PCT) * 100}%`,
                    maxWidth: "none",
                  }}
                  className="pointer-events-none absolute object-contain select-none"
                />
              </div>
            )}
          </motion.button>
        );
      })}

      {/* Center hero 3D purple checkmark tile */}
      <motion.button
        type="button"
        aria-pressed={heroChecked}
        aria-label="Toggle center featured calendar tile"
        onClick={() => setHeroChecked((prev) => !prev)}
        variants={{
          hidden: { opacity: 0, y: 14, scale: 0.88 },
          visible: {
            opacity: 1,
            y: 0,
            scale: 1,
            transition: {
              duration: 0.42,
              delay: 0.34,
              ease: [0.22, 1, 0.36, 1],
            },
          },
        }}
        whileHover={
          prefersReducedMotion
            ? undefined
            : {
                y: -6,
                scale: 1.07,
              }
        }
        whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
        className="absolute top-[36.46%] left-[38.80%] z-20 h-[25.46%] w-[20.83%] cursor-pointer rounded-[22%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
      >
        {heroChecked ? (
          <img
            src={progressCheckTileImg}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none h-full w-full object-contain drop-shadow-[0_8px_16px_rgba(91,33,182,0.28)] select-none"
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full rounded-[22%] border border-[#DDD6FE] bg-gradient-to-br from-[#F9F7FD] to-[#E7E0F0] shadow-[inset_0_2px_4px_rgba(255,255,255,0.9),0_6px_14px_rgba(109,40,217,0.16)]"
          />
        )}
      </motion.button>
    </motion.div>
  );
}
