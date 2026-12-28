'use client';
import { useEffect, useRef, useState } from 'react';
import { CakeSlice, Check, Lock, Pizza, RotateCcw, Sparkles, Tent, Trees, Utensils } from 'lucide-react';
import { INTRO, UNREAD } from '@/lib/intro-text';
import type { Lang } from '@/lib/types';

/** How long the chat stays on screen before it tidies itself for visitors who do not tap (ms). */
const AUTO_TIDY = 6500;
const COMING = 12, PIZZA = 7, PASTA = 5; // an invented party

/**
 * What a new visitor sees above the map: a class chat about a birthday that one tap turns into one Kiddu card.
 * Families Kiddu already knows on this phone go straight to their events and the map (app/[lang]/page.tsx).
 * Everything here is made up and stays in the browser: no fields, no cookies, no requests.
 */
export default function Intro({ lang, days }: { lang: Lang; days: number }) {
  const d = INTRO[lang];
  const [tidy, setTidy] = useState(false);
  const [touched, setTouched] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (touched || tidy || !stage.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const seen = new IntersectionObserver(([e]) => { clearTimeout(id); if (e.isIntersecting) id = setTimeout(() => setTidy(true), AUTO_TIDY); }, { threshold: 0.5 });
    seen.observe(stage.current);
    return () => { clearTimeout(id); seen.disconnect(); };
  }, [touched, tidy]);
  const flip = (to: boolean) => { setTouched(true); setTidy(to); };

  return (
    <div className="intro" data-testid="intro">
      <section className="intro-hero">
        <div className="intro-copy">
          <p className="live">{d.eyebrow}</p>
          <h1>{d.title} <span className="grad-text">{d.titleAccent}</span></h1>
          <p className="intro-lead">{d.lead}</p>
          <div className="intro-cta">
            <a className="btn" href={`/${lang}/create/birthday`} data-testid="intro-create"><CakeSlice className="i" size={18} aria-hidden />{d.create}</a>
            <a className="btn secondary" href="#explore" data-testid="intro-explore">{d.explore}</a>
          </div>
          <p className="note">{d.noAccount}</p>
        </div>

        <div ref={stage} className={`stage${tidy ? ' tidy' : ''}`} data-testid="intro-stage" data-tidy={tidy}>
          <div className="stage-top"><span>{tidy ? d.cardTitle : d.chatName}</span><span className="stage-badge">{tidy ? <Check size={15} aria-hidden /> : UNREAD}</span></div>
          <div className="stage-body">
            <div className="chat" aria-hidden="true">
              {d.chat.map((m, i) => <p key={m} className={i % 3 === 1 ? 'mine' : undefined} style={{ '--i': i } as React.CSSProperties}>{m}</p>)}
            </div>
            <div className="answer" role="status">
              {tidy && (
                <div className="answer-card" data-testid="intro-card">
                  <p className="answer-when">{d.when}</p>
                  <p className="answer-big"><strong>{COMING}</strong> {d.coming}</p>
                  <ul>
                    <li><Pizza size={18} aria-hidden /><strong>{PIZZA}</strong> {d.pizza}</li>
                    <li><Utensils size={18} aria-hidden /><strong>{PASTA}</strong> {d.pasta}</li>
                    <li className="wide"><Lock size={18} aria-hidden />{d.allergy}</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
          <button type="button" className={`stage-btn${tidy ? ' again' : ''}`} onClick={() => flip(!tidy)} data-testid="intro-tidy">
            {tidy ? <RotateCcw size={17} aria-hidden /> : <Sparkles size={18} aria-hidden />}{tidy ? d.again : d.tidy}
          </button>
        </div>
      </section>

      <section className="intro-in">
        <h2>{d.whoTitle} <span className="grad-text">{d.whoAccent}</span></h2>
        <ul>
          <li><a href={`/${lang}/create/birthday`}><span className="template-icon t-party"><CakeSlice size={22} aria-hidden /></span><span><strong>{d.party}</strong><span>{d.partyText}</span></span></a></li>
          <li><a href="#explore"><span className="template-icon t-party"><Trees size={22} aria-hidden /></span><span><strong>{d.plan}</strong><span>{d.planText}</span></span></a></li>
          <li><a href={`/${lang}/casals`}><span className="template-icon t-party"><Tent size={22} aria-hidden /></span><span><strong>{d.casal}</strong><span>{d.casalText}</span></span></a></li>
        </ul>
      </section>

      <section className="panel intro-forget">
        <h2>{d.forget}</h2>
        <p>{d.forgetText(days)}</p>
        <p><a className="link" href={`/${lang}/privacy`} data-testid="intro-privacy">{d.forgetLink}</a></p>
      </section>
    </div>
  );
}
