import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { formatIstDateTime } from "@shared/challenge-time";

function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

export function DeadlineCountdown({
  closeAtIso,
  serverOffsetMs = 0,
  label = "Window closes in",
}: {
  closeAtIso: string;
  serverOffsetMs?: number;
  label?: string;
}) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, Date.parse(closeAtIso) - (Date.now() + serverOffsetMs))
  );

  useEffect(() => {
    const update = () => {
      setRemainingMs(Math.max(0, Date.parse(closeAtIso) - (Date.now() + serverOffsetMs)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [closeAtIso, serverOffsetMs]);

  const urgent = remainingMs > 0 && remainingMs < 2 * 60 * 60 * 1000;

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${
        urgent
          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
          : "border-[#DDD6FE] bg-[#F3EEFC] text-[#6D28D9]"
      }`}
      title={`Closes at ${formatIstDateTime(closeAtIso)}`}
    >
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="font-medium">{label}:</span>
      <span className="font-mono font-semibold tabular-nums">{formatRemaining(remainingMs)}</span>
    </div>
  );
}
