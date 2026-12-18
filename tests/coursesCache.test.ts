import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudyLifeApi } from "../src/api.js";
import { getCachedCourses, resetCoursesCacheForTests } from "../src/coursesCache.js";

vi.mock("@elgato/streamdeck", () => ({ default: { logger: { warn: vi.fn() } } }));

function apiWith(getCourses: () => Promise<unknown>): StudyLifeApi {
  return { getCourses } as unknown as StudyLifeApi;
}

describe("getCachedCourses", () => {
  beforeEach(() => {
    resetCoursesCacheForTests();
  });

  it("returns the loaded list, and an empty list is a real answer", async () => {
    expect(await getCachedCourses(apiWith(() => Promise.resolve([])), 0)).toEqual([]);
  });

  it("is undefined (unverifiable) when the first load fails, e.g. 403 or offline", async () => {
    expect(await getCachedCourses(apiWith(() => Promise.reject(new Error("403"))), 0)).toBeUndefined();
  });

  it("serves the cache within the TTL and the last known list after a later failure", async () => {
    const list = [{ courseId: 100001, archivedAt: null }];
    const ok = vi.fn().mockResolvedValue(list);
    expect(await getCachedCourses(apiWith(ok), 0)).toEqual(list);
    expect(await getCachedCourses(apiWith(ok), 1_000)).toEqual(list);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(await getCachedCourses(apiWith(() => Promise.reject(new Error("down"))), 120_000)).toEqual(list);
  });
});
