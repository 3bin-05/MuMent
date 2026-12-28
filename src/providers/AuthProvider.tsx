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
import type { User as FirebaseUser } from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";
import { isFirebaseConfigured, shouldUseFirebaseEmulators } from "@/lib/firebase/config";
import { resetUserQueryCache } from "@/lib/queryClient";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { clearUserDrafts } from "@/services/draftStorage";
import type { PersonalGoalDoc } from "@/services/goal.service";
import type { AppUser, ChallengeSummary, StudentProfile } from "@shared/types/domain";

const SESSION_HINT_KEY = "ument_has_session";

function isAuthRequiredPath(pathname: string): boolean {
  return (
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/student") ||
    pathname.startsWith("/mentor") ||
    pathname.startsWith("/admin")
  );
}

function hasPersistedSessionHint(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(SESSION_HINT_KEY) === "1") return true;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("firebase:authUser:")) {
        return true;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

function setSessionHint(active: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, "1");
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  appUser: AppUser | null;
  user: AppUser | null;
  studentProfile: StudentProfile | null;
  challenge: ChallengeSummary | null;
  goal: PersonalGoalDoc | null;
  unreadNotificationCount: number;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isMentor: boolean;
  onboardingCompleted: boolean;
  authError: string | null;
  firebaseReady: boolean;
  ensureAuthInitialized?: () => void;
  signIn: () => Promise<void>;
  signUp: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AppAuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const firebaseReady = isFirebaseConfigured() || shouldUseFirebaseEmulators();

  const shouldInitInitially = useRef<boolean>(
    firebaseReady &&
      typeof window !== "undefined" &&
      (isAuthRequiredPath(window.location.pathname) || hasPersistedSessionHint())
  ).current;

  const [authInitialized, setAuthInitialized] = useState<boolean>(shouldInitInitially);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [challenge, setChallenge] = useState<ChallengeSummary | null>(null);
  const [goal, setGoal] = useState<PersonalGoalDoc | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [isLoading, setIsLoading] = useState<boolean>(shouldInitInitially);
  const [authError, setAuthError] = useState<string | null>(null);

  const prevRoleRef = useRef<string | null>(null);
  const prevUidRef = useRef<string | null>(null);
  const unsubRef = useRef<Array<() => void>>([]);

  const clearSupplementalListeners = useCallback(() => {
    for (const unsub of unsubRef.current) {
      unsub();
    }
    unsubRef.current = [];
  }, []);

  const ensureAuthInitialized = useCallback(() => {
    if (!firebaseReady) return;
    setAuthInitialized((prev) => {
      if (!prev) {
        setIsLoading(true);
      }
      return true;
    });
  }, [firebaseReady]);

  const loadSupplementalState = useCallback(
    async (uid: string) => {
      const [{ getFirestoreDb }, challengeMod, userMod, goalMod] = await Promise.all([
        import("@/lib/firebase/firestore"),
        import("@/services/challenge.service"),
        import("@/services/user.service"),
        import("@/services/goal.service"),
      ]);
      const db = getFirestoreDb();
      if (!db) return;

      const challengeId = challengeMod.PRIMARY_CHALLENGE_ID;
      const enrollmentId = `${challengeId}_${uid}`;

      const [challengeBundle, prof, g] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: queryKeys.challenge.schedule(challengeId),
          queryFn: () => challengeMod.fetchChallengeAndSchedule(db),
          staleTime: QUERY_STALE_TIMES.CHALLENGE_SCHEDULE,
        }),
        queryClient.fetchQuery({
          queryKey: queryKeys.student.profile(uid),
          queryFn: () => userMod.fetchStudentProfile(db, uid),
          staleTime: QUERY_STALE_TIMES.STUDENT_PROFILE,
        }),
        queryClient.fetchQuery({
          queryKey: queryKeys.student.goal(uid, enrollmentId),
          queryFn: () => goalMod.fetchPersonalGoal(db, enrollmentId),
          staleTime: QUERY_STALE_TIMES.PERSONAL_GOAL,
        }),
      ]);

      setChallenge(challengeBundle.challenge);
      setStudentProfile(prof);
      setGoal(g);
    },
    [queryClient]
  );

  useEffect(() => {
    if (!authInitialized || !firebaseReady) {
      return;
    }

    let cancelled = false;
    let unsubscribeAuth: (() => void) | null = null;
    let unsubscribeUserDoc: (() => void) | null = null;
    let unsubscribeProfileDoc: (() => void) | null = null;
    let unsubscribeUnread: (() => void) | null = null;

    const cleanupUserListeners = () => {
      if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
        unsubscribeUserDoc = null;
      }
      if (unsubscribeProfileDoc) {
        unsubscribeProfileDoc();
        unsubscribeProfileDoc = null;
      }
      if (unsubscribeUnread) {
        unsubscribeUnread();
        unsubscribeUnread = null;
      }
      clearSupplementalListeners();
    };

    void (async () => {
      const [
        { onAuthStateChanged },
        { collection, doc, limit, onSnapshot, query, where },
        { getFirebaseAuth },
        { getFirestoreDb },
        authService,
        userService,
      ] = await Promise.all([
        import("firebase/auth"),
        import("firebase/firestore"),
        import("@/lib/firebase/auth"),
        import("@/lib/firebase/firestore"),
        import("@/services/auth.service"),
        import("@/services/user.service"),
      ]);

      if (cancelled) return;

      const auth = getFirebaseAuth();
      const db = getFirestoreDb();

      if (!auth || !db) {
        setIsLoading(false);
        return;
      }

      // Handle redirect sign-in result cleanly on mount
      void authService.checkGoogleRedirectResult(auth).catch((err) => {
        if (!cancelled) {
          setAuthError(err instanceof Error ? err.message : "Google redirect sign-in failed.");
        }
      });

      unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
        cleanupUserListeners();
        if (cancelled) return;

        if (!fbUser) {
          const previousUid = prevUidRef.current;
          prevUidRef.current = null;
          prevRoleRef.current = null;
          setSessionHint(false);
          if (previousUid) {
            await resetUserQueryCache(queryClient);
          }
          setFirebaseUser(null);
          setAppUser(null);
          setStudentProfile(null);
          setGoal(null);
          setUnreadNotificationCount(0);
          setIsLoading(false);
          return;
        }

        // If a different user signs into the same browser tab, wipe prior cached user data first
        if (prevUidRef.current && prevUidRef.current !== fbUser.uid) {
          await resetUserQueryCache(queryClient);
        }

        setIsLoading(true);
        setFirebaseUser(fbUser);
        prevUidRef.current = fbUser.uid;
        setSessionHint(true);

        try {
          const ensured = await authService.ensureFirestoreUserDocument(db, fbUser);
          if (cancelled) return;

          setAppUser(ensured);
          prevRoleRef.current = ensured.role;
          setAuthError(null);

          await loadSupplementalState(fbUser.uid);
          if (cancelled) return;

          // Single narrowly scoped real-time listener on own user document for role/status updates
          unsubscribeUserDoc = authService.subscribeToOwnUserDocument(
            db,
            fbUser.uid,
            (updatedUser) => {
              if (!updatedUser || cancelled) return;
              if (updatedUser.accountStatus === "disabled") {
                setAuthError(
                  "Your µMENT account has been disabled. Contact µLearn SBC coordinators."
                );
                setAppUser(null);
                setSessionHint(false);
                void resetUserQueryCache(queryClient);
                return;
              }
              if (prevRoleRef.current && prevRoleRef.current !== updatedUser.role) {
                void resetUserQueryCache(queryClient);
                // Force-refresh ID token immediately when role changes dynamically (promotion/demotion)
                void fbUser.getIdToken(true).catch(() => {});
              }
              prevRoleRef.current = updatedUser.role;
              setAppUser(updatedUser);
            },
            (err) => {
              if (!cancelled) setAuthError(err.message);
            }
          );

          // Only attach profile & unread notification listeners for active student accounts
          if (ensured.role === "user" && ensured.onboardingCompleted) {
            unsubscribeProfileDoc = onSnapshot(
              doc(db, "studentProfiles", fbUser.uid),
              (snap) => {
                if (cancelled || !snap.exists()) return;
                // Map snapshot directly without issuing a redundant getDoc()
                const mapped = userService.mapStudentProfileDoc(
                  snap.id,
                  snap.data() as Record<string, unknown>
                );
                setStudentProfile(mapped);
                queryClient.setQueryData(queryKeys.student.profile(fbUser.uid), mapped);
              },
              () => {}
            );

            // Capped at 20 unread items (UI badge displays "9+" above 9) — replaces duplicate getCountFromServer
            unsubscribeUnread = onSnapshot(
              query(
                collection(db, "notifications", fbUser.uid, "items"),
                where("isRead", "==", false),
                limit(20)
              ),
              (snap) => {
                if (cancelled) return;
                setUnreadNotificationCount((prev) => {
                  if (snap.size > prev) {
                    void queryClient.invalidateQueries({
                      queryKey: queryKeys.student.notifications(fbUser.uid),
                    });
                  }
                  return snap.size;
                });
              },
              () => {}
            );
          } else {
            setUnreadNotificationCount(0);
          }
        } catch (err) {
          if (!cancelled) {
            setAuthError(err instanceof Error ? err.message : "Failed to load user profile.");
            setAppUser(null);
          }
        } finally {
          if (!cancelled) {
            setIsLoading(false);
          }
        }
      });
    })().catch((err) => {
      if (!cancelled) {
        setAuthError(err instanceof Error ? err.message : "Failed to initialize authentication.");
        setIsLoading(false);
      }
    });

    return () => {
      cancelled = true;
      if (unsubscribeAuth) unsubscribeAuth();
      cleanupUserListeners();
    };
  }, [authInitialized, clearSupplementalListeners, firebaseReady, loadSupplementalState, queryClient]);

  const signIn = useCallback(async () => {
    ensureAuthInitialized();
    const [{ getFirebaseAuth }, { signInWithGoogleFlow }] = await Promise.all([
      import("@/lib/firebase/auth"),
      import("@/services/auth.service"),
    ]);
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError("Firebase Authentication is not configured in this environment.");
      return;
    }
    setAuthError(null);
    try {
      await signInWithGoogleFlow(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Google sign-in failed.");
    }
  }, [ensureAuthInitialized]);

  const signUp = signIn;

  const signOut = useCallback(async () => {
    const uid = appUser?.id;
    if (uid) {
      clearUserDrafts(uid);
    }
    clearSupplementalListeners();
    setSessionHint(false);
    prevRoleRef.current = null;
    prevUidRef.current = null;
    await resetUserQueryCache(queryClient);
    setAppUser(null);
    setStudentProfile(null);
    setGoal(null);
    setUnreadNotificationCount(0);

    if (authInitialized) {
      const [{ getFirebaseAuth }, { signOutFromFirebase }] = await Promise.all([
        import("@/lib/firebase/auth"),
        import("@/services/auth.service"),
      ]);
      const auth = getFirebaseAuth();
      if (auth) {
        await signOutFromFirebase(auth);
      }
    }
  }, [appUser?.id, authInitialized, clearSupplementalListeners, queryClient]);

  const refreshSession = useCallback(async () => {
    if (!firebaseUser) return;
    const challengeMod = await import("@/services/challenge.service");
    const enrollmentId = `${challengeMod.PRIMARY_CHALLENGE_ID}_${firebaseUser.uid}`;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.student.profile(firebaseUser.uid) }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.student.goal(firebaseUser.uid, enrollmentId),
      }),
    ]);
    await loadSupplementalState(firebaseUser.uid);
  }, [firebaseUser, loadSupplementalState, queryClient]);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!firebaseUser) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      appUser,
      user: appUser,
      studentProfile,
      challenge,
      goal,
      unreadNotificationCount,
      isAuthenticated: Boolean(firebaseUser && appUser && appUser.accountStatus === "active"),
      isLoading,
      isAdmin: appUser?.role === "admin",
      isMentor: appUser?.role === "mentor",
      onboardingCompleted: Boolean(appUser?.onboardingCompleted),
      authError,
      firebaseReady,
      ensureAuthInitialized,
      signIn,
      signUp,
      signOut,
      refreshSession,
      getAccessToken,
    }),
    [
      firebaseUser,
      appUser,
      studentProfile,
      challenge,
      goal,
      unreadNotificationCount,
      isLoading,
      authError,
      firebaseReady,
      ensureAuthInitialized,
      signIn,
      signUp,
      signOut,
      refreshSession,
      getAccessToken,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAppAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}

export function useAppAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAppAuth must be used inside AppAuthProvider");
  }
  return ctx;
}
