'use client';
import { useEffect, useRef, useState } from 'react';
import { cleanName } from '@/lib/social-logic';

type Problem = 'food' | 'child' | 'sibling' | 'status' | 'name' | 'many';
/** After this long Send works again, in case the connection failed. */
const SEND_AGAIN_MS = 10_000;

/**
 * The error message above the answer form. It also checks the form before sending, with the server's own rules, so a
 * forgotten food choice or an odd sign in a name does not cost the family the allergy note they typed; and it lets one
 * tap on Send go through. The server checks again (and is the only check without JavaScript).
 */
export default function AnswerCheck({ formId, initial, messages, notSent }: { formId: string; initial?: Problem; messages: Record<Problem, string>; notSent: string }) {
  const [problem, setProblem] = useState<Problem | undefined>(initial);
  const [lost, setLost] = useState(!!initial); // the page was loaded again: what they typed is gone
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    let sentAt = 0;
    const check = (e: SubmitEvent) => {
      if (Date.now() - sentAt < SEND_AGAIN_MS) return e.preventDefault(); // a double tap
      const f = new FormData(form), text = (k: string) => String(f.get(k) ?? '').trim();
      const foods = f.getAll('sibFood').map(String), names = f.getAll('sibName').map((n) => String(n).trim()), menu = !!form.elements.namedItem('food');
      const coming = text('status') === 'yes', isNew = text('guest') === 'new';
      const typed = [isNew ? text('newChild') : '', text('parent'), ...(coming ? names : [])].filter(Boolean);
      const found: Problem | undefined = isNew && !text('newChild') ? 'child'
        : typed.some((n) => !cleanName(n)) ? 'name'
        : coming && menu && !text('food') ? 'food'
        : coming && names.some((n, i) => (n ? menu && !foods[i] : !!foods[i])) ? 'sibling' : undefined;
      if (!found) { sentAt = Date.now(); return; }
      e.preventDefault();
      setProblem(found); setLost(false);
      requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'center' }));
    };
    const back = () => { sentAt = 0; }; // the page is shown again with the back button
    form.addEventListener('submit', check);
    window.addEventListener('pageshow', back);
    return () => { form.removeEventListener('submit', check); window.removeEventListener('pageshow', back); };
  }, [formId]);
  return (
    <div ref={box}>
      {problem && <p className="alert danger" role="alert" data-testid="party-error">{messages[problem]}</p>}
      {problem && lost && <p className="alert warn" data-testid="party-not-sent">{notSent}</p>}
    </div>
  );
}
