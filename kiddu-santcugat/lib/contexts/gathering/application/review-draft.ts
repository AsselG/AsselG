import type { Theme } from '../../../types';
import { cleanText } from '../../shared/input';
import { differences } from '../domain/differences';
import { ChangedError, decide, PublishError, seenOf } from '../domain/draft';
import { revise, type Refusal, type RevisionForm } from '../domain/revision';
import type { Place } from '../domain/venues';
import type { DraftRepository } from '../ports';
import type { EditorDecisions } from './editor';

/** What happened to the editor's click. `saved` with a reason: the edits are kept, but it is not public yet. */
export type ReviewOutcome =
  | { kind: 'missing' } | { kind: 'rejected' } | { kind: 'published' }
  | { kind: 'saved'; but?: 'cancelled' | 'location' }
  /** Somebody or something changed the draft since the page was opened; nothing was saved. */
  | { kind: 'changed' }
  /** live: a published event cannot be edited silently · cancelled, location: it cannot be published like this */
  | { kind: 'refused'; why: Refusal | 'reason' | 'live' | 'cancelled' | 'location' };

interface Needs {
  drafts: DraftRepository; decisions: EditorDecisions;
  /** Asked for each click: what the site knows now. */
  setting: () => { places: Place[]; themes: Theme[]; areaName: string };
}

/** The review page's buttons: save the edits, publish, or reject with a reason. */
export function reviewDraft({ drafts, decisions, setting }: Needs) {
  return async (id: string, form: RevisionForm, now: string): Promise<ReviewOutcome> => {
    const refused = (why: (ReviewOutcome & { kind: 'refused' })['why']): ReviewOutcome => ({ kind: 'refused', why });
    const d = await drafts.get(id);
    if (!d) return { kind: 'missing' };
    const action = form.get('action');
    if (action === 'reject') {
      const reason = cleanText(form.get('reason'), 200);
      if (!reason) return refused('reason');
      await decisions.rejectDraft(d, reason, now);
      return { kind: 'rejected' };
    }

    // The page may have been open since before the morning job, or another editor was faster: never decide on what they did not see.
    const read = JSON.stringify(d);
    if (form.get('seen') !== seenOf(d)) return { kind: 'changed' };
    const save = async (but?: 'cancelled' | 'location'): Promise<ReviewOutcome> => {
      decide(d);
      return (await drafts.replace(d.id, d, read)) ? { kind: 'saved', but } : { kind: 'changed' };
    };
    // Families keep seeing the published version until it is published again: a silent draft would mislead the editor.
    const publishing = action === 'publish', wasLive = d.status === 'published';
    if (!publishing && wasLive) return refused('live');

    const { places, themes, areaName } = setting();
    const why = revise(d, form, { differences: differences(d, places), places, themes, areaName, publishing });
    if (why) return refused(why);
    d.edited = true; d.updatedAt = now;
    if (d.item.lat != null) d.issues = d.issues.filter((x) => !x.startsWith('Location unknown'));
    if (!publishing) return save();

    if ((d.cancelledBy?.length || d.status === 'withdrawn') && form.get('confirm') !== 'yes') return wasLive ? refused('cancelled') : save('cancelled');
    if (d.item.lat == null) return wasLive ? refused('location') : save('location');
    d.confirmed = d.cancelledBy?.length ? true : undefined;
    try { await decisions.publishDraft(d, 'editor', now, read); }
    catch (e) {
      if (e instanceof ChangedError) return { kind: 'changed' };
      if (e instanceof PublishError) return refused('location');
      throw e;
    }
    return { kind: 'published' };
  };
}
