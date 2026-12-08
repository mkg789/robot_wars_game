import { Euler, Vector3 } from "three";

import { getWheelCatalogue } from "../../../hardware";
import type {
  RobotConnection,
  RobotPart,
  WheelDefinition,
} from "../types/robot.types";
import { resolveWheelDimensions } from "./geometryAdapters";
import {
  getMotorShaftMountOffset,
  getMotorShaftMountPosition,
  type MountCandidate,
} from "./mounting";

export function isMotorWheelCatalogueCompatible(
  motor: Pick<RobotPart, "motorCatalogueId">,
  wheel: Pick<RobotPart, "wheelCatalogueId">
): boolean {
  if (!wheel.wheelCatalogueId || !motor.motorCatalogueId) {
    return true;
  }
  const wheelDef = getWheelCatalogue().find((item) => item.id === wheel.wheelCatalogueId);
  if (!wheelDef) {
    return true;
  }
  return wheelDef.compatibleMotorIds.includes(motor.motorCatalogueId);
}

export function getWheelRelativeMountPositionForWidth(
  motor: RobotPart,
  wheelWidthM: number
): [number, number, number] {
  const shaftOffset = getMotorShaftMountOffset(motor);
  return [
    shaftOffset[0] + Math.max(0, wheelWidthM) / 2,
    shaftOffset[1],
    shaftOffset[2],
  ];
}

export function getWheelRelativeMountPosition(
  motor: RobotPart,
  wheel: Pick<WheelDefinition, "width">
): [number, number, number] {
  return getWheelRelativeMountPositionForWidth(motor, wheel.width);
}

export function getWheelWorldMountTransform(
  motor: RobotPart,
  wheel: Pick<WheelDefinition, "width">
): {
  position: [number, number, number];
  rotation: [number, number, number];
  relativePosition: [number, number, number];
} {
  const relativePosition = getWheelRelativeMountPosition(motor, wheel);
  const worldOffset = new Vector3(...relativePosition).applyEuler(
    new Euler(...motor.rotation, "XYZ")
  );

  return {
    position: [
      motor.position[0] + worldOffset.x,
      motor.position[1] + worldOffset.y,
      motor.position[2] + worldOffset.z,
    ],
    rotation: [...motor.rotation],
    relativePosition,
  };
}

export function resolveWheelWidthForMount(wheel: RobotPart): number {
  const resolved = resolveWheelDimensions(wheel);
  if (resolved.isValid && resolved.widthM !== undefined && resolved.widthM > 0) {
    return resolved.widthM;
  }
  return wheel.wheelWidth ?? wheel.size[1] ?? 0;
}

export function resolveWheelMountCandidate(params: {
  readonly wheelId: string;
  readonly position: readonly [number, number, number];
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly maxDistanceM?: number;
}): MountCandidate | null {
  const { wheelId, position, parts, connections, maxDistanceM = 0.75 } = params;
  const wheel = parts.find((part) => part.id === wheelId && part.type === "Wheel");
  if (!wheel) return null;

  const existingConnection = connections.find(
    (connection) =>
      connection.type === "Motor-Wheel" &&
      (connection.childId ?? connection.targetId) === wheelId
  );

  const nearbyMotor = parts
    .filter(
      (part) =>
        part.type === "Motor" && isMotorWheelCatalogueCompatible(part, wheel)
    )
    .map((motor) => {
      const mountPosition = getMotorShaftMountPosition(motor);
      const distance = Math.sqrt(
        (position[0] - mountPosition[0]) ** 2 +
          (position[1] - mountPosition[1]) ** 2 +
          (position[2] - mountPosition[2]) ** 2
      );
      return { motor, distance };
    })
    .filter(({ distance }) => distance <= maxDistanceM)
    .sort((left, right) => left.distance - right.distance)[0];

  if (!nearbyMotor) return null;
  if (
    (existingConnection?.parentId ?? existingConnection?.sourceId) ===
    nearbyMotor.motor.id
  ) {
    return null;
  }

  return {
    motorId: nearbyMotor.motor.id,
    wheelId,
  };
}
