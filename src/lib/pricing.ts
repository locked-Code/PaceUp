import type { CostAssumptions, StoragePackage, StoragePackageCosts } from "@/lib/types";

/**
 * Pricing engine.
 *
 *   selling price = total estimated cost / (1 - target gross margin)
 *
 * Payment processing fees are charged on the selling price, so the fee-aware
 * price solves:  price = fixedCost / (1 - margin - feeRate)
 *
 * These default assumptions are EXAMPLE, admin-editable inputs. They are not
 * claims about current provider list prices — verify against your provider
 * contracts in Admin → Pricing & margin before publishing prices.
 */
export const DEFAULT_COST_ASSUMPTIONS: CostAssumptions = {
  cloudinaryStoragePerGbCents: 11,
  cloudinaryBandwidthPerGbCents: 12,
  cloudinaryTransformPer1kCents: 2,
  cloudinaryVideoPerMinCents: 2,
  firestoreStoragePerGbCents: 18,
  firestoreReadPer100kCents: 6,
  firestoreWritePer100kCents: 18,
  firestoreIndexPerGbCents: 18,
  hostingMonthlyCents: 2000,
  backupsMonthlyCents: 500,
  paymentFeePct: 3.9,
  fxPct: 2,
  taxPct: 5,
  overheadPct: 10,
  reservePct: 10,
  geminiInputPer1MCents: 10,
  geminiOutputPer1MCents: 40,
};

export const DEFAULT_TARGET_MARGIN_PCT = 60;

/** Storage must stay in this gross-margin band (price ≈ cost + 45–55% on top of cost). */
export const STORAGE_MARGIN_MIN_PCT = 45;
export const STORAGE_MARGIN_MAX_PCT = 55;

export function clampStorageMargin(pct: number): number {
  if (!Number.isFinite(pct)) return 50;
  return Math.min(STORAGE_MARGIN_MAX_PCT, Math.max(STORAGE_MARGIN_MIN_PCT, pct));
}

export function recommendedPriceCents(
  costCents: number,
  marginPct: number,
  feePct = 0
): number {
  const denominator = 1 - marginPct / 100 - feePct / 100;
  if (denominator <= 0.01) {
    throw new Error("Target margin plus payment fees leave no room for a positive price.");
  }
  return Math.ceil(Math.max(0, costCents) / denominator);
}

export function grossProfitCents(priceCents: number, costCents: number, feePct = 0): number {
  return priceCents - costCents - Math.round((priceCents * feePct) / 100);
}

export function grossMarginPct(priceCents: number, costCents: number, feePct = 0): number {
  if (priceCents <= 0) return 0;
  return (grossProfitCents(priceCents, costCents, feePct) / priceCents) * 100;
}

export function estimatedMonthlyCostCents(
  usage: StoragePackageCosts & { capacityMb?: number },
  a: CostAssumptions
): number {
  const storageGb = Math.max(0, usage.capacityMb ?? 0) / 1024;
  const variable =
    storageGb * a.cloudinaryStoragePerGbCents +
    usage.deliveryGbPerMonth * a.cloudinaryBandwidthPerGbCents +
    (usage.transformationsPerMonth / 1000) * a.cloudinaryTransformPer1kCents +
    usage.videoMinutesPerMonth * a.cloudinaryVideoPerMinCents +
    usage.databaseStorageGb * a.firestoreStoragePerGbCents +
    (usage.firestoreReadsPerMonth / 100_000) * a.firestoreReadPer100kCents +
    (usage.firestoreWritesPerMonth / 100_000) * a.firestoreWritePer100kCents +
    usage.databaseStorageGb * a.firestoreIndexPerGbCents +
    usage.allocatedPlatformCostCents;

  const withOverhead = variable * (1 + a.overheadPct / 100);
  const withReserve = withOverhead * (1 + a.reservePct / 100);
  const withFxAndTax = withReserve * (1 + (a.fxPct + a.taxPct) / 100);
  return Math.ceil(withFxAndTax);
}

export interface PackagePricing {
  costCents: number;
  recommendedCents: number;
  targetMarginPct: number;
  monthlyPriceCents: number;
  annualPriceCents: number;
  profitCents: number;
  marginPct: number;
  healthy: boolean;
}

export function pricePackage(
  pkg: Pick<StoragePackage, "capacityMb" | "costs" | "targetMarginPct" | "monthlyPriceCents" | "annualPriceCents">,
  a: CostAssumptions
): PackagePricing {
  const costCents = estimatedMonthlyCostCents({ ...pkg.costs, capacityMb: pkg.capacityMb } as StoragePackageCosts, a);
  const recommendedCents = recommendedPriceCents(costCents, pkg.targetMarginPct, a.paymentFeePct);
  const monthlyPriceCents = pkg.monthlyPriceCents;
  return {
    costCents,
    recommendedCents,
    targetMarginPct: pkg.targetMarginPct,
    monthlyPriceCents,
    annualPriceCents: pkg.annualPriceCents,
    profitCents: grossProfitCents(monthlyPriceCents, costCents, a.paymentFeePct),
    marginPct: grossMarginPct(monthlyPriceCents, costCents, a.paymentFeePct),
    healthy: grossMarginPct(monthlyPriceCents, costCents, a.paymentFeePct) >= pkg.targetMarginPct,
  };
}

/** Annual billing charges ten months for twelve. */
export const ANNUAL_DISCOUNT_PCT = 100 - (10 / 12) * 100;

export function annualFromMonthly(monthlyCents: number, discountPct = ANNUAL_DISCOUNT_PCT): number {
  return Math.round(monthlyCents * 12 * (1 - discountPct / 100));
}

export function effectiveStorageLimitMb(args: {
  planStorageMb: number;
  packageCapacityMb?: number | null;
  extraMb?: number;
}): number {
  const base = args.packageCapacityMb && args.packageCapacityMb > 0 ? args.packageCapacityMb : args.planStorageMb;
  return Math.max(0, base) + Math.max(0, args.extraMb ?? 0);
}

export function estimateAiCostCents(
  inputTokens: number,
  outputTokens: number,
  a: CostAssumptions
): number {
  return Math.ceil(
    (inputTokens / 1_000_000) * a.geminiInputPer1MCents +
      (outputTokens / 1_000_000) * a.geminiOutputPer1MCents
  );
}

export function formatMargin(marginPct: number): string {
  return `${marginPct.toFixed(1)}%`;
}
