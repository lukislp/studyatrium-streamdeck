import { describe, expect, it } from "vitest";
import type { UpcomingGoal } from "../src/api.js";
import { activeGoals, isActiveCourse, reconcileCourse } from "../src/courseValidity.js";

function goal(courseId: number, archivedAt?: string | null): UpcomingGoal {
  return {
    courseId,
    courseName: `Course ${String(courseId)}`,
    targetDate: "2026-10-01T00:00:00",
    daysLeft: 5,
    ...(archivedAt === undefined ? {} : { archivedAt }),
  };
}

describe("isActiveCourse / activeGoals", () => {
  it("treats missing, null and empty archivedAt as active", () => {
    expect(isActiveCourse(goal(1))).toBe(true);
    expect(isActiveCourse(goal(1, null))).toBe(true);
    expect(isActiveCourse(goal(1, ""))).toBe(true);
  });

  it("drops archived courses", () => {
    const goals = [goal(100001), goal(100002, "2026-12-01T00:00:00Z"), goal(100003, null)];
    expect(activeGoals(goals).map((g) => g.courseId)).toEqual([100001, 100003]);
  });
});

describe("reconcileCourse", () => {
  const live = [goal(100001), goal(100002, "2026-12-01T00:00:00Z")];

  it("keeps a stored id that is present and active", () => {
    expect(reconcileCourse(100001, live)).toEqual({ courseId: 100001, stale: false });
  });

  it("flags a pre-5.0.0 id (1-62) that the live list no longer contains", () => {
    expect(reconcileCourse(17, live)).toEqual({ courseId: undefined, stale: true });
  });

  it("flags an archived course as stale", () => {
    expect(reconcileCourse(100002, live)).toEqual({ courseId: undefined, stale: true });
  });

  it("flags any stored id as stale when the programme is empty", () => {
    expect(reconcileCourse(100001, [])).toEqual({ courseId: undefined, stale: true });
  });

  it("is not stale and sends nothing when no id is stored", () => {
    expect(reconcileCourse(undefined, live)).toEqual({ courseId: undefined, stale: false });
  });

  it("never sends, but never declares stale either, while the live list is unknown", () => {
    expect(reconcileCourse(100001, undefined)).toEqual({ courseId: undefined, stale: false });
  });
});
