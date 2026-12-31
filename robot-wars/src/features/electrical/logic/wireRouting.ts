import { Vector3 } from "three";
import type {
  ElectricalCompatibilityStatus,
  ElectricalConnection,
} from "../types/electrical.types";
import { resolveWorldConnectorAnchor, type Vec3 } from "./connectorAnchors";
import { resolvePartElectricalSpec } from "./electricalComponentAdapters";
import type { RobotPart } from "../../robot-builder/types/robot.types";

export interface UnconnectedPinMarker {
  readonly key: string;
  readonly partId: string;
  readonly interfaceId: string;
  readonly pinId?: string;
  readonly roleGroup: "power" | "ground" | "signal";
  readonly color: string;
  readonly position: Vec3;
  readonly exitNormal: Vec3;
}

/**
 * Computes compact open-pin marker positions for placed electronic parts whose
 * power, ground, or signal interfaces have no attached `ElectricalConnection`.
 */
export function computeUnconnectedPinMarkers(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly displayMode: WireDisplayMode;
}): UnconnectedPinMarker[] {
  const { parts, electricalConnections, displayMode } = params;
  if (displayMode !== "diagnostic") return [];

  const connectedIfaces = new Set<string>();
  const connectedPins = new Set<string>();
  for (const conn of electricalConnections) {
    connectedIfaces.add(`${conn.sourcePartId}::${conn.sourceInterfaceId}`);
    connectedIfaces.add(`${conn.targetPartId}::${conn.targetInterfaceId}`);
    if (conn.sourcePinId) {
      connectedPins.add(`${conn.sourcePartId}::${conn.sourceInterfaceId}::${conn.sourcePinId}`);
    }
    if (conn.targetPinId) {
      connectedPins.add(`${conn.targetPartId}::${conn.targetInterfaceId}::${conn.targetPinId}`);
    }
  }

  const markers: UnconnectedPinMarker[] = [];
  for (const part of parts) {
    if (part.id.startsWith("foundation-")) continue;
    const spec = resolvePartElectricalSpec(part);
    if (!spec) continue;
    for (const iface of spec.interfaces) {
      const roleGroup: UnconnectedPinMarker["roleGroup"] =
        iface.role === "ground"
          ? "ground"
          : iface.role === "power-input" ||
              iface.role === "power-output" ||
              iface.role === "power-bidirectional"
            ? "power"
            : "signal";
      const ifaceKey = `${part.id}::${iface.interfaceId}`;
      const isConnected =
        connectedIfaces.has(ifaceKey) ||
        iface.pinIds.some((pid) => connectedPins.has(`${ifaceKey}::${pid}`));
      if (isConnected) continue;

      const pinId = iface.pinIds[0];
      const anchor = resolveWorldConnectorAnchor(part, iface.interfaceId, pinId);
      const color =
        roleGroup === "power"
          ? "#f59e0b"
          : roleGroup === "ground"
            ? "#94a3b8"
            : "#22c55e";
      markers.push({
        key: `${part.id}:${iface.interfaceId}`,
        partId: part.id,
        interfaceId: iface.interfaceId,
        pinId,
        roleGroup,
        color,
        position: anchor.position,
        exitNormal: anchor.exitNormal,
      });
    }
  }
  return markers;
}

/**
 * Resolves the world-space position of `selectedPinId` across placed parts or
 * active electrical connections for cross-mode 3D pin highlight sync.
 */
export function resolveSelectedPinWorldPosition(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly selectedPinId: string | null | undefined;
}): { readonly position: Vec3; readonly exitNormal: Vec3 } | null {
  const { parts, electricalConnections, selectedPinId } = params;
  if (!selectedPinId) return null;

  const partsById = new Map(parts.map((p) => [p.id, p]));
  for (const conn of electricalConnections) {
    if (conn.sourcePinId === selectedPinId) {
      const src = partsById.get(conn.sourcePartId);
      if (src) {
        const anchor = resolveWorldConnectorAnchor(
          src,
          conn.sourceInterfaceId,
          conn.sourcePinId,
          partsById.get(conn.targetPartId)
        );
        return { position: anchor.position, exitNormal: anchor.exitNormal };
      }
    }
    if (conn.targetPinId === selectedPinId) {
      const dst = partsById.get(conn.targetPartId);
      if (dst) {
        const anchor = resolveWorldConnectorAnchor(
          dst,
          conn.targetInterfaceId,
          conn.targetPinId,
          partsById.get(conn.sourcePartId)
        );
        return { position: anchor.position, exitNormal: anchor.exitNormal };
      }
    }
  }

  for (const part of parts) {
    const spec = resolvePartElectricalSpec(part);
    if (!spec) continue;
    const iface = spec.interfaces.find((i) => i.pinIds.includes(selectedPinId));
    if (iface) {
      const anchor = resolveWorldConnectorAnchor(
        part,
        iface.interfaceId,
        selectedPinId
      );
      return { position: anchor.position, exitNormal: anchor.exitNormal };
    }
  }
  return null;
}

export type WireDisplayMode = "realistic" | "diagnostic" | "hidden";

export interface WireDeckBounds {
  readonly deckWorldY: number;
  readonly halfSpanU: number;
  readonly halfSpanV: number;
  readonly centerX: number;
  readonly centerZ: number;
  readonly includeTopPlate: boolean;
  /** Optional multirotor arm-channel routing data keeping leads along arms below prop sweeps. */
  readonly multirotorArmRouting?: {
    readonly armTopWorldY: number;
    readonly propSweepFloorY: number;
    readonly armTips: ReadonlyArray<{ readonly tipX: number; readonly tipZ: number }>;
  };
}

const SIGNAL_CYCLE_COLORS = [
  "#2563eb", // Blue (SDA / Signal)
  "#16a34a", // Green (SCL / Signal)
  "#9333ea", // Violet (TX / Signal)
  "#0891b2", // Cyan (RX / Signal)
] as const;

const THREE_PHASE_COLORS = ["#18181b", "#2563eb", "#eab308"] as const;

/**
 * Resolves a readable 3D tube radius (meters) from AWG wire gauge or connection kind.
 */
export function resolveWireRadiusM(connection: ElectricalConnection): number {
  const awg = connection.wireMetadata?.wireGaugeAwg;
  if (awg !== undefined && Number.isFinite(awg)) {
    const clamped = Math.min(32, Math.max(8, awg));
    // Approximate diameter scale with WebGL-friendly readability bounds
    const diameterM = 0.0046 * Math.pow(0.915, clamped - 10);
    return Math.max(0.00085, Math.min(0.0032, diameterM * 0.5));
  }
  switch (connection.connectionType) {
    case "power":
    case "ground":
      return 0.0018;
    case "pwm":
      return 0.0011;
    case "signal":
    case "bus":
    case "passive":
    default:
      return 0.001;
  }
}

/**
 * Resolves wire color in `"realistic"` or `"diagnostic"` display mode.
 * `"diagnostic"` mirrors `electricalSchematicLayout.ts:498-504`.
 */
export function resolveWireColor(params: {
  readonly connection: ElectricalConnection;
  readonly displayMode: WireDisplayMode;
  readonly wireIndex?: number;
  readonly validationStatus?: ElectricalCompatibilityStatus;
}): { readonly color: string; readonly emissiveIntensity: number; readonly isFault: boolean } {
  const { connection, displayMode, wireIndex = 0, validationStatus } = params;
  const status = validationStatus ?? connection.validationStatus;
  const isError = status === "incompatible";
  const isWarning = status === "compatible-with-warnings";

  if (displayMode === "diagnostic") {
    if (isError) {
      return { color: "#ef4444", emissiveIntensity: 0.45, isFault: true };
    }
    if (isWarning) {
      return { color: "#eab308", emissiveIntensity: 0.3, isFault: true };
    }
    if (connection.connectionType === "power") {
      return { color: "#f59e0b", emissiveIntensity: 0.08, isFault: false };
    }
    if (connection.connectionType === "ground") {
      return { color: "#94a3b8", emissiveIntensity: 0.05, isFault: false };
    }
    if (
      connection.connectionType === "signal" ||
      connection.connectionType === "pwm" ||
      connection.connectionType === "bus"
    ) {
      return { color: "#22c55e", emissiveIntensity: 0.08, isFault: false };
    }
    return { color: "#38bdf8", emissiveIntensity: 0.08, isFault: false };
  }

  // Realistic mode honors explicit user wire color first
  const userColor = connection.wireMetadata?.color?.trim();
  if (userColor) {
    return { color: userColor, emissiveIntensity: 0, isFault: false };
  }

  const pinHint = `${connection.sourcePinId ?? ""} ${connection.targetPinId ?? ""}`.toLowerCase();
  if (pinHint.includes("out-u") || pinHint.includes("phase-u")) {
    return { color: THREE_PHASE_COLORS[0], emissiveIntensity: 0, isFault: false };
  }
  if (pinHint.includes("out-v") || pinHint.includes("phase-v")) {
    return { color: THREE_PHASE_COLORS[1], emissiveIntensity: 0, isFault: false };
  }
  if (pinHint.includes("out-w") || pinHint.includes("phase-w")) {
    return { color: THREE_PHASE_COLORS[2], emissiveIntensity: 0, isFault: false };
  }

  if (connection.connectionType === "power") {
    return { color: "#dc2626", emissiveIntensity: 0, isFault: false };
  }
  if (connection.connectionType === "ground") {
    return { color: "#18181b", emissiveIntensity: 0, isFault: false };
  }
  if (connection.connectionType === "pwm") {
    return {
      color: wireIndex % 2 === 0 ? "#f59e0b" : "#eab308",
      emissiveIntensity: 0,
      isFault: false,
    };
  }
  return {
    color: SIGNAL_CYCLE_COLORS[wireIndex % SIGNAL_CYCLE_COLORS.length],
    emissiveIntensity: 0,
    isFault: false,
  };
}

/**
 * Computes smooth, deck-aware, bundled control points for a wire running between
 * two resolved world anchors.
 */
export function buildWireControlPoints(params: {
  readonly start: Vec3;
  readonly startNormal: Vec3;
  readonly end: Vec3;
  readonly endNormal: Vec3;
  readonly radiusM: number;
  readonly bundleIndex: number;
  readonly bundleCount: number;
  readonly deckBounds?: WireDeckBounds | null;
}): Vec3[] {
  const {
    start,
    startNormal,
    end,
    endNormal,
    radiusM,
    bundleIndex,
    bundleCount,
    deckBounds,
  } = params;

  const p0 = new Vector3(start[0], start[1], start[2]);
  const pEnd = new Vector3(end[0], end[1], end[2]);
  const n0 = new Vector3(startNormal[0], startNormal[1], startNormal[2]);
  if (n0.lengthSq() < 1e-8) n0.set(0, 1, 0);
  n0.normalize();
  const nEnd = new Vector3(endNormal[0], endNormal[1], endNormal[2]);
  if (nEnd.lengthSq() < 1e-8) nEnd.set(0, 1, 0);
  nEnd.normalize();

  const span = p0.distanceTo(pEnd);
  const stubLen = Math.max(0.008, Math.min(0.02, span * 0.18));
  const p1 = p0.clone().addScaledVector(n0, stubLen);
  const p2 = pEnd.clone().addScaledVector(nEnd, stubLen);

  // Lateral bundling offset perpendicular to wire direction in XZ plane
  const chord = p2.clone().sub(p1);
  const horiz = new Vector3(chord.x, 0, chord.z);
  const sideDir =
    horiz.lengthSq() > 1e-6
      ? new Vector3(-horiz.z, 0, horiz.x).normalize()
      : new Vector3(0, 0, 1);
  const bundleSpacing = radiusM * 2 + 0.0015;
  const bundleOffset =
    bundleCount > 1 ? (bundleIndex - (bundleCount - 1) * 0.5) * bundleSpacing : 0;

  const points: Vector3[] = [p0, p1];

  if (deckBounds?.multirotorArmRouting) {
    const ar = deckBounds.multirotorArmRouting;
    const rStart = Math.hypot(p0.x - deckBounds.centerX, p0.z - deckBounds.centerZ);
    const rEnd = Math.hypot(pEnd.x - deckBounds.centerX, pEnd.z - deckBounds.centerZ);
    const outerPt = rEnd > rStart ? pEnd : p0;
    const innerPt = rEnd > rStart ? p0 : pEnd;
    const outerR = Math.max(rStart, rEnd);
    const innerR = Math.min(rStart, rEnd);
    if (outerR >= 0.085 && innerR <= 0.085) {
      // Pick closest M1-M4 arm vector and tuck waypoints neatly along arm top below prop sweep
      let bestTip = ar.armTips[0];
      let bestDist = Infinity;
      for (const tip of ar.armTips) {
        const d = Math.hypot(
          outerPt.x - (deckBounds.centerX + tip.tipX),
          outerPt.z - (deckBounds.centerZ + tip.tipZ)
        );
        if (d < bestDist) {
          bestDist = d;
          bestTip = tip;
        }
      }
      if (bestTip) {
        const tipLen = Math.max(0.05, Math.hypot(bestTip.tipX, bestTip.tipZ));
        const ux = bestTip.tipX / tipLen;
        const uz = bestTip.tipZ / tipLen;
        const px = -uz;
        const pz = ux;
        const channelY = Math.min(ar.propSweepFloorY - 0.008, ar.armTopWorldY + 0.004);
        const wInner = new Vector3(
          deckBounds.centerX + ux * Math.min(tipLen * 0.25, Math.max(0.032, innerR + 0.015)) + px * bundleOffset,
          channelY,
          deckBounds.centerZ + uz * Math.min(tipLen * 0.25, Math.max(0.032, innerR + 0.015)) + pz * bundleOffset
        );
        const wMid = new Vector3(
          deckBounds.centerX + ux * (tipLen * 0.62) + px * bundleOffset,
          channelY,
          deckBounds.centerZ + uz * (tipLen * 0.62) + pz * bundleOffset
        );
        const wOuter = new Vector3(
          deckBounds.centerX + ux * Math.min(tipLen * 0.92, outerR * 0.92) + px * bundleOffset,
          channelY,
          deckBounds.centerZ + uz * Math.min(tipLen * 0.92, outerR * 0.92) + pz * bundleOffset
        );
        if (rEnd >= rStart) {
          points.push(wInner, wMid, wOuter);
        } else {
          points.push(wOuter, wMid, wInner);
        }
        points.push(p2, pEnd);
        return points.map((pt) => [pt.x, pt.y, pt.z] as const);
      }
    }
    // Keep short ESC -> motor 3-phase leads along the same arm strictly below prop sweeps
    if (innerR >= 0.085 && outerR >= 0.085) {
      const channelY = Math.min(ar.propSweepFloorY - 0.01, ar.armTopWorldY + 0.004);
      const mid = p1.clone().lerp(p2, 0.5).addScaledVector(sideDir, bundleOffset);
      mid.y = channelY;
      points.push(mid, p2, pEnd);
      return points.map((pt) => [pt.x, pt.y, pt.z] as const);
    }
    // Keep central stack/battery XT60 leads tucked inside the center deck below prop sweeps
    if (innerR < 0.085 && outerR < 0.085) {
      const clampedY = Math.min(
        ar.propSweepFloorY - 0.012,
        Math.max(p1.y, p2.y) + 0.006
      );
      const mid = p1.clone().lerp(p2, 0.5).addScaledVector(sideDir, bundleOffset);
      mid.y = clampedY;
      points.push(mid, p2, pEnd);
      return points.map((pt) => [pt.x, pt.y, pt.z] as const);
    }
    void innerPt;
  }

  if (deckBounds) {
    const startAbove = p0.y >= deckBounds.deckWorldY - 0.004;
    const endAbove = pEnd.y >= deckBounds.deckWorldY - 0.004;
    const relStartX = p1.x - deckBounds.centerX;
    const relStartZ = p1.z - deckBounds.centerZ;
    const relEndX = p2.x - deckBounds.centerX;
    const relEndZ = p2.z - deckBounds.centerZ;
    const crossesOppositeSides =
      (relStartX * relEndX < -0.002 &&
        Math.abs(relStartZ) > deckBounds.halfSpanV * 0.8) ||
      (relStartZ * relEndZ < -0.002 &&
        Math.abs(relStartX) > deckBounds.halfSpanU * 0.8);

    if (deckBounds.includeTopPlate && (startAbove !== endAbove || crossesOppositeSides)) {
      // Route outward past nearest deck edge clearance gap instead of slicing through the plate
      const midX = (p1.x + p2.x) * 0.5;
      const midZ = (p1.z + p2.z) * 0.5;
      const distPosZ = Math.abs(deckBounds.centerZ + deckBounds.halfSpanV - midZ);
      const distNegZ = Math.abs(deckBounds.centerZ - deckBounds.halfSpanV - midZ);
      const distPosX = Math.abs(deckBounds.centerX + deckBounds.halfSpanU - midX);
      const distNegX = Math.abs(deckBounds.centerX - deckBounds.halfSpanU - midX);
      const edgePad = 0.016 + Math.abs(bundleOffset);
      const minEdge = Math.min(distPosZ, distNegZ, distPosX, distNegX);

      let edgeX = midX;
      let edgeZ = midZ;
      if (minEdge === distPosZ) edgeZ = deckBounds.centerZ + deckBounds.halfSpanV + edgePad;
      else if (minEdge === distNegZ) edgeZ = deckBounds.centerZ - deckBounds.halfSpanV - edgePad;
      else if (minEdge === distPosX) edgeX = deckBounds.centerX + deckBounds.halfSpanU + edgePad;
      else edgeX = deckBounds.centerX - deckBounds.halfSpanU - edgePad;

      const highY = Math.max(p1.y, p2.y, deckBounds.deckWorldY + 0.012);
      const lowY = Math.min(p1.y, p2.y);
      points.push(new Vector3(edgeX, startAbove ? highY : lowY, edgeZ));
      points.push(new Vector3(edgeX, endAbove ? highY : lowY, edgeZ));
    } else {
      const liftY =
        Math.max(p1.y, p2.y, startAbove && endAbove ? deckBounds.deckWorldY + 0.01 : -Infinity) +
        Math.min(0.028, Math.max(0.008, span * 0.14));
      const mid = p1
        .clone()
        .lerp(p2, 0.5)
        .addScaledVector(sideDir, bundleOffset);
      mid.y = Math.max(mid.y, liftY);
      points.push(mid);
    }
  } else {
    const mid = p1
      .clone()
      .lerp(p2, 0.5)
      .addScaledVector(sideDir, bundleOffset);
    mid.y = Math.max(p1.y, p2.y) + Math.min(0.028, Math.max(0.008, span * 0.14));
    points.push(mid);
  }

  points.push(p2, pEnd);
  return points.map((pt) => [pt.x, pt.y, pt.z] as const);
}
