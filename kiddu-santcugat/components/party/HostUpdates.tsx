import { Megaphone } from 'lucide-react';
import { fullDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Party } from '@/lib/party-logic';
import type { Lang } from '@/lib/types';

/** News from the host, instead of messages in a group chat. On the day of the party they show the time, otherwise the date. */
export default function HostUpdates({ p, lang }: { p: Party; lang: Lang }) {
  const day = p.start.slice(0, 10), updates = p.updates ?? [];
  if (!updates.length) return null;
  return (
    <section className="panel party-updates" data-testid="party-updates">
      <h2><Megaphone className="i" size={18} aria-hidden /> {t(lang, 'partyUpdates')}</h2>
      <ul>{updates.map((u) => <li key={u.id} data-testid="party-update"><time>{u.at.slice(0, 10) === day ? u.at.slice(11) : fullDate(u.at.slice(0, 10), lang)}</time><p>{u.text}</p></li>)}</ul>
    </section>
  );
}
