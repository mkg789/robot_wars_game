import { useLayoutEffect, useRef } from "react";
import { TransformControls, RoundedBox } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import type { Group } from "three";

import BatteryModel from "./BatteryModel";
import ControllerModel, {
  type ControllerVariant,
} from "./ControllerModel";
import MotorModel from "./MotorModel";
import { ChassisModel, TopPlateModel } from "./ChassisModel";
import CustomMeshModel from "./CustomMeshModel";
import StructuralModel from "./StructuralModel";
import WheelModel from "./WheelModel";
import { batteryCatalogue } from "../../features/robot-builder/data/batteryCatalogue";
import { controllerCatalogue } from "../../features/robot-builder/data/controllerCatalogue";
import { wheelCatalogue } from "../../features/robot-builder/data/wheelCatalogue";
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
  const batteryDefinition = batteryCatalogue.find(
    (battery) => battery.id === part.batteryCatalogueId
  );
  const controllerDefinition = controllerCatalogue.find(
    (controller) => controller.id === part.controllerCatalogueId
  );
  const controllerLookup = `${part.controllerCatalogueId ?? ""} ${controllerDefinition?.name ?? ""}`.toLowerCase();
  const controllerVariant: ControllerVariant = controllerLookup.includes("esp")
    ? "esp32"
    : controllerLookup.includes("stm") || controllerLookup.includes("nucleo")
      ? "stm32-nucleo"
      : "arduino-uno";

  const batteryDesign =
    part.batteryCatalogueId === "standard-lipo"
      ? "hardcase-3s"
      : part.batteryCatalogueId === "heavy-duty-lipo"
        ? "drone-6s"
        : "soft-2s";
  const batteryTypeLabel =
    batteryDesign === "soft-2s"
      ? "SOFT POUCH"
      : batteryDesign === "hardcase-3s"
        ? "HARDCASE"
        : "DRONE PACK";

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
      ) : part.id === "foundation-chassis" ? (
        <ChassisModel
          size={boxExtents}
          color={part.color}
          selected={selected || highlighted}
          proceduralDatumOnly={hasProceduralMembers}
          mountingPatterns={part.mountingPatterns}
        />
      ) : part.id === "foundation-top-plate" ? (
        <TopPlateModel
          size={boxExtents}
          color={materialColor}
          selected={selected || highlighted}
        />
      ) : part.structuralVisualShape ? (
        <StructuralModel
          size={boxExtents}
          shape={part.structuralVisualShape}
          color={part.color}
          selected={selected || highlighted}
        />
      ) : part.type === "Motor" ? (
        <MotorModel
          size={boxExtents}
          housingColor={part.color}
          selected={selected || highlighted}
        />
      ) : part.type === "Battery" ? (
        <BatteryModel
          size={boxExtents}
          color={part.color}
          selected={selected || highlighted}
          design={batteryDesign}
          label="RW POWER"
          typeLabel={batteryTypeLabel}
          voltage={batteryDefinition?.voltage}
          capacityMah={batteryDefinition?.capacityMah}
        />
      ) : part.type === "Controller" ? (
        <ControllerModel
          size={boxExtents}
          color={controllerDefinition?.color ?? part.color}
          selected={selected || highlighted}
          variant={controllerVariant}
        />
      ) : part.electricalCatalogueId ? (
        <group>
          <mesh rotation={[0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={boxExtents} />
            <meshStandardMaterial
              color={materialColor}
              metalness={0.3}
              roughness={0.55}
            />
          </mesh>
          <mesh
            position={[0, boxExtents[1] * 0.5 + 0.0025, -boxExtents[2] * 0.25]}
            castShadow
          >
            <boxGeometry args={[boxExtents[0] * 0.68, 0.005, Math.max(0.004, boxExtents[2] * 0.16)]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      ) : part.type === "Wheel" ? (
        <WheelModel
          radius={cylinderDimensions.radius}
          width={cylinderDimensions.width}
          color={materialColor}
          category={wheelCatalogue.find(
            (wheel) => wheel.id === part.wheelCatalogueId
          )?.category ?? "Rubber"}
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