import { describe, expect, it } from "vitest";
import {
  computeBalancedDistributionPlan,
  selectLeastLoadedMentor,
} from "../../server/mentor-allocation";

describe("Mentor least-loaded allocation algorithm", () => {
  it("selects the active available mentor with lowest student count and rotates ties", () => {
    const mentors = [
      { uid: "m1", assignedStudentCount: 5, lastAssignedAtMs: 200, isActive: true, availableForAssignment: true },
      { uid: "m2", assignedStudentCount: 5, lastAssignedAtMs: 100, isActive: true, availableForAssignment: true },
      { uid: "m3", assignedStudentCount: 1, lastAssignedAtMs: 999, isActive: false, availableForAssignment: true },
      { uid: "m4", assignedStudentCount: 2, lastAssignedAtMs: 500, isActive: true, availableForAssignment: false },
    ];

    expect(selectLeastLoadedMentor(mentors)?.uid).toBe("m2");
  });

  it("returns null (admin fallback) when no mentors are active and available", () => {
    expect(selectLeastLoadedMentor([])).toBeNull();
    expect(
      selectLeastLoadedMentor([
        { uid: "m1", assignedStudentCount: 0, lastAssignedAtMs: 0, isActive: false, availableForAssignment: true },
      ])
    ).toBeNull();
  });

  it("never assigns a student as their own mentor", () => {
    const chosen = selectLeastLoadedMentor(
      [
        { uid: "u1", assignedStudentCount: 0, lastAssignedAtMs: 0, isActive: true, availableForAssignment: true },
        { uid: "u2", assignedStudentCount: 3, lastAssignedAtMs: 0, isActive: true, availableForAssignment: true },
      ],
      "u1"
    );
    expect(chosen?.uid).toBe("u2");
  });

  it("balances 500 students across 3 mentors into 167, 167, 166", () => {
    const studentUids = Array.from({ length: 500 }, (_, i) => `student_${String(i).padStart(3, "0")}`);
    const mentors = [
      { uid: "m1", fullName: "Mentor 1", email: "m1@test.com", currentCount: 0 },
      { uid: "m2", fullName: "Mentor 2", email: "m2@test.com", currentCount: 0 },
      { uid: "m3", fullName: "Mentor 3", email: "m3@test.com", currentCount: 0 },
    ];

    const plan = computeBalancedDistributionPlan({
      studentUids,
      mentors,
      preserveExisting: false,
      existingAssignments: new Map(),
    });

    const totals = plan.mentorCounts.map((m) => m.after).sort((a, b) => b - a);
    expect(totals).toEqual([167, 167, 166]);
    expect(plan.assignments).toHaveLength(500);
  });

  it("preserves existing assignments when allocating only unassigned students", () => {
    const existing = new Map<string, string | null>([
      ["s1", "m1"],
      ["s2", null],
      ["s3", null],
    ]);
    const plan = computeBalancedDistributionPlan({
      studentUids: ["s1", "s2", "s3"],
      mentors: [
        { uid: "m1", fullName: "Mentor 1", email: "m1@test.com", currentCount: 1 },
        { uid: "m2", fullName: "Mentor 2", email: "m2@test.com", currentCount: 0 },
      ],
      preserveExisting: true,
      existingAssignments: existing,
    });

    expect(plan.assignments).toHaveLength(2);
    expect(plan.assignments.some((a) => a.studentUid === "s1")).toBe(false);
    expect(plan.mentorCounts.find((m) => m.uid === "m2")?.after).toBe(2);
  });
});
