import { ImageResponse } from "next/og";
import { docBySlug } from "@/lib/docs";

export const alt = "PaceUp documentation";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const section = docBySlug(slug);
  const title = section?.title ?? "Documentation";
  const summary = section?.summary ?? "How PaceUp works, role by role.";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(150deg, #0a0f1f 0%, #0d1636 100%)",
          color: "#f4f6ff",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "#0033ff",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            P
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <div style={{ display: "flex", fontSize: 24, fontWeight: 700 }}>PaceUp</div>
            <div style={{ display: "flex", fontSize: 16, color: "#8fa0cc" }}>Documentation</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: 64,
              fontWeight: 700,
              lineHeight: 1.08,
              maxWidth: 960,
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 28,
              color: "#b9c4e6",
              lineHeight: 1.4,
              maxWidth: 900,
            }}
          >
            {summary}
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 20, color: "#8fa0cc" }}>
          Guides for members, project leads, organization owners and support staff.
        </div>
      </div>
    ),
    size
  );
}
