"use client";

import * as React from "react";
import { Circle, Diamond, MousePointer2, NotebookPen, Save, Square, Trash2, Unplug, Waypoints } from "lucide-react";
import { toast } from "sonner";
import type { CanvasEdge, CanvasNode } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { saveCanvasAction } from "@/server/actions/canvas";
import type { CanvasView } from "@/server/services/canvas";

const WIDTH = 1200;
const HEIGHT = 800;
const PALETTE = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0f766e", "#475569"];

type Tool = "select" | "connect";

const SHAPES: { id: CanvasNode["shape"]; label: string; size: [number, number]; icon: React.ReactNode }[] = [
  { id: "box", label: "Box", size: [170, 64], icon: <Square className="size-3.5" /> },
  { id: "circle", label: "Circle", size: [120, 120], icon: <Circle className="size-3.5" /> },
  { id: "diamond", label: "Decision", size: [150, 96], icon: <Diamond className="size-3.5" /> },
  { id: "note", label: "Note", size: [190, 110], icon: <NotebookPen className="size-3.5" /> },
];

function newNode(shape: CanvasNode["shape"], index: number): CanvasNode {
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
  };
}

function center(node: CanvasNode) {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function NodeShape({ node }: { node: CanvasNode }) {
  const fill = `${node.color}1f`;
  if (node.shape === "circle") {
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
  return (
    <rect
      x={node.x}
      y={node.y}
      width={node.width}
      height={node.height}
      rx={node.shape === "note" ? 4 : 10}
      fill={fill}
      stroke={node.color}
      strokeWidth={1.6}
      strokeDasharray={node.shape === "note" ? "5 4" : undefined}
    />
  );
}

export function CanvasView({ projectId, initial }: { projectId: string; initial: CanvasView }) {
  const [nodes, setNodes] = React.useState<CanvasNode[]>(initial.nodes);
  const [edges, setEdges] = React.useState<CanvasEdge[]>(initial.edges);
  const [version, setVersion] = React.useState(initial.version);
  const [updatedAt, setUpdatedAt] = React.useState(initial.updatedAt);
  const [updatedByName, setUpdatedByName] = React.useState(initial.updatedByName);
  const [dirty, setDirty] = React.useState(false);
  const [tool, setTool] = React.useState<Tool>("select");
  const [connectFrom, setConnectFrom] = React.useState<string | null>(null);
  const [selectedNode, setSelectedNode] = React.useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [remoteNewer, setRemoteNewer] = React.useState(false);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const dragRef = React.useRef<{ id: string; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const dirtyRef = React.useRef(false);
  dirtyRef.current = dirty;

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
    const node = newNode(shape, nodes.length);
    setNodes((current) => [...current, node]);
    setSelectedNode(node.id);
    setSelectedEdge(null);
    setTool("select");
    mutate();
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
        setEdges((current) => [
          ...current,
          { id: crypto.randomUUID(), from: connectFrom, to: node.id, dashed: false },
        ]);
        mutate();
      }
      setConnectFrom(null);
      return;
    }
    setSelectedNode(node.id);
    setSelectedEdge(null);
    const start = point(event);
    dragRef.current = { id: node.id, startX: start.x, startY: start.y, originX: node.x, originY: node.y };
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const current = point(event);
    setNodes((list) =>
      list.map((node) =>
        node.id === drag.id
          ? {
              ...node,
              x: Math.round(Math.min(Math.max(drag.originX + current.x - drag.startX, 0), WIDTH - node.width)),
              y: Math.round(Math.min(Math.max(drag.originY + current.y - drag.startY, 0), HEIGHT - node.height)),
            }
          : node
      )
    );
    setDirty(true);
  }

  function onPointerUp() {
    if (dragRef.current) {
      dragRef.current = null;
      mutate();
    }
  }

  function updateSelected(patch: Partial<CanvasNode>) {
    if (!selectedNode) return;
    setNodes((list) => list.map((node) => (node.id === selectedNode ? { ...node, ...patch } : node)));
    mutate();
  }

  function removeSelection() {
    if (selectedNode) {
      setNodes((list) => list.filter((node) => node.id !== selectedNode));
      setEdges((list) => list.filter((edge) => edge.from !== selectedNode && edge.to !== selectedNode));
      setSelectedNode(null);
      mutate();
      return;
    }
    if (selectedEdge) {
      setEdges((list) => list.filter((edge) => edge.id !== selectedEdge));
      setSelectedEdge(null);
      mutate();
    }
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
    setVersion(result.data.version);
    setUpdatedAt(result.data.updatedAt);
    setUpdatedByName(result.data.updatedByName);
    setDirty(false);
    setRemoteNewer(false);
    toast.success("Canvas saved.");
  }

  function loadRemote() {
    fetch(`/api/projects/${projectId}/canvas`, { cache: "no-store" })
      .then((response) => response.json())
      .then((remote: CanvasView) => {
        setNodes(remote.nodes);
        setEdges(remote.edges);
        setVersion(remote.version);
        setUpdatedAt(remote.updatedAt);
        setUpdatedByName(remote.updatedByName);
        setDirty(false);
        setRemoteNewer(false);
        setSelectedNode(null);
        setSelectedEdge(null);
      })
      .catch(() => toast.error("Could not load the latest canvas."));
  }

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const selected = selectedNode ? nodeById.get(selectedNode) ?? null : null;
  const selectedEdgeData = selectedEdge ? edges.find((edge) => edge.id === selectedEdge) ?? null : null;

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="flex items-center gap-2">
            <Waypoints className="size-4" /> Planning canvas
            <Badge variant={dirty ? "warning" : "success"}>{dirty ? "Unsaved changes" : `Saved · v${version}`}</Badge>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            {canEdit &&
              SHAPES.map((shape) => (
                <Button key={shape.id} size="sm" variant="outline" onClick={() => addShape(shape.id)}>
                  {shape.icon} {shape.label}
                </Button>
              ))}
            {canEdit && (
              <>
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
          <div className="overflow-hidden rounded-lg border border-border bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:22px_22px]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="block h-auto w-full touch-none select-none"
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
              </defs>
              {edges.map((edge) => {
                const from = nodeById.get(edge.from);
                const to = nodeById.get(edge.to);
                if (!from || !to) return null;
                const a = center(from);
                const b = center(to);
                const active = edge.id === selectedEdge;
                return (
                  <g key={edge.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={active ? "var(--primary)" : "var(--muted-foreground)"}
                      strokeWidth={active ? 3 : 1.6}
                      strokeDasharray={edge.dashed ? "7 5" : undefined}
                      markerEnd="url(#canvas-arrow)"
                      className="cursor-pointer"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedEdge(edge.id);
                        setSelectedNode(null);
                      }}
                    />
                    {edge.label && (
                      <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}
              {nodes.map((node) => (
                <g
                  key={node.id}
                  onPointerDown={(event) => onNodePointerDown(event, node)}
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
                  <foreignObject x={node.x + 6} y={node.y + 6} width={Math.max(node.width - 12, 1)} height={Math.max(node.height - 12, 1)} pointerEvents="none">
                    <div className="flex h-full w-full items-center justify-center overflow-hidden px-1 text-center text-[13px] font-medium leading-4 text-foreground">
                      {node.label || "Untitled"}
                    </div>
                  </foreignObject>
                </g>
              ))}
            </svg>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {updatedByName ? `Last saved by ${updatedByName}` : "Not saved yet"}
            {updatedAt ? ` · ${new Date(updatedAt).toLocaleString()}` : ""} · shared with the project team, saved on
            your server.
          </p>
        </CardContent>
      </Card>

      {(selected || selectedEdgeData) && canEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[13px]">{selected ? "Shape" : "Connection"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {selected && (
              <>
                <label className="space-y-1 text-[11px] text-muted-foreground lg:col-span-2">
                  Label
                  <Input value={selected.label} maxLength={200} onChange={(event) => updateSelected({ label: event.target.value })} />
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
              </>
            )}
            {selectedEdgeData && (
              <>
                <label className="space-y-1 text-[11px] text-muted-foreground lg:col-span-2">
                  Connection label
                  <Input
                    value={selectedEdgeData.label ?? ""}
                    maxLength={120}
                    onChange={(event) => {
                      setEdges((list) => list.map((edge) => (edge.id === selectedEdgeData.id ? { ...edge, label: event.target.value } : edge)));
                      mutate();
                    }}
                  />
                </label>
                <label className="flex items-center gap-2 pt-5 text-[12px]">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedEdgeData.dashed)}
                    onChange={(event) => {
                      setEdges((list) =>
                        list.map((edge) => (edge.id === selectedEdgeData.id ? { ...edge, dashed: event.target.checked } : edge))
                      );
                      mutate();
                    }}
                  />
                  Dashed line
                </label>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}