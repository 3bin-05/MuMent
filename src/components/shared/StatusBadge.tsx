import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  CalendarClock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type {
  DayCalendarStatus,
  EligibilityStatus,
  GoalVerificationStatus,
  SubmissionVerificationStatus,
} from "@shared/types/domain";

export function VerificationStatusBadge({
  status,
}: {
  status: GoalVerificationStatus | SubmissionVerificationStatus;
}) {
  if (status === "approved" || status === "verified") {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        {status === "approved" ? "Approved" : "Verified"}
      </Badge>
    );
  }
  if (status === "rejected") {
    return (
      <Badge variant="error">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Rejected
      </Badge>
    );
  }
  return (
    <Badge variant="purple">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      Pending review
    </Badge>
  );
}

export function DayStatusBadge({ status }: { status: DayCalendarStatus }) {
  switch (status) {
    case "verified":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Verified
        </Badge>
      );
    case "pending_review":
      return (
        <Badge variant="purple">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Pending review
        </Badge>
      );
    case "rejected":
      return (
        <Badge variant="error">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Rejected
        </Badge>
      );
    case "missed":
      return (
        <Badge variant="error">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Missed
        </Badge>
      );
    case "window_open":
      return (
        <Badge variant="purple">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Window open
        </Badge>
      );
    case "window_not_open":
      return (
        <Badge variant="warning">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Opens tomorrow 00:00 IST
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Upcoming
        </Badge>
      );
  }
}

export function EligibilityBadge({ status }: { status: EligibilityStatus }) {
  switch (status) {
    case "eligible":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Eligible (Completed)
        </Badge>
      );
    case "maintaining_consistency":
      return (
        <Badge variant="purple">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Maintaining consistency
        </Badge>
      );
    case "pending_final_verification":
      return (
        <Badge variant="warning">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Awaiting final verification
        </Badge>
      );
    case "disqualified":
      return (
        <Badge variant="error">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Disqualified (Missed day)
        </Badge>
      );
    case "not_eligible_rejected":
      return (
        <Badge variant="error">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Not eligible (Unresolved rejection)
        </Badge>
      );
    case "goal_awaiting_approval":
      return (
        <Badge variant="warning">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Goal awaiting approval
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Not started
        </Badge>
      );
  }
}
