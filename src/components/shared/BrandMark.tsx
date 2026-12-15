import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

export function BrandMark({
  to = "/",
  subtitle,
  className,
}: {
  to?: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn("inline-flex items-center gap-2.5 focus-visible:rounded-lg", className)}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6D28D9] text-white font-heading text-lg font-extrabold">
        µ
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-heading text-lg font-bold tracking-tight text-[#181322]">
          µMENT
        </span>
        {subtitle ? (
          <span className="text-[11px] font-medium text-[#625B70] mt-0.5">{subtitle}</span>
        ) : null}
      </span>
    </Link>
  );
}
