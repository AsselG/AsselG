import type { Draft, SourceRef } from '../../lib/contexts/gathering/domain/draft';

export interface SourceDef {
  id: string; name?: string; type: string; url?: string; enabled: boolean; note?: string;
  /** rss: every event of these categories (`tipus`) comes in, whatever its title. */
  types_with?: string[];
  /** rss: other events only when their title has a word starting with one of these / none of these. */
  titles_with?: string[]; titles_without?: string[];
  /** overpass: days between two reads (places change slowly). */
  refresh_days?: number;
}
export interface SourcesFile { blocklist?: string[]; areas: Record<string, SourceDef[]> }

/** What config/sources.yaml says about the sources of every town: which are read, and which page is a feed. */
export class SourceBook {
  private readonly blocklist: string[];
  /** Feeds that are never read: a town has one, because nobody would know which of two that contradict each other to believe. */
  private readonly extra: Set<SourceDef>;
  /** Pages that are still being read. */
  private readonly active: Set<string>;
  private readonly webPages: Set<string | undefined>;
  private readonly ids: Set<string>;
  /** Also when the feed is switched off. */
  readonly townHasFeed: boolean;

  constructor(private readonly file: SourcesFile, private readonly area: string) {
    const all = Object.values(file.areas).flatMap((list) => list ?? []);
    this.blocklist = (file.blocklist ?? []).map((d) => d.toLowerCase());
    this.extra = new Set(Object.values(file.areas).flatMap((list) => (list ?? []).filter((x) => x?.enabled && x.url && x.type === 'rss').slice(1)));
    this.active = new Set(all.filter((x) => x?.enabled && x.url && !this.extra.has(x)).map((x) => x.url!));
    this.webPages = new Set(all.filter((x) => x?.type === 'web').map((x) => x.url));
    this.ids = new Set(all.map((x) => x?.id));
    this.townHasFeed = (file.areas[area] ?? []).some((x) => x?.type === 'rss');
  }

  knowsArea() { return this.area in this.file.areas; }
  wanted(only?: string, types?: string[]): SourceDef[] {
    return (this.file.areas[this.area] ?? []).filter((s) => (!only || s.id === only) && (!types || types.includes(s.type)));
  }
  isExtraFeed(s: SourceDef) { return this.extra.has(s); }
  isBlocked(host: string) { return this.blocklist.some((d) => host === d || host.endsWith(`.${d}`)); }
  isRead(url: string) { return this.active.has(url); }
  hasId(sourceId: string) { return this.ids.has(sourceId); }
  isWebPage(url: string) { return this.webPages.has(url); }
  /** A page of the town's feed, not a web page or the map: only a feed says when an event is cancelled, moved or gone. Places are never in it. */
  isFeed(d: Draft, x: SourceRef) { return d.item.type === 'event' && (!!x.facts || (d.model === 'feed' && !this.webPages.has(x.url))); }

  /** Per town its feed that is being read, with a test for the sources of all other towns. */
  feeds(): { feed: SourceDef; elsewhere: (x: SourceRef) => boolean }[] {
    return Object.entries(this.file.areas).flatMap(([area, list]) => {
      const feed = (list ?? []).find((x) => x?.type === 'rss' && this.active.has(x.url!));
      if (!feed) return [];
      const others = new Set(Object.entries(this.file.areas).filter(([a]) => a !== area).flatMap(([, l]) => (l ?? []).flatMap((x) => [x.id, x.url])));
      return [{ feed, elsewhere: (x: SourceRef) => others.has(x.url) || others.has(x.sourceId) }];
    });
  }
}
