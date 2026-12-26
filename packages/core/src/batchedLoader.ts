export interface BatchedLoaderOptions<TGroup, TValue> {
  /** Requests sharing a group key are merged into one `fetchBatch` call. */
  groupKey: (group: TGroup) => string;
  /** Resolves values by id. An id absent from the result is a failure for its callers. */
  fetchBatch: (group: TGroup, ids: string[]) => Promise<Record<string, TValue>>;
  ttlMs: number;
  maxBatchSize?: number;
}

export interface LoadOptions {
  /** Ignore cached values and requests already sent to the server. */
  skipCache?: boolean;
}

interface PendingRequest<TValue> {
  id: string;
  key: string;
  epoch: number;
  seq: number;
  sent: boolean;
  promise: Promise<TValue>;
  resolve: (value: TValue) => void;
  reject: (reason: unknown) => void;
}

/**
 * Coalesces lookups made in the same tick into batched requests, shares
 * in-flight requests between callers and caches results for `ttlMs`.
 */
export function createBatchedLoader<TGroup, TValue>({
  groupKey,
  fetchBatch,
  ttlMs,
  maxBatchSize = 200,
}: BatchedLoaderOptions<TGroup, TValue>) {
  const cache = new Map<string, { value: TValue; expiresAt: number; seq: number }>();
  const inflight = new Map<string, PendingRequest<TValue>>();
  let queue = new Map<string, { group: TGroup; requests: PendingRequest<TValue>[] }>();
  let flushScheduled = false;
  let epoch = 0;
  let sequence = 0;

  const settle = (request: PendingRequest<TValue>) => {
    if (inflight.get(request.key) === request) inflight.delete(request.key);
  };

  const send = async (group: TGroup, requests: PendingRequest<TValue>[]) => {
    requests.forEach((request) => {
      request.sent = true;
    });
    try {
      const values = await fetchBatch(group, requests.map((request) => request.id));
      requests.forEach((request) => {
        settle(request);
        const value = values[request.id];
        if (value === undefined) {
          request.reject(new Error(`No result returned for ${request.id}`));
          return;
        }
        // A slower, older response must not overwrite a newer one or survive an invalidation.
        if (request.epoch === epoch && request.seq >= (cache.get(request.key)?.seq ?? 0)) {
          cache.set(request.key, { value, expiresAt: Date.now() + ttlMs, seq: request.seq });
        }
        request.resolve(value);
      });
    } catch (error) {
      requests.forEach((request) => {
        settle(request);
        request.reject(error);
      });
    }
  };

  const flush = () => {
    flushScheduled = false;
    const batches = queue;
    queue = new Map();
    batches.forEach(({ group, requests }) => {
      for (let start = 0; start < requests.length; start += maxBatchSize) {
        void send(group, requests.slice(start, start + maxBatchSize));
      }
    });
  };

  const load = (group: TGroup, id: string, options: LoadOptions = {}): Promise<TValue> => {
    const groupId = groupKey(group);
    const key = `${groupId}::${id}`;

    if (!options.skipCache) {
      const cached = cache.get(key);
      if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
    }

    const existing = inflight.get(key);
    if (existing && (!options.skipCache || !existing.sent)) return existing.promise;

    let resolve!: (value: TValue) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<TValue>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const request: PendingRequest<TValue> = {
      id,
      key,
      epoch,
      seq: ++sequence,
      sent: false,
      promise,
      resolve,
      reject,
    };
    inflight.set(key, request);

    const batch = queue.get(groupId) ?? { group, requests: [] };
    batch.requests.push(request);
    queue.set(groupId, batch);
    if (!flushScheduled) {
      flushScheduled = true;
      queueMicrotask(flush);
    }
    return promise;
  };

  const invalidate = (group?: TGroup, id?: string) => {
    if (group === undefined || id === undefined) {
      epoch += 1;
      cache.clear();
      inflight.clear();
      return;
    }
    const key = `${groupKey(group)}::${id}`;
    cache.delete(key);
    const pending = inflight.get(key);
    if (pending?.sent) {
      pending.epoch = -1;
      inflight.delete(key);
    }
  };

  return { load, invalidate };
}
