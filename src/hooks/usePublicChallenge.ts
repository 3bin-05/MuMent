import { useQuery } from "@tanstack/react-query";
import { buildFallbackSchedule, defaultChallengeSummary } from "@/services/challenge.service";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export interface PublicChallengeResponse {
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
}

/**
 * Public pages render statically with zero Firestore reads to preserve free-tier quotas
 * and guarantee availability during database/auth disruptions.
 */
export function usePublicChallenge() {
  return useQuery({
    queryKey: ["public", "challenge", "static"],
    queryFn: async (): Promise<PublicChallengeResponse> => ({
      challenge: defaultChallengeSummary(),
      schedule: buildFallbackSchedule(),
    }),
    staleTime: Infinity,
  });
}
