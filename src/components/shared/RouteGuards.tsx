import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatePanel } from "@/components/shared/StatePanel";
import { useAppAuth, useOptionalAppAuth } from "@/providers/AuthProvider";

export function AuthRouteWatcher() {
  const { pathname } = useLocation();
  const auth = useOptionalAppAuth();
  const ensureInit = auth?.ensureAuthInitialized;

  useEffect(() => {
    if (
      ensureInit &&
      (pathname.startsWith("/login") ||
        pathname.startsWith("/register") ||
        pathname.startsWith("/onboarding") ||
        pathname.startsWith("/student") ||
        pathname.startsWith("/mentor") ||
        pathname.startsWith("/admin"))
    ) {
      ensureInit();
    }
  }, [ensureInit, pathname]);

  return null;
}

export function OfflineBanner() {
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs font-medium text-[#B45309]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        Internet connection unavailable. Unsent submission drafts are preserved locally until
        reconnected.
      </span>
    </div>
  );
}

export function RequireAuth() {
  const { isAuthenticated, isLoading } = useAppAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#625B70]">
        Verifying session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}

export function RequireStudentOnboarded() {
  const { isAuthenticated, isLoading, isAdmin, isMentor, onboardingCompleted } = useAppAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#625B70]">
        Loading student portal...
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (isMentor) return <Navigate to="/mentor" replace />;
  if (!onboardingCompleted) return <Navigate to="/onboarding" replace />;

  return <Outlet />;
}

export function RequireMentorRole() {
  const { isAuthenticated, isLoading, isAdmin, isMentor } = useAppAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#625B70]">
        Verifying mentor access...
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;

  if (!isMentor) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <StatePanel
          variant="unauthorized"
          title="Mentor access required"
          description="Your account does not currently hold active mentor permissions in µMENT. Contact µLearn SBC administrators if you believe this is a mistake."
          action={
            <Button asChild>
              <Link to="/student/dashboard">Go to Student Portal</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return <Outlet />;
}

export function RequireAdminRole() {
  const { isAuthenticated, isLoading, isAdmin } = useAppAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#625B70]">
        Verifying administrator access...
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <StatePanel
          variant="unauthorized"
          title="Administrator access required"
          description="Your account does not hold administrator privileges in µMENT. Only verified µLearn SBC coordinators promoted via Firebase Console can access this area."
          action={
            <Button asChild>
              <Link to="/student/dashboard">Go to Student Portal</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return <Outlet />;
}
