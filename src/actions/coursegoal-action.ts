// Course Goal key: a per-key countdown to one specific open course goal, from
// metrics.upcomingCourseGoals (see api.ts's file header for why that list, not a separate
// CourseGoals.GetAll call, is "the courses worth offering"). Lets someone pin several different
// course-goal countdowns to different physical keys side by side. Bindable either from the
// Property Inspector's dropdown or by pressing the key itself, which cycles to the next goal -
// see onKeyUp.
import streamDeck, {
  action,
  type DialAction,
  type KeyAction,
  KeyUpEvent,
  type NeoInfobarAction,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import { StudyLifeApi } from "../api.js";
import { countdownBadgeDataUri } from "../countdownBadge.js";
import { nextCourse } from "../courseCycle.js";
import { getCachedCourses } from "../coursesCache.js";
import { onlyActive, reconcileCourse } from "../courseValidity.js";
import { getCachedMetrics } from "../metricsCache.js";
import { courseGoalKeyTitle } from "../render.js";
import { readSettings } from "../settings.js";

const POLL_MS = 60_000;

export interface CourseGoalSettings {
  /** The course this key instance tracks, picked once in the Property Inspector. */
  courseId?: number | undefined;
  [key: string]: number | undefined;
}

// v3 of the SDK added NeoInfobarAction (Stream Deck Neo) as a third member of Action<T>; this key
// has no infobar art, so refresh() below relies on isKey() to bail out of that case at runtime.
type VisibleAction =
  | DialAction<CourseGoalSettings>
  | KeyAction<CourseGoalSettings>
  | NeoInfobarAction<CourseGoalSettings>;

@action({ UUID: "com.lukislp.studylife.coursegoal" })
export class CourseGoalAction extends SingletonAction<CourseGoalSettings> {
  private readonly pollers = new Map<string, ReturnType<typeof setInterval>>();

  override onWillAppear(ev: WillAppearEvent<CourseGoalSettings>): void | Promise<void> {
    this.refresh(ev.action);
    const timer = setInterval(() => void this.refresh(ev.action), POLL_MS);
    this.pollers.set(ev.action.id, timer);
  }

  override onWillDisappear(ev: WillDisappearEvent<CourseGoalSettings>): void | Promise<void> {
    const timer = this.pollers.get(ev.action.id);
    if (timer) clearInterval(timer);
    this.pollers.delete(ev.action.id);
  }

  /**
   * A press cycles this key's own bound course through the open goals (same wraparound as
   * Switch Course's nextCourse), so the key can be configured entirely from the hardware -
   * useful on a device without an open Property Inspector handy, and the PI's course dropdown
   * (once open) reflects the change immediately via Stream Deck's own didReceiveSettings push.
   */
  override async onKeyUp(ev: KeyUpEvent<CourseGoalSettings>): Promise<void> {
    const global = await readSettings();
    if (!global.instanceUrl || !global.apiKey) {
      await ev.action.showAlert();
      return;
    }
    const api = new StudyLifeApi(global.instanceUrl, global.apiKey);
    try {
      const settings = await ev.action.getSettings();
      const metrics = await getCachedMetrics(api, Date.now());
      const goal = nextCourse(
        onlyActive(metrics.upcomingCourseGoals ?? [], await getCachedCourses(api, Date.now())),
        settings.courseId,
      );
      await ev.action.setSettings(goal === undefined ? {} : { courseId: goal.courseId });
    } catch (error) {
      streamDeck.logger.error("Course Goal: press failed", error);
      await ev.action.showAlert();
      return;
    }
    await this.refresh(ev.action);
  }

  private async refresh(target: VisibleAction): Promise<void> {
    if (!target.isKey()) return;
    const global = await readSettings();
    if (!global.instanceUrl || !global.apiKey) {
      await target.setTitle(courseGoalKeyTitle({ connected: false, configured: false }));
      // No goal at all yet - revert to the manifest's plain key art rather than leaving a
      // stale badge from whatever goal was last bound.
      await target.setImage();
      return;
    }
    const api = new StudyLifeApi(global.instanceUrl, global.apiKey);
    try {
      const settings = await target.getSettings();
      const metrics = await getCachedMetrics(api, Date.now());
      // A stored id that is no longer in the live list (server 5.0.0 re-numbered the built-in
      // programme) or is archived counts as unset: clear it and show "no course set".
      const courses = await getCachedCourses(api, Date.now());
      const reconciled = reconcileCourse(settings.courseId, courses);
      if (reconciled.stale) await target.setSettings({});
      // Unverifiable (no course list) keeps the old behaviour: show the goal if it is in the
      // upcoming list, never touching the stored id.
      const shownId = courses === undefined ? settings.courseId : reconciled.courseId;
      const goal = metrics.upcomingCourseGoals?.find((g) => g.courseId === shownId);
      await target.setTitle(
        courseGoalKeyTitle({
          connected: true,
          configured: settings.courseId !== undefined && !reconciled.stale,
          goal,
        }),
      );
      // Only a found, open goal has an honest daysLeft to badge - see countdownBadge.ts's file
      // header for why this is a day count, never a fabricated completion percentage. Unset or
      // no-longer-open reverts to the plain manifest key art instead of a stale badge.
      await target.setImage(goal === undefined ? undefined : countdownBadgeDataUri({ daysLeft: goal.daysLeft }));
    } catch (error) {
      streamDeck.logger.error("Course Goal: refresh failed", error);
      await target.showAlert();
    }
  }
}
