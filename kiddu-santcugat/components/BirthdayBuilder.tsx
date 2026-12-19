'use client';
import { useState, type FormEvent } from 'react';
import { CalendarDays, Image as ImageIcon, MapPin, PartyPopper, Sparkles, Users, Utensils } from 'lucide-react';
import ImagePicker from './ImagePicker';

type Field = 'honoree' | 'date' | 'time' | 'venue';
const REQUIRED: { name: Field; label: 'bdChild' | 'bdDate' | 'bdStart' | 'bdPlace' }[] = [
  { name: 'honoree', label: 'bdChild' }, { name: 'date', label: 'bdDate' }, { name: 'time', label: 'bdStart' }, { name: 'venue', label: 'bdPlace' },
];

/** The birthday builder: one page in steps, checked before sending so nothing typed is lost. */
export default function BirthdayBuilder({ lang, L }: { lang: string; L: Record<string, string> }) {
  const [missing, setMissing] = useState<Field[]>([]);
  function check(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget);
    const m = REQUIRED.filter((r) => !String(f.get(r.name) ?? '').trim()).map((r) => r.name);
    setMissing(m);
    if (m.length) {
      e.preventDefault();
      (e.currentTarget.elements.namedItem(m[0]) as HTMLElement | null)?.focus();
    }
  }
  const bad = (n: Field) => (missing.includes(n) ? { 'aria-invalid': true as const } : {});
  const names = REQUIRED.filter((r) => missing.includes(r.name)).map((r) => L[r.label]).join(', ');
  return (
    <form method="post" action="/api/party" encType="multipart/form-data" className="form builder" noValidate onSubmit={check} data-testid="birthday-builder">
      <input type="hidden" name="lang" value={lang} />
      {missing.length > 0 && <p className="alert danger" role="alert" data-testid="create-error">{L.bdMissing.replace('{fields}', names)}</p>}

      <fieldset className="step"><legend><span className="step-n">1</span><PartyPopper className="i" size={17} aria-hidden />{L.bdWho}</legend>
        <div className="row party-pair">
          <div className="field grow"><label htmlFor="b-honoree">{L.bdChild}</label><input id="b-honoree" name="honoree" type="text" maxLength={30} autoComplete="off" {...bad('honoree')} /></div>
          <div className="field narrow"><label htmlFor="b-age">{L.bdAge}</label><input id="b-age" name="age" type="number" min={1} max={18} inputMode="numeric" /></div>
        </div>
      </fieldset>

      <fieldset className="step"><legend><span className="step-n">2</span><CalendarDays className="i" size={17} aria-hidden />{L.bdWhen}</legend>
        <div className="field"><label htmlFor="b-date">{L.bdDate}</label><input id="b-date" name="date" type="date" {...bad('date')} /></div>
        <div className="row party-pair">
          <div className="field"><label htmlFor="b-time">{L.bdStart}</label><input id="b-time" name="time" type="time" {...bad('time')} /></div>
          <div className="field"><label htmlFor="b-end">{L.bdEnd}</label><input id="b-end" name="end" type="time" /></div>
        </div>
      </fieldset>

      <fieldset className="step"><legend><span className="step-n">3</span><MapPin className="i" size={17} aria-hidden />{L.bdWhere}</legend>
        <div className="field"><label htmlFor="b-venue">{L.bdPlace}</label><input id="b-venue" name="venue" type="text" maxLength={60} {...bad('venue')} /></div>
        <div className="field"><label htmlFor="b-address">{L.bdAddress}</label><input id="b-address" name="address" type="text" maxLength={120} /></div>
      </fieldset>

      <fieldset className="step"><legend><span className="step-n">4</span><Utensils className="i" size={17} aria-hidden />{L.bdFood}</legend>
        <div className="field"><label htmlFor="b-menu">{L.bdMenu}</label><textarea id="b-menu" name="menu" rows={3} placeholder={'Pizza\nHot dog'} /><span className="help">{L.bdMenuHelp}</span></div>
      </fieldset>

      <fieldset className="step"><legend><span className="step-n">5</span><Users className="i" size={17} aria-hidden />{L.bdGuests}</legend>
        <div className="field"><label htmlFor="b-children">{L.bdGuestList}</label><textarea id="b-children" name="children" rows={5} /><span className="help">{L.bdGuestHelp}</span></div>
      </fieldset>

      <fieldset className="step"><legend><span className="step-n">6</span><ImageIcon className="i" size={17} aria-hidden />{L.imgStep}</legend>
        <ImagePicker id="b-image" label={L.imgLabel} help={L.imgHelp} onlyPictures={L.imgOnly} removeLabel={L.imgRemove} />
      </fieldset>

      <fieldset className="step"><legend><span className="step-n">7</span><Sparkles className="i" size={17} aria-hidden />{L.bdExtra}</legend>
        <div className="field"><label htmlFor="b-message">{L.bdMessage}</label><textarea id="b-message" name="message" rows={2} maxLength={400} placeholder={L.bdMessagePh} /></div>
        <div className="field"><label htmlFor="b-host">{L.bdHost}</label><input id="b-host" name="hostName" type="text" maxLength={40} autoComplete="given-name" /></div>
        <div className="field"><label htmlFor="b-rsvp">{L.bdRsvp}</label><input id="b-rsvp" name="rsvpBy" type="date" /></div>
      </fieldset>

      <button className="btn builder-submit" type="submit"><PartyPopper className="i" size={18} aria-hidden />{L.bdCreate}</button>
    </form>
  );
}
