import type {
  ControllerDefinition,
  FoundationConfig,
} from "../types/robot.types";
import {
  getFoundationTopSurfaceWorldY,
  resolveFoundationRideHeightM,
} from "./geometryAdapters";

export type ControllerMountTransform = {
  position: [number, number, number];
  relativePosition: [number, number, number];
};

export function getControllerMountingTransform(
  controller: ControllerDefinition,
  foundation: FoundationConfig
): ControllerMountTransform {
  const foundationTop = getFoundationTopSurfaceWorldY(foundation);
  const centerY = foundationTop + controller.dimensions.height * 0.5;
  const chassisCenterY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  const controllerHalfW = controller.dimensions.width * 0.5;
  const boltRadius = Math.min(
    0.024,
    foundation.length * 0.84 * 0.012,
    foundation.width * 0.8 * 0.018
  );
  const maxSafeZ = foundation.includeTopPlate
    ? Math.max(
        0,
        foundation.width * 0.8 * 0.39 - boltRadius - controllerHalfW - 0.002
      )
    : Math.max(
        0,
        foundation.width * 0.5 -
          Math.min(0.055, foundation.width * 0.045) -
          controllerHalfW -
          0.002
      );
  const offsetZ = Math.min(0.25, foundation.width * 0.2, maxSafeZ);

  return {
    position: [0, centerY, offsetZ],
    relativePosition: [0, centerY - chassisCenterY, offsetZ],
  };
}
