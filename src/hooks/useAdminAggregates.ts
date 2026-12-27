import { useQuery } from "@tanstack/react-query";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useChallengeSchedule } from "@/hooks/useChallengeSchedule";
import { fetchAdminParticipantAggregates } from "@/services/admin.service";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";

/**
 * Shared cached participant aggregate hook reused across Admin Overview,
 * Participants Directory, Consistency Monitor, Eligibility, and Reports pages.
 * Eliminates 5x redundant scans when navigating between admin tabs.
 */
export function useAdminAggregates(challengeId = PRIMARY_CHALLENGE_ID) {
  const challengeQuery = useChallengeSchedule(challengeId);

  return useQuery({
    queryKey: queryKeys.admin.aggregates(challengeId),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore not initialized.");
      return fetchAdminParticipantAggregates(db, {
        challengeBundle: challengeQuery.data,
      });
    },
    enabled: Boolean(challengeQuery.data),
    staleTime: QUERY_STALE_TIMES.ADMIN_AGGREGATES,
    refetchOnWindowFocus: false,
  });
}
