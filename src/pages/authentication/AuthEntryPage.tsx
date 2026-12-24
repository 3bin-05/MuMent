import { Link, Navigate } from "react-router-dom";
import { ArrowRight, ShieldCheck, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SignInView } from "@/components/auth/SignInView";
import { useAppAuth } from "@/providers/AuthProvider";

export function AuthEntryPage({ mode }: { mode: "login" | "register" }) {
  const {
    isAuthenticated,
    isLoading,
    isAdmin,
    onboardingCompleted,
    firebaseReady,
    signIn,
    signUp,
    authError,
  } = useAppAuth();

  if (!isLoading && isAuthenticated) {
    if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
    if (!onboardingCompleted) return <Navigate to="/onboarding" replace />;
    return <Navigate to="/student/dashboard" replace />;
  }

  if (mode === "login") {
    return (
      <SignInView
        isLoading={isLoading}
        firebaseReady={firebaseReady}
        authError={authError}
        onGoogleSignIn={() => void signIn()}
      />
    );
  }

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
              ? "Sign in with Google via Firebase Authentication to begin your 30-day µMENT registration."
              : "Sign in with the Google account linked to your µMENT registration."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {authError && (
            <div
              role="alert"
              className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]"
            >
              {authError}
            </div>
          )}

          {firebaseReady ? (
            <Button
              size="lg"
              className="w-full"
              disabled={isLoading}
              onClick={() => void (mode === "register" ? signUp() : signIn())}
            >
              {isLoading
                ? "Checking authentication..."
                : mode === "register"
                  ? "Continue with Google"
                  : "Sign In with Google"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#B45309]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Firebase Web configuration (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`,
                etc.) is not set in `.env`. Configure your Firebase Web App credentials to enable
                Google Sign-In.
              </span>
            </div>
          )}

          <div className="flex items-start gap-2.5 border-t border-[#E7E0F0] pt-4 text-xs text-[#625B70]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
            <p>
              Every new account receives standard participant permissions (`user`). Roles are
              controlled exclusively by Firestore Security Rules and authorized database
              administration.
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
