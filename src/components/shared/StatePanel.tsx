import type { ReactNode } from "react";
import { AlertCircle, Inbox, Lock, RefreshCw, ServerCrash, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type StateVariant = "empty" | "error" | "unauthorized" | "offline" | "maintenance" | "info";

interface StatePanelProps {
  variant?: StateVariant;
  title: string;
  description: string;
  action?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

const ICONS: Record<StateVariant, typeof Inbox> = {
  empty: Inbox,
  error: AlertCircle,
  unauthorized: Lock,
  offline: WifiOff,
  maintenance: ServerCrash,
  info: AlertCircle,
};

export function StatePanel({
  variant = "info",
  title,
  description,
  action,
  onRetry,
  retryLabel = "Try again",
  className,
}: StatePanelProps) {
  const Icon = ICONS[variant];
  const isError = variant === "error" || variant === "unauthorized";

  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] px-6 py-10 text-center",
        className
      )}
    >
      <div
        className={cn(
          "mb-4 flex h-12 w-12 items-center justify-center rounded-full border",
          isError
            ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
            : "border-[#DDD6FE] bg-[#F3EEFC] text-[#6D28D9]"
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="font-heading text-lg font-semibold text-[#181322]">{title}</h2>
      <p className="mt-1.5 w-full max-w-md break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-[#625B70]">
        {description}
      </p>
      {(onRetry || action) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {onRetry && (
            <Button variant="outline" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {retryLabel}
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
