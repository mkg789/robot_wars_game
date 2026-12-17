import { Euler, Quaternion, Vector3 } from "three";
import { getElectricalCatalogueItem, getWheelCatalogue } from "../../../hardware";
import { resolvePartElectricalSpec } from "../../electrical/logic/electricalComponentAdapters";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import type {
  BuildStage,
  DrivetrainConfiguration,
  FoundationConfig,
  FoundationMeshTransform,
  MotorDefinition,
  RobotConnection,
  RobotPart,
  StructuralDefinition,
} from "../types/robot.types";
import { buildCustomCollisionConfig, resolveImportedEngineeringProperties } from "./customCollision";
import { retainValidDrivetrainAssignments } from "./drivetrain";
import {
  clampFoundationRideHeightM,
  clampTopPlateThicknessM,
  getPartBoxExtents,
} from "./geometryAdapters";
import {
  DEFAULT_STRUCTURAL_MATERIAL_ID,
  DEFAULT_WALL_THICKNESS_M,
} from "./structuralMaterialsProfiles";
import {
  evaluateComponentAttachmentCompatibility,
  evaluateComponentReplacementImpact,
  type ReplacementCompatibilityImpact,
} from "./mechanicalCompatibility";
import { getMeshAssetRecord } from "./meshAssetRegistry";
import { getMotorShaftMountOffset } from "./mounting";
import {
  composeEulerRotations,
  computeAttachedChildTransform,
  computeRelativeTransformBetweenParts,
  evaluateInterfaceCompatibility,
  hasAttachmentCycle,
  resolvePartMountingInterfaces,
} from "./mountingInterfaces";
import {
  getWheelRelativeMountPositionForWidth,
  getWheelWorldMountTransform,
  resolveWheelWidthForMount,
} from "./wheelMounting";
import { STL_UNIT_TO_METERS } from "./stlParser";

export interface AssemblyGraphStateInput {
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly foundationId: string | null;
  readonly drivetrain: DrivetrainConfiguration;
  readonly hiddenPartIds: readonly string[];
  readonly selectedId: string | null;
  readonly selectedWheelMotorId: string | null;
  readonly selectedElectricalConnectionId: string | null;
  readonly selectedElectricalPinId: string | null;
  readonly stage?: BuildStage;
}

export interface SanitizedAssemblyGraphResult {
  readonly parts: RobotPart[];
  readonly connections: RobotConnection[];
  readonly electricalConnections: ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly foundationId: string | null;
  readonly drivetrain: DrivetrainConfiguration;
  readonly hiddenPartIds: string[];
  readonly selectedId: string | null;
  readonly selectedWheelMotorId: string | null;
  readonly selectedElectricalConnectionId: string | null;
  readonly selectedElectricalPinId: string | null;
  readonly stage?: BuildStage;
}

function sanitizeTuple3(
  value: unknown,
  fallback: readonly [number, number, number] = [0, 0, 0]
): [number, number, number] {
  if (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    return [value[0], value[1], value[2]];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

/**
 * Normalizes and enforces referential integrity across mechanical parts, connections,
 * drivetrain assignments, electrical wiring, foundation links, and active UI selections.
 */
export function sanitizeAssemblyGraph(
  input: AssemblyGraphStateInput
): SanitizedAssemblyGraphResult {
  const uniqueParts: RobotPart[] = [];
  const partsById = new Map<string, RobotPart>();
  for (const part of input.parts) {
    if (!part?.id || partsById.has(part.id)) continue;
    partsById.set(part.id, part);
    uniqueParts.push(part);
  }
  const partIds = new Set(partsById.keys());

  // 1. Clean mechanical connections: existing endpoints, no self-loops, root cannot have a parent,
  //    unique parent per child, acyclic.
  const cleanConnections: RobotConnection[] = [];
  const childConnectionMap = new Map<string, RobotConnection>();

  for (const conn of input.connections) {
    if (!conn || typeof conn !== "object") continue;
    const parentId = conn.parentId ?? conn.sourceId;
    const childId = conn.childId ?? conn.targetId;
    if (!parentId || !childId || parentId === childId) continue;
    if (childId === "foundation-chassis") continue;
    if (!partIds.has(parentId) || !partIds.has(childId)) continue;
    if (childConnectionMap.has(childId)) continue;
    if (hasAttachmentCycle(cleanConnections, parentId, childId)) continue;

    const normalized: RobotConnection = {
      ...conn,
      sourceId: parentId,
      targetId: childId,
      parentId,
      childId,
      relativePosition: sanitizeTuple3(conn.relativePosition, [0, 0, 0]),
      relativeRotation: sanitizeTuple3(conn.relativeRotation, [0, 0, 0]),
    };
    cleanConnections.push(normalized);
    childConnectionMap.set(childId, normalized);
  }

  // Backfill canonical foundation attachment edges for legacy projects that stored
  // foundation-top-plate or foundation-front-cover without explicit RobotConnection records.
  const chassisPart = partsById.get("foundation-chassis");
  if (chassisPart) {
    const usedConnectionIds = new Set(cleanConnections.map((c) => c.id));
    const builtinSpecs = [
      {
        childId: "foundation-top-plate",
        connId: "conn-foundation-top-plate",
        parentMountPointId: "foundation-top-center",
        childMountPointId: "mount-bottom",
      },
      {
        childId: "foundation-front-cover",
        connId: "conn-foundation-front-cover",
        parentMountPointId: "foundation-front-face",
        childMountPointId: "bumper-rear-mount",
      },
    ] as const;
    for (const spec of builtinSpecs) {
      const childPart = partsById.get(spec.childId);
      if (!childPart || childConnectionMap.has(spec.childId)) continue;
      if (hasAttachmentCycle(cleanConnections, chassisPart.id, childPart.id)) continue;
      const rel = computeRelativeTransformBetweenParts(
        {
          ...chassisPart,
          position: sanitizeTuple3(chassisPart.position, [0, 0, 0]),
          rotation: sanitizeTuple3(chassisPart.rotation, [0, 0, 0]),
        },
        sanitizeTuple3(childPart.position, [0, 0, 0]),
        sanitizeTuple3(childPart.rotation, [0, 0, 0])
      );
      const id = usedConnectionIds.has(spec.connId)
        ? `${spec.connId}-${crypto.randomUUID()}`
        : spec.connId;
      usedConnectionIds.add(id);
      const conn: RobotConnection = {
        id,
        sourceId: chassisPart.id,
        targetId: childPart.id,
        parentId: chassisPart.id,
        childId: childPart.id,
        parentMountPointId: spec.parentMountPointId,
        childMountPointId: spec.childMountPointId,
        relativePosition: [...rel.relativePosition],
        relativeRotation: [...rel.relativeRotation],
        type: "Mechanical",
      };
      cleanConnections.push(conn);
      childConnectionMap.set(spec.childId, conn);
    }
  }

  // 2. Synchronize part.parentAttachmentId with surviving parent-child connections
  const cleanParts: RobotPart[] = uniqueParts.map((part) => {
    const incoming = childConnectionMap.get(part.id);
    const expectedAttachmentId = incoming?.id;
    if (part.parentAttachmentId === expectedAttachmentId) {
      return part;
    }
    return {
      ...part,
      parentAttachmentId: expectedAttachmentId,
    };
  });

  // 3. Synchronize foundation state & plate/cover flags with surviving parts
  const hasFoundationRoot = partIds.has("foundation-chassis");
  let nextFoundation = input.foundation;
  let nextFoundationId =
    hasFoundationRoot && nextFoundation
      ? (input.foundationId ?? "foundation-chassis")
      : null;
  let nextStage = input.stage;

  if (!hasFoundationRoot) {
    nextFoundation = null;
    nextFoundationId = null;
    if (nextStage) nextStage = "foundation";
  } else if (nextFoundation) {
    const hasTopPlate = partIds.has("foundation-top-plate");
    const hasFrontCover = partIds.has("foundation-front-cover");
    const topPlatePart = partsById.get("foundation-top-plate");
    const inferredTopPlateThickness =
      nextFoundation.topPlateThickness === undefined && topPlatePart
        ? clampTopPlateThicknessM(getPartBoxExtents(topPlatePart)[1])
        : nextFoundation.topPlateThickness;
    const nextRideHeightM =
      nextFoundation.rideHeightM !== undefined
        ? clampFoundationRideHeightM(nextFoundation.rideHeightM)
        : nextFoundation.rideHeightM;
    const nextMaterialId =
      nextFoundation.materialId ??
      nextFoundation.procedural?.materialId ??
      DEFAULT_STRUCTURAL_MATERIAL_ID;
    const nextProcedural = nextFoundation.procedural
      ? {
          ...nextFoundation.procedural,
          materialId: nextFoundation.procedural.materialId ?? nextMaterialId,
          wallThicknessM:
            nextFoundation.procedural.wallThicknessM ?? DEFAULT_WALL_THICKNESS_M,
        }
      : undefined;
    if (
      nextFoundation.includeTopPlate !== hasTopPlate ||
      nextFoundation.includeFrontCover !== hasFrontCover ||
      inferredTopPlateThickness !== nextFoundation.topPlateThickness ||
      nextRideHeightM !== nextFoundation.rideHeightM ||
      nextMaterialId !== nextFoundation.materialId ||
      (nextProcedural &&
        (nextProcedural.materialId !== nextFoundation.procedural?.materialId ||
          nextProcedural.wallThicknessM !==
            nextFoundation.procedural?.wallThicknessM))
    ) {
      nextFoundation = {
        ...nextFoundation,
        includeTopPlate: hasTopPlate,
        includeFrontCover: hasFrontCover,
        materialId: nextMaterialId,
        ...(nextRideHeightM !== undefined ? { rideHeightM: nextRideHeightM } : {}),
        ...(inferredTopPlateThickness !== undefined
          ? { topPlateThickness: inferredTopPlateThickness }
          : {}),
        ...(nextProcedural ? { procedural: nextProcedural } : {}),
      };
    }
  }

  // 4. Filter electrical connections against surviving parts AND their current resolved electrical interfaces & pins
  const validInterfaceIdsByPart = new Map<string, Set<string>>();
  const validPinIdsByPart = new Map<string, Set<string>>();
  for (const part of cleanParts) {
    const spec = resolvePartElectricalSpec(part);
    if (spec) {
      validInterfaceIdsByPart.set(
        part.id,
        new Set(spec.interfaces.map((iface) => iface.interfaceId))
      );
      validPinIdsByPart.set(
        part.id,
        new Set(spec.pins.map((pin) => pin.pinId))
      );
    }
  }

  const cleanElectricalConnections: ElectricalConnection[] = [];
  for (const conn of input.electricalConnections) {
    const srcPart = partsById.get(conn.sourcePartId);
    const dstPart = partsById.get(conn.targetPartId);
    if (!srcPart || !dstPart) continue;
    const srcIfaces = validInterfaceIdsByPart.get(conn.sourcePartId);
    const dstIfaces = validInterfaceIdsByPart.get(conn.targetPartId);
    if (!srcIfaces || !dstIfaces) continue;
    if (
      !srcIfaces.has(conn.sourceInterfaceId) ||
      !dstIfaces.has(conn.targetInterfaceId)
    ) {
      continue;
    }
    const srcPins = validPinIdsByPart.get(conn.sourcePartId);
    const dstPins = validPinIdsByPart.get(conn.targetPartId);
    const nextSourcePinId =
      conn.sourcePinId && (!srcPins || !srcPins.has(conn.sourcePinId))
        ? undefined
        : conn.sourcePinId;
    const nextTargetPinId =
      conn.targetPinId && (!dstPins || !dstPins.has(conn.targetPinId))
        ? undefined
        : conn.targetPinId;
    if (
      nextSourcePinId !== conn.sourcePinId ||
      nextTargetPinId !== conn.targetPinId
    ) {
      cleanElectricalConnections.push({
        ...conn,
        sourcePinId: nextSourcePinId,
        targetPinId: nextTargetPinId,
      });
    } else {
      cleanElectricalConnections.push(conn);
    }
  }

  // 5. Revalidate drivetrain, visibility, and active selections
  const nextDrivetrain = hasFoundationRoot
    ? retainValidDrivetrainAssignments(
        input.drivetrain,
        cleanParts,
        cleanConnections,
        nextFoundation
      )
    : {
        ...input.drivetrain,
        left: input.drivetrain.left.map(() => null),
        right: input.drivetrain.right.map(() => null),
      };

  const nextHiddenPartIds = input.hiddenPartIds.filter((id) => partIds.has(id));

  const nextSelectedId =
    input.selectedId && partIds.has(input.selectedId)
      ? input.selectedId
      : nextFoundationId;

  const selectedMotor = input.selectedWheelMotorId
    ? partsById.get(input.selectedWheelMotorId)
    : undefined;
  const nextSelectedWheelMotorId =
    selectedMotor && selectedMotor.type === "Motor"
      ? selectedMotor.id
      : null;

  const selectedElecConnExists =
    input.selectedElectricalConnectionId &&
    cleanElectricalConnections.some(
      (c) => c.id === input.selectedElectricalConnectionId
    );
  const nextSelectedElectricalConnectionId = selectedElecConnExists
    ? input.selectedElectricalConnectionId
    : null;

  const selectedPartPins = nextSelectedId
    ? resolvePartElectricalSpec(partsById.get(nextSelectedId)!)?.pins
    : undefined;
  const nextSelectedElectricalPinId =
    input.selectedElectricalPinId &&
    selectedPartPins?.some((pin) => pin.pinId === input.selectedElectricalPinId)
      ? input.selectedElectricalPinId
      : null;

  return {
    parts: cleanParts,
    connections: cleanConnections,
    electricalConnections: cleanElectricalConnections,
    foundation: nextFoundation,
    foundationId: nextFoundationId,
    drivetrain: nextDrivetrain,
    hiddenPartIds: nextHiddenPartIds,
    selectedId: nextSelectedId,
    selectedWheelMotorId: nextSelectedWheelMotorId,
    selectedElectricalConnectionId: nextSelectedElectricalConnectionId,
    selectedElectricalPinId: nextSelectedElectricalPinId,
    ...(nextStage !== undefined ? { stage: nextStage } : {}),
  };
}

/**
 * Re-anchors child mounting offsets when a parent part's dimensions/geometry change,
 * preserving any user-applied local offset delta relative to the mounting face.
 */
export function reanchorMountedChildrenOnParentResize(params: {
  readonly prevParts: readonly RobotPart[];
  readonly nextParts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly resizedPartIds: readonly string[];
  readonly foundation: FoundationConfig | null;
}): RobotConnection[] {
  const { prevParts, nextParts, connections, resizedPartIds, foundation } = params;
  if (resizedPartIds.length === 0) return [...connections];

  const resizedSet = new Set(resizedPartIds);
  const prevById = new Map(prevParts.map((p) => [p.id, p]));
  const nextById = new Map(nextParts.map((p) => [p.id, p]));

  return connections.map((conn) => {
    const parentId = conn.parentId ?? conn.sourceId;
    const childId = conn.childId ?? conn.targetId;
    if (!resizedSet.has(parentId)) return conn;
    if (conn.id.startsWith("conn-foundation-")) return conn;

    const prevParent = prevById.get(parentId);
    const nextParent = nextById.get(parentId);
    const child = nextById.get(childId);
    if (!prevParent || !nextParent || !child) return conn;

    if (conn.type === "Motor-Wheel" && nextParent.type === "Motor") {
      const prevShaft = getMotorShaftMountOffset(prevParent);
      const nextShaft = getMotorShaftMountOffset(nextParent);
      const curRel = conn.relativePosition ?? prevShaft;
      return {
        ...conn,
        relativePosition: [
          curRel[0] + (nextShaft[0] - prevShaft[0]),
          curRel[1] + (nextShaft[1] - prevShaft[1]),
          curRel[2] + (nextShaft[2] - prevShaft[2]),
        ],
        wheelOffset: nextShaft,
      };
    }

    if (conn.type !== "Mechanical") return conn;

    const prevIfaces = resolvePartMountingInterfaces(prevParent, foundation);
    const nextIfaces = resolvePartMountingInterfaces(nextParent, foundation);
    const childIfaces = resolvePartMountingInterfaces(child, foundation);
    const resolvedParentMountPointId =
      conn.parentMountPointId === "foundation-chassis" &&
      prevParent.id === "foundation-chassis"
        ? "foundation-top-center"
        : conn.parentMountPointId;
    const prevParentIface = prevIfaces.find(
      (i) => i.id === resolvedParentMountPointId
    );
    const nextParentIface = nextIfaces.find(
      (i) => i.id === resolvedParentMountPointId
    );
    const childIface =
      childIfaces.find((i) => i.id === conn.childMountPointId) ??
      childIfaces[0];

    if (!prevParentIface || !nextParentIface || !childIface) {
      return conn;
    }

    const oldAttached = computeAttachedChildTransform(
      prevParent,
      prevParentIface,
      child,
      childIface
    );
    const newAttached = computeAttachedChildTransform(
      nextParent,
      nextParentIface,
      child,
      childIface
    );
    const curRel = conn.relativePosition ?? oldAttached.relativePosition;

    return {
      ...conn,
      relativePosition: [
        curRel[0] +
          (newAttached.relativePosition[0] - oldAttached.relativePosition[0]),
        curRel[1] +
          (newAttached.relativePosition[1] - oldAttached.relativePosition[1]),
        curRel[2] +
          (newAttached.relativePosition[2] - oldAttached.relativePosition[2]),
      ],
    };
  });
}

/**
 * Synchronizes an imported STL part's meshTransform, collision proxy bounds, and
 * engineering properties (estimated mass, local CoM, cuboid inertia) whenever its local size changes.
 */
export function syncImportedPartFromSize(
  part: RobotPart,
  nextLocalSize: readonly [number, number, number]
): Partial<RobotPart> {
  if (!part.meshAssetId) return {};

  const asset = getMeshAssetRecord(part.meshAssetId);
  const prevExtents = getPartBoxExtents(part);
  const rawDims = asset?.inspection.rawDimensions;

  let nextTransform: FoundationMeshTransform | undefined = part.meshTransform
    ? { ...part.meshTransform }
    : undefined;

  if (nextTransform) {
    const unitFactor = STL_UNIT_TO_METERS[nextTransform.unit];
    let nextScale: [number, number, number];
    if (
      rawDims &&
      rawDims[0] > 1e-6 &&
      rawDims[1] > 1e-6 &&
      rawDims[2] > 1e-6
    ) {
      const prevScale =
        nextTransform.scaleMode === "uniform"
          ? ([
              nextTransform.uniformScale,
              nextTransform.uniformScale,
              nextTransform.uniformScale,
            ] as const)
          : nextTransform.nonUniformScale;
      const sign0 = prevScale[0] < 0 ? -1 : 1;
      const sign1 = prevScale[1] < 0 ? -1 : 1;
      const sign2 = prevScale[2] < 0 ? -1 : 1;
      nextScale = [
        sign0 * Math.max(1e-5, nextLocalSize[0] / (rawDims[0] * unitFactor)),
        sign1 * Math.max(1e-5, nextLocalSize[1] / (rawDims[1] * unitFactor)),
        sign2 * Math.max(1e-5, nextLocalSize[2] / (rawDims[2] * unitFactor)),
      ];
    } else {
      const baseScale =
        nextTransform.scaleMode === "uniform"
          ? ([
              nextTransform.uniformScale,
              nextTransform.uniformScale,
              nextTransform.uniformScale,
            ] as const)
          : nextTransform.nonUniformScale;
      const sign0 = baseScale[0] < 0 ? -1 : 1;
      const sign1 = baseScale[1] < 0 ? -1 : 1;
      const sign2 = baseScale[2] < 0 ? -1 : 1;
      nextScale = [
        sign0 * Math.max(1e-5, Math.abs(baseScale[0]) * (nextLocalSize[0] / Math.max(1e-5, prevExtents[0]))),
        sign1 * Math.max(1e-5, Math.abs(baseScale[1]) * (nextLocalSize[1] / Math.max(1e-5, prevExtents[1]))),
        sign2 * Math.max(1e-5, Math.abs(baseScale[2]) * (nextLocalSize[2] / Math.max(1e-5, prevExtents[2]))),
      ];
    }

    const isUniform =
      Math.abs(nextScale[0] - nextScale[1]) < 1e-5 &&
      Math.abs(nextScale[1] - nextScale[2]) < 1e-5;
    nextTransform = {
      ...nextTransform,
      scaleMode: isUniform ? "uniform" : "non-uniform",
      uniformScale: isUniform ? nextScale[0] : nextTransform.uniformScale,
      nonUniformScale: nextScale,
    };
  }

  let nextEngineering = part.importedEngineering;
  if (asset && nextTransform && part.importedEngineering) {
    nextEngineering = resolveImportedEngineeringProperties({
      inspection: asset.inspection,
      transform: nextTransform,
      materialId: part.importedEngineering.materialId,
      customDensityKgM3: part.importedEngineering.materialDensityKgM3,
      massMode: part.importedEngineering.massMode,
      userMassKg: part.importedEngineering.massKg,
      centerOfMassMode: part.importedEngineering.centerOfMassMode,
      userCenterOfMassLocal:
        part.importedEngineering.centerOfMassMode === "user"
          ? part.importedEngineering.centerOfMassLocal
          : undefined,
      inertiaMode: part.importedEngineering.inertiaMode,
      userInertiaKgM2:
        part.importedEngineering.inertiaMode === "user"
          ? part.importedEngineering.inertiaKgM2
          : undefined,
    });
  }

  const isProxyBox = (id: string) =>
    id.startsWith("proxy-primary") ||
    id.startsWith("proxy-quad-") ||
    id.startsWith("proxy-left") ||
    id.startsWith("proxy-right");

  let scaledCustomBoxes:
    | NonNullable<RobotPart["collisionConfig"]>["boxes"]
    | undefined;
  if (
    (part.collisionConfig?.mode === "single-box" ||
      part.collisionConfig?.mode === "multi-box") &&
    part.collisionConfig.boxes.length > 0 &&
    part.collisionConfig.boxes.every((box) => !isProxyBox(box.id))
  ) {
    const sx = nextLocalSize[0] / Math.max(1e-5, prevExtents[0]);
    const sy = nextLocalSize[1] / Math.max(1e-5, prevExtents[1]);
    const sz = nextLocalSize[2] / Math.max(1e-5, prevExtents[2]);
    scaledCustomBoxes = part.collisionConfig.boxes.map((prevBox) => ({
      ...prevBox,
      center: [
        prevBox.center[0] * sx,
        prevBox.center[1] * sy,
        prevBox.center[2] * sz,
      ],
      size: [
        Math.max(0.01, prevBox.size[0] * sx),
        Math.max(0.01, prevBox.size[1] * sy),
        Math.max(0.01, prevBox.size[2] * sz),
      ],
    }));
  }

  const nextCollision = part.collisionConfig
    ? buildCustomCollisionConfig({
        mode: part.collisionConfig.mode,
        extents: nextLocalSize,
        assetId: part.meshAssetId,
        customBoxes: scaledCustomBoxes,
      })
    : undefined;

  const resolvedMass =
    nextEngineering?.massKg !== undefined && nextEngineering.massKg > 0
      ? nextEngineering.massKg
      : (part.massKg ?? part.mass);

  return {
    ...(nextTransform ? { meshTransform: nextTransform } : {}),
    ...(nextEngineering ? { importedEngineering: nextEngineering } : {}),
    ...(nextCollision ? { collisionConfig: nextCollision } : {}),
    mass: resolvedMass,
    massKg: resolvedMass,
    customInertiaKgM2: nextEngineering?.inertiaKgM2
      ? [...nextEngineering.inertiaKgM2]
      : undefined,
  };
}

/** Clears category-specific catalogue, STL, electrical, and mechanical fields when changing part identity. */
export function clearCategorySpecificPartFields(): Pick<
  RobotPart,
  | "motorCatalogueId"
  | "mountingZoneId"
  | "wheelCatalogueId"
  | "wheelDiameter"
  | "wheelWidth"
  | "batteryCatalogueId"
  | "controllerCatalogueId"
  | "sensorCatalogueId"
  | "motorDriverCatalogueId"
  | "powerModuleCatalogueId"
  | "communicationCatalogueId"
  | "foundationModelId"
  | "structuralCatalogueId"
  | "structuralCategory"
  | "structuralVisualShape"
  | "meshAssetId"
  | "meshTransform"
  | "collisionConfig"
  | "importedEngineering"
  | "customInertiaKgM2"
  | "electricalCatalogueId"
  | "electrical"
  | "electricalSpec"
  | "electricalState"
  | "mechanical"
> {
  return {
    motorCatalogueId: undefined,
    mountingZoneId: undefined,
    wheelCatalogueId: undefined,
    wheelDiameter: undefined,
    wheelWidth: undefined,
    batteryCatalogueId: undefined,
    controllerCatalogueId: undefined,
    sensorCatalogueId: undefined,
    motorDriverCatalogueId: undefined,
    powerModuleCatalogueId: undefined,
    communicationCatalogueId: undefined,
    foundationModelId: undefined,
    structuralCatalogueId: undefined,
    structuralCategory: undefined,
    structuralVisualShape: undefined,
    meshAssetId: undefined,
    meshTransform: undefined,
    collisionConfig: undefined,
    importedEngineering: undefined,
    customInertiaKgM2: undefined,
    electricalCatalogueId: undefined,
    electrical: undefined,
    electricalSpec: undefined,
    electricalState: undefined,
    mechanical: undefined,
  };
}

/** Ensures structural replacement strips any leftover electrical catalogue metadata if inapplicable */
export function buildReplacementElectricalFields(
  existingPart: RobotPart
): Pick<
  RobotPart,
  "electricalCatalogueId" | "electrical" | "electricalSpec" | "electricalState"
> {
  if (
    existingPart.electricalCatalogueId &&
    getElectricalCatalogueItem(existingPart.electricalCatalogueId)
  ) {
    return {};
  }
  return {
    electricalCatalogueId: undefined,
    electrical: undefined,
    electricalSpec: undefined,
    electricalState: undefined,
  };
}

/**
 * Propagates parent-to-child mechanical/motor-wheel world transforms along an acyclic attachment graph.
 * Defensively ignores self-loops/duplicate parents and breaks remaining cycles so no connected
 * subgraph is silently skipped or causes infinite recursion.
 */
export function syncAssemblyTransforms(
  parts: RobotPart[],
  connections: RobotConnection[]
): RobotPart[] {
  const synchronized = new Map<string, RobotPart>();
  const orderedIds: string[] = [];
  for (const part of parts) {
    if (!part?.id || synchronized.has(part.id)) continue;
    synchronized.set(part.id, {
      ...part,
      position: sanitizeTuple3(part.position, [0, 0, 0]),
      rotation: sanitizeTuple3(part.rotation, [0, 0, 0]),
    });
    orderedIds.push(part.id);
  }

  const childrenByParent = new Map<string, RobotConnection[]>();
  const claimedChildren = new Set<string>();

  for (const connection of connections) {
    if (!connection || typeof connection !== "object") continue;
    const parentId = connection.parentId ?? connection.sourceId;
    const childId = connection.childId ?? connection.targetId;
    if (!parentId || !childId || parentId === childId) continue;
    if (childId === "foundation-chassis") continue;
    if (!synchronized.has(parentId) || !synchronized.has(childId)) continue;
    if (claimedChildren.has(childId)) continue;

    claimedChildren.add(childId);
    childrenByParent.set(parentId, [
      ...(childrenByParent.get(parentId) ?? []),
      { ...connection, sourceId: parentId, targetId: childId, parentId, childId },
    ]);
  }

  const visited = new Set<string>();
  const activeStack = new Set<string>();
  const applyChildren = (parentId: string) => {
    if (visited.has(parentId) || activeStack.has(parentId)) return;
    visited.add(parentId);
    activeStack.add(parentId);

    const parent = synchronized.get(parentId);
    if (!parent) {
      activeStack.delete(parentId);
      return;
    }

    for (const connection of childrenByParent.get(parentId) ?? []) {
      if (visited.has(connection.childId) || activeStack.has(connection.childId)) {
        continue;
      }
      const child = synchronized.get(connection.childId);
      if (!child) continue;

      const parentRot = sanitizeTuple3(parent.rotation, [0, 0, 0]);
      const parentPos = sanitizeTuple3(parent.position, [0, 0, 0]);
      const storedRelative = sanitizeTuple3(
        connection.relativePosition,
        parent.type === "Motor"
          ? connection.type === "Motor-Wheel" && child.type === "Wheel"
            ? getWheelRelativeMountPositionForWidth(
                parent,
                resolveWheelWidthForMount(child)
              )
            : getMotorShaftMountOffset(parent)
          : [0, 0, 0]
      );
      const worldOffset = new Vector3(...storedRelative).applyEuler(
        new Euler(parentRot[0], parentRot[1], parentRot[2], "XYZ")
      );

      const position: [number, number, number] = [
        parentPos[0] + worldOffset.x,
        parentPos[1] + worldOffset.y,
        parentPos[2] + worldOffset.z,
      ];
      const relativeRotation = sanitizeTuple3(connection.relativeRotation, [0, 0, 0]);
      const rotation = composeEulerRotations(parentRot, relativeRotation);

      synchronized.set(connection.childId, {
        ...child,
        position,
        rotation,
        parentAttachmentId: connection.id,
      });
      applyChildren(connection.childId);
    }

    activeStack.delete(parentId);
  };

  for (const partId of orderedIds) {
    if (!claimedChildren.has(partId)) {
      applyChildren(partId);
    }
  }

  // Ensure pure cyclic subgraphs (if passed prior to sanitization) are still traversed deterministically.
  for (const partId of orderedIds) {
    if (!visited.has(partId)) {
      applyChildren(partId);
    }
  }

  return parts.map((part) => synchronized.get(part.id) ?? part);
}

export interface StructuralReplacementPlan {
  readonly candidateReplacement: RobotPart;
  readonly parts: RobotPart[];
  readonly connections: RobotConnection[];
  readonly parentCompatible: boolean;
  readonly parentIssue?: string;
  readonly replacementImpact: ReplacementCompatibilityImpact;
}

/**
 * Builds an updated assembly snapshot for replacing a structural part with a
 * catalogue definition, preserving parent and child attachment transforms and
 * evaluating parent interface compatibility and child replacement impact.
 */
export function prepareStructuralPartReplacement(params: {
  readonly originalPart: RobotPart;
  readonly definition: StructuralDefinition;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly foundation: FoundationConfig | null;
}): StructuralReplacementPlan {
  const { originalPart, definition, parts, connections, foundation } = params;

  const candidateReplacement: RobotPart = {
    ...originalPart,
    ...clearCategorySpecificPartFields(),
    name: definition.name,
    type: definition.componentType,
    structuralCatalogueId: definition.id,
    structuralCategory: definition.category,
    structuralVisualShape: definition.visualShape,
    size: [
      definition.dimensions.length,
      definition.dimensions.height,
      definition.dimensions.width,
    ],
    color: definition.color,
    mass: definition.massKg,
    massKg: definition.massKg,
    geometry: structuredClone(definition.geometry),
    engineeringSpec: structuredClone(definition.engineeringSpec),
  };

  const prevPartInterfaces = resolvePartMountingInterfaces(
    originalPart,
    foundation
  );
  const nextPartInterfaces = resolvePartMountingInterfaces(
    candidateReplacement,
    foundation
  );

  let parentCompatible = true;
  let parentIssue: string | undefined;
  let matchedParentPart: RobotPart | undefined;
  let matchedParentIface: ReturnType<typeof resolvePartMountingInterfaces>[number] | undefined;
  let matchedChildIface: ReturnType<typeof resolvePartMountingInterfaces>[number] | undefined;

  // 1. Re-anchor incoming parent connection (childId === originalPart.id)
  const connectionsWithUpdatedParent = connections.map((conn) => {
    const childId = conn.childId ?? conn.targetId;
    if (childId !== originalPart.id || conn.type !== "Mechanical") {
      return conn;
    }

    const parentId = conn.parentId ?? conn.sourceId;
    const parentPart = parts.find((p) => p.id === parentId);
    if (!parentPart) {
      parentCompatible = false;
      parentIssue = "Mounted parent component could not be resolved.";
      return conn;
    }

    const parentInterfaces = resolvePartMountingInterfaces(parentPart, foundation);
    const parentIface =
      parentInterfaces.find((i) => i.id === conn.parentMountPointId) ??
      parentInterfaces[0];
    const prevChildIface = prevPartInterfaces.find(
      (i) => i.id === conn.childMountPointId
    );
    const nextChildIface =
      nextPartInterfaces.find((i) => i.id === conn.childMountPointId) ??
      nextPartInterfaces[0];

    matchedParentPart = parentPart;
    matchedParentIface = parentIface;
    matchedChildIface = nextChildIface;

    if (!parentIface || !nextChildIface) {
      parentCompatible = false;
      parentIssue = "Mounting interface could not be resolved on parent or replacement part.";
      return conn;
    }

    const ifaceCompat = evaluateInterfaceCompatibility(parentIface, nextChildIface);
    if (ifaceCompat.status === "incompatible" || ifaceCompat.status === "unknown") {
      parentCompatible = false;
      parentIssue = ifaceCompat.reason;
    }

    if (
      prevChildIface &&
      nextChildIface.id === prevChildIface.id &&
      parentIface.id === conn.parentMountPointId
    ) {
      const qRel = new Quaternion().setFromEuler(
        new Euler(...sanitizeTuple3(conn.relativeRotation, [0, 0, 0]), "XYZ")
      );
      const ifaceShift = new Vector3(
        prevChildIface.position[0] - nextChildIface.position[0],
        prevChildIface.position[1] - nextChildIface.position[1],
        prevChildIface.position[2] - nextChildIface.position[2]
      ).applyQuaternion(qRel);
      const curRel = sanitizeTuple3(conn.relativePosition, [0, 0, 0]);
      return {
        ...conn,
        relativePosition: [
          curRel[0] + ifaceShift.x,
          curRel[1] + ifaceShift.y,
          curRel[2] + ifaceShift.z,
        ] as [number, number, number],
      };
    }

    const attached = computeAttachedChildTransform(
      parentPart,
      parentIface,
      candidateReplacement,
      nextChildIface
    );
    return {
      ...conn,
      parentMountPointId: parentIface.id,
      childMountPointId: nextChildIface.id,
      relativePosition: attached.relativePosition,
      relativeRotation: attached.relativeRotation,
    };
  });

  const partsWithCandidate = parts.map((p) =>
    p.id === originalPart.id ? candidateReplacement : p
  );
  const syncedParentPass = syncAssemblyTransforms(
    partsWithCandidate,
    connectionsWithUpdatedParent
  );
  const syncedCandidate =
    syncedParentPass.find((p) => p.id === originalPart.id) ??
    candidateReplacement;

  if (parentCompatible && matchedParentPart && matchedParentIface && matchedChildIface) {
    const parentAttachCompat = evaluateComponentAttachmentCompatibility({
      childPart: syncedCandidate,
      parentPart: matchedParentPart,
      parentInterface: matchedParentIface,
      childInterface: matchedChildIface,
      foundation,
      existingConnections: connectionsWithUpdatedParent,
    });
    if (parentAttachCompat.status === "incompatible") {
      parentCompatible = false;
      parentIssue =
        parentAttachCompat.checks.find((c) => c.status === "error")?.message ??
        parentAttachCompat.summary;
    }
  }

  // 2. Evaluate impact and re-anchor outgoing child connections (parentId === originalPart.id)
  const initialImpact = evaluateComponentReplacementImpact({
    originalPart,
    candidateReplacement: syncedCandidate,
    parts: syncedParentPass,
    connections: connectionsWithUpdatedParent,
    foundation,
  });

  const nextConnections = connectionsWithUpdatedParent.map((conn) => {
    const parentId = conn.parentId ?? conn.sourceId;
    const childId = conn.childId ?? conn.targetId;
    if (parentId !== originalPart.id || conn.type !== "Mechanical") {
      return conn;
    }
    const childPart = syncedParentPass.find((p) => p.id === childId);
    if (!childPart) return conn;

    const childInterfaces = resolvePartMountingInterfaces(childPart, foundation);
    const prevParentIface = prevPartInterfaces.find(
      (i) => i.id === conn.parentMountPointId
    );
    const nextParentIface =
      nextPartInterfaces.find((i) => i.id === conn.parentMountPointId) ??
      nextPartInterfaces[0];
    const prevChildIface = childInterfaces.find(
      (i) => i.id === conn.childMountPointId
    );
    const nextChildIface = prevChildIface ?? childInterfaces[0];

    if (!nextParentIface || !nextChildIface) return conn;

    const childImpact = initialImpact.affectedChildren.find(
      (item) => item.childId === childId
    );
    if (childImpact?.evaluation.status === "incompatible") {
      return {
        ...conn,
        parentMountPointId: nextParentIface.id,
      };
    }

    if (
      prevParentIface &&
      nextParentIface.id === prevParentIface.id &&
      prevChildIface &&
      nextChildIface.id === prevChildIface.id
    ) {
      const curRel = sanitizeTuple3(conn.relativePosition, [0, 0, 0]);
      return {
        ...conn,
        relativePosition: [
          curRel[0] + (nextParentIface.position[0] - prevParentIface.position[0]),
          curRel[1] + (nextParentIface.position[1] - prevParentIface.position[1]),
          curRel[2] + (nextParentIface.position[2] - prevParentIface.position[2]),
        ] as [number, number, number],
      };
    }

    const attached = computeAttachedChildTransform(
      syncedCandidate,
      nextParentIface,
      childPart,
      nextChildIface
    );
    return {
      ...conn,
      parentMountPointId: nextParentIface.id,
      childMountPointId: nextChildIface.id,
      relativePosition: attached.relativePosition,
      relativeRotation:
        childPart.type === "Motor"
          ? conn.relativeRotation
          : attached.relativeRotation,
    };
  });

  const finalParts = syncAssemblyTransforms(syncedParentPass, nextConnections);
  const finalCandidate =
    finalParts.find((p) => p.id === originalPart.id) ?? syncedCandidate;
  const replacementImpact = evaluateComponentReplacementImpact({
    originalPart,
    candidateReplacement: finalCandidate,
    parts: finalParts,
    connections: nextConnections,
    foundation,
  });

  return {
    candidateReplacement: finalCandidate,
    parts: finalParts,
    connections: nextConnections,
    parentCompatible,
    parentIssue,
    replacementImpact,
  };
}

/**
 * Builds a replacement drivetrain motor part strictly from the target catalogue
 * definition without copying or reusing electrical ratings from the previous motor.
 */
export function buildReplacementMotorPart(
  existing: RobotPart,
  definition: MotorDefinition
): RobotPart {
  return {
    ...existing,
    ...clearCategorySpecificPartFields(),
    name: definition.name,
    type: "Motor",
    motorCatalogueId: definition.id,
    mountingZoneId: existing.mountingZoneId,
    size: [
      definition.dimensions.length,
      definition.dimensions.height,
      definition.dimensions.width,
    ],
    color: definition.color,
    geometry: structuredClone(definition.geometry),
    mass: definition.massKg,
    massKg: definition.massKg,
    mechanical: definition.mechanical
      ? structuredClone(definition.mechanical)
      : undefined,
    engineeringSpec: definition.engineeringSpec
      ? structuredClone(definition.engineeringSpec)
      : undefined,
  };
}

/**
 * Re-aligns Motor-Wheel relative offsets after motor dimensions change so mounted
 * wheels stay flush on the updated motor shaft without detachment.
 */
export function realignMotorWheelConnections(
  parts: readonly RobotPart[],
  connections: readonly RobotConnection[],
  motorIds: ReadonlySet<string>
): RobotConnection[] {
  return connections.map((connection) => {
    const parentId = connection.parentId ?? connection.sourceId;
    const childId = connection.childId ?? connection.targetId;
    if (connection.type !== "Motor-Wheel" || !motorIds.has(parentId)) {
      return connection;
    }

    const parentMotor = parts.find(
      (part) => part.id === parentId && part.type === "Motor"
    );
    const attachedWheel = parts.find(
      (part) => part.id === childId && part.type === "Wheel"
    );
    const wheelDefinition = attachedWheel?.wheelCatalogueId
      ? getWheelCatalogue().find((item) => item.id === attachedWheel.wheelCatalogueId)
      : undefined;
    if (!parentMotor || !attachedWheel || !wheelDefinition) {
      return connection;
    }

    const canonicalDiameter =
      attachedWheel.geometry?.shape === "cylinder"
        ? attachedWheel.geometry.diameter
        : undefined;
    const canonicalWidth =
      attachedWheel.geometry?.shape === "cylinder"
        ? attachedWheel.geometry.axialWidth
        : undefined;
    const instanceDefinition = {
      ...wheelDefinition,
      diameter:
        canonicalDiameter ?? attachedWheel.wheelDiameter ?? attachedWheel.size[0],
      width:
        canonicalWidth ?? attachedWheel.wheelWidth ?? attachedWheel.size[1],
    };

    return {
      ...connection,
      relativePosition: getWheelWorldMountTransform(
        parentMotor,
        instanceDefinition
      ).relativePosition,
      wheelOffset: getMotorShaftMountOffset(parentMotor),
    };
  });
}

/**
 * Collects all unique STL meshAssetIds referenced by a robot snapshot's parts or imported foundation.
 */
export function collectSnapshotMeshAssetIds(
  parts: readonly RobotPart[],
  foundation: FoundationConfig | null,
  target: Set<string>
): void {
  for (const part of parts) {
    if (part.meshAssetId) {
      target.add(part.meshAssetId);
    }
  }
  if (foundation?.imported?.assetId) {
    target.add(foundation.imported.assetId);
  }
}
