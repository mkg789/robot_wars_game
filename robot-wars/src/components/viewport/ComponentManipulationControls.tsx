import { useEffect, useMemo, useRef, useState } from "react";
import { type ThreeEvent } from "@react-three/fiber";
import {
  CylinderGeometry,
  DoubleSide,
  Euler,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";

import { getPartBoxExtents } from "../../features/robot-builder/logic/geometryAdapters";
import {
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
  type LivePlacementEvaluation,
} from "../../features/robot-builder/logic/componentPlacement3D";
import type {
  FoundationConfig,
  MoveAxisConstraint,
  RobotConnection,
  RobotPart,
  TransformMode,
} from "../../features/robot-builder/types/robot.types";

const NO_RAYCAST = () => {};
const Z_UP = new Vector3(0, 0, 1);
const Y_UP = new Vector3(0, 1, 0);

const ROTATION_RINGS = [
  {
    axis: "x" as const,
    color: "#ef4444",
    rot: [0, Math.PI / 2, 0] as [number, number, number],
  },
  {
    axis: "y" as const,
    color: "#22c55e",
    rot: [Math.PI / 2, 0, 0] as [number, number, number],
  },
  {
    axis: "z" as const,
    color: "#3b82f6",
    rot: [0, 0, 0] as [number, number, number],
  },
] as const;

export type ComponentManipulationControlsProps = {
  readonly selectedPart: RobotPart | null;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly chassisPart: RobotPart | undefined;
  readonly foundation: FoundationConfig | null;
  readonly transformMode: TransformMode;
  readonly moveAxis: MoveAxisConstraint;
  readonly snapEnabled: boolean;
  readonly liveEvaluation: LivePlacementEvaluation | null;
  readonly activeSurfaceId?: string;
  readonly snappedTargetId?: string;
  readonly activeRotationAxis: "x" | "y" | "z" | null;
  readonly isDragging: boolean;
  readonly onHoverControlChange?: (hovering: boolean) => void;
  readonly onStartRotateRing: (
    axis: "x" | "y" | "z",
    event: ThreeEvent<PointerEvent>
  ) => void;
};

export default function ComponentManipulationControls({
  selectedPart,
  parts,
  connections,
  chassisPart,
  foundation,
  transformMode,
  moveAxis,
  snapEnabled,
  liveEvaluation,
  activeSurfaceId,
  snappedTargetId,
  activeRotationAxis,
  isDragging,
  onHoverControlChange,
  onStartRotateRing,
}: ComponentManipulationControlsProps) {
  const [hoveredRing, setHoveredRing] = useState<"x" | "y" | "z" | null>(null);

  // Clear hover state if rotation rings unmount (mode switch, deselect, or unmount)
  useEffect(() => {
    if (transformMode !== "rotate" || !selectedPart) {
      setHoveredRing(null);
      onHoverControlChange?.(false);
    }
  }, [transformMode, selectedPart, onHoverControlChange]);

  useEffect(() => {
    return () => {
      onHoverControlChange?.(false);
    };
  }, [onHoverControlChange]);

  // Shared GPU geometries & materials to avoid per-frame allocations during drags
  const sharedResources = useMemo(() => {
    const unitSphere = new SphereGeometry(1, 14, 14);
    const unitTetherCylinder = new CylinderGeometry(0.007, 0.007, 1, 8);
    const snapIdleMat = new MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.65,
      depthTest: false,
    });
    const snapActiveMat = new MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const hitRingMat = new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
    });
    return {
      unitSphere,
      unitTetherCylinder,
      snapIdleMat,
      snapActiveMat,
      hitRingMat,
    };
  }, []);

  const activeResourcesRef = useRef<typeof sharedResources | null>(null);
  useEffect(() => {
    activeResourcesRef.current = sharedResources;
    return () => {
      activeResourcesRef.current = null;
      Promise.resolve().then(() => {
        if (activeResourcesRef.current !== sharedResources) {
          sharedResources.unitSphere.dispose();
          sharedResources.unitTetherCylinder.dispose();
          sharedResources.snapIdleMat.dispose();
          sharedResources.snapActiveMat.dispose();
          sharedResources.hitRingMat.dispose();
        }
      });
    };
  }, [sharedResources]);

  const partsById = useMemo(() => {
    const map = new Map<string, RobotPart>();
    for (const part of parts) {
      map.set(part.id, part);
    }
    return map;
  }, [parts]);

  if (!selectedPart) return null;

  const profile = resolveComponentPlacementProfile(selectedPart, connections);
  const allowRotateOnly = transformMode === "rotate" && profile.isRotatable;
  if (!profile.isMovable && !allowRotateOnly) return null;

  const isFoundationDatum = selectedPart.id === "foundation-chassis";
  const showSurfaceGuides =
    !isFoundationDatum && (transformMode === "translate" || isDragging);
  const surfaces = showSurfaceGuides
    ? resolveChassisMountingSurfaces(foundation, chassisPart, parts)
    : [];
  const snapTargets =
    !isFoundationDatum && transformMode === "translate" && snapEnabled
      ? resolveComponentSnapTargets(selectedPart, foundation, chassisPart, parts)
      : [];

  const partExtents = getPartBoxExtents(selectedPart);
  const maxExtent = Math.max(partExtents[0], partExtents[1], partExtents[2]);
  const ringRadius = Math.max(0.28, maxExtent * 0.9);
  const haloRadius = Math.max(0.22, maxExtent * 0.72);
  const statusColor = liveEvaluation?.colorHex ?? "#22c55e";

  const collidingParts = (liveEvaluation?.collidingPartIds ?? [])
    .map((id) => partsById.get(id))
    .filter((p): p is RobotPart => Boolean(p));

  return (
    <group renderOrder={10}>
      {/* Compatible vs restricted chassis mounting surfaces */}
      {surfaces.map((surface) => {
        const normal = new Vector3(...surface.normal);
        if (normal.lengthSq() < 1e-8) return null;
        normal.normalize();

        const isActive = surface.id === activeSurfaceId;
        const isCompatible = profile.compatibleSurfaceIds.includes(surface.id);
        const q = new Quaternion().setFromUnitVectors(Z_UP, normal);
        const euler = new Euler().setFromQuaternion(q, "XYZ");
        const offsetPos = new Vector3(...surface.center).addScaledVector(
          normal,
          0.004
        );
        const surfaceColor = isActive
          ? isCompatible
            ? "#38bdf8"
            : "#f59e0b"
          : isCompatible
            ? "#10b981"
            : "#ef4444";
        const surfaceOpacity = isActive ? 0.28 : isCompatible ? 0.1 : 0.04;

        return (
          <mesh
            key={surface.id}
            position={[offsetPos.x, offsetPos.y, offsetPos.z]}
            rotation={[euler.x, euler.y, euler.z]}
            raycast={NO_RAYCAST}
          >
            <planeGeometry
              args={[surface.halfSpanU * 2, surface.halfSpanV * 2]}
            />
            <meshBasicMaterial
              color={surfaceColor}
              transparent
              opacity={surfaceOpacity}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>
        );
      })}

      {/* Compatible mounting holes, zones, and interfaces */}
      {snapTargets.map((target) => {
        const isSnapped = target.id === snappedTargetId;
        const radius = isSnapped ? 0.045 : 0.026;
        return (
          <mesh
            key={target.id}
            position={[
              target.mountPointPosition[0],
              target.mountPointPosition[1],
              target.mountPointPosition[2],
            ]}
            scale={[radius, radius, radius]}
            geometry={sharedResources.unitSphere}
            material={
              isSnapped
                ? sharedResources.snapActiveMat
                : sharedResources.snapIdleMat
            }
            raycast={NO_RAYCAST}
          />
        );
      })}

      {/* Selected component live validation halo & projected wireframe envelope */}
      <group
        position={selectedPart.position}
        rotation={selectedPart.rotation ?? [0, 0, 0]}
      >
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[haloRadius, haloRadius + 0.022, 36]} />
          <meshBasicMaterial
            color={statusColor}
            transparent
            opacity={0.86}
            side={DoubleSide}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>

        {/* Projected bounding wireframe envelope */}
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry
            args={[
              partExtents[0] + 0.016,
              partExtents[1] + 0.016,
              partExtents[2] + 0.016,
            ]}
          />
          <meshBasicMaterial
            color={statusColor}
            wireframe
            transparent
            opacity={isDragging || liveEvaluation?.status !== "valid" ? 0.65 : 0.25}
          />
        </mesh>

        {/* Motor clamp mounting face collar & forward shaft indicator tip (+X local) */}
        {selectedPart.type === "Motor" && (
          <>
            <mesh
              position={[-partExtents[0] * 0.02, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
              raycast={NO_RAYCAST}
            >
              <torusGeometry
                args={[
                  Math.min(partExtents[1], partExtents[2]) * 0.48,
                  0.011,
                  10,
                  32,
                ]}
              />
              <meshBasicMaterial
                color={
                  liveEvaluation?.attachmentState === "mounted"
                    ? "#38bdf8"
                    : statusColor
                }
                transparent
                opacity={0.92}
              />
            </mesh>
            <mesh
              position={[partExtents[0] * 0.5 + 0.14, 0, 0]}
              rotation={[0, 0, -Math.PI / 2]}
              raycast={NO_RAYCAST}
            >
              <coneGeometry args={[0.032, 0.09, 14]} />
              <meshBasicMaterial color={statusColor} transparent opacity={0.9} />
            </mesh>
          </>
        )}
      </group>

      {/* Attachment point & supporting surface contact tether */}
      {!isFoundationDatum && liveEvaluation?.mountPointWorld &&
        (() => {
          const partVec = new Vector3(...selectedPart.position);
          const mountVec = new Vector3(...liveEvaluation.mountPointWorld);
          const delta = mountVec.clone().sub(partVec);
          const dist = delta.length();
          const mid = partVec.clone().addScaledVector(delta, 0.5);
          const quat =
            dist > 0.005
              ? new Quaternion().setFromUnitVectors(Y_UP, delta.normalize())
              : new Quaternion();
          const euler = new Euler().setFromQuaternion(quat, "XYZ");

          return (
            <group>
              <mesh
                position={[mountVec.x, mountVec.y, mountVec.z]}
                scale={[0.036, 0.036, 0.036]}
                geometry={sharedResources.unitSphere}
                raycast={NO_RAYCAST}
              >
                <meshBasicMaterial
                  color={statusColor}
                  transparent
                  opacity={0.92}
                  depthTest={false}
                />
              </mesh>
              {dist > 0.01 && (
                <mesh
                  position={[mid.x, mid.y, mid.z]}
                  rotation={[euler.x, euler.y, euler.z]}
                  scale={[1, dist, 1]}
                  geometry={sharedResources.unitTetherCylinder}
                  raycast={NO_RAYCAST}
                >
                  <meshBasicMaterial
                    color={statusColor}
                    transparent
                    opacity={
                      liveEvaluation.attachmentState === "floating" ? 0.9 : 0.65
                    }
                    depthTest={false}
                  />
                </mesh>
              )}
            </group>
          );
        })()}

      {/* Collision preview wireframes on intersected parts */}
      {collidingParts.map((other) => {
        const otherExtents = getPartBoxExtents(other);
        return (
          <mesh
            key={`collision-preview-${other.id}`}
            position={other.position}
            rotation={other.rotation ?? [0, 0, 0]}
            raycast={NO_RAYCAST}
          >
            <boxGeometry
              args={[
                otherExtents[0] + 0.02,
                otherExtents[1] + 0.02,
                otherExtents[2] + 0.02,
              ]}
            />
            <meshBasicMaterial
              color="#ef4444"
              wireframe
              transparent
              opacity={0.78}
            />
          </mesh>
        );
      })}

      {/* Constrained axis guide beam when X / Y / Z lock is active */}
      {transformMode === "translate" && moveAxis !== "free" && (
        <mesh
          position={selectedPart.position}
          rotation={
            moveAxis === "x"
              ? [0, 0, Math.PI / 2]
              : moveAxis === "z"
                ? [Math.PI / 2, 0, 0]
                : [0, 0, 0]
          }
          raycast={NO_RAYCAST}
        >
          <cylinderGeometry args={[0.008, 0.008, 3.2, 8]} />
          <meshBasicMaterial
            color={
              moveAxis === "x"
                ? "#ef4444"
                : moveAxis === "y"
                  ? "#22c55e"
                  : "#3b82f6"
            }
            transparent
            opacity={0.78}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      )}

      {/* Custom interactive X, Y, Z rotation rings around the selected component */}
      {transformMode === "rotate" && (
        <group
          position={selectedPart.position}
          rotation={
            isFoundationDatum && selectedPart.meshTransform?.orientationRotation
              ? [
                  selectedPart.meshTransform.orientationRotation[0],
                  selectedPart.meshTransform.orientationRotation[1],
                  selectedPart.meshTransform.orientationRotation[2],
                ]
              : [0, 0, 0]
          }
        >
          {ROTATION_RINGS.map((ring) => {
            const highlighted =
              activeRotationAxis === ring.axis || hoveredRing === ring.axis;
            return (
              <group key={ring.axis} rotation={ring.rot}>
                <mesh
                  material={sharedResources.hitRingMat}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    setHoveredRing(ring.axis);
                    onHoverControlChange?.(true);
                  }}
                  onPointerOut={() => {
                    setHoveredRing((prev) => (prev === ring.axis ? null : prev));
                    onHoverControlChange?.(false);
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== undefined && e.button !== 0) return;
                    e.stopPropagation();
                    onStartRotateRing(ring.axis, e);
                  }}
                >
                  <torusGeometry args={[ringRadius, 0.036, 10, 48]} />
                </mesh>

                <mesh raycast={NO_RAYCAST}>
                  <torusGeometry
                    args={[ringRadius, highlighted ? 0.017 : 0.011, 12, 48]}
                  />
                  <meshBasicMaterial
                    color={highlighted ? "#fde047" : ring.color}
                    transparent
                    opacity={highlighted ? 1 : 0.85}
                    depthTest={false}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
}