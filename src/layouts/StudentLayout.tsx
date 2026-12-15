import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Award,
  Bell,
  CalendarDays,
  FilePlus2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Target,
  User,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/shared/BrandMark";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAppAuth } from "@/providers/AuthProvider";

const STUDENT_NAV = [
  { to: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/student/submit", label: "Daily Submit", icon: FilePlus2 },
  { to: "/student/goal", label: "Personal Goal", icon: Target },
  { to: "/student/calendar", label: "30-Day Calendar", icon: CalendarDays },
  { to: "/student/submissions", label: "History", icon: History },
  { to: "/student/profile", label: "Profile", icon: User },
  { to: "/student/notifications", label: "Notifications", icon: Bell },
  { to: "/student/result", label: "Result", icon: Award },
  { to: "/student/settings", label: "Settings", icon: Settings },
];

export function StudentLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, unreadNotificationCount, signOut } = useAppAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F7FD] text-[#181322]">
      <header className="sticky top-0 z-40 border-b border-[#E7E0F0] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E0F0] lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <BrandMark to="/student/dashboard" subtitle="Student Portal · AUDERE ’26" />
          </div>

          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/">Home</Link>
            </Button>
            <Link
              to="/student/notifications"
              aria-label={`Notifications (${unreadNotificationCount} unread)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E0F0] text-[#625B70] hover:bg-[#F9F7FD] hover:text-[#181322]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6D28D9] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                </span>
              )}
            </Link>

            <Link
              to="/student/profile"
              className="hidden items-center gap-2.5 rounded-lg border border-[#E7E0F0] px-2.5 py-1.5 hover:bg-[#F9F7FD] sm:flex"
            >
              <Avatar className="h-7 w-7">
                {user?.avatarUrl ? <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Student"} /> : null}
                <AvatarFallback className="text-xs">{getInitials(user?.fullName)}</AvatarFallback>
              </Avatar>
              <span className="max-w-[140px] truncate text-xs font-medium text-[#181322]">
                {user?.fullName || user?.email}
              </span>
            </Link>

            <Button variant="ghost" size="sm" onClick={() => void handleSignOut()} className="hidden sm:inline-flex">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav aria-label="Student portal navigation" className="sticky top-22 space-y-1">
            {STUDENT_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[#F3EEFC] text-[#6D28D9]"
                        : "text-[#625B70] hover:bg-white hover:text-[#181322]"
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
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
          </nav>
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 top-16 z-30 bg-[#181322]/30 lg:hidden" onClick={() => setMobileOpen(false)}>
            <nav
              aria-label="Mobile student navigation"
              onClick={(e) => e.stopPropagation()}
              className="w-64 border-r border-[#E7E0F0] bg-white p-4 h-full overflow-y-auto space-y-1"
            >
              {STUDENT_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? "bg-[#F3EEFC] text-[#6D28D9]" : "text-[#181322] hover:bg-[#F9F7FD]"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                );
              })}
              <div className="pt-4 mt-4 border-t border-[#E7E0F0]">
                <Button variant="outline" className="w-full" onClick={() => void handleSignOut()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            </nav>
          </div>
        )}

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
