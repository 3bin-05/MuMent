import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useAppAuth } from "@/providers/AuthProvider";

export function AuthEntryPage({ mode }: { mode: "login" | "register" }) {
  const {
    isAuthenticated,
    isLoading,
    isAdmin,
    onboardingCompleted,
    isWorkosConfigured,
    signIn,
    signUp,
    devSignIn,
    authError,
  } = useAppAuth();

  const [devEmail, setDevEmail] = useState("");
  const [devName, setDevName] = useState("");
  const [devSubmitting, setDevSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isLoading && isAuthenticated) {
    if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
    if (!onboardingCompleted) return <Navigate to="/onboarding" replace />;
    return <Navigate to="/student/dashboard" replace />;
  }

  const handleDevSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devEmail.trim()) {
      setLocalError("Enter a valid email address for the local development session.");
      return;
    }
    setLocalError(null);
    setDevSubmitting(true);
    try {
      await devSignIn(devEmail.trim(), undefined, devName.trim() || undefined);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to initialize local session.");
    } finally {
      setDevSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6 lg:py-20">
      <Card>
        <CardHeader>
          <Badge variant="purple" className="w-fit">
            AUDERE ’26 · µLearn SBC
          </Badge>
          <CardTitle className="mt-2 text-2xl">
            {mode === "register" ? "Register for µMENT" : "Sign in to µMENT"}
          </CardTitle>
          <CardDescription>
            {mode === "register"
              ? "Authenticate with Google through WorkOS AuthKit to begin your 30-day µMENT student registration."
              : "Sign in with the Google account linked to your µMENT registration."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {(authError || localError) && (
            <div
              role="alert"
              className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]"
            >
              {authError || localError}
            </div>
          )}

          {isWorkosConfigured ? (
            <Button
              size="lg"
              className="w-full"
              disabled={isLoading}
              onClick={() => (mode === "register" ? signUp() : signIn())}
            >
              {mode === "register" ? "Continue with Google (WorkOS)" : "Sign In with Google (WorkOS)"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <div className="space-y-4 rounded-xl border border-[#DDD6FE] bg-[#F9F7FD] p-4">
              <div className="flex items-start gap-2 text-xs text-[#625B70]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
                <span>
                  <strong className="text-[#181322]">Local Development Auth Adapter:</strong>{" "}
                  <code className="text-[11px]">VITE_WORKOS_CLIENT_ID</code> is not set. Sign in
                  using the isolated development session adapter (inactive in production).
                </span>
              </div>
              <form onSubmit={handleDevSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dev-email">Email address</Label>
                  <Input
                    id="dev-email"
                    type="email"
                    required
                    placeholder="student@sbce.ac.in"
                    value={devEmail}
                    onChange={(e) => setDevEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dev-name">Full name (optional)</Label>
                  <Input
                    id="dev-name"
                    type="text"
                    placeholder="Aarav Nair"
                    value={devName}
                    onChange={(e) => setDevName(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={devSubmitting}>
                  {devSubmitting ? "Signing in..." : "Continue (Dev Session)"}
                </Button>
              </form>
            </div>
          )}

          <div className="flex items-start gap-2.5 border-t border-[#E7E0F0] pt-4 text-xs text-[#625B70]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
            <p>
              Every new µMENT account is created with standard participant permissions. Role
              authorization is enforced server-side from Turso.
            </p>
          </div>

          <p className="text-center text-xs text-[#625B70]">
            {mode === "register" ? (
              <>
                Already registered?{" "}
                <Link to="/login" className="font-medium text-[#6D28D9] hover:underline">
                  Sign in here
                </Link>
              </>
            ) : (
              <>
                New to µMENT?{" "}
                <Link to="/register" className="font-medium text-[#6D28D9] hover:underline">
                  Register now
                </Link>
              </>
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export function AuthCallbackPage() {
  const { isAuthenticated, isLoading, isAdmin, onboardingCompleted, authError, refreshSession } =
    useAppAuth();

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="font-heading text-lg font-semibold text-[#181322]">
          Completing secure sign-in...
        </p>
        <p className="mt-2 text-sm text-[#625B70]">
          Verifying your WorkOS identity and loading your µMENT profile.
        </p>
      </div>
    );
  }

  if (isAuthenticated) {
    if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
    if (!onboardingCompleted) return <Navigate to="/onboarding" replace />;
    return <Navigate to="/student/dashboard" replace />;
  }

  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="font-heading text-xl font-bold text-[#181322]">Authentication incomplete</h1>
      <p className="mt-2 text-sm text-[#625B70]">
        {authError || "We could not complete your sign-in session. Please try signing in again."}
      </p>
      <Button asChild className="mt-6">
        <Link to="/login">Return to Sign In</Link>
      </Button>
    </div>
  );
}
