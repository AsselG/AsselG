export type Lang = 'ca' | 'es' | 'en';
export type Theme = 'sport' | 'art' | 'education' | 'fun' | 'nature';
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type Localized = Partial<Record<Lang, string>>;

/** Opening hours: "always", or per weekday a list of [from, to] in local time (HH:MM). Missing = unknown. */
export type OpeningHours = 'always' | Partial<Record<Weekday, [string, string][]>>;

export interface Item {
  id: string;
  type: 'place' | 'event';
  status: 'published' | 'draft' | 'rejected';
  title: Localized;
  description?: Localized;
  descriptionAiGenerated?: boolean;
  /** Language the description was originally written in. */
  originalLanguage?: Lang;
  themes: Theme[];
  ageMin?: number | null;
  ageMax?: number | null;
  /** 0 = free, null/undefined = unknown */
  price?: number | null;
  indoor: boolean;
  lat: number;
  lng: number;
  address?: string;
  town: string;
  placeName?: string;
  openingHours?: OpeningHours;
  /** A public square, park or playground: open to everyone, so without listed hours it counts as open every day. */
  publicSpace?: boolean;
  facilities?: string[];
  /** Events: local date-times, Europe/Madrid, "YYYY-MM-DDTHH:MM" */
  start?: string;
  end?: string;
  activityLanguages?: Lang[];
  bookingUrl?: string;
  sourceUrl: string;
  /** YYYY-MM-DD */
  lastChecked: string;
  /** Gathered items: published automatically or by an editor. */
  origin?: 'auto' | 'editor';
  /** Every page this item was found on. */
  sources?: string[];
}

export interface Catalogue {
  meta: { demo?: boolean; generatedAt?: string; note?: string };
  items: Item[];
}

export type When = 'today' | 'tomorrow' | 'weekend';

export interface Filters {
  theme?: Theme;
  age?: number;
  when?: When;
  free?: boolean;
  indoor?: boolean;
}

export interface CasalTurn { start: string; end: string }
export interface Casal {
  id: string;
  status: 'published' | 'draft' | 'rejected';
  name: Localized;
  provider: string;
  town: string;
  lat: number;
  lng: number;
  themes: Theme[];
  ageMin: number;
  ageMax: number;
  languages: Lang[];
  pricePerWeek: number | null;
  hours: string;
  extendedCare: string | null;
  turns: CasalTurn[];
  /** YYYY-MM-DD */
  registrationOpens: string;
  registrationDeadline: string;
  sourceUrl: string;
  lastChecked: string;
}
