/** A family's question: only the host sees it until it is answered, then everyone does. */
export interface Question { id: string; at: string; text: string; name?: string; answer?: string; answeredAt?: string }

export const MAX_QUESTIONS = 100;

export const oldestFirst = (qs: Question[]) => qs.sort((a, b) => a.at.localeCompare(b.at));
/** Questions everyone may see: answered ones, oldest first. */
export const publicQuestions = (qs: Question[]) => oldestFirst(qs.filter((q) => q.answer));
