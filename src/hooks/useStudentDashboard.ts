import { useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { QUERY_GC_TIMES, QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useAppAuth } from "@/providers/AuthProvider";
import { fetchChallengeAndSchedule, PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import {
  buildStudentDashboardData,
  ensureStudentDashboardAlerts,
  fetchPublishedAnnouncements,
  fetchStudentNotificationsList,
  type StudentDashboardData,
} from "@/services/dashboard.service";
import { fetchPersonalGoal } from "@/services/goal.service";
import { subscribeStudentProgress } from "@/services/progress.service";
import { fetchStudentSubmissions } from "@/services/submission.service";

/**
 * Student dashboard hook backed by per-category TanStack Query caches + ONE single-document
 * real-time listener on `progress/{enrollmentId}` for instant admin review updates.
 *
 * Replaces the previous 5 concurrent listeners (goal, challenge, submissions collection,
 * notifications collection, announcements collection) that invalidated the entire dashboard
 * and caused ~100+ reads per change (and 130,000+ read fan-out storms on announcements).
 */
export function useStudentDashboard() {
  const { user, isAuthenticated } = useAppAuth();
  const queryClient = useQueryClient();
  const uid = user?.id ?? null;
  const enrollmentId = uid ? `${PRIMARY_CHALLENGE_ID}_${uid}` : "";
  const enabled = Boolean(isAuthenticated && uid);

  const challengeQuery = useQuery({
    queryKey: queryKeys.challenge.schedule(PRIMARY_CHALLENGE_ID),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore is not initialized.");
      return fetchChallengeAndSchedule(db);
    },
    enabled,
    staleTime: QUERY_STALE_TIMES.CHALLENGE_SCHEDULE,
    gcTime: QUERY_GC_TIMES.LONG,
    refetchOnWindowFocus: false,
  });

  const goalQuery = useQuery({
    queryKey: queryKeys.student.goal(uid, enrollmentId),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !enrollmentId) throw new Error("Firestore is not initialized.");
      return fetchPersonalGoal(db, enrollmentId);
    },
    enabled,
    staleTime: QUERY_STALE_TIMES.PERSONAL_GOAL,
    refetchOnWindowFocus: false,
  });

  const submissionsQuery = useQuery({
    queryKey: queryKeys.student.submissions(uid, enrollmentId),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !uid || !enrollmentId) throw new Error("Firestore is not initialized.");
      return fetchStudentSubmissions(db, enrollmentId, uid);
    },
    enabled,
    staleTime: QUERY_STALE_TIMES.STUDENT_SUBMISSIONS,
    refetchOnWindowFocus: false,
  });

  const notificationsQuery = useQuery({
    queryKey: queryKeys.student.notifications(uid),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !uid) throw new Error("Firestore is not initialized.");
      return fetchStudentNotificationsList(db, uid);
    },
    enabled,
    staleTime: QUERY_STALE_TIMES.STUDENT_NOTIFICATIONS,
    refetchOnWindowFocus: false,
  });

  const announcementsQuery = useQuery({
    queryKey: queryKeys.student.announcements(PRIMARY_CHALLENGE_ID),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore is not initialized.");
      return fetchPublishedAnnouncements(db, PRIMARY_CHALLENGE_ID);
    },
    enabled,
    staleTime: QUERY_STALE_TIMES.ANNOUNCEMENTS,
    refetchOnWindowFocus: false,
  });

  // Single-document real-time listener on `progress/{enrollmentId}`:
  // updates cached summary immediately and triggers targeted refetches only when
  // an administrator reviews a goal or submission.
  const lastProgressSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    const db = getFirestoreDb();
    if (!db || !enabled || !uid || !enrollmentId) return;
    lastProgressSignatureRef.current = null;

    const unsub = subscribeStudentProgress(
      db,
      enrollmentId,
      (progress) => {
        queryClient.setQueryData(queryKeys.student.progress(uid, enrollmentId), progress);
        if (!progress) return;

        const sig = `${progress.goalStatus}|${progress.verifiedDays}|${progress.rejectedDays}|${progress.pendingReviewDays}|${progress.lastReviewedAt ?? ""}`;
        if (lastProgressSignatureRef.current === null) {
          lastProgressSignatureRef.current = sig;
          return;
        }
        if (lastProgressSignatureRef.current === sig) return;

        const prevParts = lastProgressSignatureRef.current.split("|");
        lastProgressSignatureRef.current = sig;

        // Targeted invalidation — only refetch the slice that actually changed
        if (prevParts[0] !== String(progress.goalStatus)) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.student.goal(uid, enrollmentId),
          });
        }
        if (
          prevParts[1] !== String(progress.verifiedDays) ||
          prevParts[2] !== String(progress.rejectedDays) ||
          prevParts[3] !== String(progress.pendingReviewDays)
        ) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.student.submissions(uid, enrollmentId),
          });
        }
      },
      () => {
        // Ignore transient listener disconnects gracefully
      }
    );

    return () => {
      unsub();
    };
  }, [enabled, enrollmentId, queryClient, uid]);

  const data = useMemo<StudentDashboardData | undefined>(() => {
    if (
      !challengeQuery.data ||
      goalQuery.isPending ||
      submissionsQuery.isPending ||
      notificationsQuery.isPending ||
      announcementsQuery.isPending ||
      !submissionsQuery.data ||
      !notificationsQuery.data ||
      !announcementsQuery.data
    ) {
      return undefined;
    }

    return buildStudentDashboardData({
      challenge: challengeQuery.data.challenge,
      schedule: challengeQuery.data.schedule,
      enrollmentId,
      goal: goalQuery.data ?? null,
      submissions: submissionsQuery.data,
      notifications: notificationsQuery.data,
      announcements: announcementsQuery.data,
    });
  }, [
    announcementsQuery.data,
    announcementsQuery.isPending,
    challengeQuery.data,
    enrollmentId,
    goalQuery.data,
    goalQuery.isPending,
    notificationsQuery.data,
    notificationsQuery.isPending,
    submissionsQuery.data,
    submissionsQuery.isPending,
  ]);

  // Write deterministic reminder/broken-streak alerts at most once per session
  useEffect(() => {
    if (!data || !uid) return;
    const db = getFirestoreDb();
    if (!db) return;
    void ensureStudentDashboardAlerts({ db, uid, data })
      .then((wrote) => {
        if (wrote) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.student.notifications(uid),
          });
        }
      })
      .catch(() => {
        // Non-fatal alert generation failure
      });
  }, [data, queryClient, uid]);

  const isLoading =
    challengeQuery.isLoading ||
    goalQuery.isLoading ||
    submissionsQuery.isLoading ||
    notificationsQuery.isLoading ||
    announcementsQuery.isLoading;

  const isError =
    challengeQuery.isError ||
    goalQuery.isError ||
    submissionsQuery.isError ||
    notificationsQuery.isError ||
    announcementsQuery.isError;

  const error =
    challengeQuery.error ??
    goalQuery.error ??
    submissionsQuery.error ??
    notificationsQuery.error ??
    announcementsQuery.error ??
    null;

  const refetch = async () => {
    await Promise.all([
      challengeQuery.refetch(),
      goalQuery.refetch(),
      submissionsQuery.refetch(),
      notificationsQuery.refetch(),
      announcementsQuery.refetch(),
    ]);
  };

  return { data, isLoading, isError, error, refetch };
}
