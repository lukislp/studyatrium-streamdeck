// Pure helpers that decide whether a stored course id (per-key setting or the plugin-wide
// "current course") can still be sent to the server. Server 5.0.0 turned the built-in programme
// into a per-user copy: ids 1-62 became ids > 100000, writes naming an old id are refused, and a
// course can be archived (archivedAt set), after which new sessions/notes for it are refused with
// 400. A stored id is therefore only usable while it is present in the live course list and not
// archived; anything else is treated as "no course set" so the user re-picks one.
import type { UpcomingGoal } from "./api.js";

/** True when the goal's course is not archived (a missing or null `archivedAt` means active). */
export function isActiveCourse(goal: UpcomingGoal): boolean {
  return goal.archivedAt === undefined || goal.archivedAt === null || goal.archivedAt === "";
}

/** The goals a user may pick or that a stored id may refer to: archived courses are dropped. */
export function activeGoals(goals: readonly UpcomingGoal[]): UpcomingGoal[] {
  return goals.filter(isActiveCourse);
}

export interface ReconciledCourse {
  /** The id that is safe to send, or undefined when nothing is set or the stored id is stale. */
  courseId: number | undefined;
  /** True only when an id was stored and the live list proves it unusable - the caller should
   *  clear the stored value. Never true while the live list is unknown. */
  stale: boolean;
}

/**
 * Checks a stored id against the live course list. `liveGoals` undefined means the list could
 * not be loaded (offline, endpoint without the field): the stored id is then neither trusted nor
 * declared stale - `courseId` is undefined (so it is never sent) but `stale` stays false, so a
 * transient failure never wipes the user's configuration.
 */
export function reconcileCourse(
  storedId: number | undefined,
  liveGoals: readonly UpcomingGoal[] | undefined,
): ReconciledCourse {
  if (storedId === undefined) return { courseId: undefined, stale: false };
  if (liveGoals === undefined) return { courseId: undefined, stale: false };
  const usable = activeGoals(liveGoals).some((g) => g.courseId === storedId);
  return usable ? { courseId: storedId, stale: false } : { courseId: undefined, stale: true };
}
