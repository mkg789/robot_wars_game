import { useMemo, useState } from "react";
import { evaluateElectricalCompatibility } from "../../features/electrical/logic/electricalCompatibility";
import { inferDefaultTermination } from "../../features/electrical/logic/droneWiringBench";
import { resolvePartElectricalSpec } from "../../features/electrical/logic/electricalComponentAdapters";
import type {
  ElectricalCompatibilityResult,
  ElectricalComponentSpec,
  ElectricalConnection,
  ElectricalConnectionKind,
  ElectricalConnectorCategory,
  ElectricalConnectorSpec,
  ElectricalInterfaceSpec,
  ElectricalSignalType,
} from "../../features/electrical/types/electrical.types";
import type {
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import { DroneWiringBenchSection } from "../workshop/DroneWiringBenchSection";

export interface WiringDraftState {
  sourcePartId: string;
  sourceInterfaceId: string;
  sourcePinId: string;
  targetPartId: string;
  targetInterfaceId: string;
  targetPinId: string;
  connectionType: ElectricalConnectionKind;
  signalProtocol: string;
  wireGaugeAwg: string;
  wireColor: string;
  notes: string;
}

interface ElectricalWiringPanelProps {
  readonly foundation?: FoundationConfig | null;
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly connectionResults: Readonly<Record<string, ElectricalCompatibilityResult>>;
  readonly selectedConnectionId: string | null;
  readonly draft: WiringDraftState;
  readonly onDraftChange: (patch: Partial<WiringDraftState>) => void;
  readonly onCreateConnection: (
    conn: Omit<ElectricalConnection, "id">
  ) => string | null;
  readonly onUpdateConnection: (
    connectionId: string,
    patch: Partial<WiringConnectionPatch>
  ) => void;
  readonly onAssignPin: (
    connectionId: string,
    endpoint: "source" | "target",
    pinId: string | undefined
  ) => void;
  readonly onAssignConnector: (
    partId: string,
    interfaceId: string,
    connector: ElectricalConnectorSpec
  ) => void;
  readonly onRemoveConnection: (connectionId: string) => void;
  readonly onSelectConnection: (connectionId: string | null) => void;
  readonly onSelectPart: (partId: string) => void;
}

type WiringConnectionPatch = Partial<ElectricalConnection>;

const CONNECTION_KINDS: readonly ElectricalConnectionKind[] = [
  "power",
  "ground",
  "pwm",
  "signal",
  "bus",
  "passive",
];

const CONNECTOR_CHOICES: readonly ElectricalConnectorCategory[] = [
  "xt60",
  "xt30",
  "jst-xh",
  "jst-rcy",
  "dupont-header",
  "pin-header",
  "screw-terminal",
  "barrel-jack",
  "direct-solder",
];

const PROTOCOL_CHOICES: readonly ElectricalSignalType[] = [
  "digital",
  "pwm",
  "analog",
  "i2c",
  "spi",
  "uart",
  "can",
  "ppm",
];

function inferConnectionDefaults(
  srcSpec: ElectricalComponentSpec | null,
  srcIfaceId: string,
  dstSpec: ElectricalComponentSpec | null,
  dstIfaceId: string
): {
  connectionType: ElectricalConnectionKind;
  signalProtocol: string;
} {
  const srcIface = srcSpec?.interfaces.find((i) => i.interfaceId === srcIfaceId);
  const dstIface = dstSpec?.interfaces.find((i) => i.interfaceId === dstIfaceId);

  if (srcIface?.role === "ground" || dstIface?.role === "ground") {
    return { connectionType: "ground", signalProtocol: "" };
  }
  if (
    srcIface?.role.startsWith("power") ||
    dstIface?.role.startsWith("power")
  ) {
    return { connectionType: "power", signalProtocol: "" };
  }

  const srcSigs = srcIface?.supportedSignals ?? [];
  const dstSigs = dstIface?.supportedSignals ?? [];
  const shared =
    srcSigs.length > 0 && dstSigs.length > 0
      ? srcSigs.filter((s) => dstSigs.includes(s))
      : [];
  const sigs =
    shared.length > 0
      ? shared
      : srcSigs.length > 0
        ? srcSigs
        : dstSigs;

  const autoProtocol =
    shared.length === 1 && PROTOCOL_CHOICES.includes(shared[0])
      ? shared[0]
      : "";

  if (
    sigs.includes("i2c") ||
    sigs.includes("spi") ||
    sigs.includes("can") ||
    sigs.includes("uart")
  ) {
    return { connectionType: "bus", signalProtocol: autoProtocol };
  }
  if (sigs.includes("pwm")) {
    return { connectionType: "pwm", signalProtocol: autoProtocol };
  }
  return { connectionType: "signal", signalProtocol: autoProtocol };
}

function resolveEndpointLabel(
  spec: ElectricalComponentSpec | undefined,
  interfaceId: string,
  pinId?: string
): string {
  if (pinId) {
    const pin = spec?.pins.find((p) => p.pinId === pinId);
    if (pin) return pin.pinName;
  }
  const iface = spec?.interfaces.find((i) => i.interfaceId === interfaceId);
  return iface?.name ?? pinId ?? interfaceId;
}

function buildConnectorSpec(
  partId: string,
  iface: ElectricalInterfaceSpec | undefined,
  spec: ElectricalComponentSpec | undefined,
  connectorType: ElectricalConnectorCategory
): ElectricalConnectorSpec {
  const pinIds = iface?.pinIds ?? [];
  const pinDefinitions = pinIds.map((pid, idx) => {
    const pin = spec?.pins.find((p) => p.pinId === pid);
    return {
      pinNumber: pin?.pinNumber ?? idx + 1,
      pinId: pid,
      label: pin?.pinName ?? pid,
    };
  });

  return {
    connectorId: `conn-${partId}-${iface?.interfaceId ?? "iface"}-${connectorType}`,
    connectorType,
    name: `${connectorType.toUpperCase()} Termination`,
    pinCount: Math.max(pinDefinitions.length, 2),
    pinDefinitions,
    provenance: { method: "user-supplied" },
  };
}

function CompatibilitySummaryCard({
  result,
}: {
  readonly result: ElectricalCompatibilityResult;
}) {
  const cardClass =
    result.status === "incompatible"
      ? "error"
      : result.status === "compatible-with-warnings"
        ? "warning"
        : result.status === "unknown"
          ? "unknown"
          : "healthy";

  return (
    <div className={`workshop-subsystem-card ${cardClass}`}>
      <strong>Compatibility: {result.status.toUpperCase()}</strong>
      <small>{result.reason}</small>
      {result.correctiveAction && (
        <small className="workshop-diag-action">
          Fix: {result.correctiveAction}
        </small>
      )}
    </div>
  );
}

export default function ElectricalWiringPanel({
  foundation = null,
  parts,
  electricalConnections,
  connectionResults,
  selectedConnectionId,
  draft,
  onDraftChange,
  onCreateConnection,
  onUpdateConnection,
  onAssignPin,
  onAssignConnector,
  onRemoveConnection,
  onSelectConnection,
  onSelectPart,
}: ElectricalWiringPanelProps) {
  const [connSearch, setConnSearch] = useState("");
  const [connFilter, setConnFilter] = useState<
    "all" | "power" | "ground" | "signal" | "issues"
  >("all");
  const [connectorPickerTarget, setConnectorPickerTarget] =
    useState<ElectricalConnectorCategory>("dupont-header");
  const [showOptionalWireFields, setShowOptionalWireFields] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const electricalEntries = useMemo(
    () =>
      parts
        .map((part) => ({ part, spec: resolvePartElectricalSpec(part) }))
        .filter(
          (entry): entry is { part: RobotPart; spec: ElectricalComponentSpec } =>
            Boolean(entry.spec)
        ),
    [parts]
  );

  const specByPartId = useMemo(
    () => new Map(electricalEntries.map((e) => [e.part.id, e.spec])),
    [electricalEntries]
  );
  const partById = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);

  // Count how many times each pin is used across existing connections
  const pinUsageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of electricalConnections) {
      if (c.sourcePinId) {
        const k = `${c.sourcePartId}:${c.sourcePinId}`;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      if (c.targetPinId) {
        const k = `${c.targetPartId}:${c.targetPinId}`;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
    return counts;
  }, [electricalConnections]);

  const issueCount = useMemo(() => {
    let count = 0;
    for (const conn of electricalConnections) {
      const status = connectionResults[conn.id]?.status;
      if (status === "incompatible" || status === "compatible-with-warnings") {
        count += 1;
      }
    }
    return count;
  }, [electricalConnections, connectionResults]);

  const srcSpec = specByPartId.get(draft.sourcePartId) ?? null;
  const dstSpec = specByPartId.get(draft.targetPartId) ?? null;
  const srcIface = srcSpec?.interfaces.find(
    (i) => i.interfaceId === draft.sourceInterfaceId
  );
  const dstIface = dstSpec?.interfaces.find(
    (i) => i.interfaceId === draft.targetInterfaceId
  );
  const srcPin = srcSpec?.pins.find((p) => p.pinId === draft.sourcePinId);
  const dstPin = dstSpec?.pins.find((p) => p.pinId === draft.targetPinId);

  const srcConnSpec = srcIface?.connectorId
    ? srcSpec?.connectors.find((c) => c.connectorId === srcIface.connectorId)
    : undefined;
  const dstConnSpec = dstIface?.connectorId
    ? dstSpec?.connectors.find((c) => c.connectorId === dstIface.connectorId)
    : undefined;

  const isSelfConnection =
    Boolean(draft.sourcePartId) && draft.sourcePartId === draft.targetPartId;

  const liveCompatibility = useMemo(() => {
    if (!srcSpec || !srcIface || !dstSpec || !dstIface) return null;
    return evaluateElectricalCompatibility({
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      sourcePin: srcPin,
      sourceConnector: srcConnSpec,
      targetComponent: dstSpec,
      targetInterface: dstIface,
      targetPin: dstPin,
      targetConnector: dstConnSpec,
      signalProtocol: draft.signalProtocol
        ? (draft.signalProtocol as ElectricalSignalType)
        : undefined,
    });
  }, [
    srcSpec,
    srcIface,
    dstSpec,
    dstIface,
    srcPin,
    dstPin,
    srcConnSpec,
    dstConnSpec,
    draft.signalProtocol,
  ]);

  const filteredConnections = useMemo(() => {
    const q = connSearch.trim().toLowerCase();
    return electricalConnections.filter((conn) => {
      const compat = connectionResults[conn.id];
      if (connFilter === "power" && conn.connectionType !== "power") return false;
      if (connFilter === "ground" && conn.connectionType !== "ground")
        return false;
      if (
        connFilter === "signal" &&
        conn.connectionType !== "signal" &&
        conn.connectionType !== "pwm" &&
        conn.connectionType !== "bus"
      ) {
        return false;
      }
      if (
        connFilter === "issues" &&
        compat?.status !== "incompatible" &&
        compat?.status !== "compatible-with-warnings"
      ) {
        return false;
      }
      if (!q) return true;
      const srcName = partById.get(conn.sourcePartId)?.name ?? conn.sourcePartId;
      const dstName = partById.get(conn.targetPartId)?.name ?? conn.targetPartId;
      return (
        srcName.toLowerCase().includes(q) ||
        dstName.toLowerCase().includes(q) ||
        conn.connectionType.toLowerCase().includes(q) ||
        (conn.notes ?? "").toLowerCase().includes(q) ||
        (conn.signalProtocol ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    electricalConnections,
    connectionResults,
    connFilter,
    connSearch,
    partById,
  ]);

  const selectedConn = useMemo(
    () =>
      selectedConnectionId
        ? electricalConnections.find((c) => c.id === selectedConnectionId)
        : undefined,
    [electricalConnections, selectedConnectionId]
  );

  const selectedConnCompat = selectedConn
    ? connectionResults[selectedConn.id]
    : undefined;
  const selectedSrcSpec = selectedConn
    ? specByPartId.get(selectedConn.sourcePartId)
    : undefined;
  const selectedDstSpec = selectedConn
    ? specByPartId.get(selectedConn.targetPartId)
    : undefined;
  const selectedSrcIface = selectedSrcSpec?.interfaces.find(
    (i) => i.interfaceId === selectedConn?.sourceInterfaceId
  );
  const selectedDstIface = selectedDstSpec?.interfaces.find(
    (i) => i.interfaceId === selectedConn?.targetInterfaceId
  );
  const selectedSrcConnector = selectedSrcIface?.connectorId
    ? selectedSrcSpec?.connectors.find(
        (c) => c.connectorId === selectedSrcIface.connectorId
      )
    : undefined;
  const selectedDstConnector = selectedDstIface?.connectorId
    ? selectedDstSpec?.connectors.find(
        (c) => c.connectorId === selectedDstIface.connectorId
      )
    : undefined;

  const handleSwapEndpoints = () => {
    setCreateError(null);
    onDraftChange({
      sourcePartId: draft.targetPartId,
      sourceInterfaceId: draft.targetInterfaceId,
      sourcePinId: draft.targetPinId,
      targetPartId: draft.sourcePartId,
      targetInterfaceId: draft.sourceInterfaceId,
      targetPinId: draft.sourcePinId,
    });
  };

  const handleCreate = () => {
    if (!srcSpec || !srcIface || !dstSpec || !dstIface || isSelfConnection) {
      return;
    }
    const rawGauge = draft.wireGaugeAwg.trim();
    const parsedGauge = rawGauge ? Number(rawGauge) : NaN;
    const validGauge =
      Number.isFinite(parsedGauge) && parsedGauge > 0
        ? Math.min(32, Math.max(8, Math.round(parsedGauge)))
        : undefined;
    const trimmedColor = draft.wireColor.trim() || undefined;

    const srcPartObj = parts.find((p) => p.id === draft.sourcePartId);
    const dstPartObj = parts.find((p) => p.id === draft.targetPartId);
    const createdId = onCreateConnection({
      sourcePartId: draft.sourcePartId,
      sourceInterfaceId: draft.sourceInterfaceId,
      sourcePinId: draft.sourcePinId || undefined,
      targetPartId: draft.targetPartId,
      targetInterfaceId: draft.targetInterfaceId,
      targetPinId: draft.targetPinId || undefined,
      connectionType: draft.connectionType,
      signalProtocol: draft.signalProtocol
        ? (draft.signalProtocol as ElectricalSignalType)
        : undefined,
      terminationType: inferDefaultTermination({
        sourcePart: srcPartObj,
        sourceInterfaceId: draft.sourceInterfaceId,
        targetPart: dstPartObj,
        targetInterfaceId: draft.targetInterfaceId,
      }),
      wireMetadata:
        validGauge !== undefined || trimmedColor !== undefined
          ? {
              wireGaugeAwg: validGauge,
              color: trimmedColor,
            }
          : undefined,
      notes: draft.notes.trim() || undefined,
      provenance: {
        method: "user-supplied",
        notes: "Created in Electrical Wiring Workspace",
      },
      validationStatus: liveCompatibility?.status,
    });
    if (createdId) {
      setCreateError(null);
      onSelectConnection(createdId);
      onDraftChange({ notes: "" });
    } else {
      setCreateError(
        "Could not create connection (duplicate wire or invalid endpoints)."
      );
    }
  };

  const clearConnectionFilters = () => {
    setConnSearch("");
    setConnFilter("all");
  };

  const renderPinOptionLabel = (
    partId: string,
    spec: ElectricalComponentSpec | null | undefined,
    pid: string
  ) => {
    const pin = spec?.pins.find((p) => p.pinId === pid);
    const count = pinUsageCounts.get(`${partId}:${pid}`) ?? 0;
    return `${pin?.pinName ?? pid} ${count === 0 ? "[Free]" : `[Wired ×${count}]`}`;
  };

  return (
    <div className="electrical-wiring-panel">
      <DroneWiringBenchSection
        foundation={foundation}
        parts={parts}
        electricalConnections={electricalConnections}
        onCreateConnection={onCreateConnection}
        onUpdateConnection={onUpdateConnection}
        onRemoveConnection={onRemoveConnection}
      />
      {/* Guided Interactive Wiring Builder */}
      <div className="section-label">CREATE ELECTRICAL CONNECTION</div>

      {electricalEntries.length < 2 ? (
        <p className="builder-intro">
          Install at least two electrical components to wire connections between
          endpoints.
        </p>
      ) : (
        <div className="electrical-builder-form">
          <div className="electrical-endpoint-group">
            <small className="electrical-step-label">1. SOURCE ENDPOINT</small>
            <select
              aria-label="Source component"
              value={draft.sourcePartId}
              onChange={(e) => {
                setCreateError(null);
                const nextPartId = e.target.value;
                const nextSpec = specByPartId.get(nextPartId) ?? null;
                const nextIface = nextSpec?.interfaces[0];
                const nextPinId = nextIface?.pinIds[0] ?? "";
                const inferred = inferConnectionDefaults(
                  nextSpec,
                  nextIface?.interfaceId ?? "",
                  dstSpec,
                  draft.targetInterfaceId
                );
                onDraftChange({
                  sourcePartId: nextPartId,
                  sourceInterfaceId: nextIface?.interfaceId ?? "",
                  sourcePinId: nextPinId,
                  connectionType: inferred.connectionType,
                  signalProtocol: inferred.signalProtocol,
                });
              }}
            >
              <option value="">Select source component</option>
              {electricalEntries.map(({ part }) => (
                <option key={part.id} value={part.id}>
                  {part.name}
                </option>
              ))}
            </select>

            {srcSpec && (
              <select
                aria-label="Source interface"
                value={draft.sourceInterfaceId}
                onChange={(e) => {
                  setCreateError(null);
                  const nextIfaceId = e.target.value;
                  const iface = srcSpec.interfaces.find(
                    (i) => i.interfaceId === nextIfaceId
                  );
                  const inferred = inferConnectionDefaults(
                    srcSpec,
                    nextIfaceId,
                    dstSpec,
                    draft.targetInterfaceId
                  );
                  onDraftChange({
                    sourceInterfaceId: nextIfaceId,
                    sourcePinId: iface?.pinIds[0] ?? "",
                    connectionType: inferred.connectionType,
                    signalProtocol: inferred.signalProtocol,
                  });
                }}
              >
                <option value="">Select source interface</option>
                {srcSpec.interfaces.map((iface) => (
                  <option key={iface.interfaceId} value={iface.interfaceId}>
                    {iface.name} ({iface.role})
                  </option>
                ))}
              </select>
            )}

            {srcIface && srcIface.pinIds.length > 0 && (
              <select
                aria-label="Source pin"
                value={draft.sourcePinId}
                onChange={(e) => {
                  setCreateError(null);
                  onDraftChange({ sourcePinId: e.target.value });
                }}
              >
                <option value="">Interface default (any pin)</option>
                {srcIface.pinIds.map((pid) => (
                  <option key={pid} value={pid}>
                    {renderPinOptionLabel(draft.sourcePartId, srcSpec, pid)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {(draft.sourcePartId || draft.targetPartId) && (
            <button
              type="button"
              className="top-button"
              onClick={handleSwapEndpoints}
              title="Swap source and destination endpoints"
            >
              ⇅ Swap Source ↔ Target
            </button>
          )}

          <div className="electrical-endpoint-group">
            <small className="electrical-step-label">
              2. DESTINATION ENDPOINT
            </small>
            <select
              aria-label="Target component"
              value={draft.targetPartId}
              onChange={(e) => {
                setCreateError(null);
                const nextPartId = e.target.value;
                const nextSpec = specByPartId.get(nextPartId) ?? null;
                const nextIface = nextSpec?.interfaces[0];
                const nextPinId = nextIface?.pinIds[0] ?? "";
                const inferred = inferConnectionDefaults(
                  srcSpec,
                  draft.sourceInterfaceId,
                  nextSpec,
                  nextIface?.interfaceId ?? ""
                );
                onDraftChange({
                  targetPartId: nextPartId,
                  targetInterfaceId: nextIface?.interfaceId ?? "",
                  targetPinId: nextPinId,
                  connectionType: inferred.connectionType,
                  signalProtocol: inferred.signalProtocol,
                });
              }}
            >
              <option value="">Select destination component</option>
              {electricalEntries.map(({ part }) => (
                <option key={part.id} value={part.id}>
                  {part.name}
                </option>
              ))}
            </select>

            {dstSpec && (
              <select
                aria-label="Target interface"
                value={draft.targetInterfaceId}
                onChange={(e) => {
                  setCreateError(null);
                  const nextIfaceId = e.target.value;
                  const iface = dstSpec.interfaces.find(
                    (i) => i.interfaceId === nextIfaceId
                  );
                  const inferred = inferConnectionDefaults(
                    srcSpec,
                    draft.sourceInterfaceId,
                    dstSpec,
                    nextIfaceId
                  );
                  onDraftChange({
                    targetInterfaceId: nextIfaceId,
                    targetPinId: iface?.pinIds[0] ?? "",
                    connectionType: inferred.connectionType,
                    signalProtocol: inferred.signalProtocol,
                  });
                }}
              >
                <option value="">Select destination interface</option>
                {dstSpec.interfaces.map((iface) => (
                  <option key={iface.interfaceId} value={iface.interfaceId}>
                    {iface.name} ({iface.role})
                  </option>
                ))}
              </select>
            )}

            {dstIface && dstIface.pinIds.length > 0 && (
              <select
                aria-label="Target pin"
                value={draft.targetPinId}
                onChange={(e) => {
                  setCreateError(null);
                  onDraftChange({ targetPinId: e.target.value });
                }}
              >
                <option value="">Interface default (any pin)</option>
                {dstIface.pinIds.map((pid) => (
                  <option key={pid} value={pid}>
                    {renderPinOptionLabel(draft.targetPartId, dstSpec, pid)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="electrical-endpoint-group">
            <small className="electrical-step-label">
              3. WIRE CONFIGURATION
            </small>
            <div className="electrical-meta-grid">
              <label className="inspector-inline-field">
                <span>Kind</span>
                <select
                  aria-label="Connection kind"
                  value={draft.connectionType}
                  onChange={(e) =>
                    onDraftChange({
                      connectionType: e.target
                        .value as ElectricalConnectionKind,
                    })
                  }
                >
                  {CONNECTION_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inspector-inline-field">
                <span>Protocol</span>
                <select
                  aria-label="Signal protocol"
                  value={draft.signalProtocol}
                  onChange={(e) =>
                    onDraftChange({ signalProtocol: e.target.value })
                  }
                >
                  <option value="">Auto / None</option>
                  {PROTOCOL_CHOICES.map((proto) => (
                    <option key={proto} value={proto}>
                      {proto.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              className="top-button"
              aria-expanded={showOptionalWireFields}
              onClick={() => setShowOptionalWireFields((prev) => !prev)}
            >
              {showOptionalWireFields
                ? "Hide Wire Metadata (AWG / Color / Notes)"
                : "Wire Metadata (AWG / Color / Notes)"}
            </button>

            {showOptionalWireFields && (
              <>
                <div className="electrical-meta-grid">
                  <label className="inspector-inline-field">
                    <span>Gauge (AWG)</span>
                    <input
                      type="number"
                      min={8}
                      max={32}
                      placeholder="e.g. 22"
                      value={draft.wireGaugeAwg}
                      onChange={(e) =>
                        onDraftChange({ wireGaugeAwg: e.target.value })
                      }
                    />
                  </label>
                  <label className="inspector-inline-field">
                    <span>Color</span>
                    <input
                      type="text"
                      placeholder="Red / Black"
                      value={draft.wireColor}
                      onChange={(e) =>
                        onDraftChange({ wireColor: e.target.value })
                      }
                    />
                  </label>
                </div>

                <input
                  type="text"
                  aria-label="Connection note"
                  className="electrical-search-input"
                  placeholder="Connection note (optional)..."
                  value={draft.notes}
                  onChange={(e) => onDraftChange({ notes: e.target.value })}
                />
              </>
            )}
          </div>

          {isSelfConnection && (
            <p
              role="alert"
              className="workshop-compat-hint"
              style={{ color: "#f87171" }}
            >
              Source and destination cannot be the same component.
            </p>
          )}

          {liveCompatibility && !isSelfConnection && (
            <CompatibilitySummaryCard result={liveCompatibility} />
          )}

          {createError && (
            <p
              role="alert"
              className="workshop-compat-hint"
              style={{ color: "#f87171" }}
            >
              {createError}
            </p>
          )}

          <button
            type="button"
            className="build-button"
            disabled={
              !srcSpec || !srcIface || !dstSpec || !dstIface || isSelfConnection
            }
            onClick={handleCreate}
          >
            + Create Electrical Connection
          </button>
        </div>
      )}

      {/* Connection Management Panel */}
      <div className="section-label" style={{ marginTop: 14 }}>
        CONNECTIONS ({electricalConnections.length})
      </div>

      <input
        type="search"
        aria-label="Filter electrical connections"
        className="electrical-search-input"
        placeholder="Filter wires by component, kind, or note..."
        value={connSearch}
        onChange={(e) => setConnSearch(e.target.value)}
      />

      <div
        className="workshop-filter-chips"
        style={{ marginTop: 6, marginBottom: 8 }}
      >
        {(
          [
            { id: "all", label: `All (${electricalConnections.length})` },
            { id: "power", label: "Power" },
            { id: "ground", label: "Ground" },
            { id: "signal", label: "Signal" },
            { id: "issues", label: `Issues (${issueCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={connFilter === tab.id}
            className={`workshop-chip ${connFilter === tab.id ? "active" : ""}`}
            onClick={() => setConnFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredConnections.length === 0 ? (
        <div className="builder-intro">
          <p>No electrical connections match the active filter.</p>
          {(connSearch || connFilter !== "all") && (
            <button
              type="button"
              className="top-button"
              onClick={clearConnectionFilters}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="workshop-compat-checks">
          {filteredConnections.map((conn) => {
            const srcName =
              partById.get(conn.sourcePartId)?.name ?? conn.sourcePartId;
            const dstName =
              partById.get(conn.targetPartId)?.name ?? conn.targetPartId;
            const srcLabel = resolveEndpointLabel(
              specByPartId.get(conn.sourcePartId),
              conn.sourceInterfaceId,
              conn.sourcePinId
            );
            const dstLabel = resolveEndpointLabel(
              specByPartId.get(conn.targetPartId),
              conn.targetInterfaceId,
              conn.targetPinId
            );
            const compat = connectionResults[conn.id];
            const statusClass =
              compat?.status === "incompatible"
                ? "fail"
                : compat?.status === "compatible-with-warnings"
                  ? "warn"
                  : compat?.status === "unknown"
                    ? "unknown"
                    : "pass";
            const isSelected = selectedConnectionId === conn.id;

            return (
              <div
                key={conn.id}
                className={`electrical-conn-row ${statusClass} ${
                  isSelected ? "selected" : ""
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  className="electrical-conn-select"
                  onClick={() => onSelectConnection(conn.id)}
                >
                  <strong>
                    [{conn.connectionType.toUpperCase()}] {srcName} → {dstName}
                  </strong>
                  <small className="workshop-compat-hint">
                    {srcLabel} → {dstLabel}
                    {conn.wireMetadata?.wireGaugeAwg
                      ? ` · ${conn.wireMetadata.wireGaugeAwg} AWG`
                      : ""}
                    {compat ? ` · ${compat.status}` : ""}
                  </small>
                </button>
                <button
                  type="button"
                  className="sim-clear-selection-btn"
                  onClick={() => onRemoveConnection(conn.id)}
                  title="Remove connection"
                  aria-label={`Unwire ${srcName} to ${dstName}`}
                >
                  Unwire
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Connection Inspector & Editor */}
      {selectedConn && (
        <div className="workshop-mount-target" style={{ marginTop: 10 }}>
          <div className="section-label">SELECTED CONNECTION EDITOR</div>
          <div className="electrical-quick-nav">
            <button
              type="button"
              className="top-button"
              onClick={() => onSelectPart(selectedConn.sourcePartId)}
            >
              Go to Source
            </button>
            <button
              type="button"
              className="top-button"
              onClick={() => onSelectPart(selectedConn.targetPartId)}
            >
              Go to Target
            </button>
          </div>

          {selectedConnCompat && (
            <div style={{ marginTop: 6 }}>
              <CompatibilitySummaryCard result={selectedConnCompat} />
            </div>
          )}

          <div className="electrical-meta-grid" style={{ marginTop: 6 }}>
            <label className="inspector-inline-field">
              <span>Wire Type</span>
              <select
                value={selectedConn.connectionType}
                onChange={(e) =>
                  onUpdateConnection(selectedConn.id, {
                    connectionType: e.target.value as ElectricalConnectionKind,
                  })
                }
              >
                {CONNECTION_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind}
                  </option>
                ))}
              </select>
            </label>

            <label className="inspector-inline-field">
              <span>Protocol</span>
              <select
                value={selectedConn.signalProtocol ?? ""}
                onChange={(e) =>
                  onUpdateConnection(selectedConn.id, {
                    signalProtocol: e.target.value
                      ? (e.target.value as ElectricalSignalType)
                      : undefined,
                  })
                }
              >
                <option value="">Auto / None</option>
                {PROTOCOL_CHOICES.map((proto) => (
                  <option key={proto} value={proto}>
                    {proto.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="electrical-meta-grid" style={{ marginTop: 6 }}>
            <label className="inspector-inline-field">
              <span>Gauge (AWG)</span>
              <input
                type="number"
                min={8}
                max={32}
                placeholder="Auto"
                value={selectedConn.wireMetadata?.wireGaugeAwg ?? ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    onUpdateConnection(selectedConn.id, {
                      wireMetadata: {
                        ...selectedConn.wireMetadata,
                        wireGaugeAwg: undefined,
                      },
                    });
                    return;
                  }
                  const val = Number(raw);
                  if (!Number.isFinite(val)) return;
                  const clamped = Math.min(32, Math.max(8, Math.round(val)));
                  onUpdateConnection(selectedConn.id, {
                    wireMetadata: {
                      ...selectedConn.wireMetadata,
                      wireGaugeAwg: clamped,
                    },
                  });
                }}
              />
            </label>
            <label className="inspector-inline-field">
              <span>Wire Color</span>
              <input
                type="color"
                aria-label="Wire color picker"
                value={
                  selectedConn.wireMetadata?.color?.startsWith("#")
                    ? selectedConn.wireMetadata.color
                    : "#dc2626"
                }
                onChange={(e) =>
                  onUpdateConnection(selectedConn.id, {
                    wireMetadata: {
                      ...selectedConn.wireMetadata,
                      color: e.target.value,
                    },
                  })
                }
              />
            </label>
          </div>
          <div
            className="workshop-filter-chips"
            role="group"
            aria-label="Wire color swatches"
            style={{ marginTop: 4, flexWrap: "wrap" }}
          >
            {(
              [
                { label: "Auto", value: undefined, hex: null },
                { label: "Red", value: "#dc2626", hex: "#dc2626" },
                { label: "Black", value: "#18181b", hex: "#18181b" },
                { label: "Yellow", value: "#eab308", hex: "#eab308" },
                { label: "Orange", value: "#f59e0b", hex: "#f59e0b" },
                { label: "Blue", value: "#2563eb", hex: "#2563eb" },
                { label: "Green", value: "#16a34a", hex: "#16a34a" },
                { label: "White", value: "#f1f5f9", hex: "#f1f5f9" },
              ] as const
            ).map((swatch) => {
              const active =
                (swatch.value === undefined && !selectedConn.wireMetadata?.color) ||
                selectedConn.wireMetadata?.color?.toLowerCase() === swatch.value;
              return (
                <button
                  key={swatch.label}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Wire color ${swatch.label}`}
                  className={`workshop-chip ${active ? "active" : ""}`}
                  style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                  onClick={() =>
                    onUpdateConnection(selectedConn.id, {
                      wireMetadata: {
                        ...selectedConn.wireMetadata,
                        color: swatch.value,
                      },
                    })
                  }
                >
                  {swatch.hex && (
                    <span
                      aria-hidden="true"
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: swatch.hex,
                        border: "1px solid rgba(148,163,184,0.6)",
                        display: "inline-block",
                      }}
                    />
                  )}
                  {swatch.label}
                </button>
              );
            })}
          </div>

          {/* Pin Reassignment */}
          <div className="electrical-meta-grid" style={{ marginTop: 6 }}>
            {selectedSrcIface && selectedSrcIface.pinIds.length > 0 && (
              <label className="inspector-inline-field">
                <span>Source Pin</span>
                <select
                  value={selectedConn.sourcePinId ?? ""}
                  onChange={(e) =>
                    onAssignPin(
                      selectedConn.id,
                      "source",
                      e.target.value || undefined
                    )
                  }
                >
                  <option value="">Default</option>
                  {selectedSrcIface.pinIds.map((pid) => (
                    <option key={pid} value={pid}>
                      {renderPinOptionLabel(
                        selectedConn.sourcePartId,
                        selectedSrcSpec,
                        pid
                      )}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {selectedDstIface && selectedDstIface.pinIds.length > 0 && (
              <label className="inspector-inline-field">
                <span>Target Pin</span>
                <select
                  value={selectedConn.targetPinId ?? ""}
                  onChange={(e) =>
                    onAssignPin(
                      selectedConn.id,
                      "target",
                      e.target.value || undefined
                    )
                  }
                >
                  <option value="">Default</option>
                  {selectedDstIface.pinIds.map((pid) => (
                    <option key={pid} value={pid}>
                      {renderPinOptionLabel(
                        selectedConn.targetPartId,
                        selectedDstSpec,
                        pid
                      )}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Inline Connector Termination Assignment */}
          <div className="electrical-meta-grid" style={{ marginTop: 6 }}>
            <label className="inspector-inline-field">
              <span>Assign Connector</span>
              <select
                value={connectorPickerTarget}
                onChange={(e) =>
                  setConnectorPickerTarget(
                    e.target.value as ElectricalConnectorCategory
                  )
                }
              >
                {CONNECTOR_CHOICES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <div className="electrical-quick-nav" style={{ alignSelf: "end" }}>
              <button
                type="button"
                className="top-button"
                title={`Apply ${connectorPickerTarget} to ${selectedSrcIface?.name ?? "source"} (current: ${selectedSrcConnector?.connectorType ?? "none"})`}
                onClick={() =>
                  onAssignConnector(
                    selectedConn.sourcePartId,
                    selectedConn.sourceInterfaceId,
                    buildConnectorSpec(
                      selectedConn.sourcePartId,
                      selectedSrcIface,
                      selectedSrcSpec,
                      connectorPickerTarget
                    )
                  )
                }
              >
                Set Source
              </button>
              <button
                type="button"
                className="top-button"
                title={`Apply ${connectorPickerTarget} to ${selectedDstIface?.name ?? "target"} (current: ${selectedDstConnector?.connectorType ?? "none"})`}
                onClick={() =>
                  onAssignConnector(
                    selectedConn.targetPartId,
                    selectedConn.targetInterfaceId,
                    buildConnectorSpec(
                      selectedConn.targetPartId,
                      selectedDstIface,
                      selectedDstSpec,
                      connectorPickerTarget
                    )
                  )
                }
              >
                Set Target
              </button>
            </div>
          </div>

          <input
            type="text"
            aria-label="Selected connection notes"
            className="electrical-search-input"
            style={{ marginTop: 6 }}
            placeholder="Wire notes..."
            value={selectedConn.notes ?? ""}
            onChange={(e) =>
              onUpdateConnection(selectedConn.id, {
                notes: e.target.value || undefined,
              })
            }
          />
        </div>
      )}
    </div>
  );
}