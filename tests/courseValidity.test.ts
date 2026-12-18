import { describe, expect, it } from "vitest";
import { type CourseRef, isActiveCourse, onlyActive, reconcileCourse } from "../src/courseValidity.js";

function course(courseId: number, archivedAt?: string | null): CourseRef {
  return { courseId, ...(archivedAt === undefined ? {} : { archivedAt }) };
}

describe("isActiveCourse", () => {
  it("treats missing, null and empty archivedAt as active", () => {
    expect(isActiveCourse(course(1))).toBe(true);
    expect(isActiveCourse(course(1, null))).toBe(true);
    expect(isActiveCourse(course(1, ""))).toBe(true);
    expect(isActiveCourse(course(1, "2026-12-01T00:00:00Z"))).toBe(false);
  });
});

describe("reconcileCourse", () => {
  const catalogue = [course(100001), course(100002, "2026-12-01T00:00:00Z"), course(100003, null)];

  it("keeps a stored id present and active in the catalogue", () => {
    expect(reconcileCourse(100001, catalogue)).toEqual({ courseId: 100001, stale: false });
    expect(reconcileCourse(100003, catalogue)).toEqual({ courseId: 100003, stale: false });
  });

  it("keeps a valid course even when it has no upcoming goal (the catalogue, not goals, decides)", () => {
    expect(reconcileCourse(100003, [course(100003)])).toEqual({ courseId: 100003, stale: false });
  });

  it("flags a pre-5.0.0 id (1-62) that the catalogue no longer contains", () => {
    expect(reconcileCourse(17, catalogue)).toEqual({ courseId: undefined, stale: true });
  });

  it("flags an archived course as stale", () => {
    expect(reconcileCourse(100002, catalogue)).toEqual({ courseId: undefined, stale: true });
  });

  it("flags any stored id as stale when there is no active programme (empty list)", () => {
    expect(reconcileCourse(100001, [])).toEqual({ courseId: undefined, stale: true });
  });

  it("is not stale and sends nothing when no id is stored", () => {
    expect(reconcileCourse(undefined, catalogue)).toEqual({ courseId: undefined, stale: false });
  });

  it("never sends, but never declares stale either, while the catalogue is unknown", () => {
    expect(reconcileCourse(100001, undefined)).toEqual({ courseId: undefined, stale: false });
  });
});

describe("onlyActive", () => {
  const goals = [{ courseId: 100001 }, { courseId: 100002 }, { courseId: 100009 }];

  it("drops archived and unknown courses from the offered list", () => {
    const catalogue = [course(100001), course(100002, "2026-12-01T00:00:00Z")];
    expect(onlyActive(goals, catalogue)).toEqual([{ courseId: 100001 }]);
  });

  it("leaves the list untouched when the catalogue could not be loaded", () => {
    expect(onlyActive(goals, undefined)).toEqual(goals);
  });
});
