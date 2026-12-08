import { useLayoutEffect, useRef } from "react";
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
import {
  DcGearMotorGraphics,
  GenericElectronicModuleGraphics,
  WheelBaseGraphics,
} from "../../hardware/shared/graphicsPrimitives";
import {
  getPartBoxExtents,
  getPartCylinderDimensions,
} from "../../features/robot-builder/logic/geometryAdapters";
import type {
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
};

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
}: RobotObjectProps) {
  const groupRef = useRef<Group>(null);
  const isTransformingRef = useRef(false);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group || isTransformingRef.current) return;

    group.position.set(...part.position);
    group.rotation.set(...(part.rotation ?? [0, 0, 0]));
    group.scale.set(1, 1, 1);
  }, [part.position, part.rotation, part.size, part.geometry]);

  const boxExtents = getPartBoxExtents(part);
  const cylinderDimensions = getPartCylinderDimensions(part);

  const materialColor =
    selected || highlighted ? "#fbbf24" : part.color;
  useHardwareRegistryVersion();
  const componentModule = hardwareRegistry.resolveForPart(part);

  const geometry = (() => {
    switch (part.type) {
      case "Armor Plate":
        return <boxGeometry args={boxExtents} />;

      case "Front Bumper":
        return (
          <RoundedBox
            args={boxExtents}
            radius={0.04}
            smoothness={3}
          />
        );

      case "Wheel":
        return null;

      case "Motor":
        return null;

      case "Structural Block":
      default:
        return <boxGeometry args={boxExtents} />;
    }
  })();

  const isFoundationStructural =
    part.id === "foundation-chassis" ||
    part.id === "foundation-top-plate" ||
    part.id === "foundation-front-cover" ||
    Boolean(part.foundationMemberRole);
  const isLockedAttachedWheel = attached && part.type === "Wheel";
  const isMovableComponent = !isFoundationStructural && !isLockedAttachedWheel;
  const isDirectInteractable =
    isMovableComponent && transformMode === "translate";
  const handleDirectPointerDown = onComponentPointerDown ?? onMotorPointerDown;

  const robotMesh = (
    <group
      ref={groupRef}
      onPointerOver={
        isDirectInteractable
          ? (event) => {
              event.stopPropagation();
              onHoverInteractiveChange?.(true);
            }
          : undefined
      }
      onPointerOut={
        isDirectInteractable
          ? () => {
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
        event.stopPropagation();
        if (isFoundationStructural && (suppressChassisClick || transformMode !== "select")) {
          return;
        }
        onSelect();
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
          color={part.color}
          selected={selected || highlighted}
          collisionConfig={part.collisionConfig}
          showCollisionOverlay={selected}
          customInterfaces={part.customMountingInterfaces}
          mountingPatterns={part.mountingPatterns}
        />
      ) : part.id === "foundation-top-plate" ? (
        <TopPlateModel
          size={boxExtents}
          color={materialColor}
          selected={selected || highlighted}
        />
      ) : componentModule ? (
        <componentModule.Graphics
          size={
            part.type === "Wheel"
              ? [
                  cylinderDimensions.width,
                  cylinderDimensions.diameter,
                  cylinderDimensions.diameter,
                ]
              : boxExtents
          }
          color={part.type === "Wheel" ? materialColor : part.color}
          selected={selected || highlighted}
          part={part}
          specs={componentModule.specs}
          proceduralDatumOnly={
            part.id === "foundation-chassis" ? hasProceduralMembers : undefined
          }
        />
      ) : part.id === "foundation-chassis" ? (
        <ChassisBaseGraphics
          size={boxExtents}
          color={part.color}
          selected={selected || highlighted}
          proceduralDatumOnly={hasProceduralMembers}
          mountingPatterns={part.mountingPatterns}
        />
      ) : part.type === "Motor" ? (
        <DcGearMotorGraphics
          size={boxExtents}
          housingColor={part.color}
          selected={selected || highlighted}
        />
      ) : part.electricalCatalogueId ? (
        <GenericElectronicModuleGraphics
          size={boxExtents}
          color={materialColor}
          selected={selected || highlighted}
        />
      ) : part.type === "Wheel" ? (
        <WheelBaseGraphics
          radius={cylinderDimensions.radius}
          width={cylinderDimensions.width}
          color={materialColor}
          selected={selected || highlighted}
        />
      ) : part.geometry?.shape === "cylinder" ? (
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
      ) : (
        <mesh
          rotation={[0, 0, 0]}
          castShadow
          receiveShadow
        >
          {geometry}
          <meshStandardMaterial
            color={materialColor}
            metalness={part.type === "Armor Plate" ? 0.8 : 0.55}
            roughness={part.type === "Armor Plate" ? 0.3 : 0.4}
          />
        </mesh>
      )}
    </group>
  );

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

  if (
    !allowGizmo ||
    transformMode === "select" ||
    useDirectComponentManipulator
  ) {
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