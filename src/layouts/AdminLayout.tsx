import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Award,
  BarChart3,
  CheckSquare,
  Download,
  FileCheck,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/shared/BrandMark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAppAuth } from "@/providers/AuthProvider";

const ADMIN_NAV = [
  { to: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/participants", label: "Participants", icon: Users },
  { to: "/admin/mentors", label: "Mentors", icon: UserCheck },
  { to: "/admin/goals", label: "Goal Review", icon: CheckSquare },
  { to: "/admin/submissions", label: "Submission Review", icon: FileCheck },
  { to: "/admin/consistency", label: "Consistency", icon: ShieldCheck },
  { to: "/admin/eligibility", label: "Eligibility", icon: Award },
  { to: "/admin/reports", label: "Reports", icon: BarChart3 },
  { to: "/admin/exports", label: "Exports", icon: Download },
  { to: "/admin/notifications", label: "Announcements", icon: Megaphone },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAppAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F7FD] text-[#181322]">
      <header className="sticky top-0 z-40 border-b border-[#E7E0F0] bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={mobileOpen ? "Close admin menu" : "Open admin menu"}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E0F0] lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <BrandMark to="/admin/dashboard" subtitle="µLearn SBC · Admin Control" />
          </div>

          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/">Home</Link>
            </Button>
            <Badge variant="purple">Admin · {user?.email}</Badge>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleSignOut()}
              className="hidden sm:inline-flex"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-6 px-4 py-6 sm:px-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav aria-label="Administrator navigation" className="sticky top-22 space-y-1">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[#F3EEFC] text-[#6D28D9]"
                        : "text-[#625B70] hover:bg-white hover:text-[#181322]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </aside>

        {mobileOpen && (
          <div
            className="fixed inset-0 top-16 z-30 bg-[#181322]/30 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <nav
              aria-label="Mobile admin navigation"
              onClick={(e) => e.stopPropagation()}
              className="h-full w-64 overflow-y-auto border-r border-[#E7E0F0] bg-white p-4 space-y-1"
            >
              {ADMIN_NAV.map((item) => {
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
              <div className="mt-4 border-t border-[#E7E0F0] pt-4">
                <Button variant="outline" className="w-full" onClick={() => void handleSignOut()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            </nav>
          </div>
        )}

        <main className="min-w-0 flex-1">
          <Suspense
            fallback={
              <div className="space-y-4">
                <Skeleton className="h-12 w-72 rounded-xl" />
                <Skeleton className="h-72 w-full rounded-xl" />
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
