import { PASSCODE_TICKET_MINUTES } from "@/lib/constants";

const PREFIX = "paceup:unlocked:";
const UNLOCK_TTL_MS = PASSCODE_TICKET_MINUTES * 60_000;

export function scopeUnlockKey(scope: string): string {
  return `${PREFIX}${scope}`;
}

export function markScopeUnlocked(scope: string): void {
  try {
    window.sessionStorage.setItem(scopeUnlockKey(scope), String(Date.now()));
  } catch {
    /* storage can be unavailable; the gate still unlocked for this render */
  }
}

export function markScopesUnlocked(scopes: string[]): void {
  for (const scope of scopes) markScopeUnlocked(scope);
}

export function isScopeUnlocked(scope: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(scopeUnlockKey(scope));
    if (!raw) return false;
    const markedAt = Number(raw);
    if (!Number.isFinite(markedAt)) return false;
    return Date.now() - markedAt < UNLOCK_TTL_MS;
  } catch {
    return false;
  }
}
