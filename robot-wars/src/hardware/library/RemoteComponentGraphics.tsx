import { RoundedBox } from "@react-three/drei";
import CustomMeshModel from "../../components/viewport/CustomMeshModel";
import type { FoundationMeshTransform } from "../../features/robot-builder/types/robot.types";
import type { HardwareGraphicsProps } from "../contracts";
import { GenericElectronicModuleGraphics } from "../shared/graphicsPrimitives";
import type {
  RemoteMeshTransform,
  RemoteMeshUnit,
  RemoteProceduralPrimitive,
} from "./contracts";

export interface RemoteGraphicsDescriptor {
  readonly modelKind: "procedural" | "stl" | "gltf";
  readonly primaryColor: string;
  readonly primitives: readonly RemoteProceduralPrimitive[];
  readonly stlAssetId?: string;
  readonly meshUnit?: RemoteMeshUnit;
  readonly meshTransform?: RemoteMeshTransform;
  readonly unsupportedGraphicsReason?: string;
}

function toFoundationMeshTransform(
  meshUnit: RemoteMeshUnit | undefined,
  meshTransform: RemoteMeshTransform | undefined
): FoundationMeshTransform | undefined {
  if (!meshUnit && !meshTransform) return undefined;
  const scale = meshTransform?.scale ?? [1, 1, 1];
  const uniform =
    Math.abs(scale[0] - scale[1]) < 1e-6 &&
    Math.abs(scale[1] - scale[2]) < 1e-6;
  const degToRad = Math.PI / 180;
  return {
    unit: meshUnit ?? "mm",
    unitConfirmed: true,
    scaleMode: uniform ? "uniform" : "non-uniform",
    uniformScale: scale[0],
    nonUniformScale: [scale[0], scale[1], scale[2]],
    orientationRotation: meshTransform
      ? [
          meshTransform.rotationDeg[0] * degToRad,
          meshTransform.rotationDeg[1] * degToRad,
          meshTransform.rotationDeg[2] * degToRad,
        ]
      : [0, 0, 0],
    positionOffset: meshTransform
      ? [
          meshTransform.position[0],
          meshTransform.position[1],
          meshTransform.position[2],
        ]
      : [0, 0, 0],
  };
}

function renderProceduralPrimitive(prim: RemoteProceduralPrimitive) {
  const [dx, dy, dz] = prim.dimensions;
  const pos: [number, number, number] = [
    prim.position[0],
    prim.position[1],
    prim.position[2],
  ];
  const rot: [number, number, number] = [
    prim.rotation[0],
    prim.rotation[1],
    prim.rotation[2],
  ];

  switch (prim.shape) {
    case "rounded-box":
      return (
        <RoundedBox
          key={prim.nodeId}
          position={pos}
          rotation={rot}
          args={[dx, dy, dz]}
          radius={Math.min(dx, dy, dz) * 0.14}
          smoothness={3}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={prim.color}
            metalness={prim.metalness}
            roughness={prim.roughness}
          />
        </RoundedBox>
      );

    case "cylinder": {
      const radius = Math.max(0.0005, Math.min(dx, dz) * 0.5);
      return (
        <mesh
          key={prim.nodeId}
          position={pos}
          rotation={rot}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[radius, radius, dy, 20]} />
          <meshStandardMaterial
            color={prim.color}
            metalness={prim.metalness}
            roughness={prim.roughness}
          />
        </mesh>
      );
    }

    case "pin-header":
      return (
        <group key={prim.nodeId} position={pos} rotation={rot}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[dx, dy, dz]} />
            <meshStandardMaterial
              color={prim.color}
              metalness={prim.metalness}
              roughness={prim.roughness}
            />
          </mesh>
          <mesh position={[0, dy * 0.35, 0]}>
            <boxGeometry args={[dx * 0.85, Math.max(dy * 0.2, 0.001), dz * 0.5]} />
            <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.25} />
          </mesh>
        </group>
      );

    case "mounting-hole": {
      const radius = Math.max(0.0005, Math.min(dx, dz) * 0.5);
      return (
        <group key={prim.nodeId} position={pos} rotation={rot}>
          <mesh>
            <cylinderGeometry args={[radius * 0.7, radius * 0.7, dy, 16]} />
            <meshStandardMaterial color="#111827" metalness={0.2} roughness={0.8} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[radius * 0.9, radius * 0.16, 8, 18]} />
            <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.25} />
          </mesh>
        </group>
      );
    }

    case "box":
    default:
      return (
        <mesh
          key={prim.nodeId}
          position={pos}
          rotation={rot}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[dx, dy, dz]} />
          <meshStandardMaterial
            color={prim.color}
            metalness={prim.metalness}
            roughness={prim.roughness}
          />
        </mesh>
      );
  }
}

export function createRemoteComponentGraphics(
  descriptor: RemoteGraphicsDescriptor
) {
  const importedTransform = toFoundationMeshTransform(
    descriptor.meshUnit,
    descriptor.meshTransform
  );

  return function RemoteHardwareGraphics({
    size,
    color,
    selected = false,
    preview = false,
    specs,
  }: HardwareGraphicsProps) {
    const [length, height, width] = size;

    if (descriptor.modelKind === "stl" && descriptor.stlAssetId) {
      const meshNode = (
        <CustomMeshModel
          assetId={descriptor.stlAssetId}
          meshTransform={importedTransform}
          color={color || descriptor.primaryColor}
          selected={selected}
          preview={preview}
        />
      );
      if (importedTransform) {
        return (
          <group
            position={importedTransform.positionOffset}
            rotation={importedTransform.orientationRotation}
          >
            {meshNode}
          </group>
        );
      }
      return meshNode;
    }

    if (
      descriptor.modelKind === "procedural" &&
      descriptor.primitives.length > 0
    ) {
      const baseL = Math.max(1e-4, specs.dimensions.length);
      const baseH = Math.max(1e-4, specs.dimensions.height);
      const baseW = Math.max(1e-4, specs.dimensions.width);
      const scale: [number, number, number] = [
        length / baseL,
        height / baseH,
        width / baseW,
      ];

      return (
        <group>
          <group scale={scale}>
            {descriptor.primitives.map((prim) => renderProceduralPrimitive(prim))}
          </group>
          {selected && (
            <mesh>
              <boxGeometry args={[length * 1.04, height * 1.08, width * 1.04]} />
              <meshBasicMaterial
                color="#fbbf24"
                wireframe
                transparent
                opacity={0.85}
              />
            </mesh>
          )}
        </group>
      );
    }

    if (
      specs.category === "controllers" ||
      specs.category === "sensors" ||
      specs.category === "motor-drivers" ||
      specs.category === "communication-modules" ||
      specs.category === "batteries"
    ) {
      return (
        <GenericElectronicModuleGraphics
          size={size}
          color={color || descriptor.primaryColor}
          selected={selected}
          preview={preview}
        />
      );
    }

    if (specs.geometry.shape === "cylinder") {
      const axis = specs.geometry.axis;
      const rot: [number, number, number] =
        axis === "x"
          ? [0, 0, Math.PI / 2]
          : axis === "z"
            ? [Math.PI / 2, 0, 0]
            : [0, 0, 0];
      const axialLength =
        axis === "x" ? length : axis === "z" ? width : height;
      const radialDiameter =
        axis === "x"
          ? Math.min(height, width)
          : axis === "z"
            ? Math.min(length, height)
            : Math.min(length, width);
      const radius = Math.max(0.002, radialDiameter * 0.5);
      return (
        <group>
          <mesh rotation={rot} castShadow receiveShadow>
            <cylinderGeometry args={[radius, radius, Math.max(0.002, axialLength), 24]} />
            <meshStandardMaterial
              color={selected ? "#fbbf24" : color || descriptor.primaryColor}
              metalness={0.45}
              roughness={0.45}
              transparent={preview}
              opacity={preview ? 0.5 : 1}
            />
          </mesh>
        </group>
      );
    }

    return (
      <group>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[length, height, width]} />
          <meshStandardMaterial
            color={selected ? "#fbbf24" : color || descriptor.primaryColor}
            metalness={0.45}
            roughness={0.45}
            transparent={preview}
            opacity={preview ? 0.5 : 1}
          />
        </mesh>
      </group>
    );
  };
}
