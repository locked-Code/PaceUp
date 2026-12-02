import { AwsClient } from "aws4fetch";
import { AppError } from "@/lib/errors";

/**
 * Cloudflare R2 through its S3-compatible API. Used instead of Firebase
 * Storage so the project can stay on the free Firebase Spark plan.
 *
 * Required: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
 * Optional: R2_ENDPOINT (custom/jurisdiction endpoint or a local stub in tests).
 */

const REQUIRED = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

export function r2Configured(): boolean {
  return REQUIRED.every((name) => Boolean(process.env[name]?.trim()));
}

function endpoint(): string {
  const custom = process.env.R2_ENDPOINT?.trim();
  if (custom) return custom.replace(/\/+$/, "");
  return `https://${process.env.R2_ACCOUNT_ID!.trim()}.r2.cloudflarestorage.com`;
}

function objectUrl(objectPath: string): string {
  const bucket = encodeURIComponent(process.env.R2_BUCKET!.trim());
  const key = objectPath
    .split("/")
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
  return `${endpoint()}/${bucket}/${key}`;
}

let client: AwsClient | null = null;

function awsClient(): AwsClient {
  if (!client) {
    client = new AwsClient({
      accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
      service: "s3",
      region: "auto",
      retries: 2,
    });
  }
  return client;
}

function requireConfigured(): void {
  if (!r2Configured()) throw new AppError("Cloudflare R2 storage is not configured.", { status: 503, code: "storage_unavailable" });
}

function failure(action: string, status: number, body: string): AppError {
  const detail = body.replace(/\s+/g, " ").slice(0, 200);
  return new AppError(`R2 ${action} failed (${status})${detail ? `: ${detail}` : "."}`, {
    status: 502,
    code: "storage_upstream_error",
  });
}

export async function saveR2File(buffer: Buffer, objectPath: string, contentType: string): Promise<{ objectPath: string }> {
  requireConfigured();
  const response = await awsClient().fetch(objectUrl(objectPath), {
    method: "PUT",
    // Node's Buffer is an ArrayBufferView; DOM's BodyInit type is narrower than undici's runtime support.
    body: buffer as unknown as BodyInit,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=0, no-store",
    },
  });
  if (!response.ok) throw failure("upload", response.status, await response.text().catch(() => ""));
  return { objectPath };
}

export async function r2DownloadUrl(objectPath: string, expiresSeconds = 900): Promise<string> {
  requireConfigured();
  const url = new URL(objectUrl(objectPath));
  url.searchParams.set("X-Amz-Expires", String(Math.max(60, Math.min(expiresSeconds, 7 * 24 * 3600))));
  const signed = await awsClient().sign(url, {
    method: "GET",
    aws: { signQuery: true, service: "s3", region: "auto" },
  });
  return signed.url;
}

export async function deleteR2File(objectPath: string): Promise<void> {
  if (!r2Configured()) return;
  const response = await awsClient()
    .fetch(objectUrl(objectPath), { method: "DELETE" })
    .catch(() => null);
  if (response && !response.ok && response.status !== 404) {
    throw failure("delete", response.status, await response.text().catch(() => ""));
  }
}
