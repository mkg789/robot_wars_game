import { useMemo, useSyncExternalStore } from "react";
import * as THREE from "three";
import {
  getMeshAssetRecord,
  getOrCreateThreeBufferGeometry,
  subscribeMeshAssetRegistry,
} from "../../features/robot-builder/logic/meshAssetRegistry";
import { generateMountingPatternPoints } from "../../features/robot-builder/logic/mountingPatterns";
import { STL_UNIT_TO_METERS } from "../../features/robot-builder/logic/stlParser";
import type {
  AttachmentInterface,
  CustomCollisionConfig,
  FoundationMeshTransform,
  MountingPatternConfig,
} from "../../features/robot-builder/types/robot.types";

interface CustomMeshModelProps {
  readonly assetId: string;
  readonly meshTransform?: FoundationMeshTransform;
  readonly applyOrientationRotation?: boolean;
  readonly color?: string;
  readonly selected?: boolean;
  readonly preview?: boolean;
  readonly collisionConfig?: CustomCollisionConfig;
  readonly showCollisionOverlay?: boolean;
  readonly customInterfaces?: readonly AttachmentInterface[];
  readonly mountingPatterns?: readonly MountingPatternConfig[];
}

const MIN_SCALE = 1e-5;

function clampNonZeroScale(value: number): number {
  if (!Number.isFinite(value)) return MIN_SCALE;
  if (Math.abs(value) < MIN_SCALE) {
    return value < 0 || Object.is(value, -0) ? -MIN_SCALE : MIN_SCALE;
  }
  return value;
}

let sharedMountingPatternResources: {
  readonly geometry: THREE.CylinderGeometry;
  readonly material: THREE.MeshStandardMaterial;
} | null = null;

export function getSharedMountingPatternResources() {
  if (!sharedMountingPatternResources) {
    sharedMountingPatternResources = {
      geometry: new THREE.CylinderGeometry(0.5, 0.5, 0.003, 12),
      material: new THREE.MeshStandardMaterial({
        color: "#0f172a",
        metalness: 0.4,
        roughness: 0.6,
      }),
    };
  }
  return sharedMountingPatternResources;
}

let sharedInterfaceMarkerResources: {
  readonly sphere: THREE.SphereGeometry;
  readonly materials: {
    readonly motor: THREE.MeshStandardMaterial;
    readonly wheel: THREE.MeshStandardMaterial;
    readonly default: THREE.MeshStandardMaterial;
  };
} | null = null;

export function getSharedInterfaceMarkerResources() {
  if (!sharedInterfaceMarkerResources) {
    sharedInterfaceMarkerResources = {
      sphere: new THREE.SphereGeometry(0.025, 12, 12),
      materials: {
        motor: new THREE.MeshStandardMaterial({ color: "#f97316" }),
        wheel: new THREE.MeshStandardMaterial({ color: "#22c55e" }),
        default: new THREE.MeshStandardMaterial({ color: "#38bdf8" }),
      },
    };
  }
  return sharedInterfaceMarkerResources;
}

export function MountingPatternOverlayContent({
  markers,
}: {
  readonly markers: ReadonlyArray<{
    readonly id: string;
    readonly position: readonly [number, number, number];
    readonly rotation?: readonly [number, number, number];
    readonly diameter: number;
  }>;
}) {
  if (markers.length === 0) return null;

  const sharedResources = getSharedMountingPatternResources();

  return (
    <group>
      {markers.map((marker) => (
        <mesh
          key={marker.id}
          position={[marker.position[0], marker.position[1], marker.position[2]]}
          rotation={
            marker.rotation
              ? [marker.rotation[0], marker.rotation[1], marker.rotation[2]]
              : [0, 0, 0]
          }
          scale={[marker.diameter, 1, marker.diameter]}
          geometry={sharedResources.geometry}
          material={sharedResources.material}
          dispose={null}
        />
      ))}
    </group>
  );
}

export function MountingPatternOverlay({
  patterns,
  yOffset = 0.0015,
}: {
  readonly patterns?: readonly MountingPatternConfig[];
  readonly yOffset?: number;
}) {
  const markers = useMemo(() => {
    if (!patterns || patterns.length === 0) return [];
    const euler = new THREE.Euler();
    const normalOffset = new THREE.Vector3();
    return patterns.flatMap((pattern) => {
      if (!Number.isFinite(pattern.holeDiameterM) || pattern.holeDiameterM <= 0) {
        return [];
      }
      return generateMountingPatternPoints(pattern).points.map((pt) => {
        euler.set(pt.rotation[0], pt.rotation[1], pt.rotation[2], "XYZ");
        normalOffset.set(0, yOffset, 0).applyEuler(euler);
        return {
          id: pt.id,
          position: [
            pt.position[0] + normalOffset.x,
            pt.position[1] + normalOffset.y,
            pt.position[2] + normalOffset.z,
          ] as const,
          rotation: [pt.rotation[0], pt.rotation[1], pt.rotation[2]] as const,
          diameter: pattern.holeDiameterM,
        };
      });
    });
  }, [patterns, yOffset]);

  return <MountingPatternOverlayContent markers={markers} />;
}

export function CustomMeshModelContent({
  geometry,
  meshTransform,
  applyOrientationRotation = true,
  color = "#64748b",
  selected = false,
  preview = false,
  collisionConfig,
  showCollisionOverlay = false,
  customInterfaces,
  mountingPatterns,
}: Omit<CustomMeshModelProps, "assetId"> & {
  readonly geometry: THREE.BufferGeometry | null;
}) {
  if (
    geometry &&
    (!geometry.attributes.normal || geometry.attributes.normal.count === 0)
  ) {
    geometry.computeVertexNormals();
  }

  const unitFactor = meshTransform
    ? (STL_UNIT_TO_METERS[meshTransform.unit] ?? 0.001)
    : 0.001;
  const scaleTuple: [number, number, number] = meshTransform
    ? meshTransform.scaleMode === "uniform"
      ? [
          clampNonZeroScale(unitFactor * meshTransform.uniformScale),
          clampNonZeroScale(unitFactor * meshTransform.uniformScale),
          clampNonZeroScale(unitFactor * meshTransform.uniformScale),
        ]
      : [
          clampNonZeroScale(unitFactor * meshTransform.nonUniformScale[0]),
          clampNonZeroScale(unitFactor * meshTransform.nonUniformScale[1]),
          clampNonZeroScale(unitFactor * meshTransform.nonUniformScale[2]),
        ]
    : [unitFactor, unitFactor, unitFactor];

  const isMirrored = scaleTuple[0] * scaleTuple[1] * scaleTuple[2] < 0;
  const orientationRotation: [number, number, number] =
    applyOrientationRotation && meshTransform?.orientationRotation
      ? [
          meshTransform.orientationRotation[0],
          meshTransform.orientationRotation[1],
          meshTransform.orientationRotation[2],
        ]
      : [0, 0, 0];
  const interfaceResources =
    customInterfaces && customInterfaces.length > 0
      ? getSharedInterfaceMarkerResources()
      : null;

  if (!geometry) {
    return (
      <group>
        <mesh>
          <boxGeometry args={[0.4, 0.2, 0.4]} />
          <meshStandardMaterial color="#ef4444" transparent opacity={0.18} depthWrite={false} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.4, 0.2, 0.4]} />
          <meshBasicMaterial color="#ef4444" wireframe />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh
        rotation={orientationRotation}
        scale={scaleTuple}
        castShadow={!preview}
        receiveShadow={!preview}
      >
        <primitive object={geometry} attach="geometry" dispose={null} />
        <meshStandardMaterial
          color={selected ? "#f59e0b" : color}
          metalness={0.62}
          roughness={0.36}
          transparent={preview}
          opacity={preview ? 0.5 : 1}
          depthWrite={!preview}
          side={isMirrored ? THREE.DoubleSide : THREE.FrontSide}
          emissive={selected ? "#754b1b" : "#000000"}
          emissiveIntensity={selected ? 0.16 : 0}
        />
      </mesh>

      {showCollisionOverlay &&
        collisionConfig?.boxes.map((box) => (
          <mesh
            key={box.id}
            position={[box.center[0], box.center[1], box.center[2]]}
          >
            <boxGeometry args={[box.size[0], box.size[1], box.size[2]]} />
            <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.55} />
          </mesh>
        ))}

      {interfaceResources &&
        customInterfaces?.map((iface) => (
          <mesh
            key={iface.id}
            position={[iface.position[0], iface.position[1], iface.position[2]]}
            geometry={interfaceResources.sphere}
            material={
              iface.interfaceCategory === "motor-mount"
                ? interfaceResources.materials.motor
                : iface.interfaceCategory === "wheel-mount"
                  ? interfaceResources.materials.wheel
                  : interfaceResources.materials.default
            }
            dispose={null}
          />
        ))}

      <MountingPatternOverlay patterns={mountingPatterns} />
    </group>
  );
}

export default function CustomMeshModel(props: CustomMeshModelProps) {
  const { assetId, ...rest } = props;
  const assetRecord = useSyncExternalStore(
    subscribeMeshAssetRegistry,
    () => getMeshAssetRecord(assetId),
    () => getMeshAssetRecord(assetId)
  );
  const geometry = assetRecord
    ? getOrCreateThreeBufferGeometry(assetRecord.assetId)
    : null;

  return <CustomMeshModelContent geometry={geometry} {...rest} />;
}