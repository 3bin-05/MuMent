import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import {
  buildFallbackSchedule,
  defaultChallengeSummary,
} from "@/services/challenge.defaults";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export interface PublicChallengeResponse {
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
}

/**
 * Public pages render statically with zero Firestore reads (and zero Firestore SDK bytes)
 * to preserve free-tier quotas and guarantee availability during database/auth disruptions.
 */
export function usePublicChallenge() {
  return useQuery({
    queryKey: queryKeys.public.challengeStatic,
    queryFn: async (): Promise<PublicChallengeResponse> => ({
      challenge: defaultChallengeSummary(),
      schedule: buildFallbackSchedule(),
    }),
    staleTime: Infinity,
  });
}
