import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// course-picker.js is a plain browser script (global function, no exports) - load it with a
// minimal fake DOM instead of adding a module system to the Property Inspector.
interface FakeOption {
  value: string;
  textContent: string;
}
class FakeSelect {
  options: FakeOption[] = [];
  value = "";
  set innerHTML(_: string) {
    this.options = [];
  }
  appendChild(o: FakeOption): void {
    this.options.push(o);
  }
}
const source = readFileSync(
  new URL("../com.lukislp.studylife.sdPlugin/ui/course-picker.js", import.meta.url),
  "utf8",
);
const populate = new Function(
  "document",
  `${source}\nreturn populateCourseSelect;`,
)({ createElement: () => ({ value: "", textContent: "" }) }) as (
  select: FakeSelect,
  goals: unknown[],
  allowEmpty: boolean,
) => number;

describe("populateCourseSelect", () => {
  it("hides archived courses and returns how many courses were offered", () => {
    const select = new FakeSelect();
    const offered = populate(
      select,
      [
        { courseId: 100001, courseName: "Active" },
        { courseId: 100002, courseName: "Archived", archivedAt: "2026-12-01T00:00:00Z" },
      ],
      true,
    );
    expect(offered).toBe(1);
    expect(select.options.map((o) => o.value)).toEqual(["", "100001"]);
  });

  it("returns 0 for an empty list so the inspector can show a clear message", () => {
    expect(populate(new FakeSelect(), [], false)).toBe(0);
    expect(populate(new FakeSelect(), [{ courseId: 1, courseName: "x", archivedAt: "2026-01-01" }], true)).toBe(0);
  });
});
