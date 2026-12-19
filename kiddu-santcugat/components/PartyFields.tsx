import type { Party } from '@/lib/party-logic';

/** Host form fields for a party's details (create and edit share them). */
export default function PartyFields({ p }: { p?: Party }) {
  return (
    <>
      <div className="row party-pair">
        <div className="field"><label htmlFor="honoree">Birthday child's first name</label><input id="honoree" name="honoree" type="text" required maxLength={30} defaultValue={p?.honoree} /></div>
        <div className="field"><label htmlFor="age">Turning (age, optional)</label><input id="age" name="age" type="number" min={1} max={18} defaultValue={p?.age} /></div>
      </div>
      <div className="field"><label htmlFor="hostName">Hosted by (shown to guests, optional)</label><input id="hostName" name="hostName" type="text" maxLength={40} defaultValue={p?.hostName} /></div>
      <div className="row party-pair">
        <div className="field"><label htmlFor="date">Date</label><input id="date" name="date" type="date" required defaultValue={p?.start.slice(0, 10)} /></div>
        <div className="field"><label htmlFor="time">Starts</label><input id="time" name="time" type="time" required defaultValue={p?.start.slice(11)} /></div>
        <div className="field"><label htmlFor="end">Ends (optional)</label><input id="end" name="end" type="time" defaultValue={p?.end} /></div>
      </div>
      <div className="field"><label htmlFor="venue">Place</label><input id="venue" name="venue" type="text" required maxLength={60} defaultValue={p?.venue} /></div>
      <div className="field"><label htmlFor="address">Address (optional, makes the map link exact)</label><input id="address" name="address" type="text" maxLength={120} defaultValue={p?.address} /></div>
      <div className="field"><label htmlFor="message">Message to families (optional)</label><textarea id="message" name="message" rows={3} maxLength={400} defaultValue={p?.message} /><span className="help">E.g. bring socks for the trampolines; pick-up time.</span></div>
      <div className="field"><label htmlFor="rsvpBy">Reply by (optional)</label><input id="rsvpBy" name="rsvpBy" type="date" defaultValue={p?.rsvpBy} /></div>
      <div className="field"><label htmlFor="menu">Food choices</label><textarea id="menu" name="menu" rows={3} required defaultValue={p?.menu.join('\n')} /><span className="help">One per line, exactly as the venue offers them (check with the venue). Parents pick one per child.</span></div>
    </>
  );
}
