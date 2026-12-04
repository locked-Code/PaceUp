"use client";

import * as React from "react";
import {
  Boxes,
  Circle,
  CircleUserRound,
  Database,
  Diamond,
  Download,
  History,
  LayoutTemplate,
  Minus,
  Maximize2,
  MousePointer2,
  NotebookPen,
  Plus,
  Printer,
  Redo2,
  Save,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Unplug,
  Waypoints,
} from "lucide-react";
import { toast } from "sonner";
import type { CanvasEdge, CanvasEdgeKind, CanvasNode } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { restoreCanvasVersionAction, saveCanvasAction, generateCanvasDraftAction } from "@/server/actions/canvas";
import type { CanvasView } from "@/server/services/canvas";

const WIDTH = 1200;
const HEIGHT = 800;
const PALETTE = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0f766e", "#475569"];
const LAYER_LABELS = ["Context", "Design", "Detail"];

type Tool = "select" | "connect";

const SHAPES: { id: CanvasNode["shape"]; label: string; size: [number, number]; icon: React.ReactNode }[] = [
  { id: "box", label: "Box", size: [170, 64], icon: <Square className="size-3.5" /> },
  { id: "circle", label: "Circle", size: [120, 120], icon: <Circle className="size-3.5" /> },
  { id: "diamond", label: "Decision", size: [150, 96], icon: <Diamond className="size-3.5" /> },
  { id: "note", label: "Note", size: [190, 110], icon: <NotebookPen className="size-3.5" /> },
  { id: "actor", label: "Actor", size: [90, 130], icon: <CircleUserRound className="size-3.5" /> },
  { id: "usecase", label: "Use case", size: [170, 80], icon: <Boxes className="size-3.5" /> },
  { id: "class", label: "Class", size: [200, 140], icon: <LayoutTemplate className="size-3.5" /> },
  { id: "component", label: "Component", size: [190, 90], icon: <Type className="size-3.5" /> },
  { id: "database", label: "Database", size: [140, 110], icon: <Database className="size-3.5" /> },
];

const EDGE_KINDS: { id: CanvasEdgeKind; label: string }[] = [
  { id: "association", label: "Association" },
  { id: "inheritance", label: "Inheritance" },
  { id: "dependency", label: "Dependency" },
  { id: "aggregation", label: "Aggregation" },
];

interface TemplateNode extends Omit<CanvasNode, "id"> {
  key: string;
}

interface TemplateEdge {
  from: string;
  to: string;
  label?: string;
  kind?: CanvasEdgeKind;
}

const TEMPLATES: Record<string, { label: string; nodes: TemplateNode[]; edges: TemplateEdge[] }> = {
  blank: { label: "Blank", nodes: [], edges: [] },
  uml: {
    label: "UML class diagram",
    nodes: [
      { key: "user", x: 90, y: 80, width: 210, height: 150, label: "User", detail: "- id: string\n- email: string\n+ signIn()", shape: "class", color: "#2563eb", align: "left", layer: 1 },
      { key: "project", x: 500, y: 80, width: 220, height: 150, label: "Project", detail: "- title: string\n- ownerId: string\n+ invite()", shape: "class", color: "#7c3aed", align: "left", layer: 1 },
      { key: "task", x: 500, y: 340, width: 220, height: 150, label: "Task", detail: "- title: string\n- status: Status\n+ submit()", shape: "class", color: "#16a34a", align: "left", layer: 2 },
      { key: "member", x: 90, y: 340, width: 210, height: 130, label: "Member", detail: "- role: Role\n+ review()", shape: "class", color: "#d97706", align: "left", layer: 2 },
    ],
    edges: [
      { from: "user", to: "project", label: "owns", kind: "association" },
      { from: "project", to: "task", label: "contains", kind: "aggregation" },
      { from: "member", to: "task", label: "works on", kind: "association" },
      { from: "member", to: "user", kind: "inheritance" },
    ],
  },
  usecase: {
    label: "Use case diagram",
    nodes: [
      { key: "student", x: 70, y: 300, width: 90, height: 130, label: "Student", shape: "actor", color: "#2563eb", layer: 0 },
      { key: "lecturer", x: 70, y: 90, width: 90, height: 130, label: "Lecturer", shape: "actor", color: "#7c3aed", layer: 0 },
      { key: "join", x: 400, y: 110, width: 200, height: 80, label: "Join project", shape: "usecase", color: "#16a34a", layer: 1 },
      { key: "submit", x: 400, y: 300, width: 200, height: 80, label: "Submit task", shape: "usecase", color: "#d97706", layer: 1 },
      { key: "review", x: 400, y: 480, width: 200, height: 80, label: "Review submission", shape: "usecase", color: "#dc2626", layer: 1 },
    ],
    edges: [
      { from: "lecturer", to: "join", kind: "association" },
      { from: "lecturer", to: "review", kind: "association" },
      { from: "student", to: "join", kind: "association" },
      { from: "student", to: "submit", kind: "association" },
    ],
  },
  component: {
    label: "Component diagram",
    nodes: [
      { key: "web", x: 90, y: 100, width: 200, height: 90, label: "Web app", detail: "Next.js · RSC", shape: "component", color: "#2563eb", layer: 0 },
      { key: "api", x: 480, y: 100, width: 200, height: 90, label: "Server actions", detail: "validation · permissions", shape: "component", color: "#7c3aed", layer: 1 },
      { key: "db", x: 480, y: 380, width: 150, height: 110, label: "Data store", shape: "database", color: "#16a34a", layer: 1 },
      { key: "mail", x: 860, y: 100, width: 200, height: 90, label: "Email queue", detail: "outbox · Resend", shape: "component", color: "#d97706", layer: 2 },
    ],
    edges: [
      { from: "web", to: "api", label: "calls", kind: "dependency" },
      { from: "api", to: "db", label: "reads/writes", kind: "association" },
      { from: "api", to: "mail", label: "queues", kind: "dependency" },
    ],
  },
  erd: {
    label: "ER diagram",
    nodes: [
      { key: "users", x: 80, y: 90, width: 200, height: 130, label: "users", detail: "id PK\nemail\nname", shape: "class", color: "#2563eb", align: "left", layer: 1 },
      { key: "projects", x: 480, y: 90, width: 220, height: 130, label: "projects", detail: "id PK\nowner_id FK\ntitle", shape: "class", color: "#7c3aed", align: "left", layer: 1 },
      { key: "tasks", x: 480, y: 360, width: 220, height: 140, label: "tasks", detail: "id PK\nproject_id FK\nstatus", shape: "class", color: "#16a34a", align: "left", layer: 2 },
    ],
    edges: [
      { from: "projects", to: "users", label: "owner", kind: "association" },
      { from: "tasks", to: "projects", label: "1:N", kind: "aggregation" },
    ],
  },
};

function newNode(shape: CanvasNode["shape"], index: number, layer: number): CanvasNode {
  const preset = SHAPES.find((s) => s.id === shape)!;
  return {
    id: crypto.randomUUID(),
    x: 70 + (index % 4) * 220,
    y: 70 + Math.floor(index / 4) * 150,
    width: preset.size[0],
    height: preset.size[1],
    label: preset.label,
    shape,
    color: PALETTE[index % PALETTE.length],
    layer,
  };
}

function center(node: CanvasNode) {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

const SNAP_PX = 6;
const MIN_WIDTH = 40;
const MIN_HEIGHT = 30;

/** Path for a connector, plus the point where its label should sit. */
function edgeGeometry(edge: CanvasEdge, from: CanvasNode, to: CanvasNode) {
  const a = center(from);
  const b = center(to);
  if (!edge.curved) {
    return { d: `M ${a.x} ${a.y} L ${b.x} ${b.y}`, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const bow = Math.min(140, Math.max(36, dist * 0.2));
  const cx = (a.x + b.x) / 2 - (dy / dist) * bow;
  const cy = (a.y + b.y) / 2 + (dx / dist) * bow;
  return {
    d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
    mid: { x: (a.x + 2 * cx + b.x) / 4, y: (a.y + 2 * cy + b.y) / 4 },
  };
}

function NodeShape({ node }: { node: CanvasNode }) {
  const fill = `${node.color}1f`;
  if (node.shape === "circle" || node.shape === "usecase") {
    return <ellipse cx={node.x + node.width / 2} cy={node.y + node.height / 2} rx={node.width / 2} ry={node.height / 2} fill={fill} stroke={node.color} strokeWidth={1.6} />;
  }
  if (node.shape === "diamond") {
    const cx = node.x + node.width / 2;
    const cy = node.y + node.height / 2;
    return (
      <polygon
        points={`${cx},${node.y} ${node.x + node.width},${cy} ${cx},${node.y + node.height} ${node.x},${cy}`}
        fill={fill}
        stroke={node.color}
        strokeWidth={1.6}
      />
    );
  }
  if (node.shape === "actor") {
    const cx = node.x + node.width / 2;
    return (
      <g fill="none" stroke={node.color} strokeWidth={2}>
        <circle cx={cx} cy={node.y + 22} r={16} fill={fill} />
        <line x1={cx} y1={node.y + 38} x2={cx} y2={node.y + 82} />
        <line x1={cx - 28} y1={node.y + 54} x2={cx + 28} y2={node.y + 54} />
        <line x1={cx} y1={node.y + 82} x2={cx - 24} y2={node.y + 116} />
        <line x1={cx} y1={node.y + 82} x2={cx + 24} y2={node.y + 116} />
      </g>
    );
  }
  if (node.shape === "database") {
    const cx = node.x + node.width / 2;
    return (
      <g fill={fill} stroke={node.color} strokeWidth={1.6}>
        <ellipse cx={cx} cy={node.y + 16} rx={node.width / 2} ry={14} />
        <path d={`M ${node.x} ${node.y + 16} L ${node.x} ${node.y + node.height - 16} A ${node.width / 2} 14 0 0 0 ${node.x + node.width} ${node.y + node.height - 16} L ${node.x + node.width} ${node.y + 16}`} />
      </g>
    );
  }
  if (node.shape === "component") {
    return (
      <g>
        <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={6} fill={fill} stroke={node.color} strokeWidth={1.6} />
        <rect x={node.x - 14} y={node.y + 18} width={28} height={14} rx={3} fill="#ffffff" stroke={node.color} strokeWidth={1.4} />
        <rect x={node.x - 14} y={node.y + 44} width={28} height={14} rx={3} fill="#ffffff" stroke={node.color} strokeWidth={1.4} />
      </g>
    );
  }
  if (node.shape === "text") {
    return <rect x={node.x} y={node.y} width={node.width} height={node.height} fill="transparent" stroke="none" />;
  }
  const isUml = node.shape === "class";
  return (
    <g>
      <rect
        x={node.x}
        y={node.y}
        width={node.width}
        height={node.height}
        rx={node.shape === "note" ? 4 : 10}
        fill={node.shape === "note" ? "#fefce8" : fill}
        stroke={node.color}
        strokeWidth={1.6}
        strokeDasharray={node.shape === "note" ? "5 4" : undefined}
      />
      {isUml && <line x1={node.x} y1={node.y + 34} x2={node.x + node.width} y2={node.y + 34} stroke={node.color} strokeWidth={1.2} />}
    </g>
  );
}

function markerFor(kind: CanvasEdgeKind | undefined): string {
  switch (kind) {
    case "inheritance":
      return "url(#canvas-triangle)";
    case "aggregation":
      return "url(#canvas-diamond)";
    default:
      return "url(#canvas-arrow)";
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const raw of text.split("\n")) {
    let line = "";
    for (const word of raw.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/** Render the board to an offscreen canvas so PNG/PDF exports include labels. */
function renderBoard(nodes: CanvasNode[], edges: CanvasEdge[], scale = 2): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not render the canvas.");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const byId = new Map(nodes.map((node) => [node.id, node]));

  ctx.font = "12px system-ui, -apple-system, Segoe UI, sans-serif";
  for (const edge of edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) continue;
    const a = center(from);
    const b = center(to);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.setLineDash(edge.dashed || edge.kind === "dependency" || edge.kind === "inheritance" ? [7, 5] : []);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    let labelAt = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (edge.curved) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(140, Math.max(36, dist * 0.2));
      const cx = (a.x + b.x) / 2 - (dy / dist) * bow;
      const cy = (a.y + b.y) / 2 + (dx / dist) * bow;
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      labelAt = { x: (a.x + 2 * cx + b.x) / 4, y: (a.y + 2 * cy + b.y) / 4 };
    } else {
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const tipX = b.x - Math.cos(angle) * Math.min(to.width, to.height) * 0.35;
    const tipY = b.y - Math.sin(angle) * Math.min(to.width, to.height) * 0.35;
    if (edge.kind !== "aggregation") {
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(angle - 0.4) * 9, tipY - Math.sin(angle - 0.4) * 9);
      ctx.lineTo(tipX - Math.cos(angle + 0.4) * 9, tipY - Math.sin(angle + 0.4) * 9);
      ctx.closePath();
      ctx.fill();
    }
    if (edge.label) {
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(edge.label, labelAt.x, labelAt.y - 4);
    }
  }

  for (const node of nodes) {
    const fill = `${node.color}1f`;
    ctx.strokeStyle = node.color;
    ctx.lineWidth = 1.6;
    ctx.fillStyle = node.shape === "note" ? "#fefce8" : fill;
    if (node.shape === "circle" || node.shape === "usecase") {
      ctx.beginPath();
      ctx.ellipse(node.x + node.width / 2, node.y + node.height / 2, node.width / 2, node.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (node.shape === "diamond") {
      const cx = node.x + node.width / 2;
      const cy = node.y + node.height / 2;
      ctx.beginPath();
      ctx.moveTo(cx, node.y);
      ctx.lineTo(node.x + node.width, cy);
      ctx.lineTo(cx, node.y + node.height);
      ctx.lineTo(node.x, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (node.shape === "actor") {
      const cx = node.x + node.width / 2;
      ctx.strokeStyle = node.color;
      ctx.beginPath();
      ctx.arc(cx, node.y + 22, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, node.y + 38);
      ctx.lineTo(cx, node.y + 82);
      ctx.moveTo(cx - 26, node.y + 54);
      ctx.lineTo(cx + 26, node.y + 54);
      ctx.moveTo(cx, node.y + 82);
      ctx.lineTo(cx - 22, node.y + 114);
      ctx.moveTo(cx, node.y + 82);
      ctx.lineTo(cx + 22, node.y + 114);
      ctx.stroke();
    } else if (node.shape === "database") {
      const cx = node.x + node.width / 2;
      ctx.beginPath();
      ctx.ellipse(cx, node.y + 16, node.width / 2, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(node.x, node.y + 16);
      ctx.lineTo(node.x, node.y + node.height - 16);
      ctx.moveTo(node.x + node.width, node.y + 16);
      ctx.lineTo(node.x + node.width, node.y + node.height - 16);
      ctx.ellipse(cx, node.y + node.height - 16, node.width / 2, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (node.shape === "component") {
      roundRectPath(ctx, node.x, node.y, node.width, node.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(node.x - 14, node.y + 18, 28, 14);
      ctx.strokeRect(node.x - 14, node.y + 18, 28, 14);
      ctx.fillRect(node.x - 14, node.y + 44, 28, 14);
      ctx.strokeRect(node.x - 14, node.y + 44, 28, 14);
    } else if (node.shape === "text") {
      /* free text has no shape */
    } else {
      roundRectPath(ctx, node.x, node.y, node.width, node.height, node.shape === "note" ? 4 : 10);
      if (node.shape === "note") ctx.setLineDash([5, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      if (node.shape === "class") {
        ctx.beginPath();
        ctx.moveTo(node.x, node.y + 34);
        ctx.lineTo(node.x + node.width, node.y + 34);
        ctx.stroke();
      }
    }

    const alignLeft = node.shape === "class" || node.align === "left";
    ctx.textAlign = alignLeft ? "left" : "center";
    ctx.fillStyle = "#0f172a";
    ctx.font = "500 13px system-ui, -apple-system, Segoe UI, sans-serif";
    const textX = alignLeft ? node.x + 10 : node.x + node.width / 2;
    ctx.textBaseline = "top";
    const labelLines = wrapLines(ctx, node.label || "Untitled", node.width - 20);
    let textY = node.shape === "class" ? node.y + 8 : node.y + (node.detail ? 14 : node.height / 2 - 8);
    for (const line of labelLines.slice(0, 3)) {
      ctx.fillText(line, textX, textY, node.width - 20);
      textY += 16;
    }
    if (node.detail) {
      ctx.fillStyle = "#64748b";
      ctx.font = "11px system-ui, -apple-system, Segoe UI, sans-serif";
      textY += 2;
      for (const line of wrapLines(ctx, node.detail, node.width - 20).slice(0, 8)) {
        ctx.fillText(line, textX, textY, node.width - 20);
        textY += 14;
      }
    }
  }
  return canvas;
}

export function CanvasView({ projectId, initial }: { projectId: string; initial: CanvasView }) {
  const [nodes, setNodes] = React.useState<CanvasNode[]>(initial.nodes);
  const [edges, setEdges] = React.useState<CanvasEdge[]>(initial.edges);
  const [version, setVersion] = React.useState(initial.version);
  const [updatedAt, setUpdatedAt] = React.useState(initial.updatedAt);
  const [updatedByName, setUpdatedByName] = React.useState(initial.updatedByName);
  const [versions, setVersions] = React.useState(initial.versions);
  const [dirty, setDirty] = React.useState(false);
  const [tool, setTool] = React.useState<Tool>("select");
  const [connectFrom, setConnectFrom] = React.useState<string | null>(null);
  const [selectedNode, setSelectedNode] = React.useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [remoteNewer, setRemoteNewer] = React.useState(false);
  const [activeLayer, setActiveLayer] = React.useState(0);
  const [visibleLayers, setVisibleLayers] = React.useState([true, true, true]);
  const [zoom, setZoom] = React.useState(1);
  const [templateKey, setTemplateKey] = React.useState("blank");
  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiPrompt, setAiPrompt] = React.useState("");
  const [aiBusy, setAiBusy] = React.useState(false);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const dragRef = React.useRef<{ id: string; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const resizeRef = React.useRef<{
    id: string;
    handle: "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const nodesRef = React.useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = React.useRef(edges);
  edgesRef.current = edges;
  const undoRef = React.useRef<Array<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>>([]);
  const redoRef = React.useRef<Array<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>>([]);
  const [historyTick, setHistoryTick] = React.useState(0);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [guides, setGuides] = React.useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const lastHistoryAt = React.useRef(0);
  const dirtyRef = React.useRef(false);
  dirtyRef.current = dirty;

  const snapshot = React.useCallback(
    () => ({ nodes: nodesRef.current.map((node) => ({ ...node })), edges: edgesRef.current.map((edge) => ({ ...edge })) }),
    []
  );

  function pushHistory() {
    undoRef.current.push(snapshot());
    if (undoRef.current.length > 60) undoRef.current.shift();
    redoRef.current = [];
    setHistoryTick((tick) => tick + 1);
  }

  /** Coalesces rapid field edits (typing) into one undo step per burst. */
  function pushHistoryCoalesced() {
    const now = Date.now();
    if (now - lastHistoryAt.current < 700) {
      lastHistoryAt.current = now;
      return;
    }
    lastHistoryAt.current = now;
    pushHistory();
  }

  function undo() {
    const previous = undoRef.current.pop();
    if (!previous) {
      toast.info("Nothing to undo.");
      return;
    }
    redoRef.current.push(snapshot());
    setNodes(previous.nodes);
    setEdges(previous.edges);
    setSelectedNode(null);
    setSelectedEdge(null);
    setEditing(null);
    mutate();
    setHistoryTick((tick) => tick + 1);
  }

  function redo() {
    const next = redoRef.current.pop();
    if (!next) {
      toast.info("Nothing to redo.");
      return;
    }
    undoRef.current.push(snapshot());
    setNodes(next.nodes);
    setEdges(next.edges);
    setSelectedNode(null);
    setSelectedEdge(null);
    setEditing(null);
    mutate();
    setHistoryTick((tick) => tick + 1);
  }

  const canEdit = initial.canEdit;

  const point = React.useCallback((event: React.PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    };
  }, []);

  const mutate = React.useCallback(() => {
    setDirty(true);
    setRemoteNewer(false);
  }, []);

  React.useEffect(() => {
    if (!canEdit) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" });
        if (!response.ok) return;
        const remote = (await response.json()) as CanvasView;
        if (remote.version > version) {
          if (!dirtyRef.current) {
            setNodes(remote.nodes);
            setEdges(remote.edges);
            setVersion(remote.version);
            setUpdatedAt(remote.updatedAt);
            setUpdatedByName(remote.updatedByName);
            setVersions(remote.versions);
          } else {
            setRemoteNewer(true);
          }
        }
      } catch {
        /* offline poll is best-effort */
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [canEdit, projectId, version]);

  function addShape(shape: CanvasNode["shape"]) {
    pushHistory();
    const node = newNode(shape, nodes.length, activeLayer);
    setNodes((current) => [...current, node]);
    setSelectedNode(node.id);
    setSelectedEdge(null);
    setTool("select");
    mutate();
  }

  function applyTemplate(key: string) {
    setTemplateKey(key);
    const template = TEMPLATES[key];
    if (!template || !template.nodes.length) return;
    pushHistory();
    const idByKey = new Map<string, string>();
    const nextNodes: CanvasNode[] = template.nodes.map((item) => {
      const id = crypto.randomUUID();
      idByKey.set(item.key, id);
      return { ...item, id };
    });
    const nextEdges: CanvasEdge[] = template.edges
      .filter((edge) => idByKey.has(edge.from) && idByKey.has(edge.to))
      .map((edge) => ({
        id: crypto.randomUUID(),
        from: idByKey.get(edge.from)!,
        to: idByKey.get(edge.to)!,
        label: edge.label,
        kind: edge.kind,
        dashed: edge.kind === "dependency" || edge.kind === "inheritance",
      }));
    setNodes(nextNodes);
    setEdges(nextEdges);
    setSelectedNode(null);
    setSelectedEdge(null);
    setVisibleLayers([true, true, true]);
    mutate();
    toast.info(`${template.label} template loaded — save to share it.`);
  }

  function onNodePointerDown(event: React.PointerEvent, node: CanvasNode) {
    if (!canEdit) return;
    event.stopPropagation();
    if (tool === "connect") {
      if (!connectFrom) {
        setConnectFrom(node.id);
        return;
      }
      if (connectFrom !== node.id) {
        pushHistory();
        setEdges((current) => [
          ...current,
          { id: crypto.randomUUID(), from: connectFrom, to: node.id, kind: "association" },
        ]);
        mutate();
      }
      setConnectFrom(null);
      return;
    }
    setSelectedNode(node.id);
    setSelectedEdge(null);
    setEditing(null);
    const start = point(event);
    pushHistory();
    dragRef.current = { id: node.id, startX: start.x, startY: start.y, originX: node.x, originY: node.y };
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent) {
    const resize = resizeRef.current;
    if (resize) {
      const current = point(event);
      const dx = current.x - resize.startX;
      const dy = current.y - resize.startY;
      let { x, y, width, height } = resize;
      if (resize.handle.includes("e")) width = resize.width + dx;
      if (resize.handle.includes("s")) height = resize.height + dy;
      if (resize.handle.includes("w")) {
        width = resize.width - dx;
        x = resize.x + dx;
      }
      if (resize.handle.includes("n")) {
        height = resize.height - dy;
        y = resize.y + dy;
      }
      width = Math.round(Math.min(Math.max(width, MIN_WIDTH), WIDTH - x));
      height = Math.round(Math.min(Math.max(height, MIN_HEIGHT), HEIGHT - y));
      if (resize.handle.includes("w")) x = Math.min(Math.max(x, 0), resize.x + resize.width - MIN_WIDTH);
      if (resize.handle.includes("n")) y = Math.min(Math.max(y, 0), resize.y + resize.height - MIN_HEIGHT);
      width = Math.min(width, WIDTH - x);
      height = Math.min(height, HEIGHT - y);
      setNodes((list) => list.map((node) => (node.id === resize.id ? { ...node, x, y, width, height } : node)));
      setDirty(true);
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const current = point(event);
    let x = Math.round(Math.min(Math.max(drag.originX + current.x - drag.startX, 0), WIDTH));
    let y = Math.round(Math.min(Math.max(drag.originY + current.y - drag.startY, 0), HEIGHT));
    const dragged = nodesRef.current.find((node) => node.id === drag.id);
    if (!dragged) return;
    x = Math.min(x, WIDTH - dragged.width);
    y = Math.min(y, HEIGHT - dragged.height);
    // Snap to other shapes' edges and centers.
    let guideX: number | null = null;
    let guideY: number | null = null;
    let bestX = SNAP_PX + 1;
    let bestY = SNAP_PX + 1;
    for (const other of nodesRef.current) {
      if (other.id === drag.id) continue;
      for (const target of [other.x, other.x + other.width / 2, other.x + other.width]) {
        for (const offset of [0, dragged.width / 2, dragged.width]) {
          const delta = target - (x + offset);
          if (Math.abs(delta) <= SNAP_PX && Math.abs(delta) < bestX) {
            bestX = Math.abs(delta);
            x = Math.round(target - offset);
            guideX = target;
          }
        }
      }
      for (const target of [other.y, other.y + other.height / 2, other.y + other.height]) {
        for (const offset of [0, dragged.height / 2, dragged.height]) {
          const delta = target - (y + offset);
          if (Math.abs(delta) <= SNAP_PX && Math.abs(delta) < bestY) {
            bestY = Math.abs(delta);
            y = Math.round(target - offset);
            guideY = target;
          }
        }
      }
    }
    x = Math.min(Math.max(x, 0), WIDTH - dragged.width);
    y = Math.min(Math.max(y, 0), HEIGHT - dragged.height);
    setGuides({ x: guideX, y: guideY });
    setNodes((list) => list.map((node) => (node.id === drag.id ? { ...node, x, y } : node)));
    setDirty(true);
  }

  function onPointerUp() {
    if (resizeRef.current) {
      resizeRef.current = null;
      mutate();
      return;
    }
    if (dragRef.current) {
      dragRef.current = null;
      setGuides({ x: null, y: null });
      mutate();
    }
  }

  function startResize(event: React.PointerEvent, node: CanvasNode, handle: "nw" | "ne" | "sw" | "se") {
    if (!canEdit) return;
    event.stopPropagation();
    setSelectedNode(node.id);
    setSelectedEdge(null);
    setEditing(null);
    pushHistory();
    const start = point(event);
    resizeRef.current = {
      id: node.id,
      handle,
      startX: start.x,
      startY: start.y,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
    };
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function beginEditing(node: CanvasNode) {
    if (!canEdit) return;
    setSelectedNode(node.id);
    setSelectedEdge(null);
    pushHistory();
    setEditing(node.id);
  }

  function updateSelected(patch: Partial<CanvasNode>) {
    if (!selectedNode) return;
    pushHistoryCoalesced();
    setNodes((list) => list.map((node) => (node.id === selectedNode ? { ...node, ...patch } : node)));
    mutate();
  }

  function updateNode(id: string, patch: Partial<CanvasNode>) {
    setNodes((list) => list.map((node) => (node.id === id ? { ...node, ...patch } : node)));
    mutate();
  }

  function updateEdge(patch: Partial<CanvasEdge>) {
    if (!selectedEdge) return;
    pushHistoryCoalesced();
    setEdges((list) => list.map((edge) => (edge.id === selectedEdge ? { ...edge, ...patch } : edge)));
    mutate();
  }

  function removeSelection() {
    if (selectedNode) {
      pushHistory();
      setNodes((list) => list.filter((node) => node.id !== selectedNode));
      setEdges((list) => list.filter((edge) => edge.from !== selectedNode && edge.to !== selectedNode));
      setSelectedNode(null);
      setEditing(null);
      mutate();
      return;
    }
    if (selectedEdge) {
      pushHistory();
      setEdges((list) => list.filter((edge) => edge.id !== selectedEdge));
      setSelectedEdge(null);
      mutate();
    }
  }

  function applyRemote(remote: CanvasView) {
    setNodes(remote.nodes);
    setEdges(remote.edges);
    setVersion(remote.version);
    setUpdatedAt(remote.updatedAt);
    setUpdatedByName(remote.updatedByName);
    setVersions(remote.versions);
    setDirty(false);
    setRemoteNewer(false);
    setSelectedNode(null);
    setSelectedEdge(null);
  }

  async function save() {
    if (!canEdit) return;
    setBusy(true);
    const result = await saveCanvasAction(projectId, { version, nodes, edges });
    setBusy(false);
    if (!result.ok || !result.data) {
      toast.error(result.ok ? "The canvas could not be saved." : result.error);
      return;
    }
    applyRemote(result.data);
    toast.success("Canvas saved.");
  }

  function loadRemote() {
    fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" })
      .then((response) => response.json())
      .then((remote: CanvasView) => applyRemote(remote))
      .catch(() => toast.error("Could not load the latest canvas."));
  }

  async function restore(versionId: string, label: string) {
    if (!window.confirm(`Restore ${label}? The current board is kept in version history.`)) return;
    setBusy(true);
    const result = await restoreCanvasVersionAction(projectId, versionId);
    setBusy(false);
    if (!result.ok || !result.data) {
      toast.error(result.ok ? "Restore failed." : result.error);
      return;
    }
    applyRemote(result.data);
    toast.success("Version restored as a new save.");
  }

  function boardCanvas() {
    const selected = visibleNodes;
    const ids = new Set(selected.map((node) => node.id));
    return renderBoard(selected, edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)));
  }

  function exportPng() {
    try {
      const canvas = boardCanvas();
      canvas.toBlob((blob) => {
        if (!blob) {
          toast.error("The PNG could not be created.");
          return;
        }
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = `canvas-v${version}.png`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(href);
        toast.success("Canvas exported as PNG.");
      }, "image/png");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    }
  }

  function exportPdf() {
    try {
      const dataUrl = boardCanvas().toDataURL("image/png");
      const win = window.open("", "_blank");
      if (!win) {
        toast.error("Allow pop-ups to export the PDF.");
        return;
      }
      win.document.write(
        `<!doctype html><html><head><title>Canvas v${version}</title><style>@page{size:landscape;margin:12mm}body{margin:0;font-family:system-ui,sans-serif}img{width:100%;height:auto}p{font-size:11px;color:#555;margin:8px 0 0}</style></head><body><img src="${dataUrl}" alt="Canvas"/><p>PaceUp planning canvas · version ${version}</p><script>window.onload=function(){window.print();}<\/script></body></html>`
      );
      win.document.close();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    }
  }

  async function generateDraft() {
    if (aiPrompt.trim().length < 5) {
      toast.error("Describe the diagram you want first.");
      return;
    }
    setAiBusy(true);
    const result = await generateCanvasDraftAction(projectId, { prompt: aiPrompt.trim() });
    setAiBusy(false);
    if (!result.ok || !result.data) {
      toast.error(result.ok ? "The assistant returned no diagram." : result.error);
      return;
    }
    const draft = result.data;
    pushHistory();
    setNodes((current) => [...current, ...draft.nodes].slice(0, 200));
    setEdges((current) => [...current, ...draft.edges].slice(0, 400));
    setSelectedNode(null);
    setSelectedEdge(null);
    mutate();
    setAiOpen(false);
    toast.success(`${draft.summary} ${draft.nodes.length} shapes added — review, move, then save.`);
  }

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const selected = selectedNode ? nodeById.get(selectedNode) ?? null : null;
  const selectedEdgeData = selectedEdge ? edges.find((edge) => edge.id === selectedEdge) ?? null : null;
  const layerVisible = (node: CanvasNode) => visibleLayers[node.layer ?? 0] !== false;
  const visibleNodes = nodes.filter(layerVisible);
  const visibleIds = new Set(visibleNodes.map((node) => node.id));

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        Boolean(target) &&
        (target!.tagName === "INPUT" || target!.tagName === "TEXTAREA" || target!.tagName === "SELECT" || target!.isContentEditable);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        if (typing) return;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        if (typing) return;
        event.preventDefault();
        redo();
        return;
      }
      if (!typing && canEdit && (event.key === "Delete" || event.key === "Backspace") && (selectedNode || selectedEdge)) {
        event.preventDefault();
        removeSelection();
        return;
      }
      if (event.key === "Escape") {
        setSelectedNode(null);
        setSelectedEdge(null);
        setEditing(null);
        setConnectFrom(null);
        setTool("select");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit, selectedNode, selectedEdge, editing, tool]);

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2">
            <Waypoints className="size-4" /> Planning canvas
            <Badge variant={dirty ? "warning" : "success"}>{dirty ? "Unsaved changes" : `Saved · v${version}`}</Badge>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-1.5" data-history-tick={historyTick}>
            <Button size="sm" variant="outline" onClick={exportPng} title="Download as PNG">
              <Download /> PNG
            </Button>
            <Button size="sm" variant="outline" onClick={exportPdf} title="Print or save as PDF">
              <Printer /> PDF
            </Button>
            {canEdit && (
              <>
                <Button size="sm" variant={aiOpen ? "default" : "outline"} onClick={() => setAiOpen((open) => !open)}>
                  <Sparkles /> AI diagram
                </Button>
                <select
                  aria-label="Canvas template"
                  className="h-8 rounded-[4px] border border-input bg-background px-2 text-[12px]"
                  value={templateKey}
                  onChange={(event) => applyTemplate(event.target.value)}
                >
                  {Object.entries(TEMPLATES).map(([key, template]) => (
                    <option key={key} value={key}>
                      {template.label}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant={tool === "connect" ? "default" : "outline"}
                  onClick={() => {
                    setTool(tool === "connect" ? "select" : "connect");
                    setConnectFrom(null);
                  }}
                >
                  {tool === "connect" ? <Unplug /> : <MousePointer2 />} {tool === "connect" ? "Connecting…" : "Connect"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={undo}
                  disabled={!undoRef.current.length}
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                >
                  <Undo2 />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={redo}
                  disabled={!redoRef.current.length}
                  title="Redo (Ctrl+Shift+Z)"
                  aria-label="Redo"
                >
                  <Redo2 />
                </Button>
                <Button size="sm" variant="outline" onClick={removeSelection} disabled={!selectedNode && !selectedEdge}>
                  <Trash2 /> Remove
                </Button>
                <Button size="sm" onClick={save} loading={busy} disabled={!dirty}>
                  <Save /> Save
                </Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {aiOpen && canEdit && (
            <div className="space-y-2 rounded-[6px] border border-primary/30 bg-primary/[0.04] p-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold">
                <Sparkles className="size-3.5" /> Draft a diagram from this project
              </p>
              <p className="text-[11px] text-muted-foreground">
                Uses this project’s phases, batches and tasks as context and adds to the existing board. Generated shapes
                are an editable, unsaved draft — review them before saving.
              </p>
              <Textarea
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                rows={2}
                maxLength={1500}
                placeholder="e.g. A use-case diagram for students submitting work and lecturers reviewing it"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setAiOpen(false)} disabled={aiBusy}>
                  Cancel
                </Button>
                <Button size="sm" onClick={generateDraft} loading={aiBusy} disabled={aiBusy}>
                  <Sparkles /> Generate shapes
                </Button>
              </div>
            </div>
          )}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {SHAPES.map((shape) => (
                  <Button key={shape.id} size="sm" variant="outline" onClick={() => addShape(shape.id)}>
                    {shape.icon} {shape.label}
                  </Button>
                ))}
              </div>
              <span className="mx-1 h-5 w-px bg-border" />
              <span className="text-[11px] text-muted-foreground">Layer</span>
              {LAYER_LABELS.map((label, index) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setActiveLayer(index)}
                  className={`rounded-[4px] border px-2 py-1 text-[11px] ${
                    activeLayer === index ? "border-primary bg-primary/10 font-medium text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
              <span className="mx-1 h-5 w-px bg-border" />
              <span className="text-[11px] text-muted-foreground">Show</span>
              {LAYER_LABELS.map((label, index) => (
                <label key={label} className="flex items-center gap-1 text-[11px]">
                  <input
                    type="checkbox"
                    checked={visibleLayers[index] !== false}
                    onChange={(event) =>
                      setVisibleLayers((current) => current.map((value, i) => (i === index ? event.target.checked : value)))
                    }
                  />
                  {label}
                </label>
              ))}
              <span className="ml-auto flex items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} aria-label="Zoom out">
                  <Minus />
                </Button>
                <span className="w-10 text-center text-[11px] text-muted-foreground">{Math.round(zoom * 100)}%</span>
                <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))} aria-label="Zoom in">
                  <Plus />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setZoom(1)} aria-label="Reset zoom">
                  <Maximize2 />
                </Button>
              </span>
            </div>
          )}
          {!canEdit && (
            <p className="rounded-[4px] border border-border bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
              The planning canvas is a Premium feature. This board is read-only on your current plan.
            </p>
          )}
          {remoteNewer && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px]">
              <span>A teammate saved a newer version of this canvas.</span>
              <Button size="sm" variant="outline" onClick={loadRemote}>
                Load their version
              </Button>
            </div>
          )}
          {tool === "connect" && (
            <p className="text-[11px] text-muted-foreground">
              {connectFrom ? "Now click the target shape." : "Click the source shape, then the target shape."}
            </p>
          )}
          <div className="overflow-auto rounded-lg border border-border bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:22px_22px]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              style={{ width: `${zoom * 100}%` }}
              className="block h-auto touch-none select-none"
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
              onClick={() => {
                if (tool === "select") {
                  setSelectedNode(null);
                  setSelectedEdge(null);
                }
              }}
            >
              <defs>
                <marker id="canvas-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted-foreground)" />
                </marker>
                <marker id="canvas-triangle" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" orient="auto">
                  <path d="M 1 1 L 11 6 L 1 11 z" fill="#ffffff" stroke="var(--muted-foreground)" strokeWidth="1.2" />
                </marker>
                <marker id="canvas-diamond" viewBox="0 0 12 12" refX="1" refY="6" markerWidth="10" markerHeight="10" orient="auto">
                  <path d="M 1 6 L 6 1 L 11 6 L 6 11 z" fill="#ffffff" stroke="var(--muted-foreground)" strokeWidth="1.2" />
                </marker>
              </defs>
              {edges.map((edge) => {
                const from = nodeById.get(edge.from);
                const to = nodeById.get(edge.to);
                if (!from || !to || !visibleIds.has(from.id) || !visibleIds.has(to.id)) return null;
                const a = center(from);
                const b = center(to);
                const geo = edgeGeometry(edge, from, to);
                const active = edge.id === selectedEdge;
                const kind = edge.kind ?? "association";
                return (
                  <g key={edge.id}>
                    <path
                      d={geo.d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                      className="cursor-pointer"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedEdge(edge.id);
                        setSelectedNode(null);
                        setEditing(null);
                      }}
                    />
                    <path
                      d={geo.d}
                      fill="none"
                      stroke={active ? "var(--primary)" : "var(--muted-foreground)"}
                      strokeWidth={active ? 3 : 1.6}
                      strokeDasharray={edge.dashed || kind === "dependency" || kind === "inheritance" ? "7 5" : undefined}
                      markerEnd={kind === "aggregation" ? undefined : markerFor(kind)}
                      markerStart={kind === "aggregation" ? markerFor(kind) : undefined}
                      pointerEvents="none"
                    />
                    {edge.label && (
                      <text x={geo.mid.x} y={geo.mid.y - 6} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)" pointerEvents="none">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}
              {guides.x !== null && (
                <line x1={guides.x} y1={0} x2={guides.x} y2={HEIGHT} stroke="var(--primary)" strokeWidth={1} strokeDasharray="4 4" opacity={0.6} pointerEvents="none" />
              )}
              {guides.y !== null && (
                <line x1={0} y1={guides.y} x2={WIDTH} y2={guides.y} stroke="var(--primary)" strokeWidth={1} strokeDasharray="4 4" opacity={0.6} pointerEvents="none" />
              )}
              {visibleNodes.map((node) => (
                <g
                  key={node.id}
                  onPointerDown={(event) => {
                    if (editing === node.id) return;
                    onNodePointerDown(event, node);
                  }}
                  onDoubleClick={() => beginEditing(node)}
                  className={canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-default"}
                  opacity={connectFrom === node.id ? 0.65 : 1}
                >
                  <NodeShape node={node} />
                  {selectedNode === node.id && (
                    <rect
                      x={node.x - 5}
                      y={node.y - 5}
                      width={node.width + 10}
                      height={node.height + 10}
                      rx={12}
                      fill="none"
                      stroke="var(--primary)"
                      strokeDasharray="4 4"
                      pointerEvents="none"
                    />
                  )}
                  <foreignObject
                    x={node.x + 6}
                    y={node.y + 6}
                    width={Math.max(node.width - 12, 1)}
                    height={Math.max(node.height - 12, 1)}
                    pointerEvents={editing === node.id ? "auto" : "none"}
                  >
                    {editing === node.id ? (
                      <textarea
                        autoFocus
                        value={node.label}
                        maxLength={200}
                        onPointerDown={(event) => event.stopPropagation()}
                        onDoubleClick={(event) => event.stopPropagation()}
                        onChange={(event) => updateNode(node.id, { label: event.target.value })}
                        onBlur={() => setEditing(null)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
                            event.preventDefault();
                            (event.target as HTMLTextAreaElement).blur();
                          }
                        }}
                        className="h-full w-full resize-none rounded bg-white/90 px-1 text-center text-[13px] font-medium leading-4 text-foreground outline outline-1 outline-primary"
                      />
                    ) : (
                      <div
                        className={`flex h-full w-full flex-col overflow-hidden px-1 ${
                          node.shape === "class" || node.align === "left"
                            ? "items-start justify-start text-left"
                            : "items-center justify-center text-center"
                        }`}
                      >
                        <span className={`text-[13px] font-medium leading-4 ${node.shape === "class" ? "py-1" : ""}`}>
                          {node.label || "Untitled"}
                        </span>
                        {node.detail && (
                          <span className="mt-1 whitespace-pre-line text-[11px] leading-4 text-muted-foreground">{node.detail}</span>
                        )}
                      </div>
                    )}
                  </foreignObject>
                  {selectedNode === node.id &&
                    canEdit &&
                    editing !== node.id &&
                    (["nw", "ne", "sw", "se"] as const).map((handle) => {
                      const hx = handle.includes("w") ? node.x : node.x + node.width;
                      const hy = handle.includes("n") ? node.y : node.y + node.height;
                      return (
                        <rect
                          key={handle}
                          x={hx - 4}
                          y={hy - 4}
                          width={8}
                          height={8}
                          fill="#ffffff"
                          stroke="var(--primary)"
                          strokeWidth={1.4}
                          className={handle === "nw" || handle === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize"}
                          pointerEvents="all"
                          onPointerDown={(event) => startResize(event, node, handle)}
                        />
                      );
                    })}
                </g>
              ))}
            </svg>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {updatedByName ? `Last saved by ${updatedByName}` : "Not saved yet"}
            {updatedAt ? ` · ${new Date(updatedAt).toLocaleString()}` : ""} · shared with the project team, saved on
            your server.
          </p>
          {canEdit && (
            <p className="text-[11px] text-muted-foreground">
              Double-click a shape to edit its label · drag a corner to resize · Delete removes the selection · Ctrl+Z
              undoes, Ctrl+Shift+Z redoes · connectors snap to nearby shapes.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
        {(selected || selectedEdgeData) && canEdit && (
          <Card>
            <CardHeader>
              <CardTitle className="text-[13px]">{selected ? "Shape" : "Connection"}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {selected && (
                <>
                  <label className="space-y-1 text-[11px] text-muted-foreground sm:col-span-2">
                    Label
                    <Input value={selected.label} maxLength={200} onChange={(event) => updateSelected({ label: event.target.value })} />
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground">
                    Layer
                    <select
                      className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
                      value={selected.layer ?? 0}
                      onChange={(event) => updateSelected({ layer: Number(event.target.value) })}
                    >
                      {LAYER_LABELS.map((label, index) => (
                        <option key={label} value={index}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground">
                    Shape
                    <select
                      className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
                      value={selected.shape}
                      onChange={(event) => updateSelected({ shape: event.target.value as CanvasNode["shape"] })}
                    >
                      {SHAPES.map((shape) => (
                        <option key={shape.id} value={shape.id}>
                          {shape.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground">
                    Color
                    <span className="flex flex-wrap gap-1.5 pt-1">
                      {PALETTE.map((color) => (
                        <button
                          key={color}
                          type="button"
                          aria-label={`Use ${color}`}
                          onClick={() => updateSelected({ color })}
                          className={`size-6 rounded-full border-2 ${selected.color === color ? "border-foreground" : "border-transparent"}`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </span>
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground">
                    Width
                    <Input
                      type="number"
                      min={40}
                      max={1200}
                      value={selected.width}
                      onChange={(event) => updateSelected({ width: Math.max(40, Number(event.target.value) || 40) })}
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground">
                    Height
                    <Input
                      type="number"
                      min={30}
                      max={800}
                      value={selected.height}
                      onChange={(event) => updateSelected({ height: Math.max(30, Number(event.target.value) || 30) })}
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground sm:col-span-2">
                    Detail lines (class attributes, notes)
                    <textarea
                      className="min-h-20 w-full rounded-[4px] border border-input bg-background px-2 py-1.5 text-[13px]"
                      maxLength={600}
                      value={selected.detail ?? ""}
                      onChange={(event) => updateSelected({ detail: event.target.value })}
                      placeholder={"- id: string\n- title: string\n+ save()"}
                    />
                  </label>
                </>
              )}
              {selectedEdgeData && (
                <>
                  <label className="space-y-1 text-[11px] text-muted-foreground sm:col-span-2">
                    Connection label
                    <Input
                      value={selectedEdgeData.label ?? ""}
                      maxLength={120}
                      onChange={(event) => updateEdge({ label: event.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-muted-foreground">
                    Kind
                    <select
                      className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
                      value={selectedEdgeData.kind ?? "association"}
                      onChange={(event) => updateEdge({ kind: event.target.value as CanvasEdgeKind })}
                    >
                      {EDGE_KINDS.map((kind) => (
                        <option key={kind.id} value={kind.id}>
                          {kind.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 pt-5 text-[12px]">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedEdgeData.dashed)}
                      onChange={(event) => updateEdge({ dashed: event.target.checked })}
                    />
                    Dashed line
                  </label>
                  <label className="flex items-center gap-2 pt-5 text-[12px]">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedEdgeData.curved)}
                      onChange={(event) => updateEdge({ curved: event.target.checked })}
                    />
                    Curved line
                  </label>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <Card className={selected || selectedEdgeData ? "" : "lg:col-span-2"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[13px]">
              <History className="size-3.5" /> Version history
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {versions.length === 0 && <p className="text-[12px] text-muted-foreground">No saved versions yet.</p>}
            {versions.map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-2 rounded-[4px] border border-border px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium">
                    v{row.version} · {row.savedByName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(row.savedAt).toLocaleString()} · {row.nodeCount} shapes
                  </p>
                </div>
                {canEdit && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => restore(row.id, `v${row.version}`)}>
                    Restore
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
