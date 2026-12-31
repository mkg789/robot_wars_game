import { useEffect, useMemo } from "react";
import { CatmullRomCurve3, Quaternion, TubeGeometry, Vector3 } from "three";
import { resolveWorldConnectorAnchor } from "../../features/electrical/logic/connectorAnchors";
import {
  buildWireControlPoints,
  computeUnconnectedPinMarkers,
  resolveSelectedPinWorldPosition,
  resolveWireColor,
  resolveWireRadiusM,
  type WireDeckBounds,
  type WireDisplayMode,
} from "../../features/electrical/logic/wireRouting";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import { resolveActiveDeckSurface } from "../../features/robot-builder/logic/geometryAdapters";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "../../features/robot-builder/logic/multirotorFrame";
import type {
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import { ConnectorPlugMesh } from "../../hardware/shared/connectorPlugPrimitives";

export interface WireHarnessLayerProps {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly displayMode: WireDisplayMode;
  readonly selectedConnectionId?: string | null;
  readonly selectedPinId?: string | null;
  readonly showUnconnectedPins?: boolean;
  readonly onSelectConnection?: (connectionId: string | null) => void;
}

interface RenderedWireItem {
  readonly connection: ElectricalConnection;
  readonly geometry: TubeGeometry;
  readonly color: string;
  readonly emissiveIntensity: number;
  readonly isFault: boolean;
  readonly isSelected: boolean;
  readonly startAnchor: ReturnType<typeof resolveWorldConnectorAnchor>;
  readonly endAnchor: ReturnType<typeof resolveWorldConnectorAnchor>;
}

function WireTubeMesh({
  item,
  dimmed,
  onSelectConnection,
}: {
  readonly item: RenderedWireItem;
  readonly dimmed: boolean;
  readonly onSelectConnection?: (connectionId: string | null) => void;
}) {
  useEffect(() => {
    return () => {
      item.geometry.dispose();
    };
  }, [item.geometry]);

  const highlightColor = item.isSelected
    ? "#38bdf8"
    : item.isFault
      ? item.color
      : "#000000";
  const highlightIntensity = item.isSelected
    ? 0.65
    : item.emissiveIntensity;

  return (
    <group>
      <mesh
        geometry={item.geometry}
        castShadow
        onClick={(event) => {
          if (!onSelectConnection) return;
          event.stopPropagation();
          onSelectConnection(item.connection.id);
        }}
      >
        <meshStandardMaterial
          color={item.color}
          roughness={0.46}
          metalness={0.05}
          emissive={highlightColor}
          emissiveIntensity={highlightIntensity}
          transparent={dimmed}
          opacity={dimmed ? 0.32 : 1}
        />
      </mesh>
      <ConnectorPlugMesh
        plugKind={item.startAnchor.plugKind}
        position={item.startAnchor.position}
        exitNormal={item.startAnchor.exitNormal}
        color={item.color}
        highlighted={item.isSelected}
        terminationType={item.connection.terminationType}
        mated
      />
      <ConnectorPlugMesh
        plugKind={item.endAnchor.plugKind}
        position={item.endAnchor.position}
        exitNormal={item.endAnchor.exitNormal}
        color={item.color}
        highlighted={item.isSelected}
        terminationType={item.connection.terminationType}
        mated
      />
    </group>
  );
}

/**
 * Renders live 3D electrical wire harnesses between connected components using
 * smooth deck-aware Catmull-Rom tubes and oriented mating connector plugs.
 */
export function WireHarnessLayer({
  parts,
  electricalConnections,
  foundation,
  displayMode,
  selectedConnectionId = null,
  selectedPinId = null,
  showUnconnectedPins = true,
  onSelectConnection,
}: WireHarnessLayerProps) {
  const renderedWires = useMemo<RenderedWireItem[]>(() => {
    if (displayMode === "hidden" || electricalConnections.length === 0) {
      return [];
    }

    const partsById = new Map<string, RobotPart>();
    for (const p of parts) {
      partsById.set(p.id, p);
    }

    let deckBounds: WireDeckBounds | null = null;
    if (foundation && foundation.mode !== "imported") {
      const chassis = partsById.get("foundation-chassis");
      const activeDeck = resolveActiveDeckSurface(foundation, parts);
      deckBounds = {
        deckWorldY: activeDeck.deckWorldY,
        halfSpanU: activeDeck.halfSpanU,
        halfSpanV: activeDeck.halfSpanV,
        centerX: chassis?.position[0] ?? 0,
        centerZ: chassis?.position[2] ?? 0,
        includeTopPlate: Boolean(foundation.includeTopPlate),
        ...(isMultirotorFoundation(foundation)
          ? (() => {
              const qCfg = resolveMultirotorFrameConfig(foundation);
              const qSlots = computeQuadXMotorLayout(qCfg);
              const armTopWorldY =
                (qCfg.includeLandingSkids ? qCfg.landingSkidHeightM : 0) +
                0.003 +
                qCfg.armThicknessM;
              return {
                multirotorArmRouting: {
                  armTopWorldY,
                  propSweepFloorY: armTopWorldY + 0.024,
                  armTips: qSlots.map((s) => ({ tipX: s.tipX, tipZ: s.tipZ })),
                },
              };
            })()
          : {}),
      };
    }

    // Group parallel connections between the same part pair for side-by-side bundling
    const bundleBuckets = new Map<string, ElectricalConnection[]>();
    for (const conn of electricalConnections) {
      const key =
        conn.sourcePartId < conn.targetPartId
          ? `${conn.sourcePartId}::${conn.targetPartId}`
          : `${conn.targetPartId}::${conn.sourcePartId}`;
      const list = bundleBuckets.get(key) ?? [];
      list.push(conn);
      bundleBuckets.set(key, list);
    }

    const items: RenderedWireItem[] = [];
    for (const conn of electricalConnections) {
      const srcPart = partsById.get(conn.sourcePartId);
      const dstPart = partsById.get(conn.targetPartId);
      if (!srcPart || !dstPart) continue;

      const pairKey =
        conn.sourcePartId < conn.targetPartId
          ? `${conn.sourcePartId}::${conn.targetPartId}`
          : `${conn.targetPartId}::${conn.sourcePartId}`;
      const bucket = bundleBuckets.get(pairKey) ?? [conn];
      const bundleIndex = Math.max(0, bucket.indexOf(conn));

      const startAnchor = resolveWorldConnectorAnchor(
        srcPart,
        conn.sourceInterfaceId,
        conn.sourcePinId,
        dstPart
      );
      const endAnchor = resolveWorldConnectorAnchor(
        dstPart,
        conn.targetInterfaceId,
        conn.targetPinId,
        srcPart
      );

      const baseRadius = resolveWireRadiusM(conn);
      const colorInfo = resolveWireColor({
        connection: conn,
        displayMode,
        wireIndex: bundleIndex,
      });
      const isSelected = selectedConnectionId === conn.id;
      const radiusM =
        baseRadius *
        (isSelected ? 1.4 : colorInfo.isFault && displayMode === "diagnostic" ? 1.25 : 1);

      const controlPts = buildWireControlPoints({
        start: startAnchor.position,
        startNormal: startAnchor.exitNormal,
        end: endAnchor.position,
        endNormal: endAnchor.exitNormal,
        radiusM,
        bundleIndex,
        bundleCount: bucket.length,
        deckBounds,
      });

      const curve = new CatmullRomCurve3(
        controlPts.map(([x, y, z]) => new Vector3(x, y, z))
      );
      const geometry = new TubeGeometry(curve, 24, radiusM, 8, false);

      items.push({
        connection: conn,
        geometry,
        color: colorInfo.color,
        emissiveIntensity: colorInfo.emissiveIntensity,
        isFault: colorInfo.isFault,
        isSelected,
        startAnchor,
        endAnchor,
      });
    }

    return items;
  }, [parts, electricalConnections, foundation, displayMode, selectedConnectionId]);

  const selectedPinHighlight = useMemo(
    () =>
      displayMode === "hidden"
        ? null
        : resolveSelectedPinWorldPosition({
            parts,
            electricalConnections,
            selectedPinId,
          }),
    [parts, electricalConnections, selectedPinId, displayMode]
  );

  const selectedPinQuat = useMemo(() => {
    if (!selectedPinHighlight) return null;
    const n = new Vector3(
      selectedPinHighlight.exitNormal[0],
      selectedPinHighlight.exitNormal[1],
      selectedPinHighlight.exitNormal[2]
    ).normalize();
    return new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n);
  }, [selectedPinHighlight]);

  const openPinMarkers = useMemo(
    () =>
      showUnconnectedPins
        ? computeUnconnectedPinMarkers({
            parts,
            electricalConnections,
            displayMode,
          })
        : [],
    [parts, electricalConnections, displayMode, showUnconnectedPins]
  );

  if (
    displayMode === "hidden" ||
    (renderedWires.length === 0 &&
      !selectedPinHighlight &&
      openPinMarkers.length === 0)
  ) {
    return null;
  }

  const hasActivePinFocus = Boolean(selectedPinId && selectedPinHighlight);

  return (
    <group name="wire-harness-layer">
      {renderedWires.map((item) => {
        const touchesSelectedPin =
          item.connection.sourcePinId === selectedPinId ||
          item.connection.targetPinId === selectedPinId;
        const dimmed =
          hasActivePinFocus && !item.isSelected && !touchesSelectedPin;
        return (
          <WireTubeMesh
            key={item.connection.id}
            item={item}
            dimmed={dimmed}
            onSelectConnection={onSelectConnection}
          />
        );
      })}
      {selectedPinHighlight && selectedPinQuat && (
        <mesh
          position={[
            selectedPinHighlight.position[0],
            selectedPinHighlight.position[1],
            selectedPinHighlight.position[2],
          ]}
          quaternion={selectedPinQuat}
        >
          <torusGeometry args={[0.0055, 0.0012, 10, 24]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={0.95}
            roughness={0.25}
          />
        </mesh>
      )}
      {openPinMarkers.map((marker) => (
        <mesh
          key={marker.key}
          position={[
            marker.position[0] + marker.exitNormal[0] * 0.002,
            marker.position[1] + marker.exitNormal[1] * 0.002,
            marker.position[2] + marker.exitNormal[2] * 0.002,
          ]}
        >
          <sphereGeometry args={[0.0022, 10, 10]} />
          <meshStandardMaterial
            color={marker.color}
            emissive={marker.color}
            emissiveIntensity={0.55}
            roughness={0.35}
          />
        </mesh>
      ))}
    </group>
  );
}
