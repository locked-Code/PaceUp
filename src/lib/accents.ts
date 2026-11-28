export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
  hsl: string;
  foreground: string;
}

/**
 * 20 curated accent presets. The first is the official PaceUp brand blue
 * extracted from the supplied logo (#0033FF).
 */
export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "paceup", name: "PaceUp Blue", hex: "#0033FF", hsl: "228 100% 50%", foreground: "0 0% 100%" },
  { id: "indigo", name: "Indigo", hex: "#4F46E5", hsl: "243 75% 59%", foreground: "0 0% 100%" },
  { id: "violet", name: "Violet", hex: "#7C3AED", hsl: "262 83% 58%", foreground: "0 0% 100%" },
  { id: "purple", name: "Purple", hex: "#9333EA", hsl: "272 72% 47%", foreground: "0 0% 100%" },
  { id: "fuchsia", name: "Fuchsia", hex: "#C026D3", hsl: "292 84% 61%", foreground: "0 0% 100%" },
  { id: "pink", name: "Pink", hex: "#DB2777", hsl: "333 71% 51%", foreground: "0 0% 100%" },
  { id: "rose", name: "Rose", hex: "#E11D48", hsl: "347 77% 50%", foreground: "0 0% 100%" },
  { id: "red", name: "Red", hex: "#DC2626", hsl: "0 72% 51%", foreground: "0 0% 100%" },
  { id: "orange", name: "Orange", hex: "#EA580C", hsl: "21 90% 48%", foreground: "0 0% 100%" },
  { id: "amber", name: "Amber", hex: "#B45309", hsl: "26 91% 38%", foreground: "0 0% 100%" },
  { id: "yellow", name: "Gold", hex: "#A16207", hsl: "35 92% 33%", foreground: "0 0% 100%" },
  { id: "lime", name: "Lime", hex: "#4D7C0F", hsl: "82 78% 27%", foreground: "0 0% 100%" },
  { id: "green", name: "Green", hex: "#16A34A", hsl: "142 76% 36%", foreground: "0 0% 100%" },
  { id: "emerald", name: "Emerald", hex: "#059669", hsl: "160 84% 39%", foreground: "0 0% 100%" },
  { id: "teal", name: "Teal", hex: "#0D9488", hsl: "175 84% 32%", foreground: "0 0% 100%" },
  { id: "cyan", name: "Cyan", hex: "#0E7490", hsl: "192 91% 36%", foreground: "0 0% 100%" },
  { id: "sky", name: "Sky", hex: "#0284C7", hsl: "200 98% 39%", foreground: "0 0% 100%" },
  { id: "slate", name: "Slate", hex: "#475569", hsl: "215 25% 35%", foreground: "0 0% 100%" },
  { id: "graphite", name: "Graphite", hex: "#334155", hsl: "215 28% 27%", foreground: "0 0% 100%" },
  { id: "midnight", name: "Midnight", hex: "#1E293B", hsl: "217 33% 17%", foreground: "0 0% 100%" },
];

export function getAccent(id: string | null | undefined): AccentPreset {
  return ACCENT_PRESETS.find((a) => a.id === id) ?? ACCENT_PRESETS[0];
}

export const PROJECT_ACCENTS = [
  "#0033FF",
  "#4F46E5",
  "#7C3AED",
  "#DB2777",
  "#DC2626",
  "#EA580C",
  "#D97706",
  "#16A34A",
  "#059669",
  "#0891B2",
  "#0284C7",
  "#475569",
];
