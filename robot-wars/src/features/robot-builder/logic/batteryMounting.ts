import type {
  BatteryDefinition,
  FoundationConfig,
  RobotPart,
} from "../types/robot.types";
import {
  resolveActiveDeckSurface,
  resolveFoundationRideHeightM,
} from "./geometryAdapters";

export type BatteryMountTransform = {
  position: [number, number, number];
  relativePosition: [number, number, number];
};

export function getBatteryMountingTransform(
  battery: BatteryDefinition,
  foundation: FoundationConfig,
  structuralParts?: readonly RobotPart[]
): BatteryMountTransform {
  const activeDeck = resolveActiveDeckSurface(foundation, structuralParts);
  const centerY = activeDeck.deckWorldY + battery.dimensions.height * 0.5;
  const chassisCenterY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;

  return {
    position: [0, centerY, 0],
    relativePosition: [0, centerY - chassisCenterY, 0],
  };
}
