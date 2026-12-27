import { useQuery } from "@tanstack/react-query";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { QUERY_GC_TIMES, QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import {
  fetchChallengeAndSchedule,
  PRIMARY_CHALLENGE_ID,
} from "@/services/challenge.service";

/**
 * Shared cached query for the active challenge metadata + 30-day schedule (31 docs).
 * Cached for 30 minutes across student and admin pages instead of re-reading on every mount.
 */
export function useChallengeSchedule(challengeId = PRIMARY_CHALLENGE_ID) {
  return useQuery({
    queryKey: queryKeys.challenge.schedule(challengeId),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore is not initialized.");
      return fetchChallengeAndSchedule(db);
    },
    staleTime: QUERY_STALE_TIMES.CHALLENGE_SCHEDULE,
    gcTime: QUERY_GC_TIMES.LONG,
    refetchOnWindowFocus: false,
  });
}
