import { Navigate } from "react-router-dom";
import { SignInView } from "@/components/auth/SignInView";
import { useAppAuth } from "@/providers/AuthProvider";

export function AuthEntryPage({ mode }: { mode: "login" | "register" }) {
  const {
    isAuthenticated,
    isLoading,
    isAdmin,
    isMentor,
    onboardingCompleted,
    firebaseReady,
    signIn,
    signUp,
    authError,
  } = useAppAuth();

  if (!isLoading && isAuthenticated) {
    if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
    if (isMentor) return <Navigate to="/mentor" replace />;
    if (!onboardingCompleted) return <Navigate to="/onboarding" replace />;
    return <Navigate to="/student/dashboard" replace />;
  }

  return (
    <SignInView
      mode={mode}
      isLoading={isLoading}
      firebaseReady={firebaseReady}
      authError={authError}
      onGoogleSignIn={() => void (mode === "register" ? signUp() : signIn())}
    />
  );
}
