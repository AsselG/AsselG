/** Cleaning what people type. Shared by every context; no rules about families, plans or events here. */

/** First name only: letters (any language), spaces, hyphen, apostrophe. 1–30 chars. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length < 1 || s.length > 30) return null;
  if (!/^[\p{L}][\p{L}\p{M} '’-]*$/u.test(s)) return null;
  return s;
}

/** One line of text, without control characters, cut at `max`. */
export function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Text that may have several lines, cut at `max`. */
export const cleanParagraphs = (raw: string, max: number) => raw.replace(/\r/g, '').trim().slice(0, max);

/** Keeps only allowed values, in the allowed order (so the display order never depends on the form). */
export function pickAllowed<T extends string>(raw: unknown[], allowed: readonly T[]): T[] {
  const set = new Set(raw.filter((x): x is string => typeof x === 'string'));
  return allowed.filter((a) => set.has(a));
}
