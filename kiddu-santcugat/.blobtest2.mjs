import { getStore } from '@netlify/blobs';
const s = getStore({ name: 'kiddu', siteID: 'cb8a0a64-2c6c-4df5-8378-971c2ded0fb2', token: 'proxy-injected', consistency: 'strong' });
const id = 'zzTestParty01';
if (process.argv[2] === 'del') { await s.delete(`party:${id}`); for (const b of (await s.list({ prefix: `partyans:${id}:` })).blobs) await s.delete(b.key); console.log('deleted'); }
else { await s.setJSON(`party:${id}`, { id, honoree: 'Test', age: 7, start: '2027-01-15T17:30', venue: 'Salting Rubí', menu: ['Pizza'], invited: [{ id: 'g1abcd', child: 'Pau' }], createdAt: '2026-12-19T10:00' }); console.log('created'); }
