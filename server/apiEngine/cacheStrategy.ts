import type { IDistributedCacheStore, StoredCacheRecord } from './types.ts';

/**
 * Bounded In-Memory L1 Cache (Warm-Container Cache).
 * Survives across invocations within a single warm Firebase Cloud Function instance,
 * bounded by maxEntries to prevent exceeding Cloud Function memory quotas (e.g. 256MB-512MB).
 */
export class BoundedL1Cache {
  private readonly maxEntries: number;
  private readonly store: Map<string, StoredCacheRecord<unknown>>;

  constructor(maxEntries = 500) {
    this.maxEntries = Math.max(10, maxEntries);
    this.store = new Map();
  }

  public get<T>(key: string): StoredCacheRecord<T> | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    // Refresh LRU order on read
    this.store.delete(key);
    this.store.set(key, entry);
    return entry as StoredCacheRecord<T>;
  }

  public set<T>(record: StoredCacheRecord<T>): void {
    if (this.store.has(record.key)) {
      this.store.delete(record.key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(record.key, record);
  }

  public delete(key: string): void {
    this.store.delete(key);
  }

  public clear(): void {
    this.store.clear();
  }

  public size(): number {
    return this.store.size;
  }
}

/**
 * Reference L2 Distributed Cache Store backed by an in-memory map simulating Firestore / Redis.
 * Enforces Cloud Firestore's 1 MiB document ceiling (~900 KiB safe threshold) before writing.
 */
export class InMemoryDistributedCacheStore implements IDistributedCacheStore {
  private readonly records: Map<string, StoredCacheRecord<unknown>>;
  private readonly maxBytesPerDocument: number;

  constructor(maxBytesPerDocument = 900 * 1024) {
    this.records = new Map();
    this.maxBytesPerDocument = maxBytesPerDocument;
  }

  public async get<T>(key: string): Promise<StoredCacheRecord<T> | null> {
    const rec = this.records.get(key);
    if (!rec) return null;
    if (rec.staleUntil < Date.now()) {
      this.records.delete(key);
      return null;
    }
    return rec as StoredCacheRecord<T>;
  }

  public async set<T>(record: StoredCacheRecord<T>): Promise<void> {
    if (record.byteSize > this.maxBytesPerDocument) {
      throw new Error(
        `Cache payload for ${record.key} (${record.byteSize} bytes) exceeds distributed document threshold (${this.maxBytesPerDocument} bytes).`,
      );
    }
    this.records.set(record.key, record);
  }

  public async delete(key: string): Promise<void> {
    this.records.delete(key);
  }

  public size(): number {
    return this.records.size;
  }
}

export interface CacheLookupOutcome<T> {
  hitType: 'L1_FRESH' | 'L2_FRESH' | 'STALE_SWR' | 'MISS';
  record: StoredCacheRecord<T> | null;
}

/**
 * Two-Tier Cache Manager (L1 Warm-Container LRU + L2 Distributed Persistent Store)
 * implementing Stale-While-Revalidate (SWR) and in-flight coalescing.
 */
export class TwoTierCacheManager {
  private readonly l1: BoundedL1Cache;
  private readonly l2: IDistributedCacheStore;
  private readonly inFlight: Map<string, Promise<StoredCacheRecord<unknown>>>;

  constructor(l1: BoundedL1Cache, l2: IDistributedCacheStore) {
    this.l1 = l1;
    this.l2 = l2;
    this.inFlight = new Map();
  }

  public async lookup<T>(key: string, nowMs = Date.now()): Promise<CacheLookupOutcome<T>> {
    const l1Entry = this.l1.get<T>(key);
    if (l1Entry) {
      if (l1Entry.freshUntil >= nowMs) {
        return { hitType: 'L1_FRESH', record: l1Entry };
      }
      if (l1Entry.staleUntil >= nowMs) {
        return { hitType: 'STALE_SWR', record: l1Entry };
      }
      this.l1.delete(key);
    }

    const l2Entry = await this.l2.get<T>(key);
    if (l2Entry) {
      // Promote L2 hit into L1 warm cache
      this.l1.set(l2Entry);
      if (l2Entry.freshUntil >= nowMs) {
        return { hitType: 'L2_FRESH', record: l2Entry };
      }
      if (l2Entry.staleUntil >= nowMs) {
        return { hitType: 'STALE_SWR', record: l2Entry };
      }
    }

    return { hitType: 'MISS', record: null };
  }

  public async write<T>(
    key: string,
    providerId: string,
    value: T,
    freshTtlMs: number,
    swrWindowMs: number,
    nowMs = Date.now(),
  ): Promise<StoredCacheRecord<T>> {
    const serialized = JSON.stringify(value);
    const byteSize = Buffer.byteLength(serialized, 'utf8');
    const record: StoredCacheRecord<T> = {
      key,
      value,
      fetchedAt: nowMs,
      freshUntil: nowMs + freshTtlMs,
      staleUntil: nowMs + freshTtlMs + swrWindowMs,
      providerId,
      byteSize,
    };

    this.l1.set(record);
    try {
      await this.l2.set(record);
    } catch {
      // If payload exceeds L2 doc ceiling, L1 still retains bounded response cleanly
    }
    return record;
  }

  public async coalesce<T>(
    key: string,
    producer: () => Promise<StoredCacheRecord<T>>,
  ): Promise<{ record: StoredCacheRecord<T>; coalesced: boolean }> {
    const existing = this.inFlight.get(key);
    if (existing) {
      const record = (await existing) as StoredCacheRecord<T>;
      return { record, coalesced: true };
    }

    const promise = producer().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    const record = await promise;
    return { record, coalesced: false };
  }

  public clearL1(): void {
    this.l1.clear();
  }
}
