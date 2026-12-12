import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computeElectricalSchematicLayout } from "../../features/electrical/logic/electricalSchematicLayout";
import type {
  ElectricalCompatibilityResult,
  ElectricalConnection,
  ElectricalDiagnostic,
  ElectricalPowerPathAnalysis,
} from "../../features/electrical/types/electrical.types";
import type { RobotPart } from "../../features/robot-builder/types/robot.types";

export interface DraftPinSelection {
  readonly partId: string;
  readonly interfaceId: string;
  readonly pinId?: string;
  readonly label: string;
}

interface ElectricalSchematicCanvasProps {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly connectionResults: Readonly<Record<string, ElectricalCompatibilityResult>>;
  readonly diagnostics: readonly ElectricalDiagnostic[];
  readonly powerAnalysis?: ElectricalPowerPathAnalysis;
  readonly selectedPartId: string | null;
  readonly selectedConnectionId: string | null;
  readonly selectedPinId: string | null;
  readonly draftSourcePort: DraftPinSelection | null;
  readonly onSelectPart: (partId: string) => void;
  readonly onSelectConnection: (connectionId: string | null) => void;
  readonly onPortClick: (port: DraftPinSelection) => void;
  readonly onClearDraftSource: () => void;
}

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.2;
const BUTTON_ZOOM_STEP = 0.15;
const WHEEL_ZOOM_STEP = 0.08;
const FIT_PADDING = 48;
const DRAG_THRESHOLD_PX = 4;

const clampZoom = (z: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(z.toFixed(2))));

function truncateLabel(text: string, maxLen: number): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function isBackgroundTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.tagName === "svg" || (target as HTMLElement).dataset.bg === "true";
}

export default function ElectricalSchematicCanvas({
  parts,
  electricalConnections,
  connectionResults,
  diagnostics,
  powerAnalysis,
  selectedPartId,
  selectedConnectionId,
  selectedPinId,
  draftSourcePort,
  onSelectPart,
  onSelectConnection,
  onPortClick,
  onClearDraftSource,
}: ElectricalSchematicCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const hasAutoFittedRef = useRef(false);
  const [view, setView] = useState({ zoom: 0.95, x: 18, y: 18 });
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredPortKey, setHoveredPortKey] = useState<string | null>(null);
  const [draftPointerWorld, setDraftPointerWorld] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    didDrag: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    didDrag: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const layout = useMemo(
    () =>
      computeElectricalSchematicLayout({
        parts,
        electricalConnections,
        connectionResults,
        diagnostics,
        powerAnalysis,
      }),
    [parts, electricalConnections, connectionResults, diagnostics, powerAnalysis]
  );

  const hasNodes = layout.nodes.length > 0;

  // Resolve exact coordinates of the active draft source port from layout.nodes[].ports
  const draftOriginCoords = useMemo(() => {
    if (!draftSourcePort) return null;
    const node = layout.nodes.find((n) => n.part.id === draftSourcePort.partId);
    if (!node) return null;
    const port = node.ports.find(
      (p) =>
        p.interfaceId === draftSourcePort.interfaceId &&
        p.pinId === draftSourcePort.pinId
    );
    return port ? { x: port.x, y: port.y } : null;
  }, [draftSourcePort, layout.nodes]);

  // Render the selected wire last so its highlight halo sits above crossing wires
  const orderedWires = useMemo(() => {
    if (!selectedConnectionId) return layout.wires;
    return [...layout.wires].sort((a, b) => {
      if (a.connection.id === selectedConnectionId) return 1;
      if (b.connection.id === selectedConnectionId) return -1;
      return 0;
    });
  }, [layout.wires, selectedConnectionId]);

  // Fit-to-View based on node bounds and SVG viewport size
  const fitToView = useCallback(() => {
    const svg = svgRef.current;
    if (!svg || layout.nodes.length === 0) {
      setView({ zoom: 0.95, x: 18, y: 18 });
      return;
    }

    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setView({ zoom: 0.95, x: 18, y: 18 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const node of layout.nodes) {
      if (node.x < minX) minX = node.x;
      if (node.y < minY) minY = node.y;
      if (node.x + node.width > maxX) maxX = node.x + node.width;
      if (node.y + node.height > maxY) maxY = node.y + node.height;
    }

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const availW = Math.max(1, rect.width - FIT_PADDING * 2);
    const availH = Math.max(1, rect.height - FIT_PADDING * 2);

    const nextZoom = clampZoom(Math.min(availW / contentW, availH / contentH, 1.15));
    const x = (rect.width - contentW * nextZoom) / 2 - minX * nextZoom;
    const y = (rect.height - contentH * nextZoom) / 2 - minY * nextZoom;

    setView({ zoom: nextZoom, x, y });
  }, [layout.nodes]);

  // Auto-fit once when the schematic first mounts with nodes
  useEffect(() => {
    if (!hasNodes) {
      hasAutoFittedRef.current = false;
      return;
    }
    if (!hasAutoFittedRef.current) {
      hasAutoFittedRef.current = true;
      fitToView();
    }
  }, [hasNodes, fitToView]);

  const zoomAtPoint = useCallback(
    (delta: number, focalX?: number, focalY?: number) => {
      const svg = svgRef.current;
      const rect = svg?.getBoundingClientRect();
      const cx = focalX ?? (rect ? rect.width / 2 : 0);
      const cy = focalY ?? (rect ? rect.height / 2 : 0);

      setView((prev) => {
        const nextZoom = clampZoom(prev.zoom + delta);
        if (nextZoom === prev.zoom) return prev;
        const scaleRatio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: cx - (cx - prev.x) * scaleRatio,
          y: cy - (cy - prev.y) * scaleRatio,
        };
      });
    },
    []
  );

  // Non-passive wheel listener for cursor-centered zoom
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !hasNodes) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const delta = e.deltaY < 0 ? WHEEL_ZOOM_STEP : -WHEEL_ZOOM_STEP;
      zoomAtPoint(delta, mouseX, mouseY);
    };

    svg.addEventListener("wheel", handleWheel, { passive: false });
    return () => svg.removeEventListener("wheel", handleWheel);
  }, [hasNodes, zoomAtPoint]);

  // Escape key cancels active draft wire
  useEffect(() => {
    if (!draftSourcePort) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDraftPointerWorld(null);
        onClearDraftSource();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [draftSourcePort, onClearDraftSource]);

  const stopPanning = (e: React.PointerEvent<SVGSVGElement>) => {
    if (
      dragStateRef.current.active &&
      dragStateRef.current.pointerId === e.pointerId
    ) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragStateRef.current.active = false;
      dragStateRef.current.pointerId = null;
      setIsPanning(false);
    }
  };

  return (
    <main className="viewport electrical-canvas-stage">
      {/* Top Floating Schematic Toolbar */}
      <div className="viewport-overlay viewport-top-left electrical-canvas-toolbar">
        <div>
          <div className="overlay-title">2D ELECTRICAL WIRING SCHEMATIC</div>
          <div className="overlay-subtitle">
            {layout.nodes.length} component{layout.nodes.length === 1 ? "" : "s"} ·{" "}
            {layout.wires.length} wire{layout.wires.length === 1 ? "" : "s"} ·{" "}
            {draftSourcePort
              ? `Wiring from ${draftSourcePort.label} — click target port (Esc to cancel)`
              : "Click any component pin/port to wire"}
          </div>
        </div>
        {draftSourcePort && (
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => {
              setDraftPointerWorld(null);
              onClearDraftSource();
            }}
          >
            Cancel Draft Wire
          </button>
        )}
      </div>

      {/* Zoom / Pan Controls */}
      <div className="viewport-focus electrical-zoom-controls">
        <div className="viewport-focus-actions">
          <button
            type="button"
            onClick={() => zoomAtPoint(-BUTTON_ZOOM_STEP)}
            title="Zoom out schematic"
            aria-label="Zoom out schematic"
          >
            −
          </button>
          <button
            type="button"
            onClick={fitToView}
            title="Fit all schematic components in view"
          >
            {Math.round(view.zoom * 100)}% · Fit
          </button>
          <button
            type="button"
            onClick={() => zoomAtPoint(BUTTON_ZOOM_STEP)}
            title="Zoom in schematic"
            aria-label="Zoom in schematic"
          >
            +
          </button>
        </div>
      </div>

      {/* Schematic Color Legend */}
      <div className="viewport-overlay viewport-bottom electrical-legend">
        <span className="elec-legend-item">
          <i style={{ background: "#f59e0b" }} /> Power
        </span>
        <span className="elec-legend-item">
          <i style={{ background: "#94a3b8" }} /> Ground (Dashed)
        </span>
        <span className="elec-legend-item">
          <i style={{ background: "#22c55e" }} /> PWM / Bus
        </span>
        <span className="elec-legend-item">
          <i style={{ background: "#38bdf8" }} /> Signal
        </span>
        <span className="elec-legend-item">
          <i style={{ background: "#eab308" }} /> Warning
        </span>
        <span className="elec-legend-item">
          <i style={{ background: "#ef4444" }} /> Fault
        </span>
      </div>

      {!hasNodes ? (
        <div className="foundation-start">
          <span className="foundation-start-icon">⚡</span>
          <h2>Electrical Workspace Ready</h2>
          <p>
            Install batteries, controllers, motor drivers, sensors, or connectors
            from the left catalogue to begin wiring.
          </p>
        </div>
      ) : (
        <svg
          ref={svgRef}
          className="electrical-schematic-svg"
          style={{ userSelect: "none" }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            if (isBackgroundTarget(e.target)) {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragStateRef.current = {
                active: true,
                didDrag: false,
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                origX: view.x,
                origY: view.y,
              };
              setIsPanning(true);
            }
          }}
          onPointerMove={(e) => {
            if (dragStateRef.current.active) {
              const dx = e.clientX - dragStateRef.current.startX;
              const dy = e.clientY - dragStateRef.current.startY;
              if (
                !dragStateRef.current.didDrag &&
                Math.hypot(dx, dy) > DRAG_THRESHOLD_PX
              ) {
                dragStateRef.current.didDrag = true;
              }
              setView((prev) => ({
                ...prev,
                x: dragStateRef.current.origX + dx,
                y: dragStateRef.current.origY + dy,
              }));
              return;
            }

            if (draftSourcePort && svgRef.current) {
              const rect = svgRef.current.getBoundingClientRect();
              setDraftPointerWorld({
                x: (e.clientX - rect.left - view.x) / view.zoom,
                y: (e.clientY - rect.top - view.y) / view.zoom,
              });
            }
          }}
          onPointerUp={stopPanning}
          onPointerCancel={stopPanning}
          onPointerLeave={() => {
            if (draftSourcePort) setDraftPointerWorld(null);
          }}
          onClick={(e) => {
            if (dragStateRef.current.didDrag) {
              dragStateRef.current.didDrag = false;
              return;
            }
            if (isBackgroundTarget(e.target)) {
              onSelectConnection(null);
            }
          }}
        >
          <defs>
            <pattern
              id="elec-grid-pattern"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
              patternTransform={`translate(${view.x}, ${view.y}) scale(${view.zoom})`}
            >
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#1c2532"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect
            data-bg="true"
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="url(#elec-grid-pattern)"
            style={{ cursor: isPanning ? "grabbing" : "grab" }}
          />

          <g transform={`translate(${view.x}, ${view.y}) scale(${view.zoom})`}>
            {/* Wires Layer */}
            {orderedWires.map((wire) => {
              const isSelected = selectedConnectionId === wire.connection.id;
              const shortWireLabel = truncateLabel(wire.label, 14);
              const pillWidth = Math.max(
                42,
                Math.min(92, shortWireLabel.length * 6 + 14)
              );

              return (
                <g
                  key={wire.connection.id}
                  className="electrical-wire-group"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectConnection(wire.connection.id);
                  }}
                >
                  <title>{wire.label}</title>
                  {/* Transparent hit target */}
                  <path
                    d={wire.pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    style={{ cursor: "pointer" }}
                  />
                  {isSelected && (
                    <path
                      d={wire.pathD}
                      fill="none"
                      stroke="#ffffff"
                      strokeOpacity={0.35}
                      strokeWidth={7}
                    />
                  )}
                  <path
                    d={wire.pathD}
                    fill="none"
                    stroke={wire.strokeColor}
                    strokeWidth={isSelected ? 3.5 : 2.3}
                    strokeDasharray={wire.isDashed ? "7 4" : undefined}
                    strokeLinecap="round"
                    style={{ cursor: "pointer" }}
                  />
                  {/* Terminal endpoint dots */}
                  <circle
                    cx={wire.startX}
                    cy={wire.startY}
                    r={3.5}
                    fill={wire.strokeColor}
                  />
                  <circle
                    cx={wire.endX}
                    cy={wire.endY}
                    r={3.5}
                    fill={wire.strokeColor}
                  />

                  {/* Midpoint connection tag */}
                  <g
                    transform={`translate(${wire.labelX}, ${wire.labelY})`}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      x={-pillWidth / 2}
                      y={-10}
                      width={pillWidth}
                      height={18}
                      rx={4}
                      fill={isSelected ? "#f59e0b" : "#111827"}
                      stroke={wire.strokeColor}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight={700}
                      fill={isSelected ? "#0f172a" : "#e2e8f0"}
                    >
                      {shortWireLabel}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Component Nodes Layer */}
            {layout.nodes.map((node) => {
              const isSelected = selectedPartId === node.part.id;
              const statusColor =
                node.healthStatus === "error"
                  ? "#ef4444"
                  : node.healthStatus === "warning"
                    ? "#eab308"
                    : node.healthStatus === "unknown"
                      ? "#94a3b8"
                      : "#22c55e";

              return (
                <g
                  key={node.part.id}
                  transform={`translate(${node.x}, ${node.y})`}
                >
                  <rect
                    x={0}
                    y={0}
                    width={node.width}
                    height={node.height}
                    rx={8}
                    fill="#171e28"
                    stroke={isSelected ? "#f59e0b" : statusColor}
                    strokeWidth={isSelected ? 2.4 : 1.3}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPart(node.part.id);
                    }}
                    style={{ cursor: "pointer" }}
                  />

                  {/* Node Header */}
                  <g
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPart(node.part.id);
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <title>{node.part.name}</title>
                    <rect
                      x={1}
                      y={1}
                      width={node.width - 2}
                      height={40}
                      rx={7}
                      fill={isSelected ? "#242f3f" : "#1d2734"}
                    />
                    <circle cx={14} cy={16} r={4.5} fill={statusColor} />
                    <text
                      x={26}
                      y={19}
                      fontSize="11.5"
                      fontWeight={700}
                      fill="#f8fafc"
                      style={{ pointerEvents: "none" }}
                    >
                      {truncateLabel(node.part.name, 24)}
                    </text>
                    <text
                      x={26}
                      y={33}
                      fontSize="9.5"
                      fill="#94a3b8"
                      style={{ pointerEvents: "none" }}
                    >
                      {node.spec.componentType} · {node.connectedPinCount}/
                      {node.totalPinCount}
                      {node.powerBadge ? ` · ${node.powerBadge}` : ""}
                    </text>
                  </g>

                  {/* Interactive Pins / Ports */}
                  {node.ports.map((port, portIdx) => {
                    const portKey = `${port.partId}:${port.interfaceId}:${port.pinId ?? portIdx}`;
                    const relX = port.x - node.x;
                    const relY = port.y - node.y;
                    const isLeft = port.side === "left";
                    const isHovered = hoveredPortKey === portKey;
                    const isDraftOrigin =
                      draftSourcePort?.partId === port.partId &&
                      draftSourcePort?.interfaceId === port.interfaceId &&
                      draftSourcePort?.pinId === port.pinId;
                    const isFocusedPin =
                      selectedPartId === port.partId &&
                      selectedPinId !== null &&
                      port.pinId === selectedPinId;
                    const isActivePort = isDraftOrigin || isFocusedPin;
                    const portColor = port.hasError
                      ? "#ef4444"
                      : port.kind === "power"
                        ? "#f59e0b"
                        : port.kind === "ground"
                          ? "#94a3b8"
                          : "#38bdf8";

                    return (
                      <g
                        key={portKey}
                        style={{ cursor: "pointer" }}
                        onPointerEnter={() => setHoveredPortKey(portKey)}
                        onPointerLeave={() =>
                          setHoveredPortKey((prev) =>
                            prev === portKey ? null : prev
                          )
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          onPortClick({
                            partId: port.partId,
                            interfaceId: port.interfaceId,
                            pinId: port.pinId,
                            label: `${node.part.name} · ${port.label}`,
                          });
                        }}
                      >
                        <title>{`${node.part.name} · ${port.label}`}</title>
                        <rect
                          x={isLeft ? -8 : node.width / 2}
                          y={relY - 10}
                          width={node.width / 2 + 8}
                          height={20}
                          rx={4}
                          fill={
                            isActivePort
                              ? "#2b3b4e"
                              : isHovered
                                ? "#212e3d"
                                : "transparent"
                          }
                        />
                        <circle
                          cx={relX}
                          cy={relY}
                          r={isActivePort || isHovered ? 6.5 : 5}
                          fill={port.isConnected ? portColor : "#10151d"}
                          stroke={
                            isActivePort || isHovered ? "#ffffff" : portColor
                          }
                          strokeWidth={isActivePort || isHovered ? 2.2 : 1.8}
                        />
                        <text
                          x={isLeft ? 10 : node.width - 10}
                          y={relY + 3.5}
                          textAnchor={isLeft ? "start" : "end"}
                          fontSize="10"
                          fontWeight={
                            port.isConnected || isHovered ? 700 : 500
                          }
                          fill={
                            isFocusedPin
                              ? "#fbbf24"
                              : isHovered
                                ? "#ffffff"
                                : "#e2e8f0"
                          }
                        >
                          {truncateLabel(port.label, 14)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Live Rubber-Band Draft Wire Preview */}
            {draftSourcePort && draftOriginCoords && draftPointerWorld && (
              <g style={{ pointerEvents: "none" }}>
                <line
                  x1={draftOriginCoords.x}
                  y1={draftOriginCoords.y}
                  x2={draftPointerWorld.x}
                  y2={draftPointerWorld.y}
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
                <circle
                  cx={draftPointerWorld.x}
                  cy={draftPointerWorld.y}
                  r={4}
                  fill="#f59e0b"
                  fillOpacity={0.85}
                />
              </g>
            )}
          </g>
        </svg>
      )}
    </main>
  );
}