import { describe, expect, it } from "vitest";
import { can, capabilitiesFor } from "@/lib/permissions";

describe("project capabilities", () => {
  it("grants owners everything", () => {
    for (const capability of capabilitiesFor("owner")) {
      expect(can("owner", "active", capability)).toBe(true);
    }
    expect(can("owner", "active", "project.delete")).toBe(true);
  });

  it("never lets managers delete a project", () => {
    expect(can("manager", "active", "project.delete")).toBe(false);
    expect(can("manager", "active", "members.manage")).toBe(true);
  });

  it("keeps contributors out of structure and roles", () => {
    expect(can("contributor", "active", "structure.manage")).toBe(false);
    expect(can("contributor", "active", "roles.manage")).toBe(false);
    expect(can("contributor", "active", "task.edit")).toBe(true);
    expect(can("contributor", "active", "task.review")).toBe(false);
  });

  it("only lets reviewers and above review tasks", () => {
    expect(can("viewer", "active", "task.review")).toBe(false);
    expect(can("contributor", "active", "task.review")).toBe(false);
    expect(can("reviewer", "active", "task.review")).toBe(true);
    expect(can("lead", "active", "task.review")).toBe(true);
  });

  it("blocks suspended, removed, or missing memberships entirely", () => {
    expect(can("owner", "suspended", "project.view")).toBe(false);
    expect(can("owner", "removed", "project.view")).toBe(false);
    expect(can(null, "active", "project.view")).toBe(false);
    expect(capabilitiesFor("owner", "suspended").size).toBe(0);
  });

  it("lets viewers vote in polls but not post chat", () => {
    expect(can("viewer", "active", "poll.vote")).toBe(true);
    expect(can("viewer", "active", "chat.post")).toBe(false);
  });
});
