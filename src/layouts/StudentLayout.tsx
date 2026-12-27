import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Award,
  Bell,
  CalendarDays,
  FilePlus2,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  Settings,
  Target,
  User,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAppAuth } from "@/providers/AuthProvider";

const STUDENT_NAV = [
  { to: "/student/dashboard", label: "Dashboard", icon: LayoutGrid },
  { to: "/student/submit", label: "Daily Submit", icon: FilePlus2 },
  { to: "/student/goal", label: "Personal Goal", icon: Target },
  { to: "/student/calendar", label: "30-Day Calendar", icon: CalendarDays },
  { to: "/student/submissions", label: "History", icon: History },
  { to: "/student/profile", label: "Profile", icon: User },
  { to: "/student/notifications", label: "Notifications", icon: Bell },
  { to: "/student/result", label: "Result", icon: Award },
  { to: "/student/settings", label: "Settings", icon: Settings },
];

function getActivePageTitle(pathname: string): string {
  const exact = STUDENT_NAV.find((item) => pathname === item.to);
  if (exact) return exact.label;
  if (pathname.startsWith("/student/submissions/")) return "Submission Details";
  if (pathname.startsWith("/student/profile/")) return "Edit Profile";
  const prefix = STUDENT_NAV.find((item) => pathname.startsWith(item.to));
  return prefix?.label ?? "Dashboard";
}

export function StudentLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, unreadNotificationCount, signOut } = useAppAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const currentSectionTitle = getActivePageTitle(location.pathname);

  const handleSignOut = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-[#F7F6FB] text-[#181322] antialiased">
      {/* Persistent Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[228px] lg:shrink-0 lg:flex-col lg:justify-between lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-[#EAE6F0] lg:bg-white lg:px-3.5 lg:py-5">
        <div>
          <Link
            to="/student/dashboard"
            className="block rounded-lg px-2.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
          >
            <span className="font-heading block text-[21px] leading-[26px] font-extrabold tracking-[-0.03em] text-[#110D1B]">
              <span className="text-[#6D28D9]">µ</span>MENT
            </span>
            <span className="mt-0.5 block text-[11px] leading-[15px] font-medium text-[#625B70]">
              Student Portal · AUDERE ’26
            </span>
          </Link>

          <nav aria-label="Student portal navigation" className="mt-6 space-y-1">
            {STUDENT_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-[10px] px-3 py-2 text-[13.5px] leading-[19px] font-medium transition-colors ${
                      isActive
                        ? "bg-[#F1EAFC] font-semibold text-[#6D28D9]"
                        : "text-[#3B3448] hover:bg-[#F7F5FC] hover:text-[#110D1B]"
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.to === "/student/notifications" && unreadNotificationCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#6D28D9] px-1.5 text-[10.5px] font-bold text-white tabular-nums">
                      {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom Pinned Account Profile & Sign Out */}
        <div className="mt-4 space-y-2 border-t border-[#F0ECF7] pt-3.5 px-1.5">
          <Link
            to="/student/profile"
            className="flex items-center gap-2.5 rounded-[10px] px-1.5 py-1.5 transition-colors hover:bg-[#F7F5FC]"
          >
            <Avatar className="h-8 w-8 shrink-0">
              {user?.avatarUrl ? (
                <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Student"} />
              ) : null}
              <AvatarFallback className="text-xs font-semibold">
                {getInitials(user?.fullName)}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#181322]">
              {user?.fullName || user?.email}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#4A4358] transition-colors hover:bg-[#F7F5FC] hover:text-[#110D1B]"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-[#EAE6F0] bg-white px-4 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E7E0F0] text-[#181322] lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="text-[13px] font-medium text-[#4A4358]">
              {currentSectionTitle}
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              to="/"
              className="text-[13px] font-medium text-[#3B3448] transition-colors hover:text-[#6D28D9]"
            >
              Home
            </Link>

            <Link
              to="/student/notifications"
              aria-label={`Notifications (${unreadNotificationCount} unread)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E0F0] bg-white text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#181322]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6D28D9] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileOpen && (
          <div
            className="fixed inset-0 top-14 z-40 bg-[#181322]/30 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <nav
              aria-label="Mobile student navigation"
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-64 flex-col justify-between overflow-y-auto border-r border-[#E7E0F0] bg-white p-4"
            >
              <div className="space-y-1">
                <div className="mb-3 px-2 pb-3 border-b border-[#F0ECF7]">
                  <span className="font-heading block text-[20px] font-extrabold text-[#110D1B]">
                    <span className="text-[#6D28D9]">µ</span>MENT
                  </span>
                  <span className="block text-[11px] font-medium text-[#625B70]">
                    Student Portal · AUDERE ’26
                  </span>
                </div>
                {STUDENT_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between rounded-[10px] px-3 py-2.5 text-sm font-medium ${
                          isActive
                            ? "bg-[#F1EAFC] font-semibold text-[#6D28D9]"
                            : "text-[#181322] hover:bg-[#F9F7FD]"
                        }`
                      }
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        {item.label}
                      </span>
                      {item.to === "/student/notifications" && unreadNotificationCount > 0 && (
                        <span className="rounded-full bg-[#6D28D9] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                          {unreadNotificationCount}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>

              <div className="mt-4 border-t border-[#E7E0F0] pt-4 space-y-3">
                <Link
                  to="/student/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 px-1"
                >
                  <Avatar className="h-8 w-8">
                    {user?.avatarUrl ? (
                      <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Student"} />
                    ) : null}
                    <AvatarFallback className="text-xs font-semibold">
                      {getInitials(user?.fullName)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate text-sm font-semibold text-[#181322]">
                    {user?.fullName || user?.email}
                  </span>
                </Link>
                <Button variant="outline" className="w-full" onClick={() => void handleSignOut()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            </nav>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 sm:px-7">
          <Suspense
            fallback={
              <div className="space-y-4">
                <Skeleton className="h-12 w-64 rounded-[12px]" />
                <Skeleton className="h-64 w-full rounded-[14px]" />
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
