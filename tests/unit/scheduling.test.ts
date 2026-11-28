import { describe, expect, it } from "vitest";
import {
  dateOnly,
  rangesOverlap,
  taskProgress,
  validateDateRange,
  validateSiblingOverlap,
  validateTaskSchedule,
  validateWithinRange,
} from "@/lib/scheduling";

describe("date helpers", () => {
  it("normalizes dates and rejects invalid input", () => {
    expect(dateOnly("2026-03-01T15:30:00.000Z")).toBe("2026-03-01");
    expect(dateOnly("")).toBeNull();
    expect(dateOnly("not-a-date")).toBeNull();
  });

  it("validates ranges", () => {
    expect(validateDateRange({ startDate: "2026-01-01", endDate: "2026-01-10" })).toBeNull();
    expect(validateDateRange({ startDate: "2026-01-10", endDate: "2026-01-01" })).toContain("start date");
  });

  it("keeps children inside their parent window", () => {
    const project = { startDate: "2026-01-01", endDate: "2026-12-31" };
    expect(validateWithinRange({ startDate: "2026-02-01", endDate: "2026-03-01" }, project, "Phase", "project")).toBeNull();
    expect(
      validateWithinRange({ startDate: "2025-12-01", endDate: "2026-03-01" }, project, "Phase", "project")
    ).toContain("must stay within");
  });

  it("detects overlaps inclusively", () => {
    expect(rangesOverlap({ startDate: "2026-01-01", endDate: "2026-01-10" }, { startDate: "2026-01-10", endDate: "2026-01-20" })).toBe(true);
    expect(rangesOverlap({ startDate: "2026-01-01", endDate: "2026-01-09" }, { startDate: "2026-01-10", endDate: "2026-01-20" })).toBe(false);
  });

  it("enforces sequential siblings unless parallel is allowed", () => {
    const candidate = { startDate: "2026-01-05", endDate: "2026-01-15", title: "Design" };
    const siblings = [{ startDate: "2026-01-10", endDate: "2026-01-20", title: "Build" }];
    expect(validateSiblingOverlap(candidate, siblings, false, "Phase")).toContain("overlaps");
    expect(validateSiblingOverlap(candidate, siblings, true, "Phase")).toBeNull();
  });

  it("checks task dates against batch, phase, and project", () => {
    const project = { startDate: "2026-01-01", endDate: "2026-12-31" };
    const phase = { startDate: "2026-02-01", endDate: "2026-06-30" };
    const batch = { startDate: "2026-02-01", endDate: "2026-03-31" };
    expect(validateTaskSchedule({ startDate: "2026-03-01", endDate: "2026-03-10" }, batch, phase, project)).toBeNull();
    expect(validateTaskSchedule({ startDate: "2026-04-01", endDate: "2026-04-10" }, batch, phase, project)).toContain("batch");
  });
});

describe("taskProgress", () => {
  it("derives progress from checklist and status", () => {
    expect(
      taskProgress({ status: "backlog", checklist: [{ id: "a", text: "x", done: true }, { id: "b", text: "y", done: false }] })
    ).toBe(45);
    expect(taskProgress({ status: "approved", checklist: [] })).toBe(100);
    expect(taskProgress({ status: "cancelled", checklist: [] })).toBe(0);
    expect(taskProgress({ status: "submitted", checklist: [] })).toBe(95);
    expect(taskProgress({ status: "in_progress", checklist: [] })).toBe(50);
    expect(taskProgress({ status: "blocked", checklist: [] })).toBe(20);
  });
});
