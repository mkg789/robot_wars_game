import type { RobotPart, TransformMode } from "../types/robot.types";
import { isScalableComponent } from "./componentPlacement3D";
import { getPartBoundingExtents } from "./geometryAdapters";

export function shouldAllowPartGizmo(params: {
  readonly partId: string;
  readonly partType: RobotPart["type"];
  readonly part?: RobotPart;
  readonly selected: boolean;
  readonly transformMode: TransformMode;
  readonly attached: boolean;
}): boolean {
  const { partId, partType, part, selected, transformMode, attached } = params;
  if (!selected || transformMode === "select") return false;
  if (
    partId === "foundation-chassis" ||
    partId === "foundation-top-plate" ||
    partId === "foundation-front-cover" ||
    Boolean(part?.foundationMemberRole)
  ) {
    return false;
  }
  if (attached && partType === "Wheel") return false;
  if (transformMode === "scale") {
    if (part) {
      return isScalableComponent(part);
    }
    return (
      partType !== "Battery" &&
      partType !== "Controller" &&
      partType !== "Motor" &&
      partType !== "Wheel"
    );
  }
  return true;
}

export type CameraViewPreset =
  | "iso"
  | "top"
  | "bottom"
  | "front"
  | "rear"
  | "side";

export type CameraFocusFrame = {
  target: [number, number, number];
  radius: number;
  direction?: [number, number, number];
};

export type CameraFocusRequest = CameraFocusFrame & {
  key: number;
};

export function getPresetCameraFocusFrame(
  parts: RobotPart[],
  preset: CameraViewPreset
): CameraFocusFrame | null {
  const base = getAssemblyFocusFrame(parts);
  if (!base) return null;

  const direction: [number, number, number] =
    preset === "top"
      ? [0, 1, 0.08]
      : preset === "bottom"
        ? [0, -1, 0.08]
        : preset === "front"
          ? [1, 0.22, 0]
          : preset === "rear"
            ? [-1, 0.22, 0]
            : preset === "side"
              ? [0, 0.22, 1]
              : [0.85, 0.72, 1];

  return {
    ...base,
    direction,
  };
}

function getPartRadius(part: RobotPart): number {
  const extents = getPartBoundingExtents(part);
  const [sizeX, sizeY, sizeZ] = extents.map((value) =>
    Number.isFinite(value) ? Math.abs(value) : 0
  );
  const radius = Math.hypot(sizeX * 0.5, sizeY * 0.5, sizeZ * 0.5);

  return Math.max(0.2, radius);
}

export function getComponentFocusFrame(part: RobotPart): CameraFocusFrame {
  return {
    target: part.position,
    radius: getPartRadius(part),
  };
}

export function getAssemblyFocusFrame(
  parts: RobotPart[]
): CameraFocusFrame | null {
  if (parts.length === 0) return null;

  const min: [number, number, number] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ];
  const max: [number, number, number] = [
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];

  for (const part of parts) {
    const radius = getPartRadius(part);
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], part.position[axis] - radius);
      max[axis] = Math.max(max[axis], part.position[axis] + radius);
    }
  }

  const halfExtents: [number, number, number] = [
    (max[0] - min[0]) * 0.5,
    (max[1] - min[1]) * 0.5,
    (max[2] - min[2]) * 0.5,
  ];

  return {
    target: [
      (max[0] + min[0]) * 0.5,
      (max[1] + min[1]) * 0.5,
      (max[2] + min[2]) * 0.5,
    ],
    radius: Math.max(0.3, Math.hypot(...halfExtents)),
  };
}

export function getVisibleSelectedPart(
  parts: RobotPart[],
  selectedId: string | null,
  hiddenPartIds: string[]
): RobotPart | null {
  if (!selectedId || hiddenPartIds.includes(selectedId)) return null;
  return parts.find((part) => part.id === selectedId) ?? null;
}

/**
 * Returns the mounted wheel ID that should be temporarily hidden while a compatible
 * wheel preview renders in its place. Keeps the mounted wheel visible when the previewed
 * wheel is incompatible or the parent motor is hidden.
 */
export function resolveHiddenMountedWheelId(params: {
  readonly stage: string;
  readonly hasPreviewWheel: boolean;
  readonly previewWheelIsCompatible: boolean;
  readonly previewMotorIsVisible: boolean;
  readonly assignedWheelId: string | null | undefined;
  readonly assignedWheelMatchesDraft: boolean;
}): string | null {
  if (
    params.stage === "wheels" &&
    params.hasPreviewWheel &&
    params.previewWheelIsCompatible &&
    params.previewMotorIsVisible &&
    params.assignedWheelId &&
    !params.assignedWheelMatchesDraft
  ) {
    return params.assignedWheelId;
  }
  return null;
}

export function getCameraFocusDistance(
  radius: number,
  fieldOfViewDegrees: number,
  aspectRatio: number
): number {
  const safeRadius = Number.isFinite(radius) ? Math.max(0.2, radius) : 0.2;
  const safeFieldOfView = Number.isFinite(fieldOfViewDegrees)
    ? Math.max(1, Math.min(120, fieldOfViewDegrees))
    : 44;
  const safeAspectRatio = Number.isFinite(aspectRatio)
    ? Math.max(0.1, aspectRatio)
    : 1;
  const verticalHalfAngle = (safeFieldOfView * Math.PI) / 360;
  const horizontalHalfAngle = Math.atan(
    Math.tan(verticalHalfAngle) * safeAspectRatio
  );
  const limitingHalfAngle = Math.min(
    verticalHalfAngle,
    horizontalHalfAngle
  );

  return Math.max(
    0.35,
    (safeRadius / Math.sin(limitingHalfAngle)) * 1.15
  );
}
