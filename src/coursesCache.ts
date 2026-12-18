// Short-lived, plugin-wide cache for the real course catalogue (GET /api/courses), used only to
// validate stored course ids - see courseValidity.ts for why Metrics.GetSummary cannot do that.
// A module-level singleton for the same reason as metricsCache.ts: one connection per plugin.
import type { StudyLifeApi } from "./api.js";
import type { CourseRef } from "./courseValidity.js";
import streamDeck from "@elgato/streamdeck";

const TTL_MS = 60_000;

let cached: { value: CourseRef[]; expiresAt: number } | undefined;

/**
 * The course catalogue, or undefined when it cannot be loaded (network error, or the connection
 * lacks the Courses.GetAll permission). Callers treat undefined as "unverifiable": never clear a
 * stored course, never send it. An empty array is a real answer (no active programme).
 */
export async function getCachedCourses(api: StudyLifeApi, now: number): Promise<CourseRef[] | undefined> {
  if (cached && cached.expiresAt > now) return cached.value;
  try {
    const value = await api.getCourses();
    cached = { value, expiresAt: now + TTL_MS };
    return value;
  } catch (error) {
    streamDeck.logger.warn("Could not load the course list; stored courses stay unverified", error);
    return cached?.value;
  }
}

/** Test-only reset so cases don't leak state into each other via the module-level cache. */
export function resetCoursesCacheForTests(): void {
  cached = undefined;
}
