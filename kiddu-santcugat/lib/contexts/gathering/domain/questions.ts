/** Questions to the editor are kept among a draft's issues. An event with an open question is never published by itself. */
interface HasIssues { issues: string[] }

/** Issues that ask the editor to look again; publishing answers them. */
export const ASK = 'Check: ';
/** The question "the source changed": asked by the daily job, answered when the editor saves or publishes. */
export const CHANGED = 'changed at the source after you decided';
export const SECOND = 'a second entry on the same day with the same or a similar title says "cancelled"';

export const QUESTIONS = {
  changed: CHANGED,
  second: SECOND,
  split: 'one page said cancelled or no longer lists it; another page still does',
  back: 'the source had taken it off and lists it again',
  unread: 'its source is no longer read, so nobody would notice a change or a cancellation',
  gone: 'its source no longer lists it',
  web: 'read from a web page, not from the town hall\'s feed',
  reread: 'its source was not read for a while and is read again; publish it if it still takes place',
};
export type Question = keyof typeof QUESTIONS;

export const isQuestion = (issue: string) => issue.startsWith(ASK);
const isAbout = (kind: Question) => (issue: string) => issue.startsWith(ASK + QUESTIONS[kind]);

export const asked = (d: HasIssues, kind: Question) => d.issues.some(isAbout(kind));
export const answer = (d: HasIssues, kind: Question) => { d.issues = d.issues.filter((x) => !isAbout(kind)(x)); };
/** Each kind replaces only itself: a new question never hides an older one that is still open. */
export const ask = (d: HasIssues, kind: Question, more = '') => { answer(d, kind); d.issues.push(ASK + QUESTIONS[kind] + more); };
