import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  LogOut,
  Menu,
  X,
  XCircle,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useAppAuth } from "@/providers/AuthProvider";
import { fetchMentorSummary } from "@/services/mentor.service";

const MENTOR_NAV = [
  { to: "/mentor", label: "Reviews", icon: ClipboardCheck, end: true },
  { to: "/mentor/waiting", label: "Waiting for approval", icon: ClipboardList, end: false },
  { to: "/mentor/approved", label: "Approved", icon: CheckCircle2, end: false },
  { to: "/mentor/rejected", label: "Rejected", icon: XCircle, end: false },
] as const;

function getMentorPageTitle(pathname: string): string {
  if (pathname.startsWith("/mentor/waiting")) return "Waiting for approval";
  if (pathname.startsWith("/mentor/approved")) return "Approved";
  if (pathname.startsWith("/mentor/rejected")) return "Rejected";
  return "Reviews";
}

export function MentorLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut, getAccessToken } = useAppAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const { data: summary } = useQuery({
    queryKey: queryKeys.mentor.summary(user?.id),
    queryFn: () => fetchMentorSummary(getAccessToken),
    enabled: Boolean(user?.id),
    staleTime: QUERY_STALE_TIMES.MENTOR_SUMMARY,
    refetchOnWindowFocus: false,
  });

  const pendingTotal =
    (summary?.pendingSubmissionCount ?? 0) + (summary?.pendingGoalCount ?? 0);
  const sectionTitle = getMentorPageTitle(location.pathname);

  const handleSignOut = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  const renderNavLinks = (onSelect?: () => void) => (
    <nav aria-label="Mentor portal navigation" className="mt-6 space-y-1">
      {MENTOR_NAV.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onSelect}
            className={({ isActive }) =>
              `flex items-center justify-between rounded-[10px] px-3 py-2.5 text-[13.5px] leading-[19px] font-medium transition-colors ${
                isActive
                  ? "bg-[#F0E8FC] font-semibold text-[#7028D9]"
                  : "text-[#3B3448] hover:bg-[#F7F5FC] hover:text-[#171421]"
              }`
            }
          >
            <span className="flex items-center gap-2.5">
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            {item.to === "/mentor/waiting" && pendingTotal > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F0E8FC] px-1.5 text-[11px] font-bold text-[#7028D9] tabular-nums">
                {pendingTotal > 99 ? "99+" : pendingTotal}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F7FA] text-[#171421] antialiased">
      {/* Persistent Desktop Left Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[232px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[#E4E2E9] lg:bg-white lg:px-3.5 lg:py-5">
        <div>
          <Link
            to="/mentor"
            className="block rounded-lg px-2.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7028D9]"
          >
            <span className="font-heading block text-[21px] leading-[26px] font-extrabold tracking-[-0.03em] text-[#171421]">
              <span className="text-[#7028D9]">µ</span>MENT
            </span>
            <span className="mt-0.5 block text-[11.5px] leading-[15px] font-medium text-[#62616B]">
              Mentor Portal · AUDERE ’26
            </span>
          </Link>

          {renderNavLinks()}
        </div>

        {/* Bottom Pinned Mentor Identity & Sign Out */}
        <div className="mt-4 space-y-2 border-t border-[#E4E2E9] px-1.5 pt-3.5">
          <div className="flex items-center gap-2.5 px-1.5 py-1">
            <Avatar className="h-8 w-8 shrink-0">
              {user?.avatarUrl ? (
                <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Mentor"} />
              ) : null}
              <AvatarFallback className="bg-[#ECEAF1] text-xs font-semibold text-[#171421]">
                {getInitials(user?.fullName || "Mentor")}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#171421]">
              {user?.fullName || "Mentor"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#62616B] transition-colors hover:bg-[#F7F7FA] hover:text-[#171421]"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-[#E4E2E9] bg-white px-4 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={mobileOpen ? "Close mentor navigation" : "Open mentor navigation"}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E4E2E9] text-[#171421] lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="text-[13px] font-medium text-[#62616B]">{sectionTitle}</span>
          </div>
          <span className="text-[12.5px] font-medium text-[#62616B]">Mentor workspace</span>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileOpen && (
          <div
            className="fixed inset-0 top-14 z-40 bg-[#171421]/30 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <aside
              aria-label="Mobile mentor navigation"
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-64 flex-col justify-between overflow-y-auto border-r border-[#E4E2E9] bg-white p-4"
            >
              <div>
                <div className="border-b border-[#E4E2E9] px-2 pb-3">
                  <span className="font-heading block text-[20px] font-extrabold text-[#171421]">
                    <span className="text-[#7028D9]">µ</span>MENT
                  </span>
                  <span className="block text-[11.5px] font-medium text-[#62616B]">
                    Mentor Portal · AUDERE ’26
                  </span>
                </div>
                {renderNavLinks(() => setMobileOpen(false))}
              </div>

              <div className="mt-4 space-y-3 border-t border-[#E4E2E9] pt-4">
                <div className="flex items-center gap-2.5 px-1">
                  <Avatar className="h-8 w-8">
                    {user?.avatarUrl ? (
                      <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Mentor"} />
                    ) : null}
                    <AvatarFallback className="bg-[#ECEAF1] text-xs font-semibold text-[#171421]">
                      {getInitials(user?.fullName || "Mentor")}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate text-sm font-semibold text-[#171421]">
                    {user?.fullName || "Mentor"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#E4E2E9] px-3 py-2 text-sm font-medium text-[#171421] hover:bg-[#F7F7FA]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-5 sm:px-7 sm:py-6">
          <Suspense
            fallback={
              <div className="space-y-4">
                <Skeleton className="h-12 w-64 rounded-[12px]" />
                <Skeleton className="h-[520px] w-full rounded-[14px]" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
