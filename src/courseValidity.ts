// Pure helpers that decide whether a stored course id (per-key setting or the plugin-wide
// "current course") can still be sent to the server. Server 5.0.0 turned the built-in programme
// into a per-user copy: ids 1-62 became ids > 100000, writes naming an old id are refused, and a
// course can be archived (archivedAt set), after which new sessions/notes for it are refused with
// 400. A stored id is therefore only usable while it is present in the real course list
// (GET /api/courses, the active programme's courses) and not archived; anything else is treated
// as "no course set" so the user re-picks one.
//
// The list MUST be the course catalogue, never Metrics.GetSummary's upcomingCourseGoals: that is
// only open goals with a target date, capped at 5, and has no archivedAt - a perfectly valid
// course without an upcoming goal would wrongly look stale.

/** The slice of a course this plugin needs: its id and whether it is archived. */
export interface CourseRef {
  courseId: number;
  /** Set once the course is archived; null/undefined/"" = active. */
  archivedAt?: string | null | undefined;
}

/** True when the course is not archived. */
export function isActiveCourse(course: CourseRef): boolean {
  return course.archivedAt === undefined || course.archivedAt === null || course.archivedAt === "";
}

/**
 * Narrows `items` (e.g. the upcoming-goal list a picker offers) to active courses. `courses`
 * undefined means the catalogue could not be loaded: nothing can be proven archived, so `items`
 * is returned unchanged rather than hiding everything.
 */
export function onlyActive<T extends { courseId: number }>(
  items: readonly T[],
  courses: readonly CourseRef[] | undefined,
): T[] {
  if (courses === undefined) return [...items];
  const active = new Set(courses.filter(isActiveCourse).map((c) => c.courseId));
  return items.filter((i) => active.has(i.courseId));
}

export interface ReconciledCourse {
  /** The id that is safe to send, or undefined when nothing is set, unverifiable or stale. */
  courseId: number | undefined;
  /** True only when an id was stored and a successfully loaded course list proves it unusable
   *  (absent or archived) - the caller should clear the stored value. Never true while the list
   *  is unknown. */
  stale: boolean;
}

/**
 * Checks a stored id against the course list. `courses` undefined means the list could not be
 * loaded (offline, error, missing permission): the stored id is then neither trusted nor
 * declared stale - `courseId` is undefined (so it is never sent) but `stale` stays false, so a
 * transient failure never wipes the user's configuration. An empty list (no active programme)
 * is a successful answer and makes every stored id stale.
 */
export function reconcileCourse(storedId: number | undefined, courses: readonly CourseRef[] | undefined): ReconciledCourse {
  if (storedId === undefined || courses === undefined) return { courseId: undefined, stale: false };
  const usable = courses.some((c) => c.courseId === storedId && isActiveCourse(c));
  return usable ? { courseId: storedId, stale: false } : { courseId: undefined, stale: true };
}
