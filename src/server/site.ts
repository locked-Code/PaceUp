import type { Plan, StoragePackage } from "@/lib/types";
import { ensureDefaults } from "@/lib/bootstrap";
import { getStore } from "@/lib/db";

export async function getPublicPricing(): Promise<{ plans: Plan[]; packages: StoragePackage[] }> {
  await ensureDefaults();
  const db = getStore();
  const plans = await db
    .collection<Plan>("plan_definitions")
    .find({ where: { active: true }, orderBy: { field: "order", direction: "asc" } });
  const packages = await db
    .collection<StoragePackage>("storage_packages")
    .find({ where: { active: true }, orderBy: { field: "order", direction: "asc" } });
  return { plans, packages };
}
