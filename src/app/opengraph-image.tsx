import { ImageResponse } from "next/og";

export const alt = "PaceUp — Plan Smart. Move Forward.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CHIPS = ["Phases & tasks", "Review approvals", "Team chat", "Calendar", "AI planning"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #070b16 0%, #0a1230 58%, #0b1c63 100%)",
          color: "#f4f6ff",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 76,
              height: 76,
              borderRadius: 20,
              background: "#0033ff",
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            P
          </div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>PaceUp</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div
            style={{
              display: "flex",
              fontSize: 74,
              fontWeight: 700,
              lineHeight: 1.05,
              maxWidth: 960,
            }}
          >
            Plan smart. Move forward.
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              color: "#b9c4e6",
              lineHeight: 1.4,
              maxWidth: 920,
            }}
          >
            Projects, approvals, files and team conversation in one calm workspace.
          </div>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {CHIPS.map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                padding: "10px 20px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(255,255,255,0.06)",
                fontSize: 20,
                color: "#dbe3ff",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size
  );
}
