// Quick Note key: a press calls Notes.Create with a fixed Content chosen once in the Property
// Inspector, optionally tagged with a course. Stream Deck hardware has no keyboard, so this is
// deliberately a preset/macro note - not free text typed per press - see README.md's "Quick Note"
// section for that limitation spelled out for users.
import streamDeck, { action, KeyUpEvent, SingletonAction } from "@elgato/streamdeck";
import { type NewNote, StudyLifeApi } from "../api.js";
import { reconcileCourse } from "../courseValidity.js";
import { getCachedMetrics } from "../metricsCache.js";
import { noteTitle } from "../noteTitle.js";
import { readSettings } from "../settings.js";

export interface QuickNoteSettings {
  /** The preset note text, written once at configure time. */
  content?: string | undefined;
  /** Optional course to tag the note with, picked from metrics.upcomingCourseGoals. */
  courseId?: number | undefined;
  [key: string]: string | number | undefined;
}

@action({ UUID: "com.lukislp.studylife.quicknote" })
export class QuickNoteAction extends SingletonAction<QuickNoteSettings> {
  override async onKeyUp(ev: KeyUpEvent<QuickNoteSettings>): Promise<void> {
    const global = await readSettings();
    if (!global.instanceUrl || !global.apiKey) {
      await ev.action.showAlert();
      return;
    }
    const content = ev.payload.settings.content?.trim();
    if (!content) {
      streamDeck.logger.warn("Quick Note: pressed with no preset text configured");
      await ev.action.showAlert();
      return;
    }
    const api = new StudyLifeApi(global.instanceUrl, global.apiKey);
    const courseId = await this.usableCourseId(api, ev);
    const note: NewNote = {
      title: noteTitle(content),
      content,
      ...(courseId === undefined ? {} : { courseId }),
    };
    try {
      await api.createNote(note);
      if (ev.action.isKey()) await ev.action.showOk();
    } catch (error) {
      streamDeck.logger.error("Quick Note: create failed", error);
      await ev.action.showAlert();
    }
  }

  /** The per-key course, only when the live list proves it still usable. A stale id (server 5.0.0
   *  re-numbering, archived course) is cleared from the key's settings and the note is saved
   *  untagged; an unverifiable id (list not loadable) is not sent either, so the server never
   *  refuses the whole note over its tag. */
  private async usableCourseId(api: StudyLifeApi, ev: KeyUpEvent<QuickNoteSettings>): Promise<number | undefined> {
    const stored = ev.payload.settings.courseId;
    if (stored === undefined) return undefined;
    try {
      const metrics = await getCachedMetrics(api, Date.now());
      const reconciled = reconcileCourse(stored, metrics.upcomingCourseGoals);
      if (reconciled.stale) await ev.action.setSettings({ ...ev.payload.settings, courseId: undefined });
      return reconciled.courseId;
    } catch (error) {
      streamDeck.logger.warn("Quick Note: could not validate the course, saving untagged", error);
      return undefined;
    }
  }
}
