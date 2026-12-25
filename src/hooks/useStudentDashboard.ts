import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { useAppAuth } from "@/providers/AuthProvider";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import {
  loadStudentDashboardData,
  type StudentDashboardData,
} from "@/services/dashboard.service";

export function useStudentDashboard() {
  const { user, isAuthenticated } = useAppAuth();
  const queryClient = useQueryClient();
  const uid = user?.id ?? null;

  useEffect(() => {
    const db = getFirestoreDb();
    if (!db || !isAuthenticated || !uid) return;

    const enrollmentId = `${PRIMARY_CHALLENGE_ID}_${uid}`;
    let timerId: number | null = null;

    const scheduleRefresh = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["student", "dashboard", uid] });
      }, 150);
    };

    const makeObserver = () => {
      let initialized = false;
      return () => {
        if (!initialized) {
          initialized = true;
          return;
        }
        scheduleRefresh();
      };
    };

    const ignoreErr = () => {};

    const unsubGoal = onSnapshot(
      doc(db, "personalGoals", enrollmentId),
      makeObserver(),
      ignoreErr,
    );
    const unsubChallenge = onSnapshot(
      doc(db, "challenges", PRIMARY_CHALLENGE_ID),
      makeObserver(),
      ignoreErr,
    );
    const unsubSubmissions = onSnapshot(
      query(
        collection(db, "submissions"),
        where("enrollmentId", "==", enrollmentId),
        where("uid", "==", uid),
      ),
      makeObserver(),
      ignoreErr,
    );
    const unsubNotifications = onSnapshot(
      query(
        collection(db, "notifications", uid, "items"),
        orderBy("createdAt", "desc"),
        limit(50),
      ),
      makeObserver(),
      ignoreErr,
    );
    const unsubAnnouncements = onSnapshot(
      query(
        collection(db, "announcements"),
        where("challengeId", "==", PRIMARY_CHALLENGE_ID),
        where("isPublished", "==", true),
        limit(20),
      ),
      makeObserver(),
      ignoreErr,
    );

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      unsubGoal();
      unsubChallenge();
      unsubSubmissions();
      unsubNotifications();
      unsubAnnouncements();
    };
  }, [isAuthenticated, queryClient, uid]);

  return useQuery<StudentDashboardData>({
    queryKey: ["student", "dashboard", uid],
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !uid) {
        throw new Error("Firestore is not initialized.");
      }
      return loadStudentDashboardData(db, uid);
    },
    enabled: Boolean(isAuthenticated && uid),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
