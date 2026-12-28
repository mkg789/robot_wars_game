import { Euler, Plane, Quaternion, Ray, Vector3 } from "three";

import { hardwareRegistry } from "../../../hardware";
import type {
  FoundationConfig,
  MoveAxisConstraint,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";
import { computeObbOverlapDepth3D } from "./assemblyValidation";
import {
  evaluateDeckFootprintOverhang,
  getFoundationGeometryDescriptor,
  getFoundationTopSurfaceWorldY,
  getPartBoxExtents,
  getRawPartBoxExtents,
  resolveActiveDeckSurface,
  resolveFoundationRideHeightM,
  TOP_PLATE_STANDOFF_GAP_M,
} from "./geometryAdapters";
import {
  evaluateComponentAttachmentCompatibility,
  evaluateMotorMountCompatibility,
} from "./mechanicalCompatibility";
import {
  computeAttachedChildTransform,
  computeRelativeEulerRotation,
  isPropellerPart,
  resolvePartMountingInterfaces,
} from "./mountingInterfaces";
import { isMultirotorFoundation } from "./multirotorFrame";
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
  readonly rotation?: readonly [number, number, number];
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
  readonly initialSurfaceId?: string;
  readonly grabSurfaceTangentOffset: readonly [number, number, number];
  readonly grabPerpDelta: number;
  readonly lastFallbackNormal?: readonly [number, number, number];
  readonly lastFallbackHitPoint?: readonly [number, number, number];
  readonly lastFallbackOffset?: readonly [number, number, number];
}

export type MotorDragSession = ComponentDragSession;

export interface ComponentPlacementProfile {
  readonly isMovable: boolean;
  readonly isRotatable: boolean;
  readonly roleLabel: string;
  readonly compatibleSurfaceIds: readonly string[];
  readonly restrictedSurfaceIds: readonly string[];
  readonly restrictionHint?: string;
}

export type LivePlacementStatus = "valid" | "warning" | "error";
export type ComponentAttachmentState = "mounted" | "unattached" | "floating";

export interface LivePlacementEvaluation {
  readonly status: LivePlacementStatus;
  readonly attachmentState: ComponentAttachmentState;
  readonly statusLabel: string;
  readonly hardBlocked: boolean;
  readonly hardBlockReason?: string;
  readonly colorHex: string;
  readonly summary: string;
  readonly issues: readonly string[];
  readonly activeSurfaceId?: string;
  readonly nearestSurfaceId?: string;
  readonly surfaceGapM?: number;
  readonly mountPointWorld?: readonly [number, number, number];
  readonly nearestSupportPointWorld?: readonly [number, number, number];
  readonly parentMountLabel?: string;
  readonly collidingPartIds: readonly string[];
}

export const DEFAULT_SNAP_GRID_M = 0.05;
const INTERFACE_SNAP_THRESHOLD_M = 0.045;

const ALL_SURFACE_IDS = [
  "surface-top",
  "surface-deck",
  "surface-bottom",
  "surface-left",
  "surface-right",
  "surface-front",
  "surface-rear",
] as const;

const ELECTRONICS_DECK_SURFACES = [
  "surface-top",
  "surface-deck",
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
  "surface-deck",
  "surface-bottom",
] as const;

/**
 * Returns whether a component has editable free-form dimensions (`Scale` gizmo allowed).
 * Fixed-catalogue electronics, motors, wheels, and primary foundation plates remain locked.
 */
export function isScalableComponent(part: RobotPart | null | undefined): boolean {
  if (!part) return false;
  if (
    part.id.startsWith("foundation-") ||
    Boolean(part.foundationMemberRole) ||
    part.type === "Battery" ||
    part.type === "Controller" ||
    part.type === "Motor" ||
    part.type === "Wheel" ||
    Boolean(part.electricalCatalogueId)
  ) {
    return false;
  }
  return true;
}

/**
 * Maps an interactive chassis surface ID back to a parent mounting interface ID
 * when dragging a mechanically attached component across chassis faces.
 */
export function resolveParentInterfaceIdForSurface(params: {
  readonly parentPart: RobotPart;
  readonly activeSurfaceId?: string;
  readonly foundation: FoundationConfig | null;
}): string | undefined {
  const { parentPart, activeSurfaceId, foundation } = params;
  if (!activeSurfaceId) return undefined;
  const candidateId =
    activeSurfaceId === "surface-top" || activeSurfaceId === "surface-deck"
      ? "foundation-top-center"
      : activeSurfaceId === "surface-bottom"
        ? "foundation-bottom-center"
        : activeSurfaceId === "surface-left"
          ? "foundation-left-rail"
          : activeSurfaceId === "surface-right"
            ? "foundation-right-rail"
            : activeSurfaceId === "surface-front"
              ? "foundation-front-face"
              : activeSurfaceId === "surface-rear"
                ? "foundation-rear-face"
                : undefined;
  if (!candidateId) return undefined;
  const ifaces = resolvePartMountingInterfaces(parentPart, foundation);
  return ifaces.find((i) => i.id === candidateId)?.id;
}

function resolvePartMountCategory(part: RobotPart): string | undefined {
  const mod = hardwareRegistry.resolveForPart(part);
  return (
    mod?.specs.workshopProfile?.mountCategory ??
    mod?.specs.electricalCatalogueProfile?.mechanicalMountCategory
  );
}

function resolveBracketFaceWallRotation(
  surfaceNormal: readonly [number, number, number]
): [number, number, number] {
  const [nx, ny, nz] = surfaceNormal;
  if (Math.abs(nx) >= Math.abs(nz) && Math.abs(nx) >= Math.abs(ny)) {
    return nx >= 0 ? [0, 0, 0] : [0, Math.PI, 0];
  }
  if (Math.abs(nz) >= Math.abs(ny)) {
    return nz >= 0 ? [0, -Math.PI / 2, 0] : [0, Math.PI / 2, 0];
  }
  return [0, 0, 0];
}

function findNearestSurfaceIdForPosition(
  pos: readonly [number, number, number],
  surfaces: readonly MountingSurfacePlane[]
): string | undefined {
  let best: { id: string; dist: number } | null = null;
  const p = new Vector3(...pos);
  for (const s of surfaces) {
    const c = new Vector3(...s.center);
    const n = new Vector3(...s.normal).normalize();
    const u = new Vector3(...s.tangentU).normalize();
    const v = new Vector3(...s.tangentV).normalize();
    const rel = p.clone().sub(c);
    const uCoord = rel.dot(u);
    const vCoord = rel.dot(v);
    if (
      Math.abs(uCoord) <= s.halfSpanU + 0.06 &&
      Math.abs(vCoord) <= s.halfSpanV + 0.06
    ) {
      const dist = Math.abs(rel.dot(n));
      if (!best || dist < best.dist) {
        best = { id: s.id, dist };
      }
    }
  }
  return best?.id;
}

/**
 * Classifies movability and compatible chassis mounting surfaces for any catalogue
 * or structural component so all parts share one manipulation system.
 */
export function resolveComponentPlacementProfile(
  part: RobotPart,
  connections: readonly RobotConnection[] = []
): ComponentPlacementProfile {
  if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
    return {
      isMovable: false,
      isRotatable: true,
      roleLabel: "Imported STL Foundation",
      compatibleSurfaceIds: [],
      restrictedSurfaceIds: ALL_SURFACE_IDS,
      restrictionHint:
        "Primary foundation position is fixed as the robot datum; rotation is editable.",
    };
  }

  if (
    part.id === "foundation-chassis" ||
    part.id === "foundation-top-plate" ||
    part.id === "foundation-front-cover" ||
    Boolean(part.foundationMemberRole)
  ) {
    return {
      isMovable: false,
      isRotatable: false,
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
      isRotatable: false,
      roleLabel: "Motor-Driven Wheel Assembly",
      compatibleSurfaceIds: [],
      restrictedSurfaceIds: ALL_SURFACE_IDS,
      restrictionHint:
        "Shaft-mounted wheel follows its motor automatically. Detach first to move independently.",
    };
  }

  if (isPropellerPart(part)) {
    return {
      isMovable: true,
      isRotatable: true,
      roleLabel: "Multirotor Propeller",
      compatibleSurfaceIds: [],
      restrictedSurfaceIds: ALL_SURFACE_IDS,
      restrictionHint:
        "Propellers mount coaxially onto a brushless motor prop-shaft. Use Attach Parent in Part Inspector or snap near a motor.",
    };
  }

  const mountCategory = resolvePartMountCategory(part);
  if (mountCategory === "bracket-face") {
    return {
      isMovable: true,
      isRotatable: true,
      roleLabel:
        part.type === "Power Module"
          ? "Wall / Bracket Power Module"
          : "Bracket-Face Actuator",
      compatibleSurfaceIds: PERIMETER_SURFACE_IDS,
      restrictedSurfaceIds: TOP_BOTTOM_SURFACES,
      restrictionHint:
        `${part.name} is designed for outer perimeter walls (bracket-face mount). Top-deck placement is allowed with caution.`,
    };
  }

  if (mountCategory === "inline-harness") {
    return {
      isMovable: true,
      isRotatable: true,
      roleLabel: "Inline Harness Component",
      compatibleSurfaceIds: ALL_SURFACE_IDS,
      restrictedSurfaceIds: [],
    };
  }

  if (
    part.type === "Battery" ||
    part.type === "Controller" ||
    part.type === "Motor Driver" ||
    part.type === "Power Module" ||
    part.type === "Communication Module" ||
    part.electricalCatalogueId
  ) {
    return {
      isMovable: true,
      isRotatable: true,
      roleLabel:
        part.type === "Battery"
          ? "Battery Pack"
          : part.type === "Controller"
            ? "Controller / Compute"
            : part.type === "Motor Driver"
              ? "Motor Driver"
              : part.type === "Power Module"
                ? "Power Module"
                : part.type === "Communication Module"
                  ? "Communication Module"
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
      isRotatable: true,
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
      isRotatable: true,
      roleLabel: "Drive / Actuator Motor",
      compatibleSurfaceIds: ALL_SURFACE_IDS,
      restrictedSurfaceIds: [],
    };
  }

  return {
    isMovable: true,
    isRotatable: true,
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
  chassisPart?: RobotPart,
  structuralParts?: readonly RobotPart[]
): readonly MountingSurfacePlane[] {
  if (!foundation) return [];

  const center = new Vector3(
    ...(chassisPart?.position ?? [0, foundation.height * 0.5, 0])
  );
  const rot = new Euler(...(chassisPart?.rotation ?? [0, 0, 0]), "XYZ");
  const qChassis = new Quaternion().setFromEuler(rot);

  const [effL, effH, effW] =
    foundation.mode === "imported" && chassisPart
      ? getPartBoxExtents(chassisPart)
      : [foundation.length, foundation.height, foundation.width];
  const halfL = effL * 0.5;
  const halfH = effH * 0.5;
  const halfW = effW * 0.5;
  const activeDeck = resolveActiveDeckSurface(foundation, structuralParts);
  const topY = activeDeck.deckLocalY;
  const topHalfU = activeDeck.halfSpanU;
  const topHalfV = activeDeck.halfSpanV;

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
      label: foundation.includeTopPlate ? "Top Mounting Plate" : "Chassis Top Deck",
      origin: [0, topY, 0],
      normal: [0, 1, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      halfU: topHalfU,
      halfV: topHalfV,
    },
    ...(foundation.includeTopPlate
      ? [
          {
            id: "surface-deck",
            interfaceId: "foundation-top-center",
            label: "Lower Perimeter Deck",
            origin: [0, halfH, 0] as [number, number, number],
            normal: [0, 1, 0] as [number, number, number],
            u: [1, 0, 0] as [number, number, number],
            v: [0, 0, 1] as [number, number, number],
            halfU: halfL,
            halfV: halfW,
          },
        ]
      : []),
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

export function computeRotatedBoxHalfExtents(
  extents: readonly [number, number, number],
  rotation: readonly [number, number, number]
): [number, number, number] {
  const hx = extents[0] * 0.5;
  const hy = extents[1] * 0.5;
  const hz = extents[2] * 0.5;
  const [rx, ry, rz] = rotation;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  const ae = cx * cz;
  const af = cx * sz;
  const be = sx * cz;
  const bf = sx * sz;

  const r00 = cy * cz;
  const r01 = -cy * sz;
  const r02 = sy;
  const r10 = af + be * sy;
  const r11 = ae - bf * sy;
  const r12 = -sx * cy;
  const r20 = bf - ae * sy;
  const r21 = be + af * sy;
  const r22 = cx * cy;

  return [
    Math.abs(r00) * hx + Math.abs(r01) * hy + Math.abs(r02) * hz,
    Math.abs(r10) * hx + Math.abs(r11) * hy + Math.abs(r12) * hz,
    Math.abs(r20) * hx + Math.abs(r21) * hy + Math.abs(r22) * hz,
  ];
}

/**
 * Computes the ground-seated position for an imported STL foundation-chassis after rotation
 * so its rotated bounding box bottom rests cleanly on the floor (or configured ride height).
 */
export function resolveImportedFoundationSeatedPosition(
  part: RobotPart,
  rotation: readonly [number, number, number],
  foundation: FoundationConfig | null,
  basePosition: readonly [number, number, number] = part.position
): [number, number, number] {
  const extents = getRawPartBoxExtents(part);
  const [, rotatedHalfY] = computeRotatedBoxHalfExtents(extents, rotation);
  const rideHeightM = resolveFoundationRideHeightM(foundation);
  const offsetY = part.meshTransform?.positionOffset?.[1] ?? 0;
  const seatedY = Math.max(
    rotatedHalfY,
    rideHeightM + rotatedHalfY + offsetY
  );
  return [basePosition[0], seatedY, basePosition[2]];
}

/**
 * Resolves effective housing half-extents [hx, hy, hz] used for surface contact standoff
 * and surface-gap checks, matching the component's canonical OBB collision extents 1:1.
 */
export function getEffectiveContactHalfExtents(
  part: RobotPart
): [number, number, number] {
  const extents = getPartBoxExtents(part);
  return [extents[0] * 0.5, extents[1] * 0.5, extents[2] * 0.5];
}

function getPartSurfaceStandOff(
  part: RobotPart,
  surfaceNormal: readonly [number, number, number]
): number {
  const [hx, hy, hz] = getEffectiveContactHalfExtents(part);
  const qRot = new Quaternion().setFromEuler(
    new Euler(...(part.rotation ?? [0, 0, 0]), "XYZ")
  );
  const localNormal = new Vector3(...surfaceNormal)
    .clone()
    .applyQuaternion(qRot.invert());
  return (
    Math.abs(localNormal.x) * hx +
    Math.abs(localNormal.y) * hy +
    Math.abs(localNormal.z) * hz
  );
}

/**
 * Resolves visible magnetic snap targets (mounting zones, compatible interfaces, and
 * top mounting plate holes) for any movable component.
 */
export function resolveComponentSnapTargets(
  part: RobotPart,
  foundation: FoundationConfig | null,
  chassisPart?: RobotPart,
  structuralParts?: readonly RobotPart[]
): readonly SnapPointTarget[] {
  if (!foundation) return [];

  const profile = resolveComponentPlacementProfile(part);
  if (!profile.isMovable) return [];

  const targets: SnapPointTarget[] = [];
  if (isPropellerPart(part)) {
    const motors = (structuralParts ?? []).filter(
      (p) =>
        p.type === "Motor" &&
        resolvePartMountingInterfaces(p, foundation).some(
          (i) => i.id === "prop-shaft"
        )
    );
    const propIfaces = resolvePartMountingInterfaces(part, foundation);
    const propHubIface =
      propIfaces.find((i) => i.id === "prop-hub") ?? propIfaces[0];
    for (const motor of motors) {
      const mIfaces = resolvePartMountingInterfaces(motor, foundation);
      const shaftIface = mIfaces.find((i) => i.id === "prop-shaft");
      if (!shaftIface || !propHubIface) continue;
      const attached = computeAttachedChildTransform(
        motor,
        shaftIface,
        part,
        propHubIface
      );
      targets.push({
        id: `prop-shaft:${motor.id}`,
        label: `${motor.name} (prop-shaft)`,
        surfaceId: "surface-top",
        position: attached.worldPosition,
        rotation: attached.worldRotation,
        mountPointPosition: attached.worldPosition,
        kind: "interface",
      });
    }
    return targets;
  }

  if (part.type === "Motor" && !isMultirotorFoundation(foundation)) {
    const zones = generateMotorMountZones(foundation);
    for (const zone of zones) {
      const zoneNormal: [number, number, number] =
        zone.position[2] >= 0 ? [0, 0, 1] : [0, 0, -1];
      targets.push({
        id: `zone:${zone.id}`,
        label: zone.name,
        surfaceId: zone.position[2] >= 0 ? "surface-left" : "surface-right",
        position: [...zone.position],
        ...(isAxialFaceMountMotor(part)
          ? { rotation: resolveAxialMotorSurfaceRotation(zoneNormal) }
          : {}),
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
    const targetRotation = isAxialFaceMountMotor(part)
      ? resolveAxialMotorSurfaceRotation([
          worldNormal.x,
          worldNormal.y,
          worldNormal.z,
        ])
      : undefined;
    const effectivePartForStandOff = targetRotation
      ? { ...part, rotation: targetRotation }
      : part;
    const standOff = getPartSurfaceStandOff(effectivePartForStandOff, [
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
      ...(targetRotation ? { rotation: targetRotation } : {}),
      mountPointPosition: [worldMountPt.x, worldMountPt.y, worldMountPt.z],
      kind: "interface",
    });
  }

  // Top plate mounting-hole pattern snap points aligned to active top-plate hole matrix
  const topSurface = resolveChassisMountingSurfaces(
    foundation,
    chassisPart,
    structuralParts
  ).find((s) => s.id === "surface-top");
  if (
    topSurface &&
    profile.compatibleSurfaceIds.includes("surface-top") &&
    part.type !== "Motor"
  ) {
    const descriptor = getFoundationGeometryDescriptor(
      foundation,
      structuralParts
    );
    const [plateL, , plateW] = descriptor.topPlateSize;
    const cols = [-0.28, -0.14, 0, 0.14, 0.28] as const;
    const rows = [-0.12, 0, 0.12] as const;
    const standOff = getPartSurfaceStandOff(part, topSurface.normal);
    let idx = 0;
    for (const fx of cols) {
      for (const fz of rows) {
        const worldHole = new Vector3(...topSurface.center)
          .addScaledVector(new Vector3(...topSurface.tangentU), fx * plateL)
          .addScaledVector(new Vector3(...topSurface.tangentV), fz * plateW);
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
        idx += 1;
      }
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
  const hasLowerDeck = surfaces.some((s) => s.id === "surface-deck");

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
    const pad = surface.id === "surface-top" && hasLowerDeck ? 0.0 : edgePaddingM;

    if (
      Math.abs(uCoord) <= surface.halfSpanU + pad &&
      Math.abs(vCoord) <= surface.halfSpanV + pad
    ) {
      if (!best || distance < best.distance) {
        best = { surface, hitPoint: hit, distance };
      }
    }
  }

  return best;
}

/**
 * Starts a cursor drag session for any movable component, preserving cursor grab offset
 * on the component so large plates, bumpers, and recessed motors drag continuously without jumping.
 */
export function beginComponentDragSession(params: {
  readonly part: RobotPart;
  readonly rayOrigin: readonly [number, number, number];
  readonly rayDirection: readonly [number, number, number];
  readonly cameraDirection: readonly [number, number, number];
  readonly moveAxis: MoveAxisConstraint;
  readonly foundation: FoundationConfig | null;
  readonly chassisPart?: RobotPart;
  readonly structuralParts?: readonly RobotPart[];
}): ComponentDragSession {
  const {
    part,
    rayOrigin,
    rayDirection,
    cameraDirection,
    moveAxis,
    foundation,
    chassisPart,
    structuralParts,
  } = params;

  const ray = new Ray(
    new Vector3(...rayOrigin),
    new Vector3(...rayDirection).normalize()
  );
  const partPosVec = new Vector3(...part.position);
  const extents = getPartBoxExtents(part);
  const maxHalfRadius = Math.hypot(extents[0], extents[1], extents[2]) * 0.5;

  let planeNormalVec: Vector3;
  let initialSurfaceId: string | undefined;
  let grabSurfaceTangentOffset: [number, number, number] = [0, 0, 0];
  let grabPerpDelta = 0;

  if (moveAxis === "free") {
    const surfaces = resolveChassisMountingSurfaces(
      foundation,
      chassisPart,
      structuralParts
    );
    const matching = findBestCursorSurfaceHit(ray, surfaces);
    if (matching) {
      planeNormalVec = new Vector3(...matching.surface.normal);
      const isDirectPartGrab =
        ray.distanceToPoint(partPosVec) <= maxHalfRadius + 0.08;
      if (isDirectPartGrab) {
        initialSurfaceId = matching.surface.id;
        const rel = partPosVec.clone().sub(matching.hitPoint);
        const perp = rel.dot(planeNormalVec);
        const tangentDelta = rel.clone().addScaledVector(planeNormalVec, -perp);
        grabSurfaceTangentOffset = [
          tangentDelta.x,
          tangentDelta.y,
          tangentDelta.z,
        ];
        const standOff = getPartSurfaceStandOff(part, matching.surface.normal);
        if (
          part.type === "Motor" &&
          part.mountingZoneId &&
          Math.abs(perp - standOff) > 0.015
        ) {
          grabPerpDelta = perp - standOff;
        }
      }
    } else {
      planeNormalVec = new Vector3(...cameraDirection).negate().normalize();
    }
  } else {
    planeNormalVec = computeAxisConstraintPlaneNormal(moveAxis, cameraDirection);
  }

  const planeAnchorVec = partPosVec.clone();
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
    initialSurfaceId,
    grabSurfaceTangentOffset,
    grabPerpDelta,
    lastFallbackNormal: [planeNormalVec.x, planeNormalVec.y, planeNormalVec.z],
    lastFallbackHitPoint: intersected
      ? [hit.x, hit.y, hit.z]
      : [...part.position],
    lastFallbackOffset: [offset.x, offset.y, offset.z],
  };
}

function isUprightElectronicsComponent(part: RobotPart): boolean {
  if (
    part.type === "Battery" ||
    part.type === "Controller" ||
    part.type === "Sensor" ||
    part.type === "Motor Driver" ||
    part.type === "Power Module" ||
    part.type === "Communication Module"
  ) {
    return true;
  }
  if (part.type === "Motor" || part.type === "Wheel") {
    return false;
  }
  return Boolean(
    part.batteryCatalogueId ||
      part.controllerCatalogueId ||
      part.sensorCatalogueId ||
      part.motorDriverCatalogueId ||
      part.powerModuleCatalogueId ||
      part.communicationCatalogueId ||
      part.electricalCatalogueId ||
      part.electricalSpec
  );
}

function isAxialFaceMountMotor(part: RobotPart): boolean {
  if (part.type !== "Motor") return false;
  if (
    part.motorCatalogueId === "brushless-2212-outrunner" ||
    part.electricalCatalogueId === "elec-brushless-2212"
  ) {
    return true;
  }
  return (
    part.engineeringSpec?.category === "motor" &&
    Boolean(part.engineeringSpec.technology?.startsWith("brushless-dc")) &&
    part.engineeringSpec.mounting?.patternType === "face-mount"
  );
}

function resolveAxialMotorSurfaceRotation(
  surfaceNormal: readonly [number, number, number]
): [number, number, number] {
  const [nx, ny, nz] = surfaceNormal;
  if (ny > 0.9) return [0, 0, Math.PI / 2];
  if (ny < -0.9) return [0, 0, -Math.PI / 2];
  if (nz > 0.9) return [0, -Math.PI / 2, 0];
  if (nz < -0.9) return [0, Math.PI / 2, 0];
  if (nx > 0.9) return [0, 0, 0];
  if (nx < -0.9) return [0, Math.PI, 0];
  const q = new Quaternion().setFromUnitVectors(
    new Vector3(1, 0, 0),
    new Vector3(nx, ny, nz).normalize()
  );
  const euler = new Euler().setFromQuaternion(q, "XYZ");
  return [euler.x, euler.y, euler.z];
}

/**
 * Projects a 3D pointer ray into an exact world position for any dragged component,
 * keeping upright orientation for electronics on horizontal surfaces,
 * preserving grab offsets and maintaining C0 continuity across surface <-> free-space boundaries.
 */
export function projectCursorToComponentPosition(params: {
  readonly session: ComponentDragSession;
  readonly part: RobotPart;
  readonly rayOrigin: readonly [number, number, number];
  readonly rayDirection: readonly [number, number, number];
  readonly cameraDirection: readonly [number, number, number];
  readonly foundation: FoundationConfig | null;
  readonly chassisPart?: RobotPart;
  readonly parts?: readonly RobotPart[];
  readonly snapEnabled: boolean;
}): {
  readonly position: [number, number, number];
  readonly rotation?: [number, number, number];
  readonly activeSurfaceId?: string;
  readonly snappedTargetId?: string;
  readonly nextSession: ComponentDragSession;
} {
  const {
    session,
    part,
    rayOrigin,
    rayDirection,
    foundation,
    chassisPart,
    parts,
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
        nextSession: session,
      };
    }

    const rawCoord =
      hit.getComponent(axisIndex) + session.pointerOffset[axisIndex];
    const snappedCoord = snapEnabled
      ? Math.round(rawCoord / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M
      : rawCoord;

    const nextPos: [number, number, number] = [...session.baselinePosition];
    nextPos[axisIndex] = snappedCoord;
    const axisSurfaces = resolveChassisMountingSurfaces(
      foundation,
      chassisPart,
      parts
    );
    const axisActiveSurfaceId = findNearestSurfaceIdForPosition(
      nextPos,
      axisSurfaces
    );
    return {
      position: nextPos,
      activeSurfaceId: axisActiveSurfaceId,
      nextSession: {
        ...session,
        activeSurfaceId: axisActiveSurfaceId,
      },
    };
  }

  // 2. Free Drag mode: project onto the visible chassis surface facing the camera
  const surfaces = resolveChassisMountingSurfaces(foundation, chassisPart, parts);
  const surfaceHit = findBestCursorSurfaceHit(ray, surfaces);
  let targetPos: Vector3;
  let nextRotation: [number, number, number] | undefined;
  let activeSurfaceId: string | undefined;
  let nextFallbackNormal = session.lastFallbackNormal ?? session.planeNormal;
  let nextFallbackHitPoint = session.lastFallbackHitPoint ?? session.planeAnchor;
  let nextFallbackOffset = session.lastFallbackOffset ?? session.pointerOffset;

  if (surfaceHit) {
    activeSurfaceId = surfaceHit.surface.id;
    const isHorizontalTopSurface = surfaceHit.surface.normal[1] > 0.9;
    const isPerimeterWall =
      Math.abs(surfaceHit.surface.normal[1]) < 0.2 &&
      (Math.abs(surfaceHit.surface.normal[0]) > 0.8 ||
        Math.abs(surfaceHit.surface.normal[2]) > 0.8);
    const mountCategory = resolvePartMountCategory(part);
    const effectivePartForStandOff = isAxialFaceMountMotor(part)
      ? (() => {
          nextRotation = resolveAxialMotorSurfaceRotation(
            surfaceHit.surface.normal
          );
          return { ...part, rotation: nextRotation };
        })()
      : mountCategory === "bracket-face" && isPerimeterWall
        ? (() => {
            nextRotation = resolveBracketFaceWallRotation(
              surfaceHit.surface.normal
            );
            return { ...part, rotation: nextRotation };
          })()
        : isHorizontalTopSurface && isUprightElectronicsComponent(part)
          ? (() => {
              nextRotation = [0, session.baselineRotation[1], 0];
              return { ...part, rotation: nextRotation };
            })()
          : part;
    const isInitialSurface = surfaceHit.surface.id === session.initialSurfaceId;
    const standOff = getPartSurfaceStandOff(
      effectivePartForStandOff,
      surfaceHit.surface.normal
    );
    const effectiveStandOff = isInitialSurface
      ? standOff + session.grabPerpDelta
      : standOff;
    const normalVec = new Vector3(...surfaceHit.surface.normal);
    const tangentOffsetVec = isInitialSurface
      ? new Vector3(...session.grabSurfaceTangentOffset)
      : new Vector3(0, 0, 0);
    const rawPoint = surfaceHit.hitPoint.clone().add(tangentOffsetVec);

    if (snapEnabled) {
      const centerVec = new Vector3(...surfaceHit.surface.center);
      const uVec = new Vector3(...surfaceHit.surface.tangentU);
      const vVec = new Vector3(...surfaceHit.surface.tangentV);
      const rel = rawPoint.clone().sub(centerVec);
      const snappedU =
        Math.round(rel.dot(uVec) / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M;
      const snappedV =
        Math.round(rel.dot(vVec) / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M;
      targetPos = centerVec
        .clone()
        .addScaledVector(uVec, snappedU)
        .addScaledVector(vVec, snappedV)
        .addScaledVector(normalVec, effectiveStandOff);
    } else {
      targetPos = rawPoint.addScaledVector(normalVec, effectiveStandOff);
    }

    // Update fallback anchor right at the surface boundary for seamless off-chassis exit
    nextFallbackNormal = surfaceHit.surface.normal;
    nextFallbackHitPoint = [
      surfaceHit.hitPoint.x,
      surfaceHit.hitPoint.y,
      surfaceHit.hitPoint.z,
    ];
    nextFallbackOffset = [
      targetPos.x - surfaceHit.hitPoint.x,
      targetPos.y - surfaceHit.hitPoint.y,
      targetPos.z - surfaceHit.hitPoint.z,
    ];
  } else {
    const fallbackPlane = new Plane().setFromNormalAndCoplanarPoint(
      new Vector3(...nextFallbackNormal),
      new Vector3(...nextFallbackHitPoint)
    );
    const hit = new Vector3();
    if (!ray.intersectPlane(fallbackPlane, hit)) {
      return {
        position: [...part.position],
        activeSurfaceId: session.activeSurfaceId,
        nextSession: session,
      };
    }
    targetPos = hit.add(new Vector3(...nextFallbackOffset));
    if (snapEnabled) {
      targetPos.set(
        Math.round(targetPos.x / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M,
        Math.round(targetPos.y / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M,
        Math.round(targetPos.z / DEFAULT_SNAP_GRID_M) * DEFAULT_SNAP_GRID_M
      );
    }
  }

  const nextSession: ComponentDragSession = {
    ...session,
    activeSurfaceId,
    lastFallbackNormal: nextFallbackNormal,
    lastFallbackHitPoint: nextFallbackHitPoint,
    lastFallbackOffset: nextFallbackOffset,
  };

  // 3. Optional magnetic snap to mounting holes, zones, or compatible interfaces
  if (snapEnabled) {
    const snapTargets = resolveComponentSnapTargets(
      part,
      foundation,
      chassisPart,
      parts
    );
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
      const snappedRotation = nearestTarget.target.rotation ?? nextRotation;
      return {
        position: [...nearestTarget.target.position],
        ...(snappedRotation ? { rotation: [...snappedRotation] } : {}),
        activeSurfaceId: nearestTarget.target.surfaceId,
        snappedTargetId: nearestTarget.target.id,
        nextSession: {
          ...nextSession,
          activeSurfaceId: nearestTarget.target.surfaceId,
        },
      };
    }
  }

  return {
    position: [targetPos.x, targetPos.y, targetPos.z],
    ...(nextRotation ? { rotation: nextRotation } : {}),
    activeSurfaceId,
    nextSession,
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
  readonly ringOrientation?: readonly [number, number, number];
}): number | null {
  const { center, axis, rayOrigin, rayDirection, ringOrientation } = params;
  const qRing = ringOrientation
    ? new Quaternion().setFromEuler(
        new Euler(ringOrientation[0], ringOrientation[1], ringOrientation[2], "XYZ")
      )
    : null;
  const localNormal =
    axis === "x"
      ? new Vector3(1, 0, 0)
      : axis === "y"
        ? new Vector3(0, 1, 0)
        : new Vector3(0, 0, 1);
  const localRefU =
    axis === "x"
      ? new Vector3(0, 1, 0)
      : axis === "y"
        ? new Vector3(0, 0, 1)
        : new Vector3(1, 0, 0);
  const localRefV =
    axis === "x"
      ? new Vector3(0, 0, 1)
      : axis === "y"
        ? new Vector3(1, 0, 0)
        : new Vector3(0, 1, 0);

  const normal = qRing ? localNormal.applyQuaternion(qRing).normalize() : localNormal;
  const refU = qRing ? localRefU.applyQuaternion(qRing).normalize() : localRefU;
  const refV = qRing ? localRefV.applyQuaternion(qRing).normalize() : localRefV;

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

  return Math.atan2(rel.dot(refV), rel.dot(refU));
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
  readonly intrinsic?: boolean;
}): [number, number, number] {
  const {
    baseRotation,
    axis,
    deltaAngleRad,
    snapEnabled,
    snapStepRad = Math.PI / 12,
    intrinsic = false,
  } = params;
  const effectiveDelta = snapEnabled
    ? Math.round(deltaAngleRad / snapStepRad) * snapStepRad
    : deltaAngleRad;
  const axisVec =
    axis === "x"
      ? new Vector3(1, 0, 0)
      : axis === "y"
        ? new Vector3(0, 1, 0)
        : new Vector3(0, 0, 1);
  const qBase = new Quaternion().setFromEuler(
    new Euler(baseRotation[0], baseRotation[1], baseRotation[2], "XYZ")
  );
  const qDelta = new Quaternion().setFromAxisAngle(axisVec, effectiveDelta);
  const qNext = intrinsic ? qBase.multiply(qDelta) : qDelta.multiply(qBase);
  const nextEuler = new Euler().setFromQuaternion(qNext, "XYZ");
  return [nextEuler.x, nextEuler.y, nextEuler.z];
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

  if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
    const resetRotation: [number, number, number] = [0, 0, 0];
    const basePos: [number, number, number] = [
      part.meshTransform?.positionOffset?.[0] ?? 0,
      part.position[1],
      part.meshTransform?.positionOffset?.[2] ?? 0,
    ];
    return {
      position: resolveImportedFoundationSeatedPosition(
        part,
        resetRotation,
        foundation,
        basePos
      ),
      rotation: resetRotation,
    };
  }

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
    ? getFoundationTopSurfaceWorldY(foundation)
    : 0.25;
  const axialMotorFallback = isAxialFaceMountMotor(part);
  const fallbackY =
    topDeckY +
    getPartBoxExtents(part)[axialMotorFallback ? 0 : 1] * 0.5;
  const fallbackRot: [number, number, number] = axialMotorFallback
    ? [0, 0, Math.PI / 2]
    : part.type === "Motor"
      ? [0, -Math.PI / 2, 0]
      : [0, 0, 0];
  return {
    position: [part.position[0], fallbackY, part.position[2]],
    rotation: fallbackRot,
  };
}

function evaluateSideRailMotorPocket(params: {
  readonly part: RobotPart;
  readonly parentPart: RobotPart | undefined;
  readonly parentConn: RobotConnection | undefined;
  readonly foundation: FoundationConfig | null;
  readonly chassisPart: RobotPart | undefined;
  readonly activeSurfaceId?: string;
}): boolean {
  const {
    part,
    parentPart,
    parentConn,
    foundation,
    chassisPart,
    activeSurfaceId,
  } = params;
  if (
    part.type !== "Motor" ||
    !foundation ||
    parentPart?.id !== "foundation-chassis" ||
    !parentConn
  ) {
    return false;
  }

  const mountPointId = parentConn.parentMountPointId;
  const isSideMountRole =
    mountPointId === "foundation-zone" ||
    mountPointId === "foundation-left-rail" ||
    mountPointId === "foundation-right-rail" ||
    activeSurfaceId === "surface-left" ||
    activeSurfaceId === "surface-right" ||
    Boolean(part.mountingZoneId);
  if (!isSideMountRole) return false;

  const qChassis = new Quaternion().setFromEuler(
    new Euler(...(chassisPart?.rotation ?? [0, 0, 0]), "XYZ")
  );
  const chassisCenter = new Vector3(
    ...(chassisPart?.position ?? [0, foundation.height * 0.5, 0])
  );
  const localPos = new Vector3(...part.position)
    .sub(chassisCenter)
    .applyQuaternion(qChassis.clone().invert());

  // Output shaft (+X local) must face laterally outward away from chassis centerline
  const shaftWorld = new Vector3(1, 0, 0).applyEuler(
    new Euler(...(part.rotation ?? [0, 0, 0]), "XYZ")
  );
  const shaftInChassis = shaftWorld.applyQuaternion(qChassis.clone().invert());
  if (Math.abs(shaftInChassis.z) < 0.7 || localPos.z * shaftInChassis.z <= 0.01) {
    return false;
  }

  const halfL = foundation.length * 0.5;
  const halfW = foundation.width * 0.5;
  const halfH = foundation.height * 0.5;
  const [hx, hy] = getEffectiveContactHalfExtents(part);

  // Must stay strictly in outer side-rail mounting bay (never pushed into core electronics interior)
  const minPocketZ =
    halfW >= 0.18
      ? Math.max(0.16, halfW - 0.18)
      : Math.max(0.03, halfW * 0.55);
  const maxPocketZ = halfW + hx + 0.04;
  const withinRailZ =
    Math.abs(localPos.z) >= minPocketZ && Math.abs(localPos.z) <= maxPocketZ;
  const withinRailX = Math.abs(localPos.x) <= halfL + 0.05;
  const withinRailY =
    localPos.y + hy >= -halfH - 0.01 && localPos.y - hy <= halfH + 0.06;

  return withinRailZ && withinRailX && withinRailY;
}

function measureSupportingSurfaceGap(params: {
  readonly part: RobotPart;
  readonly parts: readonly RobotPart[];
  readonly foundation: FoundationConfig | null;
  readonly chassisPart: RobotPart | undefined;
  readonly parentPart: RobotPart | undefined;
  readonly parentConn: RobotConnection | undefined;
}): {
  readonly gapM: number | null;
  readonly nearestSurface?: MountingSurfacePlane;
  readonly supportPointWorld?: readonly [number, number, number];
} {
  const { part, parts, foundation, chassisPart, parentPart } = params;
  const surfaces = resolveChassisMountingSurfaces(foundation, chassisPart, parts);
  const partExtents = getEffectiveContactHalfExtents(part);
  const maxHalfRadius = Math.max(partExtents[0], partExtents[1], partExtents[2]);

  let best: {
    gapM: number;
    surface?: MountingSurfacePlane;
    supportPointWorld: [number, number, number];
  } | null = null;

  const partPos = new Vector3(...part.position);
  for (const surface of surfaces) {
    const center = new Vector3(...surface.center);
    const normal = new Vector3(...surface.normal).normalize();
    const uVec = new Vector3(...surface.tangentU).normalize();
    const vVec = new Vector3(...surface.tangentV).normalize();
    const rel = partPos.clone().sub(center);
    const uCoord = rel.dot(uVec);
    const vCoord = rel.dot(vVec);
    // Component footprint must overlap or abut the chassis surface face
    if (
      Math.abs(uCoord) > surface.halfSpanU + maxHalfRadius + 0.04 ||
      Math.abs(vCoord) > surface.halfSpanV + maxHalfRadius + 0.04
    ) {
      continue;
    }

    const signedNormalDist = rel.dot(normal);
    if (signedNormalDist < -maxHalfRadius) continue;

    const standOff = getPartSurfaceStandOff(part, surface.normal);
    const gap = Math.max(0, signedNormalDist - standOff);
    const clampedU = Math.max(-surface.halfSpanU, Math.min(surface.halfSpanU, uCoord));
    const clampedV = Math.max(-surface.halfSpanV, Math.min(surface.halfSpanV, vCoord));
    const projPoint = center
      .clone()
      .addScaledVector(uVec, clampedU)
      .addScaledVector(vVec, clampedV);

    if (!best || gap < best.gapM) {
      best = {
        gapM: gap,
        surface,
        supportPointWorld: [projPoint.x, projPoint.y, projPoint.z],
      };
    }
  }

  // Also check gap against a non-chassis parent component (e.g. bracket / structural beam)
  if (parentPart && parentPart.id !== "foundation-chassis") {
    const pExt = getPartBoxExtents(parentPart);
    const cExt = getEffectiveContactHalfExtents(part);
    const dx = Math.max(0, Math.abs(part.position[0] - parentPart.position[0]) - (pExt[0] * 0.5 + cExt[0]));
    const dy = Math.max(0, Math.abs(part.position[1] - parentPart.position[1]) - (pExt[1] * 0.5 + cExt[1]));
    const dz = Math.max(0, Math.abs(part.position[2] - parentPart.position[2]) - (pExt[2] * 0.5 + cExt[2]));
    const parentGap = Math.hypot(dx, dy, dz);
    if (!best || parentGap < best.gapM) {
      best = {
        gapM: parentGap,
        supportPointWorld: [...parentPart.position],
      };
    }
  }

  if (!best) {
    return { gapM: null };
  }
  return {
    gapM: best.gapM,
    nearestSurface: best.surface,
    supportPointWorld: best.supportPointWorld,
  };
}

/**
 * Evaluates real-time placement validity (green/yellow/red + hard-constraint blocking flag)
 * for any movable component, separating collision/ground safety from mechanical attachment
 * and surface-contact checks.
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

  const chassisPart = parts.find((p) => p.id === "foundation-chassis");
  const profile = resolveComponentPlacementProfile(part, connections);

  // Ground clearance hard physical check (accounting for rotated extents)
  const groundDatum = calculateGroundDatum([...parts]);
  const floorY =
    groundDatum.validity === "valid"
      ? Math.min(0, groundDatum.groundDatumY)
      : 0;
  const [, rotatedHalfH] = computeRotatedBoxHalfExtents(
    getPartBoxExtents(part),
    part.rotation ?? [0, 0, 0]
  );

  if (part.id === "foundation-chassis" && Boolean(part.meshAssetId)) {
    if (part.position[1] - rotatedHalfH < floorY - 0.008) {
      const msg = `${part.name} extends below ground plane (Y = ${floorY.toFixed(2)} m). Raise Y or adjust orientation.`;
      return {
        status: "error",
        attachmentState: "mounted",
        statusLabel: "INVALID",
        hardBlocked: true,
        hardBlockReason: msg,
        colorHex: "#ef4444",
        summary: msg,
        issues: [msg],
        collidingPartIds: [],
      };
    }
    return {
      status: "valid",
      attachmentState: "mounted",
      statusLabel: "VALID",
      hardBlocked: false,
      colorHex: "#22c55e",
      summary: "Foundation orientation valid.",
      issues: [],
      collidingPartIds: [],
    };
  }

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

  const inSideRailPocket = evaluateSideRailMotorPocket({
    part,
    parentPart,
    parentConn,
    foundation,
    chassisPart,
    activeSurfaceId,
  });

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
      if (check.id === "motor-unmounted") continue;
      if (check.status === "error") {
        hasError = true;
        issues.push(check.message);
      } else if (check.status === "warning") {
        hasWarning = true;
        issues.push(check.message);
      }
    }
  }

  // Proportional active-deck overhang check (exempts motors, wheels, bumpers, wall/inline parts)
  if (foundation && foundation.mode !== "imported" && !part.foundationMemberRole) {
    const resolvedMod = hardwareRegistry.resolveForPart(part);
    const mountCat =
      resolvedMod?.specs.workshopProfile?.mountCategory ??
      resolvedMod?.specs.electricalCatalogueProfile?.mechanicalMountCategory;
    const exemptFromOverhang =
      part.type === "Motor" ||
      part.type === "Wheel" ||
      part.type === "Front Bumper" ||
      mountCat === "bracket-face" ||
      mountCat === "inline-harness";
    const isElectronic =
      part.type === "Battery" ||
      part.type === "Controller" ||
      part.type === "Motor Driver" ||
      part.type === "Power Module" ||
      part.type === "Communication Module";
    if (!exemptFromOverhang) {
      const overhang = evaluateDeckFootprintOverhang({
        part,
        foundation,
        structuralParts: parts,
        chassisCenter: chassisPart?.position,
      });
      if (overhang.overhangFraction > 0.005) {
        const isSideSurface =
          activeSurfaceId === "surface-left" ||
          activeSurfaceId === "surface-right" ||
          activeSurfaceId === "surface-front" ||
          activeSurfaceId === "surface-rear";
        const isUnsupportedElectronic =
          !isSideSurface &&
          isElectronic &&
          (overhang.overhangFraction > 0.5 || overhang.cogOutsideDeck);
        if (isUnsupportedElectronic) {
          hasError = true;
          issues.push(
            `${part.name} overhangs the active deck edge by ${(overhang.overhangFraction * 100).toFixed(0)}% (center of gravity unsupported past deck edge).`
          );
        } else {
          hasWarning = true;
          issues.push(
            `${part.name} overhangs the active deck edge by ${(overhang.overhangFraction * 100).toFixed(0)}%.`
          );
        }
      }
    }
  }

  // Ground clearance hard physical check
  if (part.position[1] - rotatedHalfH < floorY - 0.008) {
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
    inSideRailPocket ||
    (matchingMountZone !== undefined &&
      Math.hypot(
        part.position[0] - matchingMountZone.position[0],
        part.position[1] - matchingMountZone.position[1],
        part.position[2] - matchingMountZone.position[2]
      ) <= 0.05);

  const hasProceduralMembers = parts.some((p) =>
    Boolean(p.foundationMemberRole)
  );

  for (const other of parts) {
    if (other.id === part.id || attachedWheelIds.has(other.id)) continue;
    const isParent = other.id === parentPart?.id;
    const isProceduralPocketMember =
      inZonePocket &&
      (other.id === "foundation-chassis" ||
        other.foundationMemberRole === "rail" ||
        other.foundationMemberRole === "flange" ||
        other.foundationMemberRole === "crossmember");
    if (isProceduralPocketMember) {
      continue;
    }
    const overlap = computeObbOverlapDepth3D(part, other);
    const isStructuralMember = Boolean(other.foundationMemberRole);
    const penetrationLimit =
      other.id === "foundation-chassis" || isParent
        ? isParent && !isStructuralMember
          ? 0.008
          : 0.003
        : 0.002;
    if (overlap > penetrationLimit) {
      const msg = `${part.name} collides with ${other.name} (${(overlap * 100).toFixed(1)} cm overlap). Move outward.`;
      hasError = true;
      hardBlocked = true;
      hardBlockReason ??= msg;
      collidingPartIds.push(other.id);
      issues.push(msg);
    }
  }

  // Visual top-plate / chassis deck fastener & raised side-rail clearance checks
  if (
    foundation &&
    foundation.mode !== "imported" &&
    !inZonePocket &&
    part.type !== "Wheel"
  ) {
    const chassisCenterY = chassisPart?.position[1] ?? foundation.height * 0.5;
    const halfL = foundation.length * 0.5;
    const halfW = foundation.width * 0.5;
    const halfH = foundation.height * 0.5;
    const [rotHalfX, , rotHalfZ] = computeRotatedBoxHalfExtents(
      getPartBoxExtents(part),
      part.rotation ?? [0, 0, 0]
    );
    const relX = part.position[0] - (chassisPart?.position[0] ?? 0);
    const relZ = part.position[2] - (chassisPart?.position[2] ?? 0);
    const partMinY = part.position[1] - rotatedHalfH;
    const partMaxY = part.position[1] + rotatedHalfH;
    const descriptor = getFoundationGeometryDescriptor(foundation, parts);
    const activeDeck = resolveActiveDeckSurface(foundation, parts);
    const surfaceTopWorldY =
      chassisCenterY + activeDeck.deckLocalY;

    if (
      foundation.includeTopPlate &&
      partMinY < surfaceTopWorldY + 0.006 &&
      partMaxY > surfaceTopWorldY - 0.002
    ) {
      const hitsBolt = descriptor.topPlateBolts.some(
        (bolt) =>
          Math.abs(relX - bolt.x) <= rotHalfX + bolt.radius - 0.0005 &&
          Math.abs(relZ - bolt.z) <= rotHalfZ + bolt.radius - 0.0005
      );
      if (hitsBolt) {
        const msg = `${part.name} overlaps top-plate mounting bolt. Shift inward clear of deck fasteners.`;
        hasError = true;
        hardBlocked = true;
        hardBlockReason ??= msg;
        issues.push(msg);
      }
    }

    // Under-plate vertical bay clearance check (lower deck vs top-plate underside & stiffener ribs)
    if (foundation.includeTopPlate && !part.foundationMemberRole) {
      const resolvedModForBay = hardwareRegistry.resolveForPart(part);
      const bayMountCat =
        resolvedModForBay?.specs.workshopProfile?.mountCategory ??
        resolvedModForBay?.specs.electricalCatalogueProfile
          ?.mechanicalMountCategory;
      const exemptFromBayCheck =
        part.type === "Motor" ||
        part.type === "Front Bumper" ||
        bayMountCat === "bracket-face" ||
        bayMountCat === "inline-harness";
      const chassisTopWorldY = chassisCenterY + halfH;
      const plateBottomWorldY = chassisTopWorldY + TOP_PLATE_STANDOFF_GAP_M;
      const plateHalfL = descriptor.topPlateSize[0] * 0.5;
      const plateHalfW = descriptor.topPlateSize[2] * 0.5;
      const underPlateXZ =
        Math.abs(relX) < plateHalfL + rotHalfX - 0.001 &&
        Math.abs(relZ) < plateHalfW + rotHalfZ - 0.001;
      const seatedBelowPlate =
        partMinY < plateBottomWorldY - 0.002 &&
        partMaxY > chassisTopWorldY - 0.005;
      if (!exemptFromBayCheck && underPlateXZ && seatedBelowPlate) {
        const ribHalfL = descriptor.topPlateRibLengthM * 0.5;
        const ribHalfW = descriptor.topPlateRibWidthM * 0.5;
        const hitsRibXZ =
          Math.abs(relX) < ribHalfL + rotHalfX - 0.001 &&
          ([-1, 1] as const).some(
            (side) =>
              Math.abs(relZ - side * descriptor.topPlateRibZOffset) <
              ribHalfW + rotHalfZ - 0.001
          );
        const ceilingWorldY = hitsRibXZ
          ? chassisCenterY + descriptor.topPlateClearCeilingLocalY
          : plateBottomWorldY;
        if (partMaxY > ceilingWorldY + 0.001) {
          const intrusionMm = (partMaxY - ceilingWorldY) * 1000;
          const msg = `${part.name} intrudes ${intrusionMm.toFixed(1)} mm into the top-plate ${hitsRibXZ ? "stiffener ribs" : "underside"}. Move to the upper plate or use a lower-profile part.`;
          hasError = true;
          hardBlocked = true;
          hardBlockReason ??= msg;
          issues.push(msg);
        }
      }
    }

    if (!foundation.includeTopPlate && !hasProceduralMembers) {
      const edgeRailHeight = descriptor.baseDeckEdgeRail.height;
      const edgeRailThickness = descriptor.baseDeckEdgeRail.width;
      const deckWorldY = chassisCenterY + halfH;
      const inXSpan =
        relX + rotHalfX > -halfL + 0.001 && relX - rotHalfX < halfL - 0.001;
      const overlapsPosRail =
        relZ + rotHalfZ > halfW - edgeRailThickness + 0.001 &&
        relZ - rotHalfZ < halfW - 0.001;
      const overlapsNegRail =
        relZ - rotHalfZ < -halfW + edgeRailThickness - 0.001 &&
        relZ + rotHalfZ > -halfW + 0.001;

      if (
        partMinY < deckWorldY + edgeRailHeight - 0.001 &&
        partMaxY > deckWorldY - 0.001 &&
        inXSpan &&
        (overlapsPosRail || overlapsNegRail)
      ) {
        const msg = `${part.name} intersects raised chassis side rail. Move inward onto inner deck.`;
        hasError = true;
        hardBlocked = true;
        hardBlockReason ??= msg;
        issues.push(msg);
      }

      if (partMinY < deckWorldY + 0.006 && partMaxY > deckWorldY - 0.002) {
        if (
          descriptor.baseDeckBolts.some(
            (bolt) =>
              Math.abs(relX - bolt.x) <= rotHalfX + bolt.radius - 0.0005 &&
              Math.abs(relZ - bolt.z) <= rotHalfZ + bolt.radius - 0.0005
          )
        ) {
          const msg = `${part.name} overlaps chassis deck fastener. Move inward clear of corner bolts.`;
          hasError = true;
          hardBlocked = true;
          hardBlockReason ??= msg;
          issues.push(msg);
        }
      }
    }
  }

  // Separate mechanical contact & attachment state evaluation
  const supportCheck = measureSupportingSurfaceGap({
    part,
    parts,
    foundation,
    chassisPart,
    parentPart,
    parentConn,
  });
  const surfaceGapM = inSideRailPocket ? 0 : supportCheck.gapM;
  const isFloating =
    !inSideRailPocket && (surfaceGapM === null || surfaceGapM > 0.028);
  const hasParentConn = Boolean(parentPart && parentConn);

  const attachmentState: ComponentAttachmentState = isFloating
    ? "floating"
    : hasParentConn
      ? "mounted"
      : "unattached";

  const nearestSupportPointWorld: readonly [number, number, number] | undefined =
    inSideRailPocket && foundation
      ? [
          part.position[0],
          part.position[1],
          Math.sign(part.position[2] || 1) * foundation.width * 0.5,
        ]
      : supportCheck.supportPointWorld;

  const parentMountLabel =
    hasParentConn && parentConn
      ? parentConn.parentMountPointId === "foundation-zone"
        ? `Side Rail Pocket (${part.mountingZoneId ?? "zone"})`
        : parentConn.parentMountPointId
      : undefined;

  if (!hasError && isFloating) {
    hasWarning = true;
    const gapMsg =
      surfaceGapM !== null
        ? `${part.name} is floating ${(surfaceGapM * 100).toFixed(1)} cm above ${supportCheck.nearestSurface?.label ?? "nearest mounting surface"} (not seated).`
        : `${part.name} is floating outside chassis mounting surfaces and is unattached.`;
    issues.unshift(gapMsg);
  } else if (!hasError && !hasParentConn) {
    hasWarning = true;
    issues.unshift(
      `${part.name} sits on ${supportCheck.nearestSurface?.label ?? "mounting surface"} (collision-free), but is not mechanically attached to a parent component.`
    );
  }

  if (hasError) {
    return {
      status: "error",
      attachmentState,
      statusLabel: "INVALID",
      hardBlocked,
      hardBlockReason,
      colorHex: "#ef4444",
      summary: issues[0] ?? "Invalid component placement.",
      issues,
      activeSurfaceId,
      nearestSurfaceId: supportCheck.nearestSurface?.id,
      surfaceGapM: surfaceGapM ?? undefined,
      mountPointWorld: nearestSupportPointWorld,
      nearestSupportPointWorld,
      parentMountLabel,
      collidingPartIds,
    };
  }
  if (hasWarning) {
    return {
      status: "warning",
      attachmentState,
      statusLabel:
        attachmentState === "floating"
          ? "FLOATING"
          : attachmentState === "unattached"
            ? "UNATTACHED"
            : "WARNING",
      hardBlocked: false,
      colorHex: "#f59e0b",
      summary: issues[0] ?? "Placement valid with engineering advisories.",
      issues,
      activeSurfaceId,
      nearestSurfaceId: supportCheck.nearestSurface?.id,
      surfaceGapM: surfaceGapM ?? undefined,
      mountPointWorld: nearestSupportPointWorld,
      nearestSupportPointWorld,
      parentMountLabel,
      collidingPartIds: [],
    };
  }
  return {
    status: "valid",
    attachmentState: "mounted",
    statusLabel: "VALID",
    hardBlocked: false,
    colorHex: "#22c55e",
    summary:
      inSideRailPocket && parentPart
        ? `Mounted to ${parentPart.name} (${parentMountLabel ?? "side rail"}).`
        : parentPart
          ? `Mounted to ${parentPart.name}${supportCheck.nearestSurface ? ` on ${supportCheck.nearestSurface.label}` : ""}.`
          : "Valid mounted placement.",
    issues: [],
    activeSurfaceId,
    nearestSurfaceId: supportCheck.nearestSurface?.id,
    surfaceGapM: surfaceGapM ?? 0,
    mountPointWorld: nearestSupportPointWorld,
    nearestSupportPointWorld,
    parentMountLabel,
    collidingPartIds: [],
  };
}
