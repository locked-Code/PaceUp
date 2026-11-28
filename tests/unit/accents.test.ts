import { describe, expect, it } from "vitest";
import { ACCENT_PRESETS, PROJECT_ACCENTS, getAccent } from "@/lib/accents";

describe("accent presets", () => {
  it("ships at least 20 unique accents", () => {
    expect(ACCENT_PRESETS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ACCENT_PRESETS.map((a) => a.id)).size).toBe(ACCENT_PRESETS.length);
    expect(new Set(ACCENT_PRESETS.map((a) => a.hex)).size).toBe(ACCENT_PRESETS.length);
  });

  it("keeps the official brand blue first", () => {
    expect(ACCENT_PRESETS[0].id).toBe("paceup");
    expect(ACCENT_PRESETS[0].hex.toUpperCase()).toBe("#0033FF");
    expect(ACCENT_PRESETS[0].hsl).toBe("228 100% 50%");
  });

  it("falls back to brand blue for unknown ids", () => {
    expect(getAccent("does-not-exist").id).toBe("paceup");
    expect(getAccent(null).id).toBe("paceup");
  });

  it("provides valid hex project accents", () => {
    for (const hex of PROJECT_ACCENTS) {
      expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});
