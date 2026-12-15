import { Link } from "react-router-dom";
import { AlertTriangle, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatIstDateTime } from "@shared/challenge-time";
import type { DayEvaluation } from "@shared/eligibility";

export function BrokenStreakBanner({
  missedDay,
  longestStreak,
  allowContinuedSubmissions,
}: {
  missedDay: DayEvaluation | undefined;
  longestStreak: number;
  allowContinuedSubmissions: boolean;
}) {
  return (
    <section
      role="status"
      className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C1C]">
              Disqualified from official 30-day completion
            </p>
            <h2 className="mt-1 font-heading text-lg font-bold text-[#181322]">
              Your consistency streak has ended
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#625B70]">
              {missedDay
                ? `You missed the submission window for Day ${missedDay.dayNumber} (activity date ${missedDay.activityDate}, closed ${formatIstDateTime(missedDay.effectiveCloseAt)}). `
                : "You missed a required daily submission window. "}
              Under the 30-day consistency rules, you are no longer eligible for successful µMENT
              completion. Your previous submissions and achievements (longest streak:{" "}
              <strong className="text-[#181322] tabular-nums">{longestStreak} day(s)</strong>)
              remain available in your profile.
            </p>
            {allowContinuedSubmissions && (
              <p className="mt-2 text-xs text-[#625B70]">
                You may continue logging daily activities for personal progress, though official
                eligibility cannot be restored automatically.
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/student/profile">
              <History className="h-4 w-4" aria-hidden="true" />
              View activity history
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
