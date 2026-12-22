import type {
  ControllerDefinition,
  FoundationConfig,
  RobotPart,
} from "../types/robot.types";
import {
  getFoundationGeometryDescriptor,
  resolveActiveDeckSurface,
  resolveFoundationRideHeightM,
} from "./geometryAdapters";

export type ControllerMountTransform = {
  position: [number, number, number];
  relativePosition: [number, number, number];
};

export function getControllerMountingTransform(
  controller: ControllerDefinition,
  foundation: FoundationConfig,
  structuralParts?: readonly RobotPart[]
): ControllerMountTransform {
  const activeDeck = resolveActiveDeckSurface(foundation, structuralParts);
  const descriptor = getFoundationGeometryDescriptor(foundation, structuralParts);
  const centerY = activeDeck.deckWorldY + controller.dimensions.height * 0.5;
  const chassisCenterY =
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  const controllerHalfW = controller.dimensions.width * 0.5;
  const maxSafeZ = foundation.includeTopPlate
    ? Math.max(
        0,
        descriptor.topPlateStandoffZ -
          descriptor.topPlateBoltRadius -
          controllerHalfW -
          0.002
      )
    : Math.max(
        0,
        activeDeck.halfSpanV -
          (descriptor.hasProceduralMembers
            ? 0
            : descriptor.baseDeckEdgeRail.width) -
          controllerHalfW -
          0.002
      );
  const offsetZ = Math.min(0.25, foundation.width * 0.2, maxSafeZ);

  return {
    position: [0, centerY, offsetZ],
    relativePosition: [0, centerY - chassisCenterY, offsetZ],
  };
}
