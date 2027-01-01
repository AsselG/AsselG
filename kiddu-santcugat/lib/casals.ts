import 'server-only';
import bundled from '../data/casals.json';
import { bundledOr } from './bundled';
import type { Casal } from './types';

export { casalsFor, casalWeeks, offeredTurn, publishedCasals, registration } from './contexts/catalogue/domain/casal';

export interface CasalCatalogue { meta: { demo?: boolean; season?: string; note?: string }; casals: Casal[] }

/** Bundled casals; tests point CASALS_PATH at a fixture. */
export const loadCasals = () => bundledOr<CasalCatalogue>('CASALS_PATH', bundled);
