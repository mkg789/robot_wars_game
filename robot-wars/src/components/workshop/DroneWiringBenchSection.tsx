import { useMemo, useState } from "react";
import {
  buildAutoWireQuadXPlan,
  buildBatteryXt60Connection,
  buildEscPowerConnection,
  buildEscSignalConnections,
  buildPhaseConnections,
  evaluateDroneWiringSummary,
  inferDefaultTermination,
  type DroneWireStatus,
} from "../../features/electrical/logic/droneWiringBench";
import { resolvePartElectricalSpec } from "../../features/electrical/logic/electricalComponentAdapters";
import type {
  ElectricalConnection,
} from "../../features/electrical/types/electrical.types";
import { isMultirotorFoundation } from "../../features/robot-builder/logic/multirotorFrame";
import type {
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import { useRobotStore } from "../../store/robotStore";

export interface DroneWiringBenchSectionProps {
  readonly foundation: FoundationConfig | null;
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly focusedPartId?: string | null;
  readonly onCreateConnection?: (
    conn: Omit<ElectricalConnection, "id">
  ) => string | null;
  readonly onUpdateConnection?: (
    connectionId: string,
    patch: Partial<ElectricalConnection>
  ) => void;
  readonly onRemoveConnection?: (connectionId: string) => void;
}

const STATUS_STYLE: Readonly<
  Record<DroneWireStatus, { label: string; bg: string; color: string; border: string }>
> = {
  unwired: {
    label: "Unwired",
    bg: "rgba(245, 158, 11, 0.16)",
    color: "#fcd34d",
    border: "rgba(245, 158, 11, 0.45)",
  },
  plugged: {
    label: "Plugged",
    bg: "rgba(6, 182, 212, 0.16)",
    color: "#67e8f9",
    border: "rgba(6, 182, 212, 0.45)",
  },
  soldered: {
    label: "Soldered",
    bg: "rgba(16, 185, 129, 0.18)",
    color: "#6ee7b7",
    border: "rgba(16, 185, 129, 0.5)",
  },
};

function StatusChip({ status }: { readonly status: DroneWireStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 9,
        fontWeight: 700,
        padding: "1px 5px",
        borderRadius: 4,
        background: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
        textTransform: "uppercase",
      }}
    >
      {s.label}
    </span>
  );
}

export function DroneWiringBenchSection({
  foundation,
  parts,
  electricalConnections,
  focusedPartId = null,
  onCreateConnection,
  onUpdateConnection,
  onRemoveConnection,
}: DroneWiringBenchSectionProps) {
  const storeAdd = useRobotStore((s) => s.addElectricalConnection);
  const storeUpdate = useRobotStore((s) => s.updateElectricalConnection);
  const storeRemove = useRobotStore((s) => s.removeElectricalConnection);

  const createConn = onCreateConnection ?? storeAdd;
  const updateConn = onUpdateConnection ?? storeUpdate;
  const removeConn = onRemoveConnection ?? storeRemove;

  const [quickSrcPartId, setQuickSrcPartId] = useState("");
  const [quickDstPartId, setQuickDstPartId] = useState("");

  const summary = useMemo(
    () =>
      evaluateDroneWiringSummary({
        foundation,
        parts,
        electricalConnections,
      }),
    [foundation, parts, electricalConnections]
  );

  const electricalParts = useMemo(
    () => parts.filter((p) => Boolean(resolvePartElectricalSpec(p))),
    [parts]
  );

  if (!foundation || !isMultirotorFoundation(foundation) || !summary) {
    return null;
  }

  const primaryBatteryTarget = summary.pdbPart ?? summary.esc4in1Part ?? null;

  const handleAutoWireAll = () => {
    const plan = buildAutoWireQuadXPlan({
      foundation,
      parts,
      existingConnections: electricalConnections,
      phaseTermination: "solder",
    });
    for (const conn of plan) {
      createConn(conn);
    }
  };

  const handleSetPhaseTermination = (
    cornerIdx: number,
    terminationType: "solder" | "bullet-35"
  ) => {
    const corner = summary.corners[cornerIdx];
    if (!corner?.escPart || !corner.motorPart) return;
    if (corner.phaseConnections.length > 0) {
      for (const conn of corner.phaseConnections) {
        updateConn(conn.id, { terminationType });
      }
      return;
    }
    const newConns = buildPhaseConnections({
      escPart: corner.escPart,
      motorPart: corner.motorPart,
      slotId: corner.slotId,
      terminationType,
      motorPhaseOrder: corner.motorPhaseOrder,
    });
    for (const conn of newConns) {
      createConn(conn);
    }
  };

  const handleTogglePhaseSwap = (cornerIdx: number) => {
    const corner = summary.corners[cornerIdx];
    if (!corner?.escPart || !corner.motorPart) return;
    const nextOrder: "abc" | "acb" =
      corner.motorPhaseOrder === "acb" ? "abc" : "acb";
    if (corner.phaseConnections.length === 0) {
      const newConns = buildPhaseConnections({
        escPart: corner.escPart,
        motorPart: corner.motorPart,
        slotId: corner.slotId,
        terminationType: "bullet-35",
        motorPhaseOrder: nextOrder,
      });
      for (const conn of newConns) {
        createConn(conn);
      }
      return;
    }
    for (const conn of corner.phaseConnections) {
      const nextTargetPin =
        conn.targetPinId === "pin-bl-phase-v"
          ? "pin-bl-phase-w"
          : conn.targetPinId === "pin-bl-phase-w"
            ? "pin-bl-phase-v"
            : conn.targetPinId;
      updateConn(conn.id, {
        motorPhaseOrder: nextOrder,
        ...(nextTargetPin ? { targetPinId: nextTargetPin } : {}),
      });
    }
  };

  const handleSolderCornerPower = (cornerIdx: number) => {
    const corner = summary.corners[cornerIdx];
    if (!corner?.escPart || corner.is4in1) return;
    const supply = summary.pdbPart ?? summary.batteryPart;
    if (!supply) return;
    if (corner.powerConnection) {
      updateConn(corner.powerConnection.id, { terminationType: "solder" });
      return;
    }
    createConn(
      buildEscPowerConnection({
        supplyPart: supply,
        escPart: corner.escPart,
        terminationType: "solder",
      })
    );
  };

  const handleConnectCornerSignal = (cornerIdx: number) => {
    const corner = summary.corners[cornerIdx];
    if (!corner?.escPart || !summary.fcPart) return;
    if (corner.signalConnection) return;
    const isPrimaryBec = corner.slotId === "m1";
    const conns = buildEscSignalConnections({
      escPart: corner.escPart,
      fcPart: summary.fcPart,
      becCut: corner.is4in1 ? undefined : !isPrimaryBec,
      includeBecWire: !corner.is4in1 && !corner.becConnection,
    });
    for (const conn of conns) {
      createConn(conn);
    }
  };

  const handleToggleBecCut = (cornerIdx: number, nextCut: boolean) => {
    const corner = summary.corners[cornerIdx];
    if (!corner?.escPart || corner.is4in1) return;
    if (corner.becConnection) {
      updateConn(corner.becConnection.id, {
        becCut: nextCut,
        wireMetadata: {
          ...corner.becConnection.wireMetadata,
          color: nextCut ? "#94a3b8" : "#dc2626",
        },
      });
      return;
    }
    if (summary.fcPart) {
      const conns = buildEscSignalConnections({
        escPart: corner.escPart,
        fcPart: summary.fcPart,
        becCut: nextCut,
        includeBecWire: true,
      });
      for (const c of conns) {
        if (c.sourceInterfaceId === "bl-esc-bec-out") {
          createConn(c);
        }
      }
    }
  };

  const handleConnectSelectedCorner = (cornerIdx: number) => {
    handleSetPhaseTermination(cornerIdx, "solder");
    handleSolderCornerPower(cornerIdx);
    handleConnectCornerSignal(cornerIdx);
  };

  const handleDisconnectCorner = (cornerIdx: number) => {
    const corner = summary.corners[cornerIdx];
    if (!corner) return;
    const toRemove = new Set<string>();
    for (const c of corner.phaseConnections) toRemove.add(c.id);
    if (!corner.is4in1 && corner.powerConnection) toRemove.add(corner.powerConnection.id);
    if (!corner.is4in1 && corner.signalConnection) toRemove.add(corner.signalConnection.id);
    if (!corner.is4in1 && corner.becConnection) toRemove.add(corner.becConnection.id);
    for (const id of toRemove) {
      removeConn(id);
    }
  };

  const handleQuickConnect = () => {
    const src = electricalParts.find((p) => p.id === quickSrcPartId);
    const dst = electricalParts.find((p) => p.id === quickDstPartId);
    if (!src || !dst || src.id === dst.id) return;
    const srcSpec = resolvePartElectricalSpec(src);
    const dstSpec = resolvePartElectricalSpec(dst);
    const srcIface = srcSpec?.interfaces[0];
    const dstIface = dstSpec?.interfaces[0];
    if (!srcIface || !dstIface) return;
    const terminationType = inferDefaultTermination({
      sourcePart: src,
      sourceInterfaceId: srcIface.interfaceId,
      targetPart: dst,
      targetInterfaceId: dstIface.interfaceId,
    });
    createConn({
      sourcePartId: src.id,
      sourceInterfaceId: srcIface.interfaceId,
      targetPartId: dst.id,
      targetInterfaceId: dstIface.interfaceId,
      connectionType: srcIface.role.startsWith("power") ? "power" : "signal",
      terminationType,
      provenance: { method: "user-supplied" },
    });
  };

  return (
    <div
      className="workshop-mount-target"
      data-testid="drone-wiring-bench-section"
      style={{
        marginTop: 10,
        padding: "8px 10px",
        borderRadius: 6,
        background: "rgba(15, 23, 42, 0.58)",
        border: "1px solid rgba(56, 189, 248, 0.35)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        fontSize: 11,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="section-label" style={{ marginBottom: 0 }}>
          DRONE WIRING &amp; SOLDER BENCH
        </div>
      </div>

      <button
        type="button"
        className="primary-button"
        data-testid="auto-wire-quad-x-btn"
        style={{ width: "100%", padding: "5px 8px", fontSize: 11 }}
        onClick={handleAutoWireAll}
      >
        Auto-Wire &amp; Solder All (Quad-X)
      </button>

      {/* Battery XT60 Main Feed */}
      {summary.batteryPart && (
        <div
          style={{
            padding: "6px 8px",
            borderRadius: 5,
            background: "rgba(2, 6, 23, 0.55)",
            border: "1px solid rgba(148, 163, 184, 0.22)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 6,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <strong style={{ fontSize: 10 }}>
              Battery XT60 → {primaryBatteryTarget?.name ?? "PDB / 4-in-1 ESC"}
            </strong>
            <StatusChip status={summary.batteryStatus} />
          </div>
          {summary.batteryConnection ? (
            <button
              type="button"
              className="sim-clear-selection-btn"
              onClick={() => removeConn(summary.batteryConnection!.id)}
            >
              Disconnect
            </button>
          ) : (
            <button
              type="button"
              className="secondary-button"
              disabled={!primaryBatteryTarget}
              style={{ fontSize: 10, padding: "3px 7px" }}
              onClick={() => {
                if (summary.batteryPart && primaryBatteryTarget) {
                  createConn(
                    buildBatteryXt60Connection({
                      batteryPart: summary.batteryPart,
                      targetPart: primaryBatteryTarget,
                    })
                  );
                }
              }}
            >
              Plug XT60
            </button>
          )}
        </div>
      )}

      {/* Per-Corner M1–M4 Wiring & Solder Rows */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {summary.corners.map((corner, idx) => {
          const isFocused =
            focusedPartId !== null &&
            (focusedPartId === corner.motorPart?.id ||
              focusedPartId === corner.escPart?.id);
          return (
            <div
              key={corner.slotId}
              data-testid={`drone-bench-corner-${corner.slotId}`}
              style={{
                padding: "6px 8px",
                borderRadius: 5,
                background: isFocused
                  ? "rgba(56, 189, 248, 0.1)"
                  : "rgba(2, 6, 23, 0.5)",
                border: isFocused
                  ? "1px solid rgba(56, 189, 248, 0.55)"
                  : "1px solid rgba(148, 163, 184, 0.2)",
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 4,
                }}
              >
                <strong style={{ fontSize: 10 }}>{corner.cornerLabel}</strong>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  <StatusChip status={corner.phaseStatus} />
                  {corner.motorPhaseOrder === "acb" && (
                    <span
                      style={{
                        fontSize: 9,
                        padding: "1px 4px",
                        borderRadius: 4,
                        background: "rgba(239, 68, 68, 0.2)",
                        color: "#fca5a5",
                        border: "1px solid rgba(239, 68, 68, 0.4)",
                        fontWeight: 700,
                      }}
                    >
                      REV (ACB)
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="sim-clear-selection-btn"
                  disabled={!corner.escPart || !corner.motorPart}
                  onClick={() => handleSetPhaseTermination(idx, "solder")}
                >
                  Solder U/V/W
                </button>
                <button
                  type="button"
                  className="sim-clear-selection-btn"
                  disabled={!corner.escPart || !corner.motorPart}
                  onClick={() => handleSetPhaseTermination(idx, "bullet-35")}
                >
                  Plug 3.5 mm Bullets
                </button>
                <button
                  type="button"
                  className="sim-clear-selection-btn"
                  disabled={!corner.escPart || !corner.motorPart}
                  onClick={() => handleTogglePhaseSwap(idx)}
                >
                  Swap 2 Phases (Reverse Spin)
                </button>
              </div>

              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {!corner.is4in1 && (
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
                    disabled={!corner.escPart}
                    onClick={() => handleSolderCornerPower(idx)}
                  >
                    Solder Power (+/-)
                  </button>
                )}
                <button
                  type="button"
                  className="sim-clear-selection-btn"
                  disabled={!corner.escPart || !summary.fcPart}
                  onClick={() => handleConnectCornerSignal(idx)}
                >
                  Connect Signal to FC
                </button>
                {isFocused && (
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
                    onClick={() => handleConnectSelectedCorner(idx)}
                  >
                    Solder / Connect Selected Corner
                  </button>
                )}
                {(corner.phaseConnections.length > 0 ||
                  (!corner.is4in1 && corner.powerConnection) ||
                  (!corner.is4in1 && corner.signalConnection)) && (
                  <button
                    type="button"
                    className="sim-clear-selection-btn"
                    onClick={() => handleDisconnectCorner(idx)}
                  >
                    Unsolder / Disconnect
                  </button>
                )}
              </div>

              {!corner.is4in1 && corner.escPart && (
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 10,
                    opacity: 0.9,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={corner.becCut}
                    onChange={(e) => handleToggleBecCut(idx, e.target.checked)}
                  />
                  Cut 5 V BEC wire (prevent multi-BEC contention)
                </label>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick Port-to-Port Connect */}
      <div
        style={{
          paddingTop: 6,
          borderTop: "1px solid rgba(148, 163, 184, 0.2)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <div className="section-label" style={{ marginBottom: 0 }}>
          QUICK CONNECT (AUTO-TERMINATION)
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
          <select
            aria-label="Quick connect source part"
            value={quickSrcPartId}
            onChange={(e) => setQuickSrcPartId(e.target.value)}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 5px",
              fontSize: 10,
            }}
          >
            <option value="">Source part...</option>
            {electricalParts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Quick connect target part"
            value={quickDstPartId}
            onChange={(e) => setQuickDstPartId(e.target.value)}
            style={{
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              borderRadius: 4,
              padding: "3px 5px",
              fontSize: 10,
            }}
          >
            <option value="">Target part...</option>
            {electricalParts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="secondary-button"
          disabled={!quickSrcPartId || !quickDstPartId || quickSrcPartId === quickDstPartId}
          style={{ fontSize: 10, padding: "4px 8px" }}
          onClick={handleQuickConnect}
        >
          Connect Parts
        </button>
      </div>
    </div>
  );
}
