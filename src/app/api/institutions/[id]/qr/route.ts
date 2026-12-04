import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { getStore } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { findActiveOrgCode } from "@/server/services/organizations";
import type { Organization, OrganizationMember } from "@/lib/types";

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
  if (!found || found.org.id !== id) return NextResponse.json({ error: "That code is not active for this institution." }, { status: 404 });

  const origin = (process.env.APP_URL ?? request.nextUrl.origin).replace(/\/$/, "");
  const target = `${origin}/app/organization?code=${code}`;
  const svg = await QRCode.toString(target, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 1,
    width: 480,
    color: { dark: "#0b1220", light: "#ffffff" },
  });

  return new NextResponse(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "private, max-age=60",
    },
  });
}
