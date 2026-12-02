/**
 * Test and QA accounts (E2E bots, presence probes, local admin checks) are kept
 * out of every platform-wide aggregate so the dashboard only reflects real use.
 * Matching is deliberately narrow: reserved documentation/test domains and E2E
 * plus-addresses.
 */
const TEST_DOMAINS = [
  "example.com",
  "example.org",
  "example.net",
  "paceup.test",
  "paceup.local",
  "test.paceup.app",
];

export function isTestAccountEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 0) return false;
  const domain = normalized.slice(at + 1);
  if (TEST_DOMAINS.includes(domain)) return true;
  return normalized.slice(0, at).includes("+e2e");
}

export function isTestAccount(user: { email?: string | null } | null | undefined): boolean {
  return Boolean(user && isTestAccountEmail(user.email));
}
