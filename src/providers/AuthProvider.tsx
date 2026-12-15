import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AuthKitProvider, useAuth as useWorkosAuth } from "@workos-inc/authkit-react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError } from "@/lib/api";
import { clearUserDrafts } from "@/services/draftStorage";
import type { AppUser, ChallengeSummary, StudentProfile } from "@shared/types/domain";

export interface MeResponse {
  user: AppUser;
  studentProfile: StudentProfile | null;
  challenge: ChallengeSummary;
  enrollment: {
    id: string;
    eligibilityStatus: string;
    firstMissedDay: number | null;
  } | null;
  goal: {
    id: string;
    title: string;
    category: string;
    description: string;
    expectedOutcome: string;
    verificationStatus: "pending_review" | "approved" | "rejected";
    reviewerRemarks: string | null;
    version: number;
  } | null;
  unreadNotificationCount: number;
  serverTimeMs: number;
}

export interface AuthContextValue {
  user: AppUser | null;
  studentProfile: StudentProfile | null;
  challenge: ChallengeSummary | null;
  goal: MeResponse["goal"];
  unreadNotificationCount: number;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  onboardingCompleted: boolean;
  authError: string | null;
  isWorkosConfigured: boolean;
  signIn: () => void;
  signUp: () => void;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<MeResponse | null>;
  getAccessToken: () => Promise<string | null>;
  devSignIn: (email: string, sub?: string, name?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const WORKOS_CLIENT_ID = import.meta.env.VITE_WORKOS_CLIENT_ID?.trim() || "";
const WORKOS_REDIRECT_URI =
  import.meta.env.VITE_WORKOS_REDIRECT_URI?.trim() ||
  (typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : "");

const DEV_TOKEN_STORAGE_KEY = "ument_dev_session_token";

function AuthStateManager({
  children,
  workosHook,
}: {
  children: ReactNode;
  workosHook: ReturnType<typeof useWorkosAuth> | null;
}) {
  const queryClient = useQueryClient();
  const [meData, setMeData] = useState<MeResponse | null>(null);
  const [devToken, setDevToken] = useState<string | null>(() => {
    if (typeof window === "undefined" || WORKOS_CLIENT_ID) return null;
    return window.sessionStorage.getItem(DEV_TOKEN_STORAGE_KEY);
  });
  const [syncLoading, setSyncLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const inFlightRefresh = useRef<Promise<MeResponse | null> | null>(null);
  const inFlightToken = useRef<Promise<string | null> | null>(null);
  const lastFocusSyncRef = useRef<number>(0);
  const prevRoleRef = useRef<string | null>(null);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (inFlightToken.current) {
      return inFlightToken.current;
    }

    const promise = (async () => {
      if (WORKOS_CLIENT_ID && workosHook) {
        if (!workosHook.user) return null;
        try {
          const token = await workosHook.getAccessToken();
          return token || null;
        } catch {
          return null;
        }
      }
      return devToken;
    })().finally(() => {
      inFlightToken.current = null;
    });

    inFlightToken.current = promise;
    return promise;
  }, [workosHook, devToken]);

  const refreshSession = useCallback(async (): Promise<MeResponse | null> => {
    if (inFlightRefresh.current) {
      return inFlightRefresh.current;
    }

    const promise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          setMeData(null);
          setAuthError(null);
          return null;
        }
        const res = await apiFetch<MeResponse>("/api/me", {
          getToken: async () => token,
        });

        // Clear cached admin/student queries if database role changed
        if (prevRoleRef.current && prevRoleRef.current !== res.user.role) {
          queryClient.clear();
        }
        prevRoleRef.current = res.user.role;

        setMeData(res);
        setAuthError(null);
        return res;
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.status === 401) {
            setMeData(null);
            if (!WORKOS_CLIENT_ID && typeof window !== "undefined") {
              window.sessionStorage.removeItem(DEV_TOKEN_STORAGE_KEY);
              setDevToken(null);
            }
            setAuthError(err.message);
          } else if (err.status === 403 && err.code === "ACCOUNT_DISABLED") {
            setMeData(null);
            setAuthError(err.message);
          } else {
            setAuthError(err.message);
          }
        }
        return null;
      } finally {
        setSyncLoading(false);
        inFlightRefresh.current = null;
      }
    })();

    inFlightRefresh.current = promise;
    return promise;
  }, [getAccessToken, queryClient]);

  useEffect(() => {
    if (WORKOS_CLIENT_ID && workosHook?.isLoading) {
      return;
    }
    void refreshSession();
  }, [workosHook?.isLoading, workosHook?.user?.id, devToken, refreshSession]);

  // Controlled focus refresh to pick up manual Turso role changes without polling
  useEffect(() => {
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 30_000) return;
      lastFocusSyncRef.current = now;
      if (meData || workosHook?.user || devToken) {
        void refreshSession();
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [meData, workosHook?.user, devToken, refreshSession]);

  const signIn = useCallback(() => {
    if (WORKOS_CLIENT_ID && workosHook) {
      void workosHook.signIn();
      return;
    }
    window.location.assign("/login");
  }, [workosHook]);

  const signUp = useCallback(() => {
    if (WORKOS_CLIENT_ID && workosHook) {
      void workosHook.signUp();
      return;
    }
    window.location.assign("/register");
  }, [workosHook]);

  const devSignIn = useCallback(async (email: string, sub?: string, name?: string) => {
    const res = await apiFetch<{ accessToken: string }>("/api/dev-token", {
      method: "POST",
      body: JSON.stringify({
        email,
        sub: sub || `dev_${email.trim().toLowerCase()}`,
        name,
      }),
    });
    window.sessionStorage.setItem(DEV_TOKEN_STORAGE_KEY, res.accessToken);
    setDevToken(res.accessToken);
  }, []);

  const signOut = useCallback(async () => {
    const uid = meData?.user.id;
    if (uid) {
      clearUserDrafts(uid);
    }
    queryClient.clear();
    setMeData(null);
    prevRoleRef.current = null;
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(DEV_TOKEN_STORAGE_KEY);
      setDevToken(null);
    }
    if (WORKOS_CLIENT_ID && workosHook) {
      await workosHook.signOut();
    }
  }, [meData?.user.id, queryClient, workosHook]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: meData?.user ?? null,
      studentProfile: meData?.studentProfile ?? null,
      challenge: meData?.challenge ?? null,
      goal: meData?.goal ?? null,
      unreadNotificationCount: meData?.unreadNotificationCount ?? 0,
      isAuthenticated: Boolean(meData?.user),
      isLoading: (WORKOS_CLIENT_ID && Boolean(workosHook?.isLoading)) || syncLoading,
      isAdmin: meData?.user.role === "admin",
      onboardingCompleted: Boolean(meData?.user.onboardingCompleted),
      authError,
      isWorkosConfigured: Boolean(WORKOS_CLIENT_ID),
      signIn,
      signUp,
      signOut,
      refreshSession,
      getAccessToken,
      devSignIn,
    }),
    [
      meData,
      workosHook?.isLoading,
      syncLoading,
      authError,
      signIn,
      signUp,
      signOut,
      refreshSession,
      getAccessToken,
      devSignIn,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function WorkosAuthBridge({ children }: { children: ReactNode }) {
  const workos = useWorkosAuth();
  return <AuthStateManager workosHook={workos}>{children}</AuthStateManager>;
}

export function AppAuthProvider({ children }: { children: ReactNode }) {
  if (WORKOS_CLIENT_ID) {
    return (
      <AuthKitProvider clientId={WORKOS_CLIENT_ID} redirectUri={WORKOS_REDIRECT_URI}>
        <WorkosAuthBridge>{children}</WorkosAuthBridge>
      </AuthKitProvider>
    );
  }

  return <AuthStateManager workosHook={null}>{children}</AuthStateManager>;
}

export function useAppAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAppAuth must be used inside AppAuthProvider");
  }
  return ctx;
}
