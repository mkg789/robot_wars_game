import type {
  BatteryDefinition,
  FoundationConfig,
} from "../types/robot.types";
import {
  getFoundationTopSurfaceWorldY,
  resolveFoundationRideHeightM,
} from "./geometryAdapters";

export type BatteryMountTransform = {
  position: [number, number, number];
  relativePosition: [number, number, number];
};

export function getBatteryMountingTransform(
  battery: BatteryDefinition,
  foundation: FoundationConfig
): BatteryMountTransform {
  const foundationTop = getFoundationTopSurfaceWorldY(foundation);
  const centerY = foundationTop + battery.dimensions.height * 0.5;
  const chassisCenterY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;

  return {
    position: [0, centerY, 0],
    relativePosition: [0, centerY - chassisCenterY, 0],
  };
}
