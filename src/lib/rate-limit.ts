interface Bucket {
  timestamps: number[];
}

const globalKey = "__paceupRateLimits";

function buckets(): Map<string, Bucket> {
  const g = globalThis as unknown as Record<string, Map<string, Bucket> | undefined>;
  if (!g[globalKey]) g[globalKey] = new Map();
  return g[globalKey]!;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterMs: number;
}

/**
 * In-memory sliding-window limiter. Sufficient for single-node deployments;
 * use a shared store (e.g. Redis) when running multiple instances.
 */
export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const map = buckets();
  const bucket = map.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= limit) {
    const retryAfterMs = windowMs - (now - bucket.timestamps[0]);
    map.set(key, bucket);
    return { ok: false, remaining: 0, retryAfterMs: Math.max(1000, retryAfterMs) };
  }
  bucket.timestamps.push(now);
  map.set(key, bucket);
  if (map.size > 5000) {
    for (const [k, b] of map) {
      if (!b.timestamps.length || now - b.timestamps[b.timestamps.length - 1] > windowMs * 2) map.delete(k);
    }
  }
  return { ok: true, remaining: limit - bucket.timestamps.length, retryAfterMs: 0 };
}

export function resetRateLimit(key: string): void {
  buckets().delete(key);
}
