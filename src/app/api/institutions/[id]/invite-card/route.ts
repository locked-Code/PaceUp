import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { getStore } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { findActiveOrgCode } from "@/server/services/organizations";
import type { Organization, OrganizationMember } from "@/lib/types";

const CARD_WIDTH = 720;
const CARD_HEIGHT = 1000;
const QR_SIZE = 460;
const QR_X = (CARD_WIDTH - QR_SIZE) / 2;
const QR_Y = 236;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initialsOf(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "PU";
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function wrapName(name: string, maxChars = 26, maxLines = 2): string[] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  let truncated = false;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) {
        truncated = true;
        break;
      }
    } else {
      line = candidate;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (truncated) lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\W+$/, "")}…`;
  return lines;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(id);
  if (!org || org.plan !== "institution") return NextResponse.json({ error: "Institution not found." }, { status: 404 });
  const membership = (
    await db.collection<OrganizationMember>("org_members").find({ where: { orgId: id, userId: user.id, status: "active" }, limit: 1 })
  )[0];
  if (!membership && org.ownerId !== user.id) {
    return NextResponse.json({ error: "No access to this institution." }, { status: 403 });
  }

  const code = (request.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return NextResponse.json({ error: "A valid join code is required." }, { status: 400 });
  const found = await findActiveOrgCode(code);
  if (!found || found.org.id !== id) {
    return NextResponse.json({ error: "That code is not active for this institution." }, { status: 404 });
  }

  const expiresRaw = request.nextUrl.searchParams.get("expires");
  const expires = expiresRaw ? new Date(expiresRaw) : null;
  const expiresLabel =
    expires && !Number.isNaN(expires.getTime())
      ? expires.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
      : "7 days from creation";

  const origin = (process.env.APP_URL ?? request.nextUrl.origin).replace(/\/$/, "");
  const target = `${origin}/app/organization?code=${code}`;
  const qrSvg = await QRCode.toString(target, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 2,
    color: { dark: "#0b1220", light: "#ffffff" },
  });
  const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(qrSvg);
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(qrSvg)?.[1] ?? "";
  const modules = viewBox ? Number(viewBox[1]) : 33;
  const scale = QR_SIZE / modules;

  const center = QR_X + QR_SIZE / 2;
  const centerY = QR_Y + QR_SIZE / 2;
  const logoSize = 92;
  const logoMark = org.logoDataUrl
    ? `<rect x="${center - logoSize / 2 - 8}" y="${centerY - logoSize / 2 - 8}" width="${logoSize + 16}" height="${logoSize + 16}" rx="14" fill="#ffffff"/>
       <image href="${escapeXml(org.logoDataUrl)}" x="${center - logoSize / 2}" y="${centerY - logoSize / 2}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${center}" cy="${centerY}" r="${logoSize / 2 + 8}" fill="#ffffff" stroke="#0b1220" stroke-width="2"/>
       <circle cx="${center}" cy="${centerY}" r="${logoSize / 2}" fill="#0b1220"/>
       <text x="${center}" y="${centerY + 11}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="34" font-weight="700" fill="#ffffff">${escapeXml(initialsOf(org.name))}</text>`;

  const nameLines = wrapName(org.name);
  const nameMarkup = nameLines
    .map(
      (line, index) =>
        `<text x="${CARD_WIDTH / 2}" y="${112 + index * 40}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="32" font-weight="700" fill="#0b1220">${escapeXml(line)}</text>`
    )
    .join("");

  const host = origin.replace(/^https?:\/\//, "");
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="#ffffff"/>
  <rect width="${CARD_WIDTH}" height="8" fill="#2563eb"/>
  <text x="${CARD_WIDTH / 2}" y="56" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="4" fill="#64748b">INSTITUTION INVITE</text>
  ${nameMarkup}
  <text x="${CARD_WIDTH / 2}" y="${nameLines.length > 1 ? 196 : 156}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" fill="#64748b">Scan to join on PaceUp</text>
  <g transform="translate(${QR_X} ${QR_Y}) scale(${scale})" shape-rendering="crispEdges">${inner}</g>
  ${logoMark}
  <text x="${CARD_WIDTH / 2}" y="772" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="600" letter-spacing="3" fill="#64748b">JOIN CODE</text>
  <text x="${CARD_WIDTH / 2}" y="820" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="40" font-weight="700" letter-spacing="10" fill="#0b1220">${escapeXml(code)}</text>
  <text x="${CARD_WIDTH / 2}" y="856" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" fill="#64748b">Expires ${escapeXml(expiresLabel)}</text>
  <line x1="80" y1="898" x2="${CARD_WIDTH - 80}" y2="898" stroke="#e2e8f0" stroke-width="1"/>
  <text x="${CARD_WIDTH / 2}" y="934" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" fill="#334155">Enter the code at ${escapeXml(host)}/app/organization</text>
  <text x="${CARD_WIDTH / 2}" y="960" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="600" letter-spacing="2" fill="#94a3b8">PACEUP</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "private, max-age=60",
    },
  });
}