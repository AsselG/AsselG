import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  /**
   * Reads, changes and writes one document so that two people saving at the same moment both count.
   * `change` gets the current value (null when missing) and may run again if someone else wrote in between;
   * when it returns null nothing is written and update() answers null.
   */
  update<T>(key: string, change: (current: T | null) => T | null): Promise<T | null>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
  /** Binary values (invitation pictures). Deleted with del(). */
  getBytes(key: string): Promise<Uint8Array | null>;
  setBytes(key: string, value: Uint8Array): Promise<void>;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

class FileKV implements KV {
  constructor(private dir: string) {}
  private file(key: string) { return path.join(this.dir, `${encodeURIComponent(key)}.json`); }
  async get<T>(key: string) {
    try { return JSON.parse(await fs.readFile(this.file(key), 'utf8')) as T; } catch { return null; }
  }
  /** Write to a temporary file, then rename: readers in other processes never see a half-written document. */
  async set(key: string, value: unknown) {
    await fs.mkdir(this.dir, { recursive: true });
    const tmp = `${this.file(key)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(value));
    await fs.rename(tmp, this.file(key));
  }
  async update<T>(key: string, change: (current: T | null) => T | null) {
    await fs.mkdir(this.dir, { recursive: true });
    const lock = `${this.file(key)}.lock`;
    for (let i = 0; ; i++) {
      try { await (await fs.open(lock, 'wx')).close(); break; }
      catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        if (i > 400) await fs.rm(lock, { force: true }); // left behind by a process that stopped
        await pause(5);
      }
    }
    try {
      const next = change(await this.get<T>(key));
      if (next !== null) await this.set(key, next);
      return next;
    } finally { await fs.rm(lock, { force: true }); }
  }
  async del(key: string) { await fs.rm(this.file(key), { force: true }); await fs.rm(`${this.file(key)}.bin`, { force: true }); }
  async getBytes(key: string) {
    try { return new Uint8Array(await fs.readFile(`${this.file(key)}.bin`)); } catch { return null; }
  }
  async setBytes(key: string, value: Uint8Array) {
    await fs.mkdir(this.dir, { recursive: true });
    const tmp = `${this.file(key)}.bin.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(tmp, value);
    await fs.rename(tmp, `${this.file(key)}.bin`);
  }
  async list(prefix: string) {
    try {
      // Pictures are stored as <key>.json.bin and count as keys too, as on Netlify.
      const keys = (await fs.readdir(this.dir)).flatMap((f) => /^(.*)\.json(\.bin)?$/.exec(f)?.[1] ?? []).map(decodeURIComponent);
      return [...new Set(keys)].filter((k) => k.startsWith(prefix));
    } catch { return []; }
  }
}

type BlobStore = Pick<import('@netlify/blobs').Store, 'get' | 'getMetadata' | 'set' | 'setJSON' | 'delete' | 'list'>;

export class BlobsKV implements KV {
  private store: Promise<BlobStore> | null = null;
  /** siteID + token let the pipeline write to the hosted store from outside Netlify (a laptop, GitHub Actions). */
  /** `open` is for tests: a fake store instead of Netlify's. */
  constructor(private remote?: { siteID: string; token: string }, private open?: () => Promise<BlobStore>) {}
  private get s(): Promise<BlobStore> {
    this.store ??= this.open ? this.open() : import('@netlify/blobs').then((m) => this.remote
      ? m.getStore({ name: 'kiddu', siteID: this.remote.siteID, token: this.remote.token, consistency: 'strong' })
      : m.getStore({ name: 'kiddu', consistency: 'strong' }));
    return this.store;
  }
  /** Ask for metadata first: inside Netlify functions get() on a missing key never resolves, getMetadata() answers null. */
  async get<T>(key: string) {
    const s = await this.s;
    if (!(await s.getMetadata(key))) return null;
    return ((await s.get(key, { type: 'json' })) as T | null) ?? null;
  }
  async set(key: string, value: unknown) { await (await this.s).setJSON(key, value); }
  async update<T>(key: string, change: (current: T | null) => T | null) {
    const s = await this.s;
    for (let i = 0; ; i++) {
      // The version is read before the value: if someone writes in between, the write below is refused and we start again.
      const meta = await s.getMetadata(key);
      const next = change(meta ? ((await s.get(key, { type: 'json' })) as T | null) ?? null : null);
      if (next === null) return null;
      // After many refusals write anyway, from a value read just now: better than turning a family's answer away.
      if (i >= 8 || (meta && !meta.etag)) { await s.setJSON(key, next); return next; }
      const r = await s.setJSON(key, next, meta?.etag ? { onlyIfMatch: meta.etag } : { onlyIfNew: true });
      if (r?.modified !== false) return next;
      await pause(20 + Math.random() * 60 * (i + 1));
    }
  }
  async getBytes(key: string) {
    const s = await this.s;
    if (!(await s.getMetadata(key))) return null; // same hang as get() on a missing key
    const b = await s.get(key, { type: 'arrayBuffer' });
    return b ? new Uint8Array(b) : null;
  }
  async setBytes(key: string, value: Uint8Array) {
    await (await this.s).set(key, value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer);
  }
  async del(key: string) { await (await this.s).delete(key); }
  async list(prefix: string) {
    const out: string[] = [];
    const res = await (await this.s).list({ prefix });
    for (const b of res.blobs) out.push(b.key);
    return out;
  }
}

let kv: KV | null = null;
export function store(): KV {
  if (kv) return kv;
  const dir = process.env.KIDDU_STORE_DIR;
  const onNetlify = !!(process.env.NETLIFY_BLOBS_CONTEXT || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const site = process.env.KIDDU_BLOBS_SITE_ID, token = process.env.KIDDU_BLOBS_TOKEN;
  kv = dir ? new FileKV(dir) : site && token ? new BlobsKV({ siteID: site, token }) : onNetlify ? new BlobsKV() : new FileKV('.data');
  return kv;
}
export const storeKind = () => (process.env.KIDDU_STORE_DIR ? 'file(test)' : process.env.KIDDU_BLOBS_SITE_ID ? 'netlify-blobs(remote)' : process.env.NETLIFY_BLOBS_CONTEXT || process.env.AWS_LAMBDA_FUNCTION_NAME ? 'netlify-blobs' : 'file(.data)');
