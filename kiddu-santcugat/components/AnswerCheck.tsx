'use client';
import { useEffect, useRef, useState } from 'react';

type Problem = 'food' | 'child' | 'sibling' | 'status' | 'note';

/**
 * The error message above the answer form. It also checks the form before sending, so a forgotten food choice does
 * not cost the family the allergy note they typed. The server checks again (and is the only check without JavaScript).
 */
export default function AnswerCheck({ formId, initial, messages, notSent }: { formId: string; initial?: Problem; messages: Record<Problem, string>; notSent: string }) {
  const [problem, setProblem] = useState<Problem | undefined>(initial);
  const [lost, setLost] = useState(!!initial); // the page was loaded again: what they typed is gone
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const check = (e: SubmitEvent) => {
      const f = new FormData(form), text = (k: string) => String(f.get(k) ?? '').trim();
      const foods = f.getAll('sibFood').map(String), menu = !!form.elements.namedItem('food');
      const coming = text('status') === 'yes';
      const sibling = f.getAll('sibName').some((n, i) => (String(n).trim() ? menu && !foods[i] : !!foods[i]));
      const found: Problem | undefined = text('guest') === 'new' && !text('newChild') ? 'child' : coming && menu && !text('food') ? 'food' : coming && sibling ? 'sibling' : undefined;
      if (!found) return;
      e.preventDefault();
      setProblem(found); setLost(false);
      requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'center' }));
    };
    form.addEventListener('submit', check);
    return () => form.removeEventListener('submit', check);
  }, [formId]);
  return (
    <div ref={box}>
      {problem && <p className="alert danger" role="alert" data-testid="party-error">{messages[problem]}</p>}
      {problem && lost && <p className="alert warn" data-testid="party-not-sent">{notSent}</p>}
    </div>
  );
}
