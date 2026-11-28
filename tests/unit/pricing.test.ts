import { describe, expect, it } from "vitest";
import {
  DEFAULT_COST_ASSUMPTIONS,
  annualFromMonthly,
  effectiveStorageLimitMb,
  estimateAiCostCents,
  estimatedMonthlyCostCents,
  grossMarginPct,
  grossProfitCents,
  pricePackage,
  recommendedPriceCents,
} from "@/lib/pricing";

describe("recommendedPriceCents", () => {
  it("is fee-aware and margin-aware", () => {
    // 1000 / (1 - 0.60 - 0.039) = 2770.08 → ceil
    expect(recommendedPriceCents(1000, 60, 3.9)).toBe(2771);
  });

  it("returns zero for zero cost", () => {
    expect(recommendedPriceCents(0, 60, 3.9)).toBe(0);
  });

  it("refuses impossible margins", () => {
    expect(() => recommendedPriceCents(1000, 99.5)).toThrow();
    expect(() => recommendedPriceCents(1000, 70, 35)).toThrow();
  });

  it("never returns a negative price", () => {
    expect(recommendedPriceCents(-500, 50, 0)).toBe(0);
  });
});

describe("margin helpers", () => {
  it("computes gross profit and margin with fees", () => {
    expect(grossProfitCents(1000, 400, 0)).toBe(600);
    expect(grossMarginPct(1000, 400, 0)).toBeCloseTo(60, 5);
    expect(grossProfitCents(1000, 400, 10)).toBe(500);
    expect(grossMarginPct(0, 100, 5)).toBe(0);
  });

  it("annual price applies a 20% discount by default", () => {
    expect(annualFromMonthly(1900)).toBe(18240);
    expect(annualFromMonthly(1900, 0)).toBe(22800);
  });
});

describe("estimatedMonthlyCostCents", () => {
  it("applies overhead, reserve, fx and tax buffers", () => {
    const cost = estimatedMonthlyCostCents(
      {
        capacityMb: 1024,
        deliveryGbPerMonth: 0,
        transformationsPerMonth: 0,
        firestoreReadsPerMonth: 0,
        firestoreWritesPerMonth: 0,
        databaseStorageGb: 0,
        maxFileSizeMb: 25,
        videoMinutesPerMonth: 0,
        allocatedPlatformCostCents: 1000,
      },
      {
        ...DEFAULT_COST_ASSUMPTIONS,
        cloudinaryStoragePerGbCents: 0,
        overheadPct: 10,
        reservePct: 10,
        fxPct: 0,
        taxPct: 0,
      }
    );
    expect(cost).toBe(1210);
  });
});

describe("pricePackage", () => {
  it("flags healthy and unhealthy packages from modelled margin", () => {
    const base = {
      capacityMb: 1024,
      costs: {
        deliveryGbPerMonth: 0,
        transformationsPerMonth: 0,
        firestoreReadsPerMonth: 0,
        firestoreWritesPerMonth: 0,
        databaseStorageGb: 0,
        maxFileSizeMb: 25,
        videoMinutesPerMonth: 0,
        allocatedPlatformCostCents: 1000,
      },
      targetMarginPct: 60,
    };
    const assumptions = {
      ...DEFAULT_COST_ASSUMPTIONS,
      cloudinaryStoragePerGbCents: 0,
      overheadPct: 0,
      reservePct: 0,
      fxPct: 0,
      taxPct: 0,
    };

    const healthy = pricePackage({ ...base, monthlyPriceCents: 3000, annualPriceCents: 28800 }, assumptions);
    expect(healthy.costCents).toBe(1000);
    expect(healthy.recommendedCents).toBe(2771);
    expect(healthy.healthy).toBe(true);
    expect(healthy.marginPct).toBeGreaterThan(60);

    const unhealthy = pricePackage({ ...base, monthlyPriceCents: 1100, annualPriceCents: 10560 }, assumptions);
    expect(unhealthy.healthy).toBe(false);
    expect(unhealthy.marginPct).toBeLessThan(10);
  });
});

describe("effectiveStorageLimitMb", () => {
  it("prefers package capacity, then plan storage, plus extras", () => {
    expect(effectiveStorageLimitMb({ planStorageMb: 15 })).toBe(15);
    expect(effectiveStorageLimitMb({ planStorageMb: 15, packageCapacityMb: 1024 })).toBe(1024);
    expect(effectiveStorageLimitMb({ planStorageMb: 15, packageCapacityMb: 1024, extraMb: 100 })).toBe(1124);
    expect(effectiveStorageLimitMb({ planStorageMb: 0, extraMb: -50 })).toBe(0);
  });
});

describe("estimateAiCostCents", () => {
  it("computes token cost and rounds up", () => {
    expect(estimateAiCostCents(1_000_000, 1_000_000, DEFAULT_COST_ASSUMPTIONS)).toBe(50);
    expect(estimateAiCostCents(1, 1, DEFAULT_COST_ASSUMPTIONS)).toBe(1);
  });
});
