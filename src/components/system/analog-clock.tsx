"use client";

import * as React from "react";
import { clockAngles, type ClockAngles } from "@/lib/clock";
import { cn } from "@/lib/utils";

const CENTER = 110;
const RADIUS = 104;
const TICKS = Array.from({ length: 60 }, (_, index) => index);
const NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1);

function point(radius: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  return {
    x: (CENTER + Math.cos(radians) * radius).toFixed(2),
    y: (CENTER + Math.sin(radians) * radius).toFixed(2),
  };
}

function miniPoint(radius: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  return {
    x: (32 + Math.cos(radians) * radius).toFixed(2),
    y: (32 + Math.sin(radians) * radius).toFixed(2),
  };
}

export function AnalogClock({ className }: { className?: string }) {
  const [now, setNow] = React.useState<Date | null>(null);
  const angles: ClockAngles = now ? clockAngles(now) : { hour: 0, minute: 0, second: 0 };

  React.useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const handStyle = (degrees: number): React.CSSProperties => ({
    transform: `rotate(${degrees}deg)`,
    transformOrigin: `${CENTER}px ${CENTER}px`,
  });

  const pad = (value: number) => String(value).padStart(2, "0");
  const hour24 = now?.getHours() ?? 0;
  const suffix = now ? (hour24 < 12 ? "AM" : "PM") : "";
  const clockText = now
    ? `${pad(hour24)}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    : "--:--:--";
  // French time: after 12:59 the face re-labels 1…12 as 13…24 in place.
  const labels24 = hour24 >= 13;

  const face = (
    <svg
      viewBox="0 0 220 220"
      className={cn("block h-auto", className)}
      role="img"
      aria-label={now ? `Local time ${clockText}` : "Local time"}
    >
      <circle cx={CENTER} cy={CENTER} r={RADIUS} className="fill-card" />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={RADIUS - 3}
        fill="none"
        strokeWidth={1}
        className="stroke-primary/25"
      />
      <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" strokeWidth={1.2} className="stroke-border" />

      {TICKS.map((tick) => {
        const major = tick % 5 === 0;
        const start = point(major ? 94 : 98, tick * 6 - 90);
        const end = point(103, tick * 6 - 90);
        return (
          <line
            key={tick}
            x1={start.x}
            y1={start.y}
            x2={end.x}
            y2={end.y}
            strokeWidth={major ? 2.4 : 1}
            strokeLinecap="round"
            className={major ? "stroke-foreground/75" : "stroke-foreground/25"}
          />
        );
      })}

      {NUMBERS.map((number) => {
        const { x, y } = point(81, number * 30 - 90);
        return (
          <text
            key={number}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-foreground"
            style={{ fontSize: labels24 ? 11.5 : 13, fontWeight: 600 }}
          >
            {labels24 ? number + 12 : number}
          </text>
        );
      })}

      {suffix && (
        <text
          x={CENTER}
          y={146}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-muted-foreground"
          style={{ fontSize: 8, fontWeight: 700, letterSpacing: 1.4 }}
        >
          {suffix}
        </text>
      )}

      <g
        style={{
          ...handStyle(angles.hour),
          transition: "transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <line
          x1={CENTER}
          y1={CENTER}
          x2={CENTER}
          y2={66}
          strokeWidth={5}
          strokeLinecap="round"
          className="stroke-foreground"
        />
      </g>
      <g
        style={{
          ...handStyle(angles.minute),
          transition: "transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <line
          x1={CENTER}
          y1={CENTER}
          x2={CENTER}
          y2={44}
          strokeWidth={3.2}
          strokeLinecap="round"
          className="stroke-foreground"
        />
      </g>
      <g style={handStyle(angles.second)}>
        <line
          x1={CENTER}
          y1={122}
          x2={CENTER}
          y2={34}
          strokeWidth={1.6}
          strokeLinecap="round"
          className="stroke-primary"
        />
      </g>

      <circle cx={CENTER} cy={CENTER} r={4} className="fill-primary" />
      <circle cx={CENTER} cy={CENTER} r={1.6} className="fill-primary-foreground" />
    </svg>
  );

  return face;
}

const MINI_TICKS = Array.from({ length: 12 }, (_, index) => index);

export function LoadingClock({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("block", className)} aria-hidden="true">
      <circle cx="32" cy="32" r="30" className="fill-card" />
      <circle cx="32" cy="32" r="30" fill="none" strokeWidth="1" className="stroke-border" />
      {MINI_TICKS.map((tick) => {
        const dot = miniPoint(25, tick * 30 - 90);
        return (
          <circle
            key={tick}
            cx={dot.x}
            cy={dot.y}
            r={tick % 3 === 0 ? 1.5 : 1.1}
            className="fill-primary/45"
          />
        );
      })}
      <g className="clock-loop-hand" style={{ animationDuration: "16s" }}>
        <line
          x1="32"
          y1="32"
          x2="32"
          y2="21"
          strokeWidth="2.6"
          strokeLinecap="round"
          className="stroke-primary"
        />
      </g>
      <g className="clock-loop-hand" style={{ animationDuration: "4s" }}>
        <line
          x1="32"
          y1="32"
          x2="32"
          y2="13"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="stroke-primary/80"
        />
      </g>
      <circle cx="32" cy="32" r="2" className="fill-primary" />
    </svg>
  );
}