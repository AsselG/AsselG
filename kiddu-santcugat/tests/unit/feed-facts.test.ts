import { describe, expect, it } from 'vitest';
import { agesFrom, feedToDraft, priceFrom, type FeedItem } from '../../pipeline/feeds';

/** Sentences from the town hall's agenda of 28 December 2026. A wrong fact costs a family a trip, so doubt means "not specified". */
describe('price', () => {
  it.each([
    ['Preu : 7€ (6€ Santcugatencs / 5€ Reduït). Gratuït per a menors de 3 anys.', 7],
    ['Preu general : 12€. Durada : 55 minuts.', 12],
    ['Preu únic : 5€. Venda d’entrades', 5],
    ['Preu: 3,50 € (més despeses de gestió)', 3.5],
    ['Edat: +4 anys. Activitat gratuïta. Cal inscripció prèvia', 0],
    ['Activitat familiar gratuïta', 0],
    ['Entrada lliure', 0],
    ['PREU: per accedir-hi s’haurà de presentar un tiquet d’un establiment de Sant Cugat d’un import mínim de 5€ per persona.', null],
    ['Gratuït per als socis. Taquilla: 24€', null],
    ['Recomanat a partir de 3 anys.', null],
  ])('%s', (text, price) => expect(priceFrom(text)).toBe(price));
});
it('ages: "+ 1 any" counts, supervision rules do not', () => {
  expect(agesFrom('Edat recomanada: + 1 any. Durada: 30 min')).toEqual({ min: 1, max: null });
  expect(agesFrom('Edat recomanada: 6–12 anys. Preu: 80€')).toEqual({ min: 6, max: 12 });
  expect(agesFrom('Els menors de 12 anys han de venir acompanyats. 100 anys de Casa Aymat')).toEqual({ min: null, max: null });
});
describe('indoor or outdoor, for the rainy-day filter', () => {
  const at = (title: string, lloc: string) => feedToDraft({ title, lloc, description: '', datainici: '05/01/2027', datafi: '', hora: '17:30', x: '2,08', y: '41,47', guid: '', link: '', tipus: '' } satisfies FeedItem, { now: '2026-12-28T10:00', places: [], defaultTown: 'Sant Cugat' }).item.indoor;
  it.each([
    ["Cavalcada dels Reis d'Orient", 'Av. de Gràcia', false], ["Cavalcada dels Reis d'Orient de Mira-sol", 'Pl. Joan Borràs', false],
    ['Rutes per a famílies exploradores', 'Oficina de Turisme', false], ['Titelles', 'Plaça Barcelona', false],
    ['Espectacle "Tions"', 'Sala Clavé - La Unió Centre Cultural (av. de Josep Anselm Clavé, 13-17)', true], ['Contes', 'Biblioteca (plaça del Dr. Galtés)', true],
  ])('%s at %s', (t, l, indoor) => expect(at(t, l)).toBe(indoor));
});
describe('theme: the title decides, the description only helps when the title says nothing', () => {
  const themes = (title: string, description: string) => feedToDraft({ title, description, lloc: '', datainici: '05/01/2027', datafi: '', hora: '', x: '', y: '', guid: '', link: '', tipus: '' }, { now: '2026-12-28T10:00', places: [], defaultTown: 'x' }).item.themes;
  it.each([
    ['9è Festival Anima’t en família. "Neva"', 'Pel·lícula d’animació: un bosc nevat i els seus animals. Cinema en català', ['art']],
    ['Cinema de Nadal. "Com cabres"', 'Una cabra que juga a bàsquet amb altres animals', ['art']],
    ['Patge Reial', 'Rebrà les cartes dels infants, amb música i espectacle', ['fun']],
    ["Cavalcada dels Reis d'Orient", 'Carrosses i música', ['fun']],
    ["Fira d'artesania de Reis", 'Parades', ['fun']],
    ['Titelles en família. "El viatge de la Nuru"', 'La sabana i els animals', ['art']],
    ['Espai 0-3', 'Contes i racó de lectura', ['education']],
  ])('%s', (t, d, want) => expect(themes(t, d)).toEqual(want));
});
