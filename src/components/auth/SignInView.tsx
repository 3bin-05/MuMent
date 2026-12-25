import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import { SignInIllustrationPanel } from "./SignInIllustrationPanel";

interface SignInViewProps {
  mode?: "login" | "register";
  isLoading: boolean;
  firebaseReady: boolean;
  authError: string | null;
  onGoogleSignIn: () => void;
}

function GoogleLogoIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function SignInView({
  mode = "login",
  isLoading,
  firebaseReady,
  authError,
  onGoogleSignIn,
}: SignInViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const isRegister = mode === "register";

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-white text-[#181322] antialiased lg:h-dvh lg:overflow-hidden">
        {/* Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between px-6 sm:h-16 sm:px-10 lg:h-[68px] lg:px-[64px]">
          <Link
            to="/"
            aria-label="µMENT"
            className="font-heading inline-flex items-center rounded text-[22px] leading-[28px] font-bold tracking-[-0.02em] text-[#110D1B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] sm:text-[24px]"
          >
            <span className="text-[#6D28D9]">µ</span>
            <span>MENT</span>
          </Link>

          <Link
            to="/"
            className="group inline-flex items-center gap-2 rounded-lg px-2 py-1 text-[13.5px] leading-[20px] font-medium text-[#181322] transition-colors duration-150 hover:text-[#6D28D9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
          >
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-150 group-hover:-translate-x-0.5"
            >
              ←
            </span>
            <span>Back to home</span>
          </Link>
        </header>

        {/* Two-column single-viewport layout: ~40% Sign In (left) / ~60% 3D Illustration Panel (right) */}
        <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[40fr_60fr]">
          {/* Left Section */}
          <section
            aria-label={isRegister ? "Register" : "Sign in"}
            className="flex min-h-0 flex-col justify-between px-6 pt-2 pb-5 sm:px-10 lg:py-6 lg:pl-[68px] lg:pr-8 xl:pl-[90px] xl:pr-12"
          >
            <div className="my-auto mx-auto w-full max-w-[440px] py-4 lg:mx-0 lg:py-0">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col"
              >
                <p className="text-[13px] leading-[18px] font-bold tracking-[-0.005em] text-[#181322]">
                  AUDERE ’26 • µLearn SBC
                </p>

                <h1 className="font-heading mt-3.5 text-[36px] leading-[42px] font-bold tracking-[-0.035em] text-[#110D1B] sm:text-[42px] sm:leading-[48px] xl:text-[46px] xl:leading-[52px]">
                  {isRegister ? "Register for µMENT" : "Welcome back."}
                </h1>

                <p className="mt-3.5 max-w-[360px] text-[15px] leading-[22px] font-normal text-[#4A4358]">
                  {isRegister
                    ? "Sign up with your Google account first. If your account is new, you’ll complete your profile details next."
                    : "Sign in with the Google account linked to your µMENT registration."}
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs leading-relaxed text-[#B91C1C]"
                  >
                    {authError}
                  </div>
                )}

                {firebaseReady ? (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={onGoogleSignIn}
                    className="mt-8 inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-3 rounded-[10px] bg-[#0B0B0D] px-5 text-[15px] leading-[20px] font-medium text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1F1A2C] hover:shadow-[0_12px_24px_-10px_rgba(11,11,13,0.45)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:h-[52px]"
                  >
                    <GoogleLogoIcon />
                    <span>
                      {isLoading
                        ? "Checking authentication..."
                        : isRegister
                          ? "Continue with Google"
                          : "Sign in with Google"}
                    </span>
                  </button>
                ) : (
                  <div
                    role="status"
                    className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#B45309]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Firebase Web configuration (`VITE_FIREBASE_API_KEY`,
                      `VITE_FIREBASE_PROJECT_ID`, etc.) is not set in `.env`. Configure your
                      Firebase Web App credentials to enable Google Sign-In.
                    </span>
                  </div>
                )}

                <p className="mt-6 text-[14px] leading-[20px] text-[#4A4358]">
                  {isRegister ? (
                    <>
                      Already registered?{" "}
                      <Link
                        to="/login"
                        className="font-medium text-[#6D28D9] transition-colors hover:text-[#5B21B6] hover:underline"
                      >
                        Sign in here
                      </Link>
                    </>
                  ) : (
                    <>
                      New to µMENT?{" "}
                      <Link
                        to="/register"
                        className="font-medium text-[#6D28D9] transition-colors hover:text-[#5B21B6] hover:underline"
                      >
                        Register now
                      </Link>
                    </>
                  )}
                </p>
              </motion.div>
            </div>

            {/* Bottom-left Governance Links */}
            <footer className="mx-auto flex w-full max-w-[440px] items-center pt-5 text-[12px] leading-[16px] text-[#181322] lg:mx-0">
              <Link to="/privacy" className="transition-colors hover:text-[#6D28D9]">
                Privacy Policy
              </Link>
              <span aria-hidden="true" className="mx-3.5 text-[#D3C6E6]">
                |
              </span>
              <Link to="/terms" className="transition-colors hover:text-[#6D28D9]">
                Terms
              </Link>
            </footer>
          </section>

          {/* Right Section: Large Rounded 3D Illustration Panel fitting cleanly inside viewport */}
          <section
            aria-label="µMENT 30-day growth visual"
            className="min-h-0 px-4 pb-5 sm:px-8 lg:pt-0 lg:pr-10 lg:pb-7 lg:pl-2"
          >
            <div className="mx-auto aspect-square w-full max-w-[460px] lg:mx-0 lg:aspect-auto lg:h-full lg:max-w-none">
              <SignInIllustrationPanel />
            </div>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}
