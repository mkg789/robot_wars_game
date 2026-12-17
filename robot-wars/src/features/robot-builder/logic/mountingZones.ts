import { resolveFoundationRideHeightM } from "./geometryAdapters";
import { getMotorCatalogue } from "../../../hardware";
import type {
  FoundationConfig,
  MotorMountZone,
} from "../types/robot.types";

export function generateMotorMountZones(
  foundation: FoundationConfig
): MotorMountZone[] {
  const halfLength = foundation.length / 2;
  const halfWidth = foundation.width / 2;
  const rideHeightM = resolveFoundationRideHeightM(foundation);
  // Mount motors along the lower side chassis rail so gearmotors sit flush
  // with positive wheel ground clearance across both small (cm) and large (m) frames.
  const y =
    rideHeightM +
    (foundation.height <= 0.12
      ? Math.max(0.008, foundation.height * 0.25)
      : Math.min(foundation.height * 0.56, Math.max(0.14, foundation.height * 0.54)));
  const xInset =
    halfLength >= 0.55
      ? Math.min(halfLength - 0.28, halfLength * 0.55)
      : Math.max(0.02, halfLength * 0.62);
  const zInset =
    halfWidth >= 0.25
      ? Math.max(0.18, halfWidth - 0.02)
      : halfWidth >= 0.06
        ? Math.max(0.025, halfWidth - 0.015)
        : Math.max(0.02, halfWidth * 0.75);

  const positions: Array<{
    id: string;
    name: string;
    position: [number, number, number];
    rotation: [number, number, number];
  }> = [
    {
      id: "front-left",
      name: "Front Left",
      position: [xInset, y, zInset],
      rotation: [0, -Math.PI / 2, 0],
    },
    {
      id: "front-right",
      name: "Front Right",
      position: [xInset, y, -zInset],
      rotation: [0, Math.PI / 2, 0],
    },
    {
      id: "rear-left",
      name: "Rear Left",
      position: [-xInset, y, zInset],
      rotation: [0, -Math.PI / 2, 0],
    },
    {
      id: "rear-right",
      name: "Rear Right",
      position: [-xInset, y, -zInset],
      rotation: [0, Math.PI / 2, 0],
    },
  ];

  const acceptedMotorIds = getMotorCatalogue().map((motor) => motor.id);

  return positions.map((zone) => ({
    ...zone,
    accepts: [...acceptedMotorIds],
  }));
}

export function isMountZoneInsideFoundation(
  zone: MotorMountZone,
  foundation: FoundationConfig
): boolean {
  const rideHeightM = resolveFoundationRideHeightM(foundation);
  return (
    Math.abs(zone.position[0]) <= foundation.length / 2 &&
    Math.abs(zone.position[2]) <= foundation.width / 2 &&
    zone.position[1] >= rideHeightM &&
    zone.position[1] <= rideHeightM + foundation.height + 1
  );
}
