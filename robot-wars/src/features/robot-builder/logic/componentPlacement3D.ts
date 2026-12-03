import { Euler, Plane, Quaternion, Ray, Vector3 } from "three";

import type {
  FoundationConfig,
  MoveAxisConstraint,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";
import { computeObbOverlapDepth3D } from "./assemblyValidation";
import { getPartBoxExtents } from "./geometryAdapters";
import {
  evaluateComponentAttachmentCompatibility,
  evaluateMotorMountCompatibility,
} from "./mechanicalCompatibility";
import {
  computeAttachedChildTransform,
  computeRelativeEulerRotation,
  resolvePartMountingInterfaces,
} from "./mountingInterfaces";
import { generateMotorMountZones } from "./mountingZones";
import { calculateGroundDatum } from "./robotStability";

export interface MountingSurfacePlane {
  readonly id: string;
  readonly interfaceId: string;
  readonly label: string;
  readonly center: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly tangentU: readonly [number, number, number];
  readonly tangentV: readonly [number, number, number];
  readonly halfSpanU: number;
  readonly halfSpanV: number;
}

export interface SnapPointTarget {
  readonly id: string;
  readonly label: string;
  readonly surfaceId: string;
  readonly position: readonly [number, number, number];
  readonly mountPointPosition: readonly [number, number, number];
  readonly kind?: "zone" | "interface" | "hole";
}

export interface ComponentDragSession {
  readonly partId: string;
  /** Backwards-compatible alias for motor-focused callers */
  readonly motorId: string;
  readonly moveAxis: MoveAxisConstraint;
  readonly baselinePosition: readonly [number, number, number];
  readonly baselineRotation: readonly [number, number, number];
  readonly planeNormal: readonly [number, number, number];
  readonly planeAnchor: readonly [number, number, number];
  readonly pointerOffset: readonly [number, number, number];
  readonly activeSurfaceId?: string;
}

export type MotorDragSession = ComponentDragSession;

export interface ComponentPlacementProfile {
  readonly isMovable: boolean;
  readonly roleLabel: string;
  readonly compatibleSurfaceIds: readonly string[];
  readonly restrictedSurfaceIds: readonly string[];
  readonly restrictionHint?: string;
}

export type LivePlacementStatus = "valid" | "warning" | "error";

export interface LivePlacementEvaluation {
  readonly status: LivePlacementStatus;
  readonly hardBlocked: boolean;
  readonly hardBlockReason?: string;
  readonly colorHex: string;
  readonly summary: string;
  readonly issues: readonly string[];
  readonly activeSurfaceId?: string;
  readonly collidingPartIds: readonly string[];
}

export const DEFAULT_SNAP_GRID_M = 0.05;
const INTERFACE_SNAP_THRESHOLD_M = 0.045;

const ALL_SURFACE_IDS = [
  "surface-top",
  "surface-bottom",
  "surface-left",
  "surface-right",
  "surface-front",
  "surface-rear",
] as const;

const ELECTRONICS_DECK_SURFACES = [
  "surface-top",
  "surface-bottom",
] as const;

const ELECTRONICS_RESTRICTED_SURFACES = [
  "surface-left",
  "surface-right",
  "surface-front",
  "surface-rear",
] as const;

const PERIMETER_SURFACE_IDS = [
  "surface-front",
  "surface-rear",
  "surface-left",
  "surface-right",
] as const;

const TOP_BOTTOM_SURFACES = [
  "surface-top",
  "surface-bottom",
] as const;

/**
 * Classifies movability and compatible chassis mounting surfaces for any catalogue
 * or structural component so all parts share one manipulation system.
 */
export function resolveComponentPlacementProfile(
  part: RobotPart,
  connections: readonly RobotConnection[] = []
): ComponentPlacementProfile {
  if (
    part.id === "foundation-chassis" ||
    part.id === "foundation-top-plate" ||
    part.id === "foundation-front-cover" ||
    Boolean(part.foundationMemberRole)
  ) {
    return {
      isMovable: false,
      roleLabel: "Fixed Structural Foundation",
      compatibleSurfaceIds: [],
      restrictedSurfaceIds: ALL_SURFACE_IDS,
      restrictionHint: "Primary foundation structure is fixed as the robot datum.",
    };
  }

  const attachedToMotorShaft =
    part.type === "Wheel" &&
    connections.some(
      (c) =>
        c.type === "Motor-Wheel" && (c.childId ?? c.targetId) === part.id
    );
  if (attachedToMotorShaft) {
    return {
      isMovable: false,
      roleLabel: "Motor-Driven Wheel Assembly",
      compatibleSurfaceIds: [],
      restrictedSurfaceIds: ALL_SURFACE_IDS,
      restrictionHint:
        "Shaft-mounted wheel follows its motor automatically. Detach first to move independently.",
    };
  }

  if (part.type === "Battery" || part.type === "Controller" || part.electricalCatalogueId) {
    return {
      isMovable: true,
      roleLabel:
        part.type === "Battery"
          ? "Battery Pack"
          : part.type === "Controller"
            ? "Controller / Compute"
            : "Electronics Module",
      compatibleSurfaceIds: ELECTRONICS_DECK_SURFACES,
      restrictedSurfaceIds: ELECTRONICS_RESTRICTED_SURFACES,
      restrictionHint:
        "Electronics and batteries should mount on the Yellow Top Mounting Plate or protected underside bay.",
    };
  }

  if (part.type === "Front Bumper") {
    return {
      isMovable: true,
      roleLabel: "Perimeter Bumper / Impact Shield",
      compatibleSurfaceIds: PERIMETER_SURFACE_IDS,
      restrictedSurfaceIds: TOP_BOTTOM_SURFACES,
      restrictionHint:
        "Impact bumpers belong on front, rear, or side perimeter rails.",
    };
  }

  if (part.type === "Motor") {
    return {
      isMovable: true,
      roleLabel: "Drive / Actuator Motor",
      compatibleSurfaceIds: ALL_SURFACE_IDS,
      restrictedSurfaceIds: [],
    };
  }

  return {
    isMovable: true,
    roleLabel: part.type,
    compatibleSurfaceIds: ALL_SURFACE_IDS,
    restrictedSurfaceIds: [],
  };
}

/**
 * Checks whether a live evaluation permits committing the current drop position.
 * Only genuine hard physical constraints (collisions or sub-floor intrusion) block commit.
 */
export function canCommitComponentPlacement(
  evaluation: LivePlacementEvaluation | null
): boolean {
  return !evaluation?.hardBlocked;
}

/**
 * Returns chassis face normal in world coordinates when transformed by chassis rotation.
 */
export function getWorldNormalForSurface(
  surface: Pick<MountingSurfacePlane, "normal">,
  chassisPart?: RobotPart
): [number, number, number] {
  const q = new Quaternion().setFromEuler(
    new Euler(...(chassisPart?.rotation ?? [0, 0, 0]), "XYZ")
  );
  const n = new Vector3(...surface.normal).applyQuaternion(q).normalize();
  return [n.x, n.y, n.z];
}

/**
 * Resolves interactive world-space mounting surfaces (top, bottom, left, right, front, rear)
 * around the foundation chassis so 3D cursor rays project onto compatible mounting planes.
 */
export function resolveChassisMountingSurfaces(
  foundation: FoundationConfig | null,
  chassisPart?: RobotPart
): readonly MountingSurfacePlane[] {
  if (!foundation) return [];

  const center = new Vector3(
    ...(chassisPart?.position ?? [0, foundation.height * 0.5, 0])
  );
  const rot = new Euler(...(chassisPart?.rotation ?? [0, 0, 0]), "XYZ");
  const qChassis = new Quaternion().setFromEuler(rot);

  const halfL = foundation.length * 0.5;
  const halfH = foundation.height * 0.5;
  const halfW = foundation.width * 0.5;
  const topY = foundation.includeTopPlate ? halfH + 0.15 : halfH;

  const localFaces: Array<{
    id: string;
    interfaceId: string;
    label: string;
    origin: [number, number, number];
    normal: [number, number, number];
    u: [number, number, number];
    v: [number, number, number];
    halfU: number;
    halfV: number;
  }> = [
    {
      id: "surface-top",
      interfaceId: "foundation-top-center",
      label: "Top Mounting Plate",
      origin: [0, topY, 0],
      normal: [0, 1, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      halfU: halfL,
      halfV: halfW,
    },
    {
      id: "surface-bottom",
      interfaceId: "foundation-bottom-center",
      label: "Underside Bay",
      origin: [0, -halfH, 0],
      normal: [0, -1, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      halfU: halfL,
      halfV: halfW,
    },
    {
      id: "surface-left",
      interfaceId: "foundation-left-rail",
      label: "Left Rail (+Z)",
      origin: [0, 0, halfW],
      normal: [0, 0, 1],
      u: [1, 0, 0],
      v: [0, 1, 0],
      halfU: halfL,
      halfV: halfH,
    },
    {
      id: "surface-right",
      interfaceId: "foundation-right-rail",
      label: "Right Rail (-Z)",
      origin: [0, 0, -halfW],
      normal: [0, 0, -1],
      u: [1, 0, 0],
      v: [0, 1, 0],
      halfU: halfL,
      halfV: halfH,
    },
    {
      id: "surface-front",
      interfaceId: "foundation-front-face",
      label: "Front Face (+X)",
      origin: [halfL, 0, 0],
      normal: [1, 0, 0],
      u: [0, 0, 1],
      v: [0, 1, 0],
      halfU: halfW,
      halfV: halfH,
    },
    {
      id: "surface-rear",
      interfaceId: "foundation-rear-face",
      label: "Rear Face (-X)",
      origin: [-halfL, 0, 0],
      normal: [-1, 0, 0],
      u: [0, 0, 1],
      v: [0, 1, 0],
      halfU: halfW,
      halfV: halfH,
    },
  ];

  return localFaces.map((face) => {
    const worldOrigin = new Vector3(...face.origin)
      .applyQuaternion(qChassis)
      .add(center);
    const worldNormal = new Vector3(...face.normal)
      .applyQuaternion(qChassis)
      .normalize();
    const worldU = new Vector3(...face.u).applyQuaternion(qChassis).normalize();
    const worldV = new Vector3(...face.v).applyQuaternion(qChassis).normalize();

    return {
      id: face.id,
      interfaceId: face.interfaceId,
      label: face.label,
      center: [worldOrigin.x, worldOrigin.y, worldOrigin.z],
      normal: [worldNormal.x, worldNormal.y, worldNormal.z],
      tangentU: [worldU.x, worldU.y, worldU.z],
      tangentV: [worldV.x, worldV.y, worldV.z],
      halfSpanU: face.halfU,
      halfSpanV: face.halfV,
    };
  });
}

function getPartSurfaceStandOff(
  part: RobotPart,
  surfaceNormal: readonly [number, number, number]
): number {
  const extents = getPartBoxExtents(part);
  const qRot = new Quaternion().setFromEuler(
    new Euler(...(part.rotation ?? [0, 0, 0]), "XYZ")
  );
  const localNormal = new Vector3(...surfaceNormal)
    .clone()
    .applyQuaternion(qRot.invert());
  return (
    Math.abs(localNormal.x) * (extents[0] * 0.5) +
    Math.abs(localNormal.y) * (extents[1] * 0.5) +
    Math.abs(localNormal.z) * (extents[2] * 0.5)
  );
}

/**
 * Resolves visible magnetic snap targets (mounting zones, compatible interfaces, and
 * top mounting plate holes) for any movable component.
 */
export function resolveComponentSnapTargets(
  part: RobotPart,
  foundation: FoundationConfig | null,
  chassisPart?: RobotPart
): readonly SnapPointTarget[] {
  if (!foundation) return [];

  const profile = resolveComponentPlacementProfile(part);
  if (!profile.isMovable) return [];

  const targets: SnapPointTarget[] = [];
  if (part.type === "Motor") {
    const zones = generateMotorMountZones(foundation);
    for (const zone of zones) {
      targets.push({
        id: `zone:${zone.id}`,
        label: zone.name,
        surfaceId: zone.position[2] >= 0 ? "surface-left" : "surface-right",
        position: [...zone.position],
        mountPointPosition: [...zone.position],
        kind: "zone",
      });
    }
  }

  const root = chassisPart ?? {
    id: "foundation-chassis",
    name: "Chassis",
    type: "Structural Block",
    position: [0, foundation.height * 0.5, 0],
    rotation: [0, 0, 0],
    size: [foundation.length, foundation.height, foundation.width],
    color: "#334155",
    mass: 1,
  };
  const qChassis = new Quaternion().setFromEuler(
    new Euler(...(root.rotation ?? [0, 0, 0]), "XYZ")
  );
  const allIfaces = resolvePartMountingInterfaces(root, foundation);
  const filteredIfaces =
    part.type === "Motor"
      ? allIfaces.filter((i) => i.compatibleWith.includes("motor-mount"))
      : allIfaces.filter((i) => {
          const mappedSurface = mapIfaceToSurfaceId(i.id);
          return profile.compatibleSurfaceIds.includes(mappedSurface);
        });

  for (const iface of filteredIfaces) {
    const worldMountPt = new Vector3(...iface.position)
      .applyQuaternion(qChassis)
      .add(new Vector3(...root.position));
    const localNormal = getLocalNormalForIface(iface.id);
    const worldNormal = localNormal.clone().applyQuaternion(qChassis).normalize();
    const standOff = getPartSurfaceStandOff(part, [
      worldNormal.x,
      worldNormal.y,
      worldNormal.z,
    ]);
    const seatedPos = worldMountPt.clone().addScaledVector(worldNormal, standOff);
    const surfaceId = mapIfaceToSurfaceId(iface.id);

    targets.push({
      id: `iface:${iface.id}`,
      label: iface.label,
      surfaceId,
      position: [seatedPos.x, seatedPos.y, seatedPos.z],
      mountPointPosition: [worldMountPt.x, worldMountPt.y, worldMountPt.z],
      kind: "interface",
    });
  }

  // Top plate mounting-hole pattern snap points for electronics / batteries / blocks
  const topSurface = resolveChassisMountingSurfaces(foundation, chassisPart).find(
    (s) => s.id === "surface-top"
  );
  if (
    topSurface &&
    profile.compatibleSurfaceIds.includes("surface-top") &&
    part.type !== "Motor"
  ) {
    const holeFractions = [
      [-0.29, -0.27],
      [-0.29, 0.27],
      [0.29, -0.27],
      [0.29, 0.27],
    ] as const;
    const standOff = getPartSurfaceStandOff(part, topSurface.normal);
    for (let idx = 0; idx < holeFractions.length; idx += 1) {
      const [fx, fz] = holeFractions[idx];
      const worldHole = new Vector3(...topSurface.center)
        .addScaledVector(new Vector3(...topSurface.tangentU), fx * foundation.length)
        .addScaledVector(new Vector3(...topSurface.tangentV), fz * foundation.width);
      const seated = worldHole
        .clone()
        .addScaledVector(new Vector3(...topSurface.normal), standOff);
      targets.push({
        id: `hole:top-${idx}`,
        label: `Deck Mount Hole ${idx + 1}`,
        surfaceId: "surface-top",
        position: [seated.x, seated.y, seated.z],
        mountPointPosition: [worldHole.x, worldHole.y, worldHole.z],
        kind: "hole",
      });
    }
  }

  return targets;
}

function getLocalNormalForIface(ifaceId: string): Vector3 {
  if (ifaceId === "foundation-bottom-center") return new Vector3(0, -1, 0);
  if (ifaceId === "foundation-front-face") return new Vector3(1, 0, 0);
  if (ifaceId === "foundation-rear-face") return new Vector3(-1, 0, 0);
  if (ifaceId === "foundation-left-rail") return new Vector3(0, 0, 1);
  if (ifaceId === "foundation-right-rail") return new Vector3(0, 0, -1);
  return new Vector3(0, 1, 0);
}

function mapIfaceToSurfaceId(ifaceId: string): string {
  if (ifaceId === "foundation-bottom-center") return "surface-bottom";
  if (ifaceId === "foundation-front-face") return "surface-front";
  if (ifaceId === "foundation-rear-face") return "surface-rear";
  if (ifaceId === "foundation-left-rail") return "surface-left";
  if (ifaceId === "foundation-right-rail") return "surface-right";
  return "surface-top";
}

function computeAxisConstraintPlaneNormal(
  axis: Exclude<MoveAxisConstraint, "free">,
  cameraDirection: readonly [number, number, number]
): Vector3 {
  const axisVec =
    axis === "x"
      ? new Vector3(1, 0, 0)
      : axis === "y"
        ? new Vector3(0, 1, 0)
        : new Vector3(0, 0, 1);
  const camVec = new Vector3(...cameraDirection).normalize();
  const binormal = new Vector3().crossVectors(axisVec, camVec);
  if (binormal.lengthSq() < 1e-6) {
    const fallback =
      Math.abs(axisVec.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    binormal.crossVectors(axisVec, fallback);
  }
  return new Vector3().crossVectors(binormal, axisVec).normalize();
}

function findBestCursorSurfaceHit(
  ray: Ray,
  surfaces: readonly MountingSurfacePlane[],
  edgePaddingM = 0.08
): { surface: MountingSurfacePlane; hitPoint: Vector3; distance: number } | null {
  let best: {
    surface: MountingSurfacePlane;
    hitPoint: Vector3;
    distance: number;
  } | null = null;

  for (const surface of surfaces) {
    const normal = new Vector3(...surface.normal);
    if (normal.dot(ray.direction) > -0.08) continue;

    const plane = new Plane().setFromNormalAndCoplanarPoint(
      normal,
      new Vector3(...surface.center)
    );
    const hit = new Vector3();
    if (!ray.intersectPlane(plane, hit)) continue;

    const distance = ray.origin.distanceTo(hit);
    const rel = hit.clone().sub(new Vector3(...surface.center));
    const uCoord = rel.dot(new Vector3(...surface.tangentU));
    const vCoord = rel.dot(new Vector3(...surface.tangentV));

    if (
      Math.abs(uCoord) <= surface.halfSpanU + edgePaddingM &&
      Math.abs(vCoord) <= surface.halfSpanV + edgePaddingM
    ) {
      if (!best || distance < best.distance) {
        best = { surface, hitPoint: hit, distance };
      }
    }
  }

  return best;
}

/**
 * Starts a cursor drag session for any movable component, locking in an initial fallback
 * drag plane perpendicular to the camera or constrained axis so fast drags stay smooth.
 */
export function beginComponentDragSession(params: {
  readonly part: RobotPart;
  readonly rayOrigin: readonly [number, number, number];
  readonly rayDirection: readonly [number, number, number];
  readonly cameraDirection: readonly [number, number, number];
  readonly moveAxis: MoveAxisConstraint;
  readonly foundation: FoundationConfig | null;
  readonly chassisPart?: RobotPart;
}): ComponentDragSession {
  const {
    part,
    rayOrigin,
    rayDirection,
    cameraDirection,
    moveAxis,
    foundation,
    chassisPart,
  } = params;

  const ray = new Ray(
    new Vector3(...rayOrigin),
    new Vector3(...rayDirection).normalize()
  );

  let planeNormalVec: Vector3;
  if (moveAxis === "free") {
    const surfaces = resolveChassisMountingSurfaces(foundation, chassisPart);
    const matching = findBestCursorSurfaceHit(ray, surfaces);
    if (matching) {
      planeNormalVec = new Vector3(...matching.surface.normal);
    } else {
      planeNormalVec = new Vector3(...cameraDirection).negate().normalize();
    }
  } else {
    planeNormalVec = computeAxisConstraintPlaneNormal(moveAxis, cameraDirection);
  }

  const planeAnchorVec = new Vector3(...part.position);
  const dragPlane = new Plane().setFromNormalAndCoplanarPoint(
    planeNormalVec,
    planeAnchorVec
  );
  const hit = new Vector3();
  const intersected = ray.intersectPlane(dragPlane, hit);
  const offset = intersected
    ? planeAnchorVec.clone().sub(hit)
    : new Vector3(0, 0, 0);

  return {
    partId: part.id,
    motorId: part.id,
    moveAxis,
    baselinePosition: [...part.position],
    baselineRotation: [...(part.rotation ?? [0, 0, 0])],
    planeNormal: [planeNormalVec.x, planeNormalVec.y, planeNormalVec.z],
    planeAnchor: [planeAnchorVec.x, planeAnchorVec.y, planeAnchorVec.z],
    pointerOffset: [offset.x, offset.y, offset.z],
  };
}

/**
 * Projects a 3D pointer ray into an exact world position for any dragged component,
 * supporting camera-aware chassis surface projection, X/Y/Z axis locking, and optional snapping.
 */
export function projectCursorToComponentPosition(params: {
  readonly session: ComponentDragSession;
  readonly part: RobotPart;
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
  const {
    session,
    part,
    rayOrigin,
    rayDirection,
    foundation,
    chassisPart,
    snapEnabled,
  } = params;

  const ray = new Ray(
    new Vector3(...rayOrigin),
    new Vector3(...rayDirection).normalize()
  );

  // 1. Axis-constrained movement (X / Y / Z)
  if (session.moveAxis !== "free") {
    const axisIndex =
      session.moveAxis === "x" ? 0 : session.moveAxis === "y" ? 1 : 2;
    const constraintPlane = new Plane().setFromNormalAndCoplanarPoint(
      new Vector3(...session.planeNormal),
      new Vector3(...session.planeAnchor)
    );
    const hit = new Vector3();
    if (!ray.intersectPlane(constraintPlane, hit)) {
      return {
        position: [...part.position],
        activeSurfaceId: session.activeSurfaceId,
      };
    }

    const rawCoord =
      hit.getComponent(axisIndex) + session.pointerOffset[axisIndex];
    const snappedCoord = snapEnabled
      ? Math.round(rawCoord / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M
      : rawCoord;

    const nextPos: [number, number, number] = [...session.baselinePosition];
    nextPos[axisIndex] = snappedCoord;
    return { position: nextPos };
  }

  // 2. Free Drag mode: project onto the visible chassis surface facing the camera
  const surfaces = resolveChassisMountingSurfaces(foundation, chassisPart);
  const surfaceHit = findBestCursorSurfaceHit(ray, surfaces);
  let targetPos: Vector3;
  let activeSurfaceId: string | undefined;

  if (surfaceHit) {
    activeSurfaceId = surfaceHit.surface.id;
    const standOff = getPartSurfaceStandOff(part, surfaceHit.surface.normal);
    const normalVec = new Vector3(...surfaceHit.surface.normal);
    if (snapEnabled) {
      const centerVec = new Vector3(...surfaceHit.surface.center);
      const uVec = new Vector3(...surfaceHit.surface.tangentU);
      const vVec = new Vector3(...surfaceHit.surface.tangentV);
      const rel = surfaceHit.hitPoint.clone().sub(centerVec);
      const snappedU =
        Math.round(rel.dot(uVec) / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M;
      const snappedV =
        Math.round(rel.dot(vVec) / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M;
      targetPos = centerVec
        .clone()
        .addScaledVector(uVec, snappedU)
        .addScaledVector(vVec, snappedV)
        .addScaledVector(normalVec, standOff);
    } else {
      targetPos = surfaceHit.hitPoint
        .clone()
        .addScaledVector(normalVec, standOff);
    }
  } else {
    const fallbackPlane = new Plane().setFromNormalAndCoplanarPoint(
      new Vector3(...session.planeNormal),
      new Vector3(...session.planeAnchor)
    );
    const hit = new Vector3();
    if (!ray.intersectPlane(fallbackPlane, hit)) {
      return {
        position: [...part.position],
        activeSurfaceId: session.activeSurfaceId,
      };
    }
    targetPos = hit.add(new Vector3(...session.pointerOffset));
    if (snapEnabled) {
      targetPos.set(
        Math.round(targetPos.x / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M,
        Math.round(targetPos.y / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M,
        Math.round(targetPos.z / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M
      );
    }
  }

  // 3. Optional magnetic snap to mounting holes, zones, or compatible interfaces
  if (snapEnabled) {
    const snapTargets = resolveComponentSnapTargets(part, foundation, chassisPart);
    let nearestTarget: { target: SnapPointTarget; dist: number } | null = null;
    for (const target of snapTargets) {
      const dist = targetPos.distanceTo(new Vector3(...target.position));
      if (
        dist <= INTERFACE_SNAP_THRESHOLD_M &&
        (!nearestTarget || dist < nearestTarget.dist)
      ) {
        nearestTarget = { target, dist };
      }
    }
    if (nearestTarget) {
      return {
        position: [...nearestTarget.target.position],
        activeSurfaceId: nearestTarget.target.surfaceId,
        snappedTargetId: nearestTarget.target.id,
      };
    }
  }

  return {
    position: [targetPos.x, targetPos.y, targetPos.z],
    activeSurfaceId,
  };
}

/**
 * Computes incremental angle around a local/world ring axis from a cursor ray intersection
 * with the axis ring plane.
 */
export function computeRingRotationAngleRad(params: {
  readonly center: readonly [number, number, number];
  readonly axis: "x" | "y" | "z";
  readonly rayOrigin: readonly [number, number, number];
  readonly rayDirection: readonly [number, number, number];
}): number | null {
  const { center, axis, rayOrigin, rayDirection } = params;
  const normal =
    axis === "x"
      ? new Vector3(1, 0, 0)
      : axis === "y"
        ? new Vector3(0, 1, 0)
        : new Vector3(0, 0, 1);
  const centerVec = new Vector3(...center);
  const ray = new Ray(
    new Vector3(...rayOrigin),
    new Vector3(...rayDirection).normalize()
  );

  if (Math.abs(normal.dot(ray.direction)) < 0.05) {
    return null;
  }

  const ringPlane = new Plane().setFromNormalAndCoplanarPoint(normal, centerVec);
  const hit = new Vector3();
  if (!ray.intersectPlane(ringPlane, hit)) {
    return null;
  }

  const rel = hit.sub(centerVec);
  if (rel.lengthSq() < 1e-8) return null;

  if (axis === "x") return Math.atan2(rel.z, rel.y);
  if (axis === "y") return Math.atan2(rel.x, rel.z);
  return Math.atan2(rel.y, rel.x);
}

/**
 * Computes the next Euler XYZ rotation when applying a delta angle around X, Y, or Z
 * with optional 15° snap.
 */
export function applyRingRotationDelta(params: {
  readonly baseRotation: readonly [number, number, number];
  readonly axis: "x" | "y" | "z";
  readonly deltaAngleRad: number;
  readonly snapEnabled: boolean;
  readonly snapStepRad?: number;
}): [number, number, number] {
  const {
    baseRotation,
    axis,
    deltaAngleRad,
    snapEnabled,
    snapStepRad = Math.PI / 12,
  } = params;
  const effectiveDelta = snapEnabled
    ? Math.round(deltaAngleRad / snapStepRad) * snapStepRad
    : deltaAngleRad;
  const idx = axis === "x" ? 0 : axis === "y" ? 1 : 2;
  const next: [number, number, number] = [...baseRotation];
  next[idx] = next[idx] + effectiveDelta;
  return next;
}

/**
 * Computes the baseline default transform for Reset Transform on an attached or catalogued part.
 */
export function resolveResetPartTransform(params: {
  readonly part: RobotPart;
  readonly connections: readonly RobotConnection[];
  readonly parts: readonly RobotPart[];
  readonly foundation: FoundationConfig | null;
}): {
  readonly position: [number, number, number];
  readonly rotation: [number, number, number];
  readonly relativePosition?: [number, number, number];
  readonly relativeRotation?: [number, number, number];
} {
  const { part, connections, parts, foundation } = params;

  if (part.type === "Motor" && part.mountingZoneId && foundation) {
    const zone = generateMotorMountZones(foundation).find(
      (z) => z.id === part.mountingZoneId
    );
    if (zone) {
      const chassis = parts.find((p) => p.id === "foundation-chassis");
      return {
        position: [...zone.position],
        rotation: [...zone.rotation],
        relativePosition: chassis
          ? [
              zone.position[0] - chassis.position[0],
              zone.position[1] - chassis.position[1],
              zone.position[2] - chassis.position[2],
            ]
          : [...zone.position],
        relativeRotation: chassis
          ? computeRelativeEulerRotation(
              chassis.rotation ?? [0, 0, 0],
              zone.rotation
            )
          : [...zone.rotation],
      };
    }
  }

  const incoming = connections.find(
    (c) => (c.childId ?? c.targetId) === part.id && c.type === "Mechanical"
  );
  if (incoming) {
    const parent = parts.find(
      (p) => p.id === (incoming.parentId ?? incoming.sourceId)
    );
    if (parent) {
      const pIfaces = resolvePartMountingInterfaces(parent, foundation);
      const cIfaces = resolvePartMountingInterfaces(part, foundation);
      const pIface = pIfaces.find((i) => i.id === incoming.parentMountPointId);
      const cIface = cIfaces.find((i) => i.id === incoming.childMountPointId);
      if (pIface && cIface) {
        const attached = computeAttachedChildTransform(
          parent,
          pIface,
          part,
          cIface
        );
        return {
          position: attached.worldPosition,
          rotation: attached.worldRotation,
          relativePosition: attached.relativePosition,
          relativeRotation: attached.relativeRotation,
        };
      }
    }
  }

  const topDeckY = foundation
    ? foundation.includeTopPlate
      ? foundation.height + 0.15
      : foundation.height
    : 0.25;
  const fallbackY = topDeckY + getPartBoxExtents(part)[1] * 0.5;
  const fallbackRot: [number, number, number] =
    part.type === "Motor" ? [0, -Math.PI / 2, 0] : [0, 0, 0];
  return {
    position: [part.position[0], fallbackY, part.position[2]],
    rotation: fallbackRot,
  };
}

/**
 * Evaluates real-time placement validity (green/yellow/red + hard-constraint blocking flag)
 * for any movable component at its current cursor transform using existing compatibility,
 * OBB collision, ground clearance, and component surface role checks.
 */
export function evaluateLiveComponentPlacement(params: {
  readonly part: RobotPart;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly foundation: FoundationConfig | null;
  readonly activeSurfaceId?: string;
}): LivePlacementEvaluation {
  const { part, parts, connections, foundation, activeSurfaceId } = params;
  const issues: string[] = [];
  const collidingPartIds: string[] = [];
  let hasError = false;
  let hasWarning = false;
  let hardBlocked = false;
  let hardBlockReason: string | undefined;

  const profile = resolveComponentPlacementProfile(part, connections);
  if (
    activeSurfaceId &&
    profile.restrictedSurfaceIds.includes(activeSurfaceId)
  ) {
    hasWarning = true;
    issues.push(
      profile.restrictionHint ??
        `${part.name} is placed on an unconventional mounting face.`
    );
  }

  const parentConn = connections.find(
    (c) => (c.childId ?? c.targetId) === part.id
  );
  const parentPart = parentConn
    ? parts.find((p) => p.id === (parentConn.parentId ?? parentConn.sourceId))
    : undefined;

  if (parentPart && parentConn) {
    const pIfaces = resolvePartMountingInterfaces(parentPart, foundation);
    const cIfaces = resolvePartMountingInterfaces(part, foundation);
    const pIface = pIfaces.find((i) => i.id === parentConn.parentMountPointId);
    const cIface = cIfaces.find((i) => i.id === parentConn.childMountPointId);
    const isZone =
      parentConn.parentMountPointId === "foundation-zone" ||
      parentConn.parentMountPointId === "foundation-chassis";
    if (!isZone && pIface && cIface) {
      const attachEval = evaluateComponentAttachmentCompatibility({
        childPart: part,
        parentPart,
        parentInterface: pIface,
        childInterface: cIface,
        foundation,
        existingConnections: connections,
      });
      for (const check of attachEval.checks) {
        if (
          check.aspect === "orientation-alignment" ||
          check.aspect === "surface-clearance"
        ) {
          continue;
        }
        if (check.status === "error") {
          hasError = true;
          issues.push(check.message);
        } else if (check.status === "warning") {
          hasWarning = true;
          issues.push(check.message);
        }
      }
    }
  }

  if (part.type === "Motor") {
    const mountEval = evaluateMotorMountCompatibility({
      motor: part,
      parentPart,
      foundation,
    });
    for (const check of mountEval.checks) {
      if (check.status === "error") {
        hasError = true;
        issues.push(check.message);
      } else if (check.status === "warning") {
        hasWarning = true;
        issues.push(check.message);
      }
    }
  }

  // Overhang envelope warning
  if (foundation) {
    if (
      Math.abs(part.position[0]) > foundation.length * 0.5 + 0.45 ||
      Math.abs(part.position[2]) > foundation.width * 0.5 + 0.85
    ) {
      hasWarning = true;
      issues.push(
        `${part.name} extends beyond recommended chassis mounting envelope.`
      );
    }
  }

  // Ground clearance hard physical check
  const groundDatum = calculateGroundDatum([...parts]);
  const floorY =
    groundDatum.validity === "valid"
      ? Math.min(0, groundDatum.groundDatumY)
      : 0;
  const partHalfH = getPartBoxExtents(part)[1] * 0.5;
  if (part.position[1] - partHalfH < floorY - 0.008) {
    const msg = `${part.name} extends below ground plane (Y = ${floorY.toFixed(2)} m). Raise Y or mount higher.`;
    hasError = true;
    hardBlocked = true;
    hardBlockReason ??= msg;
    issues.push(msg);
  }

  // Solid 3D OBB collision checks
  const attachedWheelIds = new Set(
    connections
      .filter(
        (c) =>
          c.type === "Motor-Wheel" &&
          (c.parentId ?? c.sourceId) === part.id
      )
      .map((c) => c.childId ?? c.targetId)
  );
  const matchingMountZone =
    part.type === "Motor" && foundation && part.mountingZoneId
      ? generateMotorMountZones(foundation).find(
          (z) => z.id === part.mountingZoneId
        )
      : undefined;
  const inZonePocket =
    matchingMountZone !== undefined &&
    Math.hypot(
      part.position[0] - matchingMountZone.position[0],
      part.position[1] - matchingMountZone.position[1],
      part.position[2] - matchingMountZone.position[2]
    ) <= 0.05;

  for (const other of parts) {
    if (other.id === part.id || attachedWheelIds.has(other.id)) continue;
    const isParent = other.id === parentPart?.id;
    if (isParent && other.id === "foundation-chassis" && inZonePocket) {
      continue;
    }
    const overlap = computeObbOverlapDepth3D(part, other);
    const penetrationLimit = isParent ? 0.032 : 0.018;
    if (overlap > penetrationLimit) {
      const msg = `${part.name} collides with ${other.name} (${(overlap * 100).toFixed(1)} cm overlap). Move outward.`;
      hasError = true;
      hardBlocked = true;
      hardBlockReason ??= msg;
      collidingPartIds.push(other.id);
      issues.push(msg);
    }
  }

  if (hasError) {
    return {
      status: "error",
      hardBlocked,
      hardBlockReason,
      colorHex: "#ef4444",
      summary: issues[0] ?? "Invalid component placement.",
      issues,
      activeSurfaceId,
      collidingPartIds,
    };
  }
  if (hasWarning) {
    return {
      status: "warning",
      hardBlocked: false,
      colorHex: "#f59e0b",
      summary: issues[0] ?? "Placement valid with engineering advisories.",
      issues,
      activeSurfaceId,
      collidingPartIds: [],
    };
  }
  return {
    status: "valid",
    hardBlocked: false,
    colorHex: "#22c55e",
    summary: activeSurfaceId
      ? `Valid placement on ${activeSurfaceId.replace("surface-", "")} mounting surface.`
      : "Valid component placement.",
    issues: [],
    activeSurfaceId,
    collidingPartIds: [],
  };
}
