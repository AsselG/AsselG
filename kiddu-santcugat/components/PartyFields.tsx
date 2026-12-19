import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/types';
import type { Party } from '@/lib/party-logic';

/** Form fields for a party's details (editor create and host edit share them). */
export default function PartyFields({ p, lang, menuRequired = false }: { p?: Party; lang: Lang; menuRequired?: boolean }) {
  return (
    <>
      <div className="row party-pair">
        <div className="field"><label htmlFor="honoree">{t(lang, 'pfHonoree')}</label><input id="honoree" name="honoree" type="text" required maxLength={30} defaultValue={p?.honoree} /></div>
        <div className="field"><label htmlFor="age">{t(lang, 'pfAge')}</label><input id="age" name="age" type="number" min={1} max={18} defaultValue={p?.age} /></div>
      </div>
      <div className="field"><label htmlFor="hostName">{t(lang, 'pfHostName')}</label><input id="hostName" name="hostName" type="text" maxLength={40} defaultValue={p?.hostName} /></div>
      <div className="row party-pair">
        <div className="field"><label htmlFor="date">{t(lang, 'bdDate')}</label><input id="date" name="date" type="date" required defaultValue={p?.start.slice(0, 10)} /></div>
        <div className="field"><label htmlFor="time">{t(lang, 'bdStart')}</label><input id="time" name="time" type="time" required defaultValue={p?.start.slice(11)} /></div>
        <div className="field"><label htmlFor="end">{t(lang, 'bdEnd')}</label><input id="end" name="end" type="time" defaultValue={p?.end} /></div>
      </div>
      <div className="field"><label htmlFor="venue">{t(lang, 'bdPlace')}</label><input id="venue" name="venue" type="text" required maxLength={60} defaultValue={p?.venue} /></div>
      <div className="field"><label htmlFor="address">{t(lang, 'pfAddress')}</label><input id="address" name="address" type="text" maxLength={120} defaultValue={p?.address} /></div>
      <div className="field"><label htmlFor="message">{t(lang, 'pfMessage')}</label><textarea id="message" name="message" rows={3} maxLength={400} defaultValue={p?.message} /><span className="help">{t(lang, 'pfMessageHelp')}</span></div>
      <div className="field"><label htmlFor="rsvpBy">{t(lang, 'bdRsvp')}</label><input id="rsvpBy" name="rsvpBy" type="date" defaultValue={p?.rsvpBy} /></div>
      <div className="field"><label htmlFor="menu">{t(lang, 'bdMenu')}</label><textarea id="menu" name="menu" rows={3} required={menuRequired} defaultValue={p?.menu.join('\n')} /><span className="help">{t(lang, menuRequired ? 'pfMenuHelp' : 'bdMenuHelp')}</span></div>
    </>
  );
}
