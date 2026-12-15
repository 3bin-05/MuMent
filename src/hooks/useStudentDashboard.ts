import { useQuery } from "@tanstack/react-query";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { useAppAuth } from "@/providers/AuthProvider";
import {
  loadStudentDashboardData,
  type StudentDashboardData,
} from "@/services/dashboard.service";

export function useStudentDashboard() {
  const { user, isAuthenticated } = useAppAuth();

  return useQuery<StudentDashboardData>({
    queryKey: ["student", "dashboard", user?.id],
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !user?.id) {
        throw new Error("Firestore is not initialized.");
      }
      return loadStudentDashboardData(db, user.id);
    },
    enabled: Boolean(isAuthenticated && user?.id),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
