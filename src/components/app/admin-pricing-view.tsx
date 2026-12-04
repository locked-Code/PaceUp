"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Calculator, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { PricingAdminData } from "@/server/services/admin";
import { formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, Field } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  applyRecommendedPackagePriceAction,
  updateAddonAction,
  updatePlanAction,
  updateStoragePackageAction,
} from "@/server/actions/admin";

function dollars(cents: number) {
  return (cents / 100).toFixed(2);
}
function cents(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

interface AddonDraft {
  monthly: string;
  annual: string;
  active: boolean;
}

interface PlanDraft {
  monthly: string;
  annual: string;
  active: boolean;
  projects: string;
  members: string;
  tasks: string;
  ai: string;
  storage: string;
}

interface PackageDraft {
  monthly: string;
  annual: string;
  margin: string;
  active: boolean;
}

export function AdminPricingView({ data }: { data: PricingAdminData }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [planDrafts, setPlanDrafts] = React.useState<Record<string, PlanDraft>>(() =>
    Object.fromEntries(
      data.plans.map((plan) => [
        plan.id,
        {
          monthly: dollars(plan.priceMonthlyCents),
          annual: dollars(plan.priceAnnualCents),
          active: plan.active,
          projects: String(plan.limits.projects),
          members: String(plan.limits.membersPerProject),
          tasks: String(plan.limits.tasksPerProject),
          ai: String(plan.limits.aiRequestsPerMonth),
          storage: String(plan.limits.storageMb),
        },
      ])
    )
  );
  const [addonDrafts, setAddonDrafts] = React.useState<Record<string, AddonDraft>>(() =>
    Object.fromEntries(
      data.addons.map((addon) => [
        addon.id,
        { monthly: dollars(addon.monthlyCents), annual: dollars(addon.annualCents), active: addon.active },
      ])
    )
  );
  const [packageDrafts, setPackageDrafts] = React.useState<Record<string, PackageDraft>>(() =>
    Object.fromEntries(
      data.packages.map((row) => [
        row.package.id,
        {
          monthly: dollars(row.package.monthlyPriceCents),
          annual: dollars(row.package.annualPriceCents),
          margin: String(row.package.targetMarginPct),
          active: row.package.active,
        },
      ])
    )
  );

  function savePlan(planId: string) {
    const draft = planDrafts[planId];
    if (!draft) return;
    return async () => {
      setBusy(planId);
      const result = await updatePlanAction(planId, {
        priceMonthlyCents: cents(draft.monthly),
        priceAnnualCents: cents(draft.annual),
        active: draft.active,
        limits: {
          projects: Number(draft.projects),
          membersPerProject: Number(draft.members),
          tasksPerProject: Number(draft.tasks),
          aiRequestsPerMonth: Number(draft.ai),
          storageMb: Number(draft.storage),
        },
      });
      setBusy(null);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(result.message);
        router.refresh();
      }
    };
  }

  function savePackage(packageId: string) {
    const draft = packageDrafts[packageId];
    if (!draft) return;
    return async () => {
      setBusy(packageId);
      const result = await updateStoragePackageAction(packageId, {
        monthlyPriceCents: cents(draft.monthly),
        annualPriceCents: cents(draft.annual),
        targetMarginPct: Number(draft.margin),
        active: draft.active,
      });
      setBusy(null);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(result.message);
        router.refresh();
      }
    };
  }

  function saveAddon(addonId: string) {
    const draft = addonDrafts[addonId];
    if (!draft) return;
    return async () => {
      setBusy(addonId);
      const result = await updateAddonAction(addonId, {
        monthlyCents: cents(draft.monthly),
        annualCents: cents(draft.annual),
        active: draft.active,
      });
      setBusy(null);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(result.message);
        router.refresh();
      }
    };
  }

  async function applyRecommended(packageId: string) {
    setBusy(packageId);
    const result = await applyRecommendedPackagePriceAction(packageId);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`${result.message} (${formatMoney(result.data?.monthlyPriceCents ?? 0, "USD")}/mo)`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <span className="flex items-start gap-2">
          <Calculator className="mt-0.5 size-4 shrink-0" />
          <span>
            Prices are fee-aware: selling price = total estimated cost ÷ (1 − target margin − payment fee). Cost inputs
            are editable assumptions on the Platform settings page — verify them against your provider contracts before
            publishing prices.
          </span>
        </span>
      </Alert>

      <div className="grid gap-4 lg:grid-cols-2">
        {data.plans.map((plan) => {
          const draft = planDrafts[plan.id];
          if (!draft) return null;
          return (
            <Card key={plan.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>{plan.name}</CardTitle>
                    <CardDescription>
                      {plan.slug} · {plan.isPremium ? "Premium tier" : "Base tier"} · {plan.trialDays} trial days
                    </CardDescription>
                  </div>
                  <Badge variant={plan.isPremium ? "violet" : "muted"}>{plan.isPremium ? "Premium" : "Free"}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Monthly price (USD)">
                    <Input
                      inputMode="decimal"
                      value={draft.monthly}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], monthly: e.target.value } }))
                      }
                    />
                  </Field>
                  <Field label="Annual price (USD)">
                    <Input
                      inputMode="decimal"
                      value={draft.annual}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], annual: e.target.value } }))
                      }
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Field label="Projects">
                    <Input
                      inputMode="numeric"
                      value={draft.projects}
                      onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], projects: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Members / project">
                    <Input
                      inputMode="numeric"
                      value={draft.members}
                      onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], members: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Tasks / project">
                    <Input
                      inputMode="numeric"
                      value={draft.tasks}
                      onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], tasks: e.target.value } }))}
                    />
                  </Field>
                  <Field label="AI assists / month">
                    <Input
                      inputMode="numeric"
                      value={draft.ai}
                      onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], ai: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Storage (MB)">
                    <Input
                      inputMode="numeric"
                      value={draft.storage}
                      onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], storage: e.target.value } }))}
                    />
                  </Field>
                  <div className="flex items-end justify-between gap-2 pb-1">
                    <span className="text-[13px] text-muted-foreground">Published</span>
                    <Switch
                      checked={draft.active}
                      onCheckedChange={(checked) =>
                        setPlanDrafts((prev) => ({ ...prev, [plan.id]: { ...prev[plan.id], active: checked } }))
                      }
                      aria-label={`Publish ${plan.name} plan`}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button onClick={savePlan(plan.id)} disabled={busy === plan.id}>
                    {busy === plan.id ? "Saving…" : "Save plan"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Storage packages</CardTitle>
          <CardDescription>
            Each row shows the modelled monthly cost, the recommended price for the target margin, and your actual
            margin at the current price.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Package</TableHead>
                <TableHead>Cost / mo</TableHead>
                <TableHead>Recommended</TableHead>
                <TableHead>Monthly price</TableHead>
                <TableHead>Annual price</TableHead>
                <TableHead>Target margin</TableHead>
                <TableHead>Actual margin</TableHead>
                <TableHead>Published</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.packages.map((row) => {
                const draft = packageDrafts[row.package.id];
                if (!draft) return null;
                return (
                  <TableRow key={row.package.id}>
                    <TableCell>
                      <p className="font-medium">{row.package.name}</p>
                      <p className="text-[12px] text-muted-foreground">{row.package.capacityMb} MB · {row.package.slug}</p>
                    </TableCell>
                    <TableCell className="text-[12px]">{formatMoney(row.costCents, "USD")}</TableCell>
                    <TableCell className="text-[12px]">{formatMoney(row.recommendedCents, "USD")}</TableCell>
                    <TableCell>
                      <Input
                        inputMode="decimal"
                        value={draft.monthly}
                        className="h-8 w-24 text-[12px]"
                        onChange={(e) =>
                          setPackageDrafts((prev) => ({
                            ...prev,
                            [row.package.id]: { ...prev[row.package.id], monthly: e.target.value },
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        inputMode="decimal"
                        value={draft.annual}
                        className="h-8 w-24 text-[12px]"
                        onChange={(e) =>
                          setPackageDrafts((prev) => ({
                            ...prev,
                            [row.package.id]: { ...prev[row.package.id], annual: e.target.value },
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Input
                          inputMode="decimal"
                          value={draft.margin}
                          className="h-8 w-16 text-[12px]"
                          onChange={(e) =>
                            setPackageDrafts((prev) => ({
                              ...prev,
                              [row.package.id]: { ...prev[row.package.id], margin: e.target.value },
                            }))
                          }
                        />
                        <span className="text-[12px] text-muted-foreground">%</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.healthy ? "success" : "destructive"}>{row.marginPct.toFixed(1)}%</Badge>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={draft.active}
                        onCheckedChange={(checked) =>
                          setPackageDrafts((prev) => ({
                            ...prev,
                            [row.package.id]: { ...prev[row.package.id], active: checked },
                          }))
                        }
                        aria-label={`Publish ${row.package.name}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => applyRecommended(row.package.id)}
                          disabled={busy === row.package.id}
                          title="Set price from modelled cost and target margin"
                        >
                          <Sparkles className="size-3.5" /> Apply
                        </Button>
                        <Button size="sm" onClick={savePackage(row.package.id)} disabled={busy === row.package.id}>
                          {busy === row.package.id ? "…" : "Save"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Feature add-ons</CardTitle>
          <CardDescription>
            Add-ons are purchased through the same verified checkout as plans. The Notebook editor includes AI drafting
            and dictation; organization owners can buy it once for everyone inside.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Add-on</TableHead>
                <TableHead>Entitlement</TableHead>
                <TableHead>Monthly price</TableHead>
                <TableHead>Annual price</TableHead>
                <TableHead>Published</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.addons.map((addon) => {
                const draft = addonDrafts[addon.id];
                if (!draft) return null;
                return (
                  <TableRow key={addon.id}>
                    <TableCell>
                      <p className="font-medium">{addon.name}</p>
                      <p className="max-w-[260px] text-[12px] text-muted-foreground">{addon.description}</p>
                    </TableCell>
                    <TableCell className="text-[12px]">{addon.entitlement}</TableCell>
                    <TableCell>
                      <Input
                        inputMode="decimal"
                        value={draft.monthly}
                        className="h-8 w-24 text-[12px]"
                        onChange={(e) =>
                          setAddonDrafts((prev) => ({
                            ...prev,
                            [addon.id]: { ...prev[addon.id], monthly: e.target.value },
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        inputMode="decimal"
                        value={draft.annual}
                        className="h-8 w-24 text-[12px]"
                        onChange={(e) =>
                          setAddonDrafts((prev) => ({
                            ...prev,
                            [addon.id]: { ...prev[addon.id], annual: e.target.value },
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={draft.active}
                        onCheckedChange={(checked) =>
                          setAddonDrafts((prev) => ({
                            ...prev,
                            [addon.id]: { ...prev[addon.id], active: checked },
                          }))
                        }
                        aria-label={`Publish ${addon.name}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={saveAddon(addon.id)} disabled={busy === addon.id}>
                        {busy === addon.id ? "…" : "Save"}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
