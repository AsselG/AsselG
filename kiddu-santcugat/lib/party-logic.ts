/** The rules about parties, safe for the browser too. They live in lib/contexts/party/domain; the texts are in party-text.ts. */
import { mergeAnswer as merge, type Answer, type Sent } from './contexts/party/domain/answer';
import type { Guest } from './contexts/party/domain/party';

export {
  changedSince, detailChanges, MAX_GUESTS, MAX_UPDATES, partyExpired,
  type ChangeWhat, type DetailChange, type Guest, type GuestStatus, type Party, type PartyUpdate, type Sibling,
} from './contexts/party/domain/party';
export { applyAnswer, checkAnswer, MAX_SIBLINGS, NOTE_LENGTH, NOTES_LEFT_OUT, type Answer, type AnswerError, type Merged, type Sent } from './contexts/party/domain/answer';
export { parseMenu, validDate } from './contexts/party/domain/details';
export { MAX_QUESTIONS, publicQuestions, type Question } from './contexts/party/domain/question';
export { replyForm, type ReplyForm } from './contexts/party/domain/reply-form';
export { counts, foodTotals, type Counts } from './contexts/party/domain/totals';
export { mapLink, partyIcs, partyTitle } from './party-text';

/** An answer that arrives now. */
export const mergeAnswer = (a: Answer, earlier: Guest | undefined, sent: Sent, maxNotes: number) => merge(a, earlier, sent, maxNotes, Date.now());
