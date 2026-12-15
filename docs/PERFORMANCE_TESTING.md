# µMENT — Performance & Firestore Usage Planning

## Target Workload
- 500 students + 500 concurrent public visitors (1,000 peak concurrent, 1,500 stress target).
- Up to 15,000 submissions over 30 days (~500/day).

## Firestore Read/Write Budget Analysis
- **Public Visitors (500–1,000)**: **0 Firestore reads** (static Cloudflare CDN assets + optional cached `/api/challenge` or single-doc read only when visiting `/status`).
- **Student Dashboard**:
  - Reads: `users/{uid}` (1 listener), `enrollments/{id}` (1 doc), `personalGoals/{id}` (1 listener), `submissions` where `enrollmentId == id` (`limit(30)` = max 30 docs), `notifications` (`limit(10)`).
  - With 500 students × 3 dashboard opens/day using bounded queries & 5-minute TanStack Query cache (`staleTime`): ~10,000–25,000 reads/day (within Spark 50,000 reads/day for light usage, **Blaze contingency recommended** once 500 students + 10 admins actively review all day).
- **Admin Dashboard**:
  - Uses bounded pagination (`limit(25)`), `getCountFromServer()` aggregations, and indexed prefix search (`searchTokens` `array-contains`) rather than fetching entire collections.
- **Billing Note**: Spark free plan caps Firestore at **50,000 reads/day** and **20,000 writes/day**, and Firebase Auth caps new account creation at **100 accounts/hour/IP** (college Wi-Fi shared IP risk). Documented in `docs/PRODUCTION_READINESS_REPORT.md`: open registration early and plan a Blaze contingency + Firebase quota increase request prior to Day 1.
