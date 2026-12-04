import type {
  FoundationConfig,
  MoveAxisConstraint,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";
import {
  applyRingRotationDelta,
  beginComponentDragSession,
  canCommitComponentPlacement,
  computeRingRotationAngleRad,
  DEFAULT_SNAP_GRID_M,
  evaluateLiveComponentPlacement,
  getWorldNormalForSurface,
  isScalableComponent,
  projectCursorToComponentPosition,
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
  resolveParentInterfaceIdForSurface,
  resolveResetPartTransform,
  type ComponentDragSession,
  type ComponentPlacementProfile,
  type LivePlacementEvaluation,
  type LivePlacementStatus,
  type MotorDragSession,
  type MountingSurfacePlane,
  type SnapPointTarget,
} from "./componentPlacement3D";

export {
  applyRingRotationDelta,
  beginComponentDragSession,
  canCommitComponentPlacement,
  computeRingRotationAngleRad,
  DEFAULT_SNAP_GRID_M,
  evaluateLiveComponentPlacement,
  getWorldNormalForSurface,
  isScalableComponent,
  projectCursorToComponentPosition,
  resolveChassisMountingSurfaces,
  resolveComponentPlacementProfile,
  resolveComponentSnapTargets,
  resolveParentInterfaceIdForSurface,
  resolveResetPartTransform,
  type ComponentDragSession,
  type ComponentPlacementProfile,
  type LivePlacementEvaluation,
  type LivePlacementStatus,
  type MotorDragSession,
  type MountingSurfacePlane,
  type SnapPointTarget,
};

export function resolveMotorSnapTargets(
  motor: RobotPart,
  foundation: FoundationConfig | null,
  chassisPart?: RobotPart
): readonly SnapPointTarget[] {
  return resolveComponentSnapTargets(motor, foundation, chassisPart);
}

export function beginMotorDragSession(params: {
  readonly motor: RobotPart;
  readonly rayOrigin: readonly [number, number, number];
  readonly rayDirection: readonly [number, number, number];
  readonly cameraDirection: readonly [number, number, number];
  readonly moveAxis: MoveAxisConstraint;
  readonly foundation: FoundationConfig | null;
  readonly chassisPart?: RobotPart;
}): MotorDragSession {
  return beginComponentDragSession({
    part: params.motor,
    rayOrigin: params.rayOrigin,
    rayDirection: params.rayDirection,
    cameraDirection: params.cameraDirection,
    moveAxis: params.moveAxis,
    foundation: params.foundation,
    chassisPart: params.chassisPart,
  });
}

export function projectCursorToMotorPosition(params: {
  readonly session: MotorDragSession;
  readonly motor: RobotPart;
  readonly rayOrigin: readonly [number, number, number];
  readonly rayDirection: readonly [number, number, number];
  readonly cameraDirection: readonly [number, number, number];
  readonly foundation: FoundationConfig | null;
  readonly chassisPart?: RobotPart;
  readonly snapEnabled: boolean;
}): {
  readonly position: [number, number, number];
  readonly activeSurfaceId?: string;
  readonly snappedTargetId?: string;
} {
  return projectCursorToComponentPosition({
    session: params.session,
    part: params.motor,
    rayOrigin: params.rayOrigin,
    rayDirection: params.rayDirection,
    cameraDirection: params.cameraDirection,
    foundation: params.foundation,
    chassisPart: params.chassisPart,
    snapEnabled: params.snapEnabled,
  });
}

export function evaluateLiveMotorPlacement(params: {
  readonly motor: RobotPart;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly foundation: FoundationConfig | null;
  readonly activeSurfaceId?: string;
}): LivePlacementEvaluation {
  return evaluateLiveComponentPlacement({
    part: params.motor,
    parts: params.parts,
    connections: params.connections,
    foundation: params.foundation,
    activeSurfaceId: params.activeSurfaceId,
  });
}
