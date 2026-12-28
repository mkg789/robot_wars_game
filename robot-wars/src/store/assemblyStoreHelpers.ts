import {
  Euler,
  Vector3,
} from "three";
import type {
  RobotPart,
  ComponentGeometry,
  RobotConnection,
  FoundationConfig,
  BatteryDefinition,
  ControllerDefinition,
  SensorDefinition,
  DrivetrainConfiguration,
  DrivetrainType,
  StructuralDefinition,
} from "../features/robot-builder/types/robot.types";
import {
  builtInHardwareComponents,
  getBatteryCatalogue,
  getControllerCatalogue,
  getFoundationModels,
  getSensorCatalogue,
  hardwareRegistry,
} from "../hardware";
import { isMultirotorFoundation } from "../features/robot-builder/logic/multirotorFrame";
import { generateMotorMountZones } from "../features/robot-builder/logic/mountingZones";
import { getBatteryMountingTransform } from "../features/robot-builder/logic/batteryMounting";
import { getControllerMountingTransform } from "../features/robot-builder/logic/controllerMounting";
import {
  computeAttachedChildTransform,
  computeRelativeEulerRotation,
  computeRelativeTransformBetweenParts,
  isPropellerPart,
  resolvePartMountingInterfaces,
} from "../features/robot-builder/logic/mountingInterfaces";
import { resolveImportedFoundationSeatedPosition } from "../features/robot-builder/logic/componentPlacement3D";
import {
  getDrivetrainSlotCount,
} from "../features/robot-builder/logic/drivetrain";
import {
  generateProceduralFoundationAssembly,
} from "../features/robot-builder/logic/proceduralFoundation";
import {
  calculateStructuralSectionProperties,
  resolveStructuralMaterial,
} from "../features/robot-builder/logic/structuralMaterialsProfiles";
import {
  computeLocalStlExtents,
  computeTransformedStlExtents,
} from "../features/robot-builder/logic/stlParser";
import {
  collectSnapshotMeshAssetIds,
  sanitizeAssemblyGraph,
  syncAssemblyTransforms,
} from "../features/robot-builder/logic/assemblyGraphSanitizer";
import {
  getFoundationFrontCoverRelativePosition,
  getFoundationFrontCoverSize,
  getFoundationGeometryDescriptor,
  getFoundationTopPlateRelativePosition,
  getFoundationTopPlateSize,
  getPartBoxExtents,
  resolveActiveDeckSurface,
  resolveFoundationRideHeightM,
  toBoundingBoxExtents,
} from "../features/robot-builder/logic/geometryAdapters";
export {
  collectSnapshotMeshAssetIds,
  sanitizeAssemblyGraph,
  syncAssemblyTransforms,
} from "../features/robot-builder/logic/assemblyGraphSanitizer";
import type {
  AssemblyHistorySnapshot,
  RobotStore,
} from "./robotStore.types";

function resolveFoundationDeckTopRelY(
  foundation: FoundationConfig,
  structuralParts?: readonly RobotPart[]
): number {
  return resolveActiveDeckSurface(foundation, structuralParts).deckLocalY;
}

function isDeckAnchoredElectronicPart(part: RobotPart): boolean {
  if (part.type === "Motor" || part.type === "Wheel") {
    return false;
  }
  if (
    part.id.startsWith("foundation-") ||
    Boolean(part.foundationMemberRole)
  ) {
    return false;
  }
  return Boolean(
    part.type === "Battery" ||
      part.type === "Controller" ||
      part.type === "Sensor" ||
      part.type === "Motor Driver" ||
      part.type === "Power Module" ||
      part.type === "Communication Module" ||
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

export function createEmptyDrivetrain(
  type: DrivetrainType = "differential-2"
): DrivetrainConfiguration {
  const slotCount = getDrivetrainSlotCount(type);
  return {
    type,
    left: Array(slotCount).fill(null),
    right: Array(slotCount).fill(null),
    mappingCustomized: false,
  };
}

export function resizeDrivetrainAssignments(
  configuration: DrivetrainConfiguration,
  type: DrivetrainType
): DrivetrainConfiguration {
  const slotCount = getDrivetrainSlotCount(type);
  return {
    ...configuration,
    type,
    left: Array.from(
      { length: slotCount },
      (_, index) => configuration.left[index] ?? null
    ),
    right: Array.from(
      { length: slotCount },
      (_, index) => configuration.right[index] ?? null
    ),
  };
}

export function hasCircularAttachment(
  connections: RobotConnection[],
  parentId: string,
  childId: string
): boolean {
  if (parentId === childId) return true;

  // Walk ancestors starting at proposed parentId to detect if childId is already above it.
  let currentId = parentId;
  const visited = new Set<string>();
  while (currentId) {
    if (visited.has(currentId)) return true;
    visited.add(currentId);
    if (currentId === childId) return true;

    const attachment = connections.find(
      (connection) =>
        (connection.childId ?? connection.targetId) === currentId
    );
    currentId = attachment?.parentId ?? attachment?.sourceId ?? "";
  }

  return false;
}

function createFoundationOverlayPartsAndConnections(config: FoundationConfig): {
  parts: RobotPart[];
  connections: RobotConnection[];
} {
  const parts: RobotPart[] = [];
  const connections: RobotConnection[] = [];
  const chassisCenterY = resolveFoundationRideHeightM(config) + config.height * 0.5;
  const material = resolveStructuralMaterial(
    config.procedural?.materialId ?? config.materialId
  );

  if (config.includeTopPlate && !isMultirotorFoundation(config)) {
    const topPlateSize = getFoundationTopPlateSize(config);
    const topPlateRelPos = getFoundationTopPlateRelativePosition(config);
    const section = calculateStructuralSectionProperties({
      size: topPlateSize,
      extrusionAxis: "y",
      materialId: material.id,
      profile: "flat-plate",
      // Perforated / slotted weight-relieved electronics mounting grid (~12% cutout / 88% solid fill)
      cutoutAreaFactor: 0.88,
    });
    const topPlateMass = Number(section.massKg.toFixed(4));
    const connId = "conn-foundation-top-plate";
    parts.push({
      id: "foundation-top-plate",
      name: "Top Structural Plate",
      type: "Armor Plate",
      position: [topPlateRelPos[0], chassisCenterY + topPlateRelPos[1], topPlateRelPos[2]],
      rotation: [0, 0, 0],
      size: topPlateSize,
      color: "#64748b",
      mass: topPlateMass,
      parentAttachmentId: connId,
      structuralSection: section,
      customInertiaKgM2: [...section.localInertiaKgM2],
      geometry: {
        shape: "box",
        length: topPlateSize[0],
        height: topPlateSize[1],
        width: topPlateSize[2],
      },
      massKg: topPlateMass,
      engineeringSpec: {
        category: "structural",
        role: "armor-plate",
        plateThicknessM: topPlateSize[1],
        material: {
          material: material.engineeringMaterialType,
          densityKgM3: material.densityKgM3,
          yieldStrengthPa: material.yieldStrengthPa,
        },
        generalProvenance: {
          method: "estimated",
          basis: `Top structural deck plate (${material.name}, thickness ${(topPlateSize[1] * 1000).toFixed(1)} mm)`,
        },
      },
    });
    connections.push({
      id: connId,
      sourceId: "foundation-chassis",
      targetId: "foundation-top-plate",
      parentId: "foundation-chassis",
      childId: "foundation-top-plate",
      parentMountPointId: "foundation-top-center",
      childMountPointId: "mount-bottom",
      relativePosition: topPlateRelPos,
      relativeRotation: [0, 0, 0],
      type: "Mechanical",
    });
  }

  if (config.includeFrontCover && !isMultirotorFoundation(config)) {
    const frontCoverSize = getFoundationFrontCoverSize(config);
    const frontCoverRelPos = getFoundationFrontCoverRelativePosition(config);
    const section = calculateStructuralSectionProperties({
      size: frontCoverSize,
      extrusionAxis: "z",
      materialId: material.id,
      profile: "flat-plate",
    });
    const frontCoverMass = Number(section.massKg.toFixed(4));
    const connId = "conn-foundation-front-cover";
    parts.push({
      id: "foundation-front-cover",
      name: "Front Protective Cover",
      type: "Front Bumper",
      position: [
        frontCoverRelPos[0],
        chassisCenterY + frontCoverRelPos[1],
        frontCoverRelPos[2],
      ],
      rotation: [0, 0, 0],
      size: frontCoverSize,
      color: "#f59e0b",
      mass: frontCoverMass,
      parentAttachmentId: connId,
      structuralSection: section,
      customInertiaKgM2: [...section.localInertiaKgM2],
      geometry: {
        shape: "box",
        length: frontCoverSize[0],
        height: frontCoverSize[1],
        width: frontCoverSize[2],
      },
      massKg: frontCoverMass,
      engineeringSpec: {
        category: "structural",
        role: "protective-bumper",
        plateThicknessM: frontCoverSize[0],
        material: {
          material: material.engineeringMaterialType,
          densityKgM3: material.densityKgM3,
          yieldStrengthPa: material.yieldStrengthPa,
        },
        generalProvenance: {
          method: "estimated",
          basis: `Front protective bumper cover (${material.name})`,
        },
      },
    });
    connections.push({
      id: connId,
      sourceId: "foundation-chassis",
      targetId: "foundation-front-cover",
      parentId: "foundation-chassis",
      childId: "foundation-front-cover",
      parentMountPointId: "foundation-front-face",
      childMountPointId: "bumper-rear-mount",
      relativePosition: frontCoverRelPos,
      relativeRotation: [0, 0, 0],
      type: "Mechanical",
    });
  }

  return { parts, connections };
}

export function createFoundationPartsAndConnections(config: FoundationConfig): {
  parts: RobotPart[];
  connections: RobotConnection[];
} {
  if (config.mode === "imported" && config.imported) {
    const imp = config.imported;
    const scaleTuple =
      imp.transform.scaleMode === "uniform"
        ? ([
            imp.transform.uniformScale,
            imp.transform.uniformScale,
            imp.transform.uniformScale,
          ] as const)
        : imp.transform.nonUniformScale;
    const localExtents = computeLocalStlExtents({
      rawDimensions: imp.inspection.rawDimensions,
      unit: imp.transform.unit,
      scale: scaleTuple,
    });
    const localL = Math.max(0.05, localExtents[0]);
    const localH = Math.max(0.02, localExtents[1]);
    const localW = Math.max(0.05, localExtents[2]);
    const extents = computeTransformedStlExtents({
      rawDimensions: imp.inspection.rawDimensions,
      unit: imp.transform.unit,
      scale: scaleTuple,
      orientationRotation: imp.transform.orientationRotation,
    });
    const H = Math.max(0.02, extents[1]);
    const resolvedMass =
      imp.engineering.massKg !== undefined && imp.engineering.massKg > 0
        ? imp.engineering.massKg
        : 0;
    const draftChassis: RobotPart = {
      id: "foundation-chassis",
      name: imp.fileName.replace(/\.stl$/i, "") || "Imported Foundation",
      type: "Structural Block",
      position: [
        imp.transform.positionOffset[0],
        H * 0.5 + imp.transform.positionOffset[1],
        imp.transform.positionOffset[2],
      ],
      rotation: [0, 0, 0],
      size: [localL, localH, localW],
      color: "#64748b",
      mass: resolvedMass,
      massKg: resolvedMass,
      foundationModelId: config.modelId,
      meshAssetId: imp.assetId,
      meshTransform: structuredClone(imp.transform),
      collisionConfig: structuredClone(imp.collision),
      importedEngineering: structuredClone(imp.engineering),
      customInertiaKgM2: imp.engineering.inertiaKgM2
        ? [...imp.engineering.inertiaKgM2]
        : undefined,
      geometry: {
        shape: "box",
        length: localL,
        height: localH,
        width: localW,
      },
      engineeringSpec: {
        category: "structural",
        role: "chassis-frame",
        generalProvenance: imp.engineering.provenance,
      },
    };
    const chassis: RobotPart = {
      ...draftChassis,
      position: resolveImportedFoundationSeatedPosition(
        draftChassis,
        imp.transform.orientationRotation,
        config,
        [imp.transform.positionOffset[0], 0, imp.transform.positionOffset[2]]
      ),
    };
    return { parts: [chassis], connections: [] };
  }

  if (config.mode === "procedural" && config.procedural) {
    const generated = generateProceduralFoundationAssembly(config);
    const overlay = createFoundationOverlayPartsAndConnections(config);
    return {
      parts: [
        snapshotRemotePartMetadata(config.modelId, generated.rootPart),
        ...generated.memberParts,
        ...overlay.parts,
      ],
      connections: [...generated.memberConnections, ...overlay.connections],
    };
  }

  const baseParts = createFoundationParts(config, false);
  const overlay = createFoundationOverlayPartsAndConnections(config);
  return {
    parts: [...baseParts, ...overlay.parts],
    connections: overlay.connections,
  };
}

export function createFoundationParts(
  config: FoundationConfig,
  includeOverlay = true
): RobotPart[] {
  const model = getFoundationModels().find((m) => m.id === config.modelId);
  const material = resolveStructuralMaterial(
    config.procedural?.materialId ?? config.materialId
  );
  const rideHeightM = resolveFoundationRideHeightM(config);
  const section = calculateStructuralSectionProperties({
    size: [config.length, config.height, config.width],
    extrusionAxis: "x",
    materialId: material.id,
    profile: "hollow-rectangular-tube",
    wallThicknessM: 0.004,
  });
  const chassisMass = Number(section.massKg.toFixed(4));
  const chassis: RobotPart = snapshotRemotePartMetadata(config.modelId, {
    id: "foundation-chassis",
    name: model?.name ?? "Robot Foundation",
    type: "Structural Block",
    position: [0, rideHeightM + config.height * 0.5, 0],
    rotation: [0, 0, 0],
    size: [config.length, config.height, config.width],
    color: "#475569",
    mass: chassisMass,
    structuralSection: section,
    customInertiaKgM2: [...section.localInertiaKgM2],
    geometry: {
      shape: "box",
      length: config.length,
      height: config.height,
      width: config.width,
    },
    massKg: chassisMass,
    foundationModelId: config.modelId,
    engineeringSpec: {
      ...(model?.engineeringSpec
        ? structuredClone(model.engineeringSpec)
        : { category: "structural" as const, role: "chassis-frame" as const }),
      material: {
        material: material.engineeringMaterialType,
        densityKgM3: material.densityKgM3,
        yieldStrengthPa: material.yieldStrengthPa,
      },
    },
  });

  if (!includeOverlay) {
    return [chassis];
  }
  return [chassis, ...createFoundationOverlayPartsAndConnections(config).parts];
}

export function syncGeometryFromSize(
  part: RobotPart,
  size: [number, number, number]
): Pick<RobotPart, "size" | "geometry"> &
  Partial<Pick<RobotPart, "wheelDiameter" | "wheelWidth" | "engineeringSpec">> {
  const isCylinder =
    part.geometry?.shape === "cylinder" || part.type === "Wheel";

  const syncedEngineeringSpec =
    part.type === "Armor Plate" &&
    part.engineeringSpec?.category === "structural" &&
    part.engineeringSpec.plateThicknessM !== undefined
      ? {
          ...part.engineeringSpec,
          plateThicknessM: Math.min(size[0], size[1], size[2]),
          fieldProvenance: {
            ...(part.engineeringSpec.fieldProvenance ?? {}),
            plateThicknessM: {
              method: "estimated" as const,
              basis: "Synchronized from customized armor plate dimensions",
            },
          },
        }
      : undefined;

  if (isCylinder) {
    const axis =
      part.geometry?.shape === "cylinder" ? part.geometry.axis : "x";
    const prevGeom =
      part.geometry?.shape === "cylinder" ? part.geometry : undefined;
    const pickRadialDiameter = (a: number, b: number) => {
      if (
        prevGeom &&
        Math.abs(a - prevGeom.diameter) < 1e-6 &&
        Math.abs(b - prevGeom.diameter) >= 1e-6
      ) {
        return b;
      }
      return a;
    };

    // Preserve canonical Wheel storage convention ([diameter, width, diameter]),
    // while mapping general structural cylinders by axis to match toBoundingBoxExtents.
    if (part.type === "Wheel" || part.wheelDiameter !== undefined) {
      const diameter = pickRadialDiameter(size[0], size[2]);
      const axialWidth = size[1];
      return {
        size: [diameter, axialWidth, diameter],
        wheelDiameter: diameter,
        wheelWidth: axialWidth,
        geometry: {
          shape: "cylinder",
          diameter,
          axialWidth,
          axis,
        },
        ...(syncedEngineeringSpec ? { engineeringSpec: syncedEngineeringSpec } : {}),
      };
    }

    let diameter: number;
    let axialWidth: number;
    if (axis === "x") {
      axialWidth = size[0];
      diameter = pickRadialDiameter(size[1], size[2]);
    } else if (axis === "z") {
      axialWidth = size[2];
      diameter = pickRadialDiameter(size[0], size[1]);
    } else {
      axialWidth = size[1];
      diameter = pickRadialDiameter(size[0], size[2]);
    }

    const geometry: ComponentGeometry = {
      shape: "cylinder",
      diameter,
      axialWidth,
      axis,
    };

    const syncedExtents = toBoundingBoxExtents(geometry);
    return {
      size: [syncedExtents[0], syncedExtents[1], syncedExtents[2]],
      geometry,
      ...(syncedEngineeringSpec ? { engineeringSpec: syncedEngineeringSpec } : {}),
    };
  }

  return {
    size,
    geometry: {
      shape: "box",
      length: size[0],
      height: size[1],
      width: size[2],
    },
    ...(syncedEngineeringSpec ? { engineeringSpec: syncedEngineeringSpec } : {}),
  };
}

export function syncSizeFromGeometry(
  part: RobotPart,
  geometry: ComponentGeometry
): Pick<RobotPart, "size" | "geometry"> &
  Partial<Pick<RobotPart, "wheelDiameter" | "wheelWidth" | "engineeringSpec">> {
  if (geometry.shape === "cylinder") {
    if (part.type === "Wheel" || part.wheelDiameter !== undefined) {
      const size: [number, number, number] = [
        geometry.diameter,
        geometry.axialWidth,
        geometry.diameter,
      ];
      return {
        geometry,
        size,
        wheelDiameter: geometry.diameter,
        wheelWidth: geometry.axialWidth,
      };
    }
    const syncedExtents = toBoundingBoxExtents(geometry);
    return {
      geometry,
      size: [syncedExtents[0], syncedExtents[1], syncedExtents[2]],
    };
  }

  const syncedEngineeringSpec =
    part.type === "Armor Plate" &&
    part.engineeringSpec?.category === "structural" &&
    part.engineeringSpec.plateThicknessM !== undefined
      ? {
          ...part.engineeringSpec,
          plateThicknessM: Math.min(
            geometry.length,
            geometry.height,
            geometry.width
          ),
          fieldProvenance: {
            ...(part.engineeringSpec.fieldProvenance ?? {}),
            plateThicknessM: {
              method: "estimated" as const,
              basis: "Synchronized from customized armor plate dimensions",
            },
          },
        }
      : undefined;

  return {
    geometry,
    size: [geometry.length, geometry.height, geometry.width],
    ...(syncedEngineeringSpec ? { engineeringSpec: syncedEngineeringSpec } : {}),
  };
}

const BUILT_IN_COMPONENT_ID_SET = new Set<string>(
  builtInHardwareComponents.map((mod) => mod.id)
);

export function snapshotRemotePartMetadata(
  catalogueId: string | undefined,
  part: RobotPart
): RobotPart {
  if (!catalogueId) return part;
  const mod = hardwareRegistry.get(catalogueId);
  if (!mod) return part;

  let nextPart = part;
  if (!BUILT_IN_COMPONENT_ID_SET.has(mod.id) && !nextPart.electricalSpec) {
    const resolved = mod.logic.resolveElectricalSpec?.(nextPart, mod.specs);
    if (resolved) {
      nextPart = {
        ...nextPart,
        electricalSpec: structuredClone(resolved),
      };
    }
  }
  if (mod.specs.pricing && !nextPart.pricing) {
    nextPart = {
      ...nextPart,
      pricing: structuredClone(mod.specs.pricing),
    };
  }
  return nextPart;
}

export function createBatteryPart(
  definition: BatteryDefinition,
  id: string,
  foundation: FoundationConfig,
  connectionId: string
): RobotPart {
  const mount = getBatteryMountingTransform(definition, foundation);
  return snapshotRemotePartMetadata(definition.id, {
    id,
    name: definition.name,
    type: "Battery",
    batteryCatalogueId: definition.id,
    position: mount.position,
    rotation: [0, 0, 0],
    size: [
      definition.dimensions.length,
      definition.dimensions.height,
      definition.dimensions.width,
    ],
    color: definition.color,
    massKg: definition.massKg,
    parentAttachmentId: connectionId,
    geometry: structuredClone(definition.geometry),
    electrical: definition.electrical
      ? structuredClone(definition.electrical)
      : undefined,
    engineeringSpec: definition.engineeringSpec
      ? structuredClone(definition.engineeringSpec)
      : undefined,
  });
}

export function createControllerPart(
  definition: ControllerDefinition,
  id: string,
  foundation: FoundationConfig,
  connectionId: string
): RobotPart {
  const mount = getControllerMountingTransform(definition, foundation);
  return snapshotRemotePartMetadata(definition.id, {
    id,
    name: definition.name,
    type: "Controller",
    controllerCatalogueId: definition.id,
    position: mount.position,
    rotation: [0, 0, 0],
    size: [
      definition.dimensions.length,
      definition.dimensions.height,
      definition.dimensions.width,
    ],
    color: definition.color,
    massKg: definition.massKg,
    parentAttachmentId: connectionId,
    geometry: structuredClone(definition.geometry),
    electrical: definition.electrical
      ? structuredClone(definition.electrical)
      : undefined,
    engineeringSpec: definition.engineeringSpec
      ? structuredClone(definition.engineeringSpec)
      : undefined,
  });
}

export function createSensorPart(
  definition: SensorDefinition,
  id: string,
  foundation: FoundationConfig,
  connectionId: string,
  existingSensorCount = 0,
  structuralParts?: readonly RobotPart[]
): RobotPart {
  const activeDeck = resolveActiveDeckSurface(foundation, structuralParts);
  const topY = activeDeck.deckWorldY + definition.dimensions.height * 0.5;

  const maxSafeX = Math.max(
    0,
    activeDeck.halfSpanU - definition.dimensions.length * 0.5 - 0.004
  );
  const frontX = Math.max(
    0,
    Math.min(
      maxSafeX,
      foundation.length * 0.5 - definition.dimensions.length * 0.5 - 0.015
    )
  );
  const rawZOffset =
    existingSensorCount === 0
      ? 0
      : (existingSensorCount % 2 === 1 ? 1 : -1) *
        Math.ceil(existingSensorCount / 2) *
        0.045;
  const maxSafeZ = Math.max(
    0,
    activeDeck.halfSpanV - definition.dimensions.width * 0.5 - 0.004
  );
  const zOffset = Math.max(-maxSafeZ, Math.min(maxSafeZ, rawZOffset));

  return snapshotRemotePartMetadata(definition.id, {
    id,
    name:
      existingSensorCount > 0
        ? `${definition.name} #${existingSensorCount + 1}`
        : definition.name,
    type: "Sensor",
    sensorCatalogueId: definition.id,
    position: [frontX, topY, zOffset],
    rotation: [0, 0, 0],
    size: [
      definition.dimensions.length,
      definition.dimensions.height,
      definition.dimensions.width,
    ],
    color: definition.color,
    massKg: definition.massKg,
    parentAttachmentId: connectionId,
    geometry: structuredClone(definition.geometry),
    electrical: definition.electrical
      ? structuredClone(definition.electrical)
      : undefined,
    engineeringSpec: definition.engineeringSpec
      ? structuredClone(definition.engineeringSpec)
      : undefined,
  });
}

function isParametricElectronicDefaultMount(
  part: RobotPart,
  connection: RobotConnection | undefined,
  foundation: FoundationConfig | null,
  structuralParts?: readonly RobotPart[]
): boolean {
  if (!foundation || !connection) return false;
  const parentId = connection.parentId ?? connection.sourceId;
  const validParentMount =
    connection.parentMountPointId === "foundation-chassis" ||
    connection.parentMountPointId === "foundation-top-center";
  if (
    connection.type !== "Mechanical" ||
    parentId !== "foundation-chassis" ||
    !validParentMount
  ) {
    return false;
  }
  if (!tupleNearlyEqual(part.rotation ?? [0, 0, 0], [0, 0, 0], 0.002)) {
    return false;
  }
  if (part.type === "Battery" && part.batteryCatalogueId) {
    const def = getBatteryCatalogue().find((b) => b.id === part.batteryCatalogueId);
    if (!def) return false;
    return tupleNearlyEqual(
      part.position,
      getBatteryMountingTransform(def, foundation, structuralParts).position,
      0.002
    );
  }
  if (part.type === "Controller" && part.controllerCatalogueId) {
    const def = getControllerCatalogue().find((c) => c.id === part.controllerCatalogueId);
    if (!def) return false;
    return tupleNearlyEqual(
      part.position,
      getControllerMountingTransform(def, foundation, structuralParts).position,
      0.002
    );
  }
  if (part.type === "Sensor" && part.sensorCatalogueId) {
    const def = getSensorCatalogue().find((s) => s.id === part.sensorCatalogueId);
    if (!def) return false;
    const expectedY =
      resolveActiveDeckSurface(foundation, structuralParts).deckWorldY +
      def.dimensions.height * 0.5;
    return Math.abs(part.position[1] - expectedY) <= 0.002;
  }
  if (isDeckAnchoredElectronicPart(part)) {
    const prevDeck = resolveActiveDeckSurface(foundation, structuralParts);
    const expectedY = prevDeck.deckWorldY + getPartBoxExtents(part)[1] * 0.5;
    return Math.abs(part.position[1] - expectedY) <= 0.002;
  }
  return false;
}

export function preserveMountedComponents(
  foundationParts: RobotPart[],
  existingParts: RobotPart[],
  foundation: FoundationConfig,
  connections: RobotConnection[],
  prevFoundation: FoundationConfig | null = null
): RobotPart[] {
  const zones = generateMotorMountZones(foundation);
  const prevZones = prevFoundation ? generateMotorMountZones(prevFoundation) : [];
  const existingById = new Map(existingParts.map((p) => [p.id, p]));
  const incomingConnectionByChildId = new Map<string, RobotConnection>();
  for (const conn of connections) {
    const cid = conn.childId ?? conn.targetId;
    if (cid && !incomingConnectionByChildId.has(cid)) {
      incomingConnectionByChildId.set(cid, conn);
    }
  }

  const patchedFoundationParts = foundationParts.map((fp) => {
    const existing = existingById.get(fp.id);
    if (!existing) return fp;
    return {
      ...fp,
      ...(existing.customMountingInterfaces
        ? { customMountingInterfaces: structuredClone(existing.customMountingInterfaces) }
        : {}),
      mountingPatterns:
        fp.mountingPatterns ??
        (existing.mountingPatterns
          ? structuredClone(existing.mountingPatterns)
          : undefined),
    };
  });

  const motors = existingParts.filter(
    (part) => part.type === "Motor" && part.mountingZoneId
  );
  const structuralMotors = existingParts.filter(
    (part) => part.type === "Motor" && !part.mountingZoneId
  );

  const positionedMotors = motors.map((motor) => {
    const zone = zones.find((item) => item.id === motor.mountingZoneId);
    const conn = incomingConnectionByChildId.get(motor.id);
    const attachedToChassis =
      !conn || (conn.parentId ?? conn.sourceId) === "foundation-chassis";
    if (!zone || !attachedToChassis) {
      return {
        ...motor,
        position: [...motor.position] as [number, number, number],
        rotation: [...motor.rotation] as [number, number, number],
      };
    }
    const prevZone = prevZones.find((item) => item.id === motor.mountingZoneId);
    const matchesPrevZone = prevZone
      ? tupleNearlyEqual(motor.position, prevZone.position, 0.002)
      : false;
    const nextPosition =
      prevZones.length === 0 || matchesPrevZone
        ? zone.position
        : ([...motor.position] as [number, number, number]);
    return {
      ...motor,
      position: nextPosition,
      rotation: [...motor.rotation] as [number, number, number],
    };
  });

  // Preserve every wheel regardless of connection kind or parent so non-root / passive wheels are never dropped.
  const wheels = existingParts.filter((part) => part.type === "Wheel");

  const preservedBatteries = existingParts
    .filter((part) => part.type === "Battery")
    .map((part) => {
      const definition = getBatteryCatalogue().find(
        (item) => item.id === part.batteryCatalogueId
      );
      const connection = incomingConnectionByChildId.get(part.id);
      if (
        definition &&
        connection &&
        isParametricElectronicDefaultMount(
          part,
          connection,
          prevFoundation,
          existingParts
        )
      ) {
        const mount = getBatteryMountingTransform(
          definition,
          foundation,
          foundationParts
        );
        return {
          ...part,
          position: mount.position,
          rotation: [0, 0, 0] as [number, number, number],
          parentAttachmentId: connection.id,
        };
      }
      return part;
    });

  const preservedControllers = existingParts
    .filter((part) => part.type === "Controller")
    .map((part) => {
      const definition = getControllerCatalogue().find(
        (item) => item.id === part.controllerCatalogueId
      );
      const connection = incomingConnectionByChildId.get(part.id);
      if (
        definition &&
        connection &&
        isParametricElectronicDefaultMount(
          part,
          connection,
          prevFoundation,
          existingParts
        )
      ) {
        const mount = getControllerMountingTransform(
          definition,
          foundation,
          foundationParts
        );
        return {
          ...part,
          position: mount.position,
          rotation: [0, 0, 0] as [number, number, number],
          parentAttachmentId: connection.id,
        };
      }
      return part;
    });

  const preservedSensors = existingParts
    .filter((part) => part.type === "Sensor")
    .map((part) => {
      const definition = getSensorCatalogue().find(
        (item) => item.id === part.sensorCatalogueId
      );
      const connection = incomingConnectionByChildId.get(part.id);
      if (
        definition &&
        connection &&
        isParametricElectronicDefaultMount(
          part,
          connection,
          prevFoundation,
          existingParts
        )
      ) {
        const nextY =
          resolveActiveDeckSurface(foundation, foundationParts).deckWorldY +
          definition.dimensions.height * 0.5;
        return {
          ...part,
          position: [part.position[0], nextY, part.position[2]] as [
            number,
            number,
            number,
          ],
          rotation: [0, 0, 0] as [number, number, number],
          parentAttachmentId: connection.id,
        };
      }
      return part;
    });

  const preservedDeckElectronics = existingParts
    .filter(
      (part) =>
        isDeckAnchoredElectronicPart(part) &&
        part.type !== "Battery" &&
        part.type !== "Controller" &&
        part.type !== "Sensor"
    )
    .map((part) => {
      const connection = incomingConnectionByChildId.get(part.id);
      if (
        connection &&
        isParametricElectronicDefaultMount(
          part,
          connection,
          prevFoundation,
          existingParts
        )
      ) {
        const nextY =
          resolveActiveDeckSurface(foundation, foundationParts).deckWorldY +
          getPartBoxExtents(part)[1] * 0.5;
        return {
          ...part,
          position: [part.position[0], nextY, part.position[2]] as [
            number,
            number,
            number,
          ],
          parentAttachmentId: connection.id,
        };
      }
      return part;
    });

  const existingCustomStructural = existingParts.filter(
    (part) =>
      part.id !== "foundation-chassis" &&
      part.id !== "foundation-top-plate" &&
      part.id !== "foundation-front-cover" &&
      !part.foundationMemberRole &&
      part.type !== "Motor" &&
      part.type !== "Wheel" &&
      !isDeckAnchoredElectronicPart(part)
  );

  return [
    ...patchedFoundationParts,
    ...positionedMotors,
    ...structuralMotors,
    ...wheels,
    ...preservedBatteries,
    ...preservedControllers,
    ...preservedSensors,
    ...preservedDeckElectronics,
    ...existingCustomStructural,
  ];
}

export function remapFoundationConnections(
  connections: RobotConnection[],
  parts: RobotPart[],
  foundation: FoundationConfig,
  prevFoundation: FoundationConfig | null = null,
  prevParts?: readonly RobotPart[]
): RobotConnection[] {
  const zones = generateMotorMountZones(foundation);
  const partsById = new Map(parts.map((p) => [p.id, p]));
  const prevById = prevParts
    ? new Map(prevParts.map((p) => [p.id, p]))
    : partsById;

  return connections.map((connection) => {
    if (connection.type !== "Mechanical") return connection;
    if (connection.id.startsWith("conn-foundation-")) return connection;

    const parentId = connection.parentId ?? connection.sourceId;
    const childId = connection.childId ?? connection.targetId;
    const childPart = partsById.get(childId);
    if (!childPart) return connection;

    if (isPropellerPart(childPart)) {
      return connection;
    }

    if (
      isMultirotorFoundation(foundation) &&
      parentId === "foundation-chassis" &&
      connection.parentMountPointId &&
      (connection.parentMountPointId.startsWith("arm-tip-") ||
        connection.parentMountPointId.startsWith("arm-zip-"))
    ) {
      const chassisPart = partsById.get("foundation-chassis");
      if (chassisPart) {
        const parentIfaces = resolvePartMountingInterfaces(chassisPart, foundation);
        const childIfaces = resolvePartMountingInterfaces(childPart, foundation);
        const parentIface = parentIfaces.find(
          (i) => i.id === connection.parentMountPointId
        );
        const childIface =
          childIfaces.find((i) => i.id === connection.childMountPointId) ??
          childIfaces[0];
        if (parentIface && childIface) {
          const attached = computeAttachedChildTransform(
            chassisPart,
            parentIface,
            childPart,
            childIface
          );
          return {
            ...connection,
            relativePosition: attached.relativePosition,
            relativeRotation: attached.relativeRotation,
          };
        }
      }
    }

    if (childPart.type === "Battery") {
      const prevChild = prevById.get(childId) ?? childPart;
      const definition = getBatteryCatalogue().find(
        (battery) => battery.id === childPart.batteryCatalogueId
      );
      if (
        !definition ||
        !isParametricElectronicDefaultMount(
          prevChild,
          connection,
          prevFoundation,
          prevParts
        )
      ) {
        return connection;
      }
      const mount = getBatteryMountingTransform(definition, foundation, parts);
      return {
        ...connection,
        relativePosition: mount.relativePosition,
        relativeRotation: [0, 0, 0],
        childMountPointId: `battery-mount:${childId}`,
      };
    }

    if (childPart.type === "Controller") {
      const prevChild = prevById.get(childId) ?? childPart;
      const definition = getControllerCatalogue().find(
        (controller) =>
          controller.id === childPart.controllerCatalogueId
      );
      if (
        !definition ||
        !isParametricElectronicDefaultMount(
          prevChild,
          connection,
          prevFoundation,
          prevParts
        )
      ) {
        return connection;
      }
      const mount = getControllerMountingTransform(definition, foundation, parts);
      return {
        ...connection,
        relativePosition: mount.relativePosition,
        relativeRotation: [0, 0, 0],
        childMountPointId: `controller-mount:${childId}`,
      };
    }

    if (childPart.type === "Sensor") {
      const prevChild = prevById.get(childId) ?? childPart;
      const definition = getSensorCatalogue().find(
        (sensor) => sensor.id === childPart.sensorCatalogueId
      );
      if (
        !definition ||
        !isParametricElectronicDefaultMount(
          prevChild,
          connection,
          prevFoundation,
          prevParts
        )
      ) {
        return connection;
      }
      const relY =
        resolveFoundationDeckTopRelY(foundation, parts) +
        definition.dimensions.height * 0.5;
      const curRel = connection.relativePosition ?? [0, relY, 0];
      return {
        ...connection,
        relativePosition: [curRel[0], relY, curRel[2]],
        relativeRotation: [0, 0, 0],
        childMountPointId: `sensor-mount:${childId}`,
      };
    }

    if (isDeckAnchoredElectronicPart(childPart)) {
      const prevChild = prevById.get(childId) ?? childPart;
      if (
        !isParametricElectronicDefaultMount(
          prevChild,
          connection,
          prevFoundation,
          prevParts
        )
      ) {
        return connection;
      }
      const relY =
        resolveFoundationDeckTopRelY(foundation, parts) +
        getPartBoxExtents(childPart)[1] * 0.5;
      const curRel = connection.relativePosition ?? [0, relY, 0];
      return {
        ...connection,
        relativePosition: [curRel[0], relY, curRel[2]],
      };
    }

    if (childPart.type !== "Motor") {
      // Preserve parent-relative transforms for brackets, plates, bumpers, and custom parts.
      return connection;
    }

    if (parentId !== "foundation-chassis") return connection;
    const motor = childPart;
    const zone = zones.find((item) => item.id === motor.mountingZoneId);
    if (!zone) return connection;
    if (!tupleNearlyEqual(motor.position, zone.position, 0.002)) {
      return connection;
    }

    const chassisPart = partsById.get("foundation-chassis");
    if (chassisPart) {
      const rel = computeRelativeTransformBetweenParts(
        chassisPart,
        zone.position,
        motor.rotation ?? zone.rotation
      );
      return {
        ...connection,
        relativePosition: [...rel.relativePosition],
        relativeRotation: [...rel.relativeRotation],
        childMountPointId: `motor-mount:${childId}`,
      };
    }

    const relativeRotation = computeRelativeEulerRotation(
      [0, 0, 0],
      motor.rotation ?? zone.rotation
    );
    return {
      ...connection,
      relativePosition: [
        zone.position[0],
        zone.position[1] - foundation.height * 0.5,
        zone.position[2],
      ],
      relativeRotation,
      childMountPointId: `motor-mount:${childId}`,
    };
  });
}

export function captureAssemblySnapshot(state: RobotStore): AssemblyHistorySnapshot {
  return {
    parts: structuredClone(state.parts),
    connections: structuredClone(state.connections),
    electricalConnections: structuredClone(state.electricalConnections ?? []),
    foundation: state.foundation ? structuredClone(state.foundation) : null,
    foundationId: state.foundationId,
    drivetrain: structuredClone(state.drivetrain),
    hiddenPartIds: [...state.hiddenPartIds],
    stage: state.stage,
  };
}

export function finalizeFoundationRebuild(
  state: RobotStore,
  foundation: FoundationConfig,
  foundationParts: RobotPart[],
  builtConnections: RobotConnection[]
): Partial<RobotStore> {
  const builtChildIds = new Set(
    builtConnections.map((c) => c.childId ?? c.targetId)
  );
  const nonFoundationBuiltConnections = state.connections.filter((c) => {
    const cid = c.childId ?? c.targetId;
    if (
      c.id.startsWith("conn-foundation-member-") ||
      c.id === "conn-foundation-top-plate" ||
      c.id === "conn-foundation-front-cover"
    ) {
      return false;
    }
    if (builtChildIds.has(cid)) return false;
    if (cid === "foundation-top-plate" || cid === "foundation-front-cover") {
      return false;
    }
    return true;
  });
  const mergedConnections = [...builtConnections, ...nonFoundationBuiltConnections];
  const preservedParts = preserveMountedComponents(
    foundationParts,
    state.parts,
    foundation,
    mergedConnections,
    state.foundation
  );
  const remappedConnections = remapFoundationConnections(
    mergedConnections,
    preservedParts,
    foundation,
    state.foundation,
    state.parts
  );
  const sanitized = sanitizeAssemblyGraph({
    parts: preservedParts,
    connections: remappedConnections,
    electricalConnections: state.electricalConnections,
    foundation,
    foundationId: "foundation-chassis",
    drivetrain: state.drivetrain,
    hiddenPartIds: state.hiddenPartIds,
    selectedId: state.selectedId ?? "foundation-chassis",
    selectedWheelMotorId: state.selectedWheelMotorId,
    selectedElectricalConnectionId: state.selectedElectricalConnectionId,
    selectedElectricalPinId: state.selectedElectricalPinId,
  });
  return {
    ...sanitized,
    parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
  };
}

export function createStructuralPartFromDefinition(
  definition: StructuralDefinition,
  id: string,
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  parentAttachmentId?: string
): RobotPart {
  return {
    id,
    name: definition.name,
    type: definition.componentType,
    structuralCatalogueId: definition.id,
    structuralCategory: definition.category,
    structuralVisualShape: definition.visualShape,
    position,
    rotation,
    size: [
      definition.dimensions.length,
      definition.dimensions.height,
      definition.dimensions.width,
    ],
    color: definition.color,
    mass: definition.massKg,
    massKg: definition.massKg,
    parentAttachmentId,
    geometry: structuredClone(definition.geometry),
    engineeringSpec: structuredClone(definition.engineeringSpec),
  };
}

export function collectStoreMeshAssetIds(state: {
  readonly parts: readonly RobotPart[];
  readonly foundation: FoundationConfig | null;
  readonly historyPast?: readonly AssemblyHistorySnapshot[];
  readonly historyFuture?: readonly AssemblyHistorySnapshot[];
  readonly activeTransformPreview?: {
    readonly baselineSnapshot: AssemblyHistorySnapshot;
  } | null;
}): Set<string> {
  const ids = new Set<string>();
  collectSnapshotMeshAssetIds(state.parts, state.foundation, ids);
  for (const snap of state.historyPast ?? []) {
    collectSnapshotMeshAssetIds(snap.parts, snap.foundation, ids);
  }
  for (const snap of state.historyFuture ?? []) {
    collectSnapshotMeshAssetIds(snap.parts, snap.foundation, ids);
  }
  if (state.activeTransformPreview) {
    collectSnapshotMeshAssetIds(
      state.activeTransformPreview.baselineSnapshot.parts,
      state.activeTransformPreview.baselineSnapshot.foundation,
      ids
    );
  }
  return ids;
}

export function tupleNearlyEqual(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  eps = 1e-6
): boolean {
  return (
    Math.abs(a[0] - b[0]) <= eps &&
    Math.abs(a[1] - b[1]) <= eps &&
    Math.abs(a[2] - b[2]) <= eps
  );
}

/**
- Restore an assembly history snapshot into sanitized, transform-synchronized store fields.
 */
export function restoreAssemblySnapshot(
  state: RobotStore,
  snapshot: AssemblyHistorySnapshot
) {
  const sanitized = sanitizeAssemblyGraph({
    parts: structuredClone(snapshot.parts),
    connections: structuredClone(snapshot.connections),
    electricalConnections: structuredClone(snapshot.electricalConnections ?? []),
    foundation: snapshot.foundation ? structuredClone(snapshot.foundation) : null,
    foundationId: snapshot.foundationId,
    drivetrain: structuredClone(snapshot.drivetrain),
    hiddenPartIds: [...snapshot.hiddenPartIds],
    selectedId: state.selectedId,
    selectedWheelMotorId: state.selectedWheelMotorId,
    selectedElectricalConnectionId: state.selectedElectricalConnectionId,
    selectedElectricalPinId: state.selectedElectricalPinId,
    stage: snapshot.stage ?? state.stage,
  });
  return {
    ...sanitized,
    parts: syncAssemblyTransforms(sanitized.parts, sanitized.connections),
  };
}

/**
- Ensures motor output shaft (+X local) faces laterally (±Z) outward for differential drive.
 */
export function resolveMotorShaftOutwardRotation(
  parentRotation: readonly [number, number, number],
  attachedWorldPosition: readonly [number, number, number],
  attachedWorldRotation: readonly [number, number, number],
  attachedRelativeRotation: readonly [number, number, number]
): {
  worldRotation: [number, number, number];
  relativeRotation: [number, number, number];
} {
  const shaftWorld = new Vector3(1, 0, 0).applyEuler(
    new Euler(...attachedWorldRotation, "XYZ")
  );
  let worldRotation = [...attachedWorldRotation] as [number, number, number];
  let relativeRotation = [...attachedRelativeRotation] as [number, number, number];
  if (Math.abs(shaftWorld.z) < 0.7) {
    const outwardYaw =
      attachedWorldPosition[2] >= 0 ? -Math.PI / 2 : Math.PI / 2;
    worldRotation = [0, outwardYaw, 0];
    relativeRotation = computeRelativeEulerRotation(parentRotation, worldRotation);
  }
  return { worldRotation, relativeRotation };
}

/**
- Places a new RobotPart onto a target parent (defaulting to foundation-chassis),
- resolving interface attachment or staggered deck coordinates, and synchronizes transforms.
 */
export function mountPartOnAssemblyParent(params: {
  readonly state: Pick<RobotStore, "parts" | "connections" | "foundation">;
  readonly draftPart: RobotPart;
  readonly parentId?: string;
  readonly parentInterfaceId?: string;
  readonly childInterfaceId?: string;
  readonly explicitPosition?: readonly [number, number, number];
}): {
  readonly parts: RobotPart[];
  readonly connections: RobotConnection[];
  readonly mountedPartId: string;
} {
  const {
    state,
    draftPart,
    parentId,
    parentInterfaceId,
    childInterfaceId,
    explicitPosition,
  } = params;
  const foundationPart = state.parts.find((p) => p.id === "foundation-chassis");
  const preferredParentId =
    parentId ?? (foundationPart ? "foundation-chassis" : undefined);
  const parentPart = preferredParentId
    ? state.parts.find((p) => p.id === preferredParentId)
    : undefined;

  let nextPart = draftPart;
  let nextConnections = state.connections;

  if (parentPart) {
    const parentIfaces = resolvePartMountingInterfaces(
      parentPart,
      state.foundation
    );
    const childIfaces = resolvePartMountingInterfaces(
      nextPart,
      state.foundation
    );
    const chosenParentIface = parentInterfaceId
      ? parentIfaces.find((i) => i.id === parentInterfaceId)
      : parentIfaces.find((i) => i.kind === "foundation-deck") ?? parentIfaces[0];
    const chosenChildIface = childInterfaceId
      ? childIfaces.find((i) => i.id === childInterfaceId) ?? childIfaces[0]
      : childIfaces[0];

    let relPos: [number, number, number];
    let relRot: [number, number, number];

    const isElectronicsDraft = isDeckAnchoredElectronicPart(nextPart);
    const activeDeck =
      parentPart.id === "foundation-chassis" && state.foundation
        ? resolveActiveDeckSurface(state.foundation, state.parts)
        : null;
    const isTopCenterDeckMount =
      parentPart.id === "foundation-chassis" &&
      Boolean(activeDeck) &&
      (!parentInterfaceId || parentInterfaceId === "foundation-top-center");

    if (isTopCenterDeckMount && activeDeck && !explicitPosition && isElectronicsDraft) {
      const partExtents = getPartBoxExtents(nextPart);
      const safeWorldRotation: [number, number, number] = [
        0,
        nextPart.rotation[1],
        0,
      ];
      const descriptor = state.foundation
        ? getFoundationGeometryDescriptor(state.foundation, state.parts)
        : null;
      const edgeInset =
        state.foundation?.includeTopPlate && descriptor
          ? descriptor.topPlateBoltRadius + 0.002
          : descriptor && !descriptor.hasProceduralMembers
            ? descriptor.baseDeckEdgeRail.width + 0.002
            : 0.002;
      const maxX = Math.max(
        0,
        activeDeck.halfSpanU - partExtents[0] * 0.5 - edgeInset
      );
      const maxZ = Math.max(
        0,
        activeDeck.halfSpanV - partExtents[2] * 0.5 - edgeInset
      );
      const clampedX = Math.max(-maxX, Math.min(maxX, nextPart.position[0]));
      const clampedZ = Math.max(-maxZ, Math.min(maxZ, nextPart.position[2]));
      const seatedPos: [number, number, number] = [
        clampedX,
        Number((activeDeck.deckWorldY + partExtents[1] * 0.5).toFixed(4)),
        clampedZ,
      ];
      const rel = computeRelativeTransformBetweenParts(
        parentPart,
        seatedPos,
        safeWorldRotation
      );
      relPos = rel.relativePosition;
      relRot = rel.relativeRotation;
      nextPart = {
        ...nextPart,
        position: seatedPos,
        rotation: safeWorldRotation,
      };
    } else if (
      chosenParentIface &&
      !explicitPosition &&
      (parentPart.id !== "foundation-chassis" || Boolean(parentInterfaceId))
    ) {
      const attachedTransform = computeAttachedChildTransform(
        parentPart,
        chosenParentIface,
        nextPart,
        chosenChildIface
      );
      const isHorizontalDeck =
        parentPart.id === "foundation-chassis" &&
        (chosenParentIface.kind === "foundation-deck" ||
          chosenParentIface.id.includes("top")) &&
        Math.abs(chosenParentIface.rotation[0]) < 0.1 &&
        Math.abs(chosenParentIface.rotation[2]) < 0.1;
      const worldRotation: [number, number, number] =
        isElectronicsDraft && isHorizontalDeck
          ? [0, attachedTransform.worldRotation[1], 0]
          : attachedTransform.worldRotation;
      if (isElectronicsDraft && isHorizontalDeck) {
        const rel = computeRelativeTransformBetweenParts(
          parentPart,
          attachedTransform.worldPosition,
          worldRotation
        );
        relPos = [...rel.relativePosition];
        relRot = [...rel.relativeRotation];
      } else {
        relPos = attachedTransform.relativePosition;
        relRot = attachedTransform.relativeRotation;
      }
      nextPart = {
        ...nextPart,
        position: attachedTransform.worldPosition,
        rotation: worldRotation,
      };
    } else {
      const isHorizontalDeckFallback =
        parentPart.id === "foundation-chassis" &&
        (!chosenParentIface ||
          ((chosenParentIface.kind === "foundation-deck" ||
            chosenParentIface.id.includes("top")) &&
            Math.abs(chosenParentIface.rotation[0]) < 0.1 &&
            Math.abs(chosenParentIface.rotation[2]) < 0.1));
      const safeWorldRotation: [number, number, number] =
        isElectronicsDraft && isHorizontalDeckFallback
          ? [0, nextPart.rotation[1], 0]
          : nextPart.rotation;
      nextPart =
        safeWorldRotation !== nextPart.rotation
          ? { ...nextPart, rotation: safeWorldRotation }
          : nextPart;
      const rel = computeRelativeTransformBetweenParts(
        parentPart,
        nextPart.position,
        nextPart.rotation
      );
      relPos = rel.relativePosition;
      relRot = rel.relativeRotation;
    }

    const connectionId = `conn-${nextPart.id}`;
    nextPart = {
      ...nextPart,
      parentAttachmentId: connectionId,
    };
    nextConnections = [
      ...state.connections,
      {
        id: connectionId,
        sourceId: parentPart.id,
        targetId: nextPart.id,
        type: "Mechanical",
        parentId: parentPart.id,
        childId: nextPart.id,
        parentMountPointId: chosenParentIface?.id ?? "foundation-top-center",
        childMountPointId: chosenChildIface?.id ?? "component-base",
        relativePosition: relPos,
        relativeRotation: relRot,
      },
    ];
  }

  const syncedParts = syncAssemblyTransforms(
    [...state.parts, nextPart],
    nextConnections
  );
  return {
    parts: syncedParts,
    connections: nextConnections,
    mountedPartId: nextPart.id,
  };
}