import { useEffect, useLayoutEffect, useRef } from "react";
import { TransformControls, RoundedBox } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import type { Group } from "three";

import CustomMeshModel from "./CustomMeshModel";
import {
  ChassisBaseGraphics,
  hardwareRegistry,
  TopPlateModel,
  useHardwareRegistryVersion,
} from "../../hardware";
import { getFoundationModule } from "../../hardware/registry/foundationRegistry";
import {
  DcGearMotorGraphics,
  GenericElectronicModuleGraphics,
  WheelBaseGraphics,
} from "../../hardware/shared/graphicsPrimitives";
import {
  getPartBoxExtents,
  getPartCylinderDimensions,
} from "../../features/robot-builder/logic/geometryAdapters";
import { isPropellerPart } from "../../features/robot-builder/logic/mountingInterfaces";
import type {
  FoundationConfig,
  RobotPart,
  TransformMode,
} from "../../features/robot-builder/types/robot.types";
import { shouldAllowPartGizmo } from "../../features/robot-builder/logic/viewportFocus";

type RobotObjectProps = {
  part: RobotPart;
  selected: boolean;
  transformMode: TransformMode;
  onSelect: () => void;
  onTransformUpdate: (
    position: [number, number, number],
    rotation: [number, number, number],
    size?: [number, number, number]
  ) => void;
  onTransformStart: () => void;
  onTransformEnd: () => void;
  onWheelTransformEnd?: (position: [number, number, number]) => void;
  onComponentPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
  onMotorPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
  onHoverInteractiveChange?: (hovering: boolean) => void;
  suppressChassisClick?: boolean;
  attached: boolean;
  highlighted?: boolean;
  hasProceduralMembers?: boolean;
  foundation?: FoundationConfig | null;
  connectedInterfaceIds?: readonly string[];
};

function FallbackPrimitiveMesh({
  part,
  boxExtents,
  cylinderDimensions,
  materialColor,
}: {
  readonly part: RobotPart;
  readonly boxExtents: [number, number, number];
  readonly cylinderDimensions: {
    readonly radius: number;
    readonly diameter: number;
    readonly width: number;
  };
  readonly materialColor: string;
}) {
  if (part.geometry?.shape === "cylinder") {
    return (
      <mesh
        rotation={
          part.geometry.axis === "x"
            ? [0, 0, Math.PI / 2]
            : part.geometry.axis === "z"
              ? [Math.PI / 2, 0, 0]
              : [0, 0, 0]
        }
        castShadow
        receiveShadow
      >
        <cylinderGeometry
          args={[
            cylinderDimensions.radius,
            cylinderDimensions.radius,
            cylinderDimensions.width,
            32,
          ]}
        />
        <meshStandardMaterial
          color={materialColor}
          metalness={0.55}
          roughness={0.4}
        />
      </mesh>
    );
  }

  if (part.type === "Front Bumper") {
    return (
      <RoundedBox args={boxExtents} radius={0.04} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color={materialColor} metalness={0.55} roughness={0.4} />
      </RoundedBox>
    );
  }

  return (
    <mesh castShadow receiveShadow>
      <boxGeometry args={boxExtents} />
      <meshStandardMaterial
        color={materialColor}
        metalness={part.type === "Armor Plate" ? 0.8 : 0.55}
        roughness={part.type === "Armor Plate" ? 0.3 : 0.4}
      />
    </mesh>
  );
}

function InvisiblePickProxy({
  part,
  boxExtents,
  cylinderDimensions,
}: {
  readonly part: RobotPart;
  readonly boxExtents: [number, number, number];
  readonly cylinderDimensions: {
    readonly radius: number;
    readonly diameter: number;
    readonly width: number;
  };
}) {
  if (part.geometry?.shape === "cylinder") {
    return (
      <mesh
        rotation={
          part.geometry.axis === "x"
            ? [0, 0, Math.PI / 2]
            : part.geometry.axis === "z"
              ? [Math.PI / 2, 0, 0]
              : [0, 0, 0]
        }
        castShadow={false}
        receiveShadow={false}
      >
        <cylinderGeometry
          args={[
            cylinderDimensions.radius,
            cylinderDimensions.radius,
            cylinderDimensions.width,
            16,
          ]}
        />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    );
  }

  return (
    <mesh castShadow={false} receiveShadow={false}>
      <boxGeometry args={boxExtents} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

export function dispatchRobotObjectClick(params: {
  readonly event: { readonly stopPropagation: () => void };
  readonly isFoundationStructural: boolean;
  readonly suppressChassisClick: boolean;
  readonly allowFoundationClickInMode: boolean;
  readonly onSelect: () => void;
}): boolean {
  if (
    params.isFoundationStructural &&
    (params.suppressChassisClick || !params.allowFoundationClickInMode)
  ) {
    return false;
  }
  params.event.stopPropagation();
  params.onSelect();
  return true;
}

export default function RobotObject({
  part,
  selected,
  transformMode,
  onSelect,
  onTransformUpdate,
  onTransformStart,
  onTransformEnd,
  onWheelTransformEnd,
  onComponentPointerDown,
  onMotorPointerDown,
  onHoverInteractiveChange,
  suppressChassisClick = false,
  attached,
  highlighted = false,
  hasProceduralMembers = false,
  foundation = null,
  connectedInterfaceIds,
}: RobotObjectProps) {
  const groupRef = useRef<Group>(null);
  const isTransformingRef = useRef(false);
  const isHoveredRef = useRef(false);

  const isSelectedOrHighlighted = selected || highlighted;
  const fallbackColor = isSelectedOrHighlighted ? "#fbbf24" : part.color;

  const isFoundationStructural =
    part.id === "foundation-chassis" ||
    part.id === "foundation-top-plate" ||
    part.id === "foundation-front-cover" ||
    Boolean(part.foundationMemberRole);
  const isRotatableImportedFoundation =
    part.id === "foundation-chassis" && Boolean(part.meshAssetId);
  const allowFoundationClickInMode =
    transformMode === "select" ||
    (isRotatableImportedFoundation && transformMode === "rotate");
  const isLockedAttachedWheel = attached && part.type === "Wheel";
  const isMovableComponent = !isFoundationStructural && !isLockedAttachedWheel;
  const isDirectInteractable =
    isMovableComponent && transformMode === "translate";

  const useDirectComponentManipulator =
    isMovableComponent &&
    (transformMode === "translate" || transformMode === "rotate");

  const allowGizmo = shouldAllowPartGizmo({
    partId: part.id,
    partType: part.type,
    part,
    selected,
    transformMode,
    attached,
  });

  const showTransformControls =
    allowGizmo && transformMode !== "select" && !useDirectComponentManipulator;

  // Release camera hover lock if direct interaction disables or unmounts mid-hover
  useEffect(() => {
    if (!isDirectInteractable && isHoveredRef.current) {
      isHoveredRef.current = false;
      onHoverInteractiveChange?.(false);
    }
  }, [isDirectInteractable, onHoverInteractiveChange]);

  useEffect(() => {
    return () => {
      if (isHoveredRef.current) {
        isHoveredRef.current = false;
        onHoverInteractiveChange?.(false);
      }
    };
  }, [onHoverInteractiveChange]);

  // Reset transform drag flag if TransformControls unmounts mid-drag
  useEffect(() => {
    if (!showTransformControls && isTransformingRef.current) {
      isTransformingRef.current = false;
      onTransformEnd();
    }
  }, [showTransformControls, onTransformEnd]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group || isTransformingRef.current) return;

    group.position.set(...part.position);
    group.rotation.set(...(part.rotation ?? [0, 0, 0]));
    group.scale.set(1, 1, 1);
  }, [
    part.position,
    part.rotation,
    part.size,
    part.geometry,
    transformMode,
    showTransformControls,
  ]);

  const boxExtents = getPartBoxExtents(part);
  const cylinderDimensions = getPartCylinderDimensions(part);

  useHardwareRegistryVersion();
  const componentModule = hardwareRegistry.resolveForPart(part);
  const activeFoundationModule =
    foundation?.mode === "procedural" && foundation.procedural?.architecture
      ? getFoundationModule(foundation.procedural.architecture)
      : undefined;
  const rendersUnifiedFoundationFrame = Boolean(
    activeFoundationModule?.Graphics && activeFoundationModule.rendersUnifiedFrame
  );
  const UnifiedFoundationGraphics =
    part.id === "foundation-chassis" && rendersUnifiedFoundationFrame
      ? activeFoundationModule?.Graphics
      : undefined;
  const isUnifiedMemberPickProxy =
    rendersUnifiedFoundationFrame &&
    Boolean(part.foundationMemberRole) &&
    part.id.startsWith("foundation-member-");
  const handleDirectPointerDown = onComponentPointerDown ?? onMotorPointerDown;

  const robotMesh = (
    <group
      ref={groupRef}
      onPointerOver={
        isDirectInteractable
          ? (event) => {
              event.stopPropagation();
              isHoveredRef.current = true;
              onHoverInteractiveChange?.(true);
            }
          : undefined
      }
      onPointerOut={
        isDirectInteractable
          ? () => {
              isHoveredRef.current = false;
              onHoverInteractiveChange?.(false);
            }
          : undefined
      }
      onPointerDown={
        isDirectInteractable
          ? (event) => {
              if (event.button !== undefined && event.button !== 0) return;
              event.stopPropagation();
              handleDirectPointerDown?.(event);
            }
          : undefined
      }
      onClick={(event) => {
        dispatchRobotObjectClick({
          event,
          isFoundationStructural,
          suppressChassisClick,
          allowFoundationClickInMode,
          onSelect,
        });
      }}
      onDoubleClick={(event) => {
        if (!isFoundationStructural) return;
        event.stopPropagation();
        onSelect();
      }}
    >
      {part.meshAssetId ? (
        <CustomMeshModel
          assetId={part.meshAssetId}
          meshTransform={part.meshTransform}
          applyOrientationRotation={part.id === "foundation-chassis"}
          color={part.color}
          selected={isSelectedOrHighlighted}
          collisionConfig={part.collisionConfig}
          showCollisionOverlay={selected}
          customInterfaces={part.customMountingInterfaces}
          mountingPatterns={part.mountingPatterns}
        />
      ) : part.id === "foundation-top-plate" ? (
        <TopPlateModel
          size={boxExtents}
          color={part.color}
          selected={isSelectedOrHighlighted}
          foundation={foundation}
        />
      ) : UnifiedFoundationGraphics && foundation ? (
        <UnifiedFoundationGraphics
          foundation={foundation}
          part={part}
          selected={selected}
          highlighted={highlighted}
        />
      ) : isUnifiedMemberPickProxy ? (
        <InvisiblePickProxy
          part={part}
          boxExtents={boxExtents}
          cylinderDimensions={cylinderDimensions}
        />
      ) : componentModule ? (
        <componentModule.Graphics
          size={
            part.type === "Wheel" && !isPropellerPart(part)
              ? [
                  cylinderDimensions.width,
                  cylinderDimensions.diameter,
                  cylinderDimensions.diameter,
                ]
              : boxExtents
          }
          color={part.color}
          selected={isSelectedOrHighlighted}
          part={part}
          specs={componentModule.specs}
          proceduralDatumOnly={
            part.id === "foundation-chassis" ? hasProceduralMembers : undefined
          }
          connectedInterfaceIds={connectedInterfaceIds}
        />
      ) : part.id === "foundation-chassis" ? (
        <ChassisBaseGraphics
          size={boxExtents}
          color={part.color}
          selected={isSelectedOrHighlighted}
          proceduralDatumOnly={hasProceduralMembers}
          mountingPatterns={part.mountingPatterns}
        />
      ) : part.type === "Motor" ? (
        <DcGearMotorGraphics
          size={boxExtents}
          housingColor={part.color}
          selected={isSelectedOrHighlighted}
        />
      ) : part.electricalCatalogueId ? (
        <GenericElectronicModuleGraphics
          size={boxExtents}
          color={part.color}
          selected={isSelectedOrHighlighted}
        />
      ) : part.type === "Wheel" ? (
        <WheelBaseGraphics
          radius={cylinderDimensions.radius}
          width={cylinderDimensions.width}
          color={part.color}
          selected={isSelectedOrHighlighted}
        />
      ) : (
        <FallbackPrimitiveMesh
          part={part}
          boxExtents={boxExtents}
          cylinderDimensions={cylinderDimensions}
          materialColor={fallbackColor}
        />
      )}
    </group>
  );

  if (!showTransformControls) {
    return robotMesh;
  }

  return (
    <TransformControls
      mode={transformMode}
      onMouseDown={() => {
        isTransformingRef.current = true;
        onTransformStart();
      }}
      onMouseUp={() => {
        const group = groupRef.current;
        if (!group) return;

        const releasedPosition: [number, number, number] = [
          group.position.x,
          group.position.y,
          group.position.z,
        ];
        const releasedRotation: [number, number, number] = [
          group.rotation.x,
          group.rotation.y,
          group.rotation.z,
        ];

        const rawScaledSize: [number, number, number] = [
          Math.max(0.01, boxExtents[0] * group.scale.x),
          Math.max(0.01, boxExtents[1] * group.scale.y),
          Math.max(0.01, boxExtents[2] * group.scale.z),
        ];

        // boxExtents maps cylinder dimensions by axis ([axialWidth, diameter, diameter] for "x"),
        // whereas Wheel store size uses [diameter, width, diameter].
        let scaledSize = rawScaledSize;
        if (
          (part.type === "Wheel" || part.wheelDiameter !== undefined) &&
          part.geometry?.shape === "cylinder"
        ) {
          if (part.geometry.axis === "x") {
            const nextDiam =
              Math.abs(group.scale.y - 1) >= Math.abs(group.scale.z - 1)
                ? rawScaledSize[1]
                : rawScaledSize[2];
            scaledSize = [nextDiam, rawScaledSize[0], nextDiam];
          } else if (part.geometry.axis === "z") {
            const nextDiam =
              Math.abs(group.scale.x - 1) >= Math.abs(group.scale.y - 1)
                ? rawScaledSize[0]
                : rawScaledSize[1];
            scaledSize = [nextDiam, rawScaledSize[2], nextDiam];
          } else {
            const nextDiam =
              Math.abs(group.scale.x - 1) >= Math.abs(group.scale.z - 1)
                ? rawScaledSize[0]
                : rawScaledSize[2];
            scaledSize = [nextDiam, rawScaledSize[1], nextDiam];
          }
        }

        onTransformUpdate(
          releasedPosition,
          releasedRotation,
          transformMode === "scale" ? scaledSize : undefined
        );

        if (part.type === "Wheel") {
          onWheelTransformEnd?.(releasedPosition);
        }

        group.scale.set(1, 1, 1);
        isTransformingRef.current = false;
        onTransformEnd();
      }}
    >
      {robotMesh}
    </TransformControls>
  );
}