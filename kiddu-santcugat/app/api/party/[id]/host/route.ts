import { NextResponse, type NextRequest } from 'next/server';
import { readForm, see } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { answerQuestion, clearAnswer, deleteParty, deleteQuestion, deleteUpdate, getParty, newGuest, postUpdate, removePartyImage, saveParty, setPartyImage, updateDetails } from '@/lib/party';
import { readImage } from '@/lib/party-image';
import { MAX_GUESTS } from '@/lib/party-logic';
import { readChildren, readDetails } from '@/lib/party-form';
import { canManage } from '@/lib/party-host';
import { cleanText } from '@/lib/social-logic';

/** Everything the host does after creating the party. The host (key cookie) or an editor only. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await readForm(req);
  const now = await clock();
  const p = await getParty(id, now);
  if (!p || !(await canManage(p))) return new NextResponse('Not found', { status: 404 });
  const admin = f.get('back') === 'admin';
  const page = admin ? `/${f.lang}/admin/parties/${p.id}` : `/${f.lang}/party/${p.id}/host`;
  const action = f.get('action');

  if (action === 'update') {
    const d = readDetails(f.get, admin);
    if (!d.ok) return see(req, `${page}?error=1#details`);
    await updateDetails(p, { ...d.value, kind: p.kind }, now);
    return see(req, `${page}?saved=1#details`);
  }
  if (action === 'addGuests') {
    const have = new Set(p.guests.map((g) => g.child.toLowerCase()));
    for (const name of readChildren(f.get('children'))) {
      if (p.guests.length >= MAX_GUESTS || have.has(name.toLowerCase())) continue;
      have.add(name.toLowerCase());
      p.guests.push(newGuest(name));
    }
    await saveParty(p);
    return see(req, `${page}#answers`);
  }
  if (action === 'removeGuest') {
    const gid = f.get('guest');
    await clearAnswer(p.id, gid);
    await saveParty({ ...p, guests: p.guests.filter((g) => g.id !== gid) });
    return see(req, `${page}#answers`);
  }
  if (action === 'postUpdate') {
    const text = f.get('text').replace(/\r/g, '').trim().slice(0, 500);
    if (text) await postUpdate(p, text, now);
    return see(req, `${page}#updates`);
  }
  if (action === 'deleteUpdate') { await deleteUpdate(p, f.get('update')); return see(req, `${page}#updates`); }
  if (action === 'answerQuestion') {
    const text = cleanText(f.get('answer'), 500);
    if (text) await answerQuestion(p.id, f.get('question'), text, now);
    return see(req, `${page}#questions`);
  }
  if (action === 'deleteQuestion') { await deleteQuestion(p.id, f.get('question')); return see(req, `${page}#questions`); }
  if (action === 'setImage') {
    const file = f.file('image');
    if (!file) return see(req, `${page}#image`);
    const img = await readImage(file);
    if (!img.ok) return see(req, `${page}?imgerr=${img.error}#image`);
    await setPartyImage(p, img.bytes, img.type);
    return see(req, `${page}#image`);
  }
  if (action === 'removeImage') { await removePartyImage(p); return see(req, `${page}#image`); }
  if (action === 'delete') {
    await deleteParty(p.id);
    return see(req, admin ? `/${f.lang}/admin/parties` : `/${f.lang}`);
  }
  return see(req, page);
}
