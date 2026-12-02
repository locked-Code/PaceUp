import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth/session";
import { getProject } from "@/server/access";
import { getMembership } from "@/server/access";
import { ensureJoinToken } from "@/server/services/join";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const membership = await getMembership(id, user.id);
  if (!membership || membership.status !== "active") {
    return NextResponse.json({ error: "No access to this project." }, { status: 403 });
  }

  const found = await getProject(id);
  if (!found) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const project = found.joinToken ? found : await ensureJoinToken(found);

  const origin = (process.env.APP_URL ?? request.nextUrl.origin).replace(/\/$/, "");
  const target = `${origin}/join/${project.joinToken}`;
  let svg = await QRCode.toString(target, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 1,
    width: 640,
    color: { dark: "#0b1220", light: "#ffffff" },
  });

  if (project.logoDataUrl) {
    const viewBox = /viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
    if (viewBox) {
      const size = Number(viewBox[3]);
      const box = size * 0.24;
      const offset = (size - box) / 2;
      const pad = size * 0.02;
      const overlay = `<rect x="${offset - pad}" y="${offset - pad}" width="${box + pad * 2}" height="${box + pad * 2}" rx="${pad}" fill="#ffffff"/><image href="${escapeXml(project.logoDataUrl)}" x="${offset}" y="${offset}" width="${box}" height="${box}" preserveAspectRatio="xMidYMid slice"/>`;
      svg = svg.replace(/<\/svg>/, `${overlay}</svg>`);
    }
  }

  return new NextResponse(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "private, max-age=60",
    },
  });
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}