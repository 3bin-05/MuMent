import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export interface PublicChallengeResponse {
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
  serverTimeMs: number;
}

/**
 * Fetches optional challenge dates/hashtags for public pages.
 * Fails gracefully so public pages remain 100% functional even if Turso/API is unavailable.
 */
export function usePublicChallenge() {
  return useQuery({
    queryKey: ["public", "challenge"],
    queryFn: () => apiFetch<PublicChallengeResponse>("/api/challenge"),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
