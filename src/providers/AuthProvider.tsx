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
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import { collection, doc, getCountFromServer, onSnapshot, query, where } from "firebase/firestore";
import { useQueryClient } from "@tanstack/react-query";
import { getFirebaseAuth } from "@/lib/firebase/auth";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { isFirebaseConfigured, shouldUseFirebaseEmulators } from "@/lib/firebase/config";
import {
  checkGoogleRedirectResult,
  ensureFirestoreUserDocument,
  signInWithGoogleFlow,
  signOutFromFirebase,
  subscribeToOwnUserDocument,
} from "@/services/auth.service";
import { fetchChallengeAndSchedule, PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import { fetchPersonalGoal, type PersonalGoalDoc } from "@/services/goal.service";
import { fetchStudentProfile } from "@/services/user.service";
import { clearUserDrafts } from "@/services/draftStorage";
import type { AppUser, ChallengeSummary, StudentProfile } from "@shared/types/domain";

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
  onboardingCompleted: boolean;
  authError: string | null;
  firebaseReady: boolean;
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

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [challenge, setChallenge] = useState<ChallengeSummary | null>(null);
  const [goal, setGoal] = useState<PersonalGoalDoc | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [isLoading, setIsLoading] = useState<boolean>(firebaseReady);
  const [authError, setAuthError] = useState<string | null>(null);

  const prevRoleRef = useRef<string | null>(null);

  const loadSupplementalState = useCallback(async (uid: string) => {
    const db = getFirestoreDb();
    if (!db) return;

    const [{ challenge: ch }, prof, g] = await Promise.all([
      fetchChallengeAndSchedule(db),
      fetchStudentProfile(db, uid),
      fetchPersonalGoal(db, `${PRIMARY_CHALLENGE_ID}_${uid}`),
    ]);

    setChallenge(ch);
    setStudentProfile(prof);
    setGoal(g);

    try {
      const unreadSnap = await getCountFromServer(
        query(collection(db, "notifications", uid, "items"), where("isRead", "==", false))
      );
      setUnreadNotificationCount(unreadSnap.data().count);
    } catch {
      setUnreadNotificationCount(0);
    }
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const db = getFirestoreDb();

    if (!auth || !db) {
      setIsLoading(false);
      return;
    }

    let unsubscribeUserDoc: (() => void) | null = null;
    let unsubscribeProfileDoc: (() => void) | null = null;
    let unsubscribeUnread: (() => void) | null = null;

    // Handle redirect sign-in result cleanly on mount
    void checkGoogleRedirectResult(auth).catch((err) => {
      setAuthError(err instanceof Error ? err.message : "Google redirect sign-in failed.");
    });

    const unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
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

      if (!fbUser) {
        setFirebaseUser(null);
        setAppUser(null);
        setStudentProfile(null);
        setGoal(null);
        setUnreadNotificationCount(0);
        prevRoleRef.current = null;
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setFirebaseUser(fbUser);

      try {
        const ensured = await ensureFirestoreUserDocument(db, fbUser);
        setAppUser(ensured);
        prevRoleRef.current = ensured.role;
        setAuthError(null);

        await loadSupplementalState(fbUser.uid);

        // Single narrowly scoped real-time listener on own user document for role/status updates
        unsubscribeUserDoc = subscribeToOwnUserDocument(
          db,
          fbUser.uid,
          (updatedUser) => {
            if (!updatedUser) return;
            if (updatedUser.accountStatus === "disabled") {
              setAuthError(
                "Your µMENT account has been disabled. Contact µLearn SBC coordinators."
              );
              setAppUser(null);
              queryClient.clear();
              return;
            }
            if (prevRoleRef.current && prevRoleRef.current !== updatedUser.role) {
              queryClient.clear();
            }
            prevRoleRef.current = updatedUser.role;
            setAppUser(updatedUser);
          },
          (err) => {
            setAuthError(err.message);
          }
        );

        let initProfileSnap = false;
        unsubscribeProfileDoc = onSnapshot(
          doc(db, "studentProfiles", fbUser.uid),
          () => {
            if (!initProfileSnap) {
              initProfileSnap = true;
              return;
            }
            void fetchStudentProfile(db, fbUser.uid).then((prof) => {
              if (prof) setStudentProfile(prof);
            });
          },
          () => {},
        );

        let initUnreadSnap = false;
        unsubscribeUnread = onSnapshot(
          query(collection(db, "notifications", fbUser.uid, "items"), where("isRead", "==", false)),
          (snap) => {
            if (!initUnreadSnap) {
              initUnreadSnap = true;
            }
            setUnreadNotificationCount(snap.size);
          },
          () => {},
        );
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : "Failed to load user profile.");
        setAppUser(null);
      } finally {
        setIsLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeUserDoc) unsubscribeUserDoc();
      if (unsubscribeProfileDoc) unsubscribeProfileDoc();
      if (unsubscribeUnread) unsubscribeUnread();
    };
  }, [loadSupplementalState, queryClient]);

  const signIn = useCallback(async () => {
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
  }, []);

  const signUp = signIn;

  const signOut = useCallback(async () => {
    const uid = appUser?.id;
    if (uid) {
      clearUserDrafts(uid);
    }
    queryClient.clear();
    setAppUser(null);
    setStudentProfile(null);
    setGoal(null);
    setUnreadNotificationCount(0);
    prevRoleRef.current = null;

    const auth = getFirebaseAuth();
    if (auth) {
      await signOutFromFirebase(auth);
    }
  }, [appUser?.id, queryClient]);

  const refreshSession = useCallback(async () => {
    if (!firebaseUser) return;
    await loadSupplementalState(firebaseUser.uid);
  }, [firebaseUser, loadSupplementalState]);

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
      onboardingCompleted: Boolean(appUser?.onboardingCompleted),
      authError,
      firebaseReady,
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
