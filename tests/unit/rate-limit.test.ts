import { describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";

describe("checkRateLimit", () => {
  it("allows up to the limit then blocks with a retry window", () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i += 1) {
      const result = checkRateLimit(key, 3, 60_000);
      expect(result.ok).toBe(true);
      expect(result.remaining).toBe(2 - i);
    }
    const blocked = checkRateLimit(key, 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("isolates keys", () => {
    const a = `test:a:${Math.random()}`;
    const b = `test:b:${Math.random()}`;
    checkRateLimit(a, 1, 60_000);
    expect(checkRateLimit(a, 1, 60_000).ok).toBe(false);
    expect(checkRateLimit(b, 1, 60_000).ok).toBe(true);
  });

  it("can be reset", () => {
    const key = `test:reset:${Math.random()}`;
    checkRateLimit(key, 1, 60_000);
    resetRateLimit(key);
    expect(checkRateLimit(key, 1, 60_000).ok).toBe(true);
  });
});
