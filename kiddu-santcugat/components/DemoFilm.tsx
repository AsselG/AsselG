'use client';
import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

/** The demo film, without sound. It starts by itself when it is on screen, except for people who asked for less motion or less data. */
export default function DemoFilm({ src, poster, play, pause, about }: { src: string; poster: string; play: string; pause: string; about: string }) {
  const film = useRef<HTMLVideoElement>(null), chose = useRef(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const v = film.current, saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!v || saving || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new IntersectionObserver(([e]) => { if (chose.current) return; if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.4 });
    seen.observe(v);
    return () => seen.disconnect();
  }, []);
  const flip = () => { const v = film.current; if (!v) return; chose.current = true; if (v.paused) v.play().catch(() => {}); else v.pause(); };
  return (
    <div className="film" data-testid="film" data-on={on}>
      <video ref={film} src={src} poster={poster} muted loop playsInline preload="none" width={720} height={1280} aria-label={about} onPlay={() => setOn(true)} onPause={() => setOn(false)} />
      <button type="button" onClick={flip} aria-label={on ? pause : play} data-testid="film-button">
        {on ? <span className="film-pause"><Pause size={20} aria-hidden /></span> : <span className="film-play"><Play size={20} fill="currentColor" aria-hidden />{play}</span>}
      </button>
    </div>
  );
}
