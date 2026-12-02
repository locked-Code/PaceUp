"use client";

import * as React from "react";

/**
 * Compact dial used for page navigation: three hands spinning at accelerated
 * speeds so the loader reads as "working" even during short waits. The full
 * analog face is reserved for the launch splash.
 */
export function MiniClockLoader({ className }: { className?: string }) {
  const hand = (spin: string, extra?: React.CSSProperties): React.CSSProperties =>
    ({ "--clock-spin": spin, transformOrigin: "20px 20px", ...extra }) as React.CSSProperties;

  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="17" fill="none" strokeWidth="1.4" className="stroke-border" />
      {[0, 90, 180, 270].map((angle) => {
        const rad = ((angle - 90) * Math.PI) / 180;
        return (
          <circle
            key={angle}
            cx={20 + Math.cos(rad) * 12}
            cy={20 + Math.sin(rad) * 12}
            r="0.9"
            className="fill-primary/35"
          />
        );
      })}
      <g className="clock-loop-hand" style={hand("26s")}>
        <line x1="20" y1="20" x2="20" y2="13" strokeWidth="1.6" strokeLinecap="round" className="stroke-primary/55" />
      </g>
      <g className="clock-loop-hand" style={hand("6.6s")}>
        <line x1="20" y1="20" x2="20" y2="10" strokeWidth="1.3" strokeLinecap="round" className="stroke-primary/80" />
      </g>
      <g className="clock-loop-hand" style={hand("1.1s")}>
        <line x1="20" y1="20" x2="20" y2="8.5" strokeWidth="0.9" strokeLinecap="round" className="stroke-primary" />
      </g>
      <circle cx="20" cy="20" r="1.7" className="fill-primary" />
    </svg>
  );
}
