import {
  COMPONENT_BUILDER_CONTRACT_VERSION,
  PROJECT_DOCUMENT_VERSION,
  RWCOMP_SCHEMA_VERSION,
  type BatterySpecsProfile,
  type CommunicationModuleSpecsProfile,
  type ComponentEnvelopeGeometry,
  type ControllerSpecsProfile,
  type DeclarativeLogicConfig,
  type ElectricalConnectorSpec,
  type ElectricalPinSpec,
  type ElectricalProfileSummary,
  type HardwareAssetManifest,
  type HardwareCategory,
  type HardwareComponentSpecs,
  type HardwareDimensions,
  type MotorDriverSpecsProfile,
  type MotorSpecsProfile,
  type MountingHoleSpec,
  type ProvenanceMeta,
  type SensorSpecsProfile,
  type StructuralSpecsProfile,
  type WheelSpecsProfile,
} from "./hardwareContracts";

export type PrimitiveShapeKind =
  | "box"
  | "cylinder"
  | "rounded-box"
  | "pin-header"
  | "mounting-hole";

export interface ProceduralPrimitiveNode {
  readonly nodeId: string;
  readonly label: string;
  readonly shape: PrimitiveShapeKind;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly dimensions: readonly [number, number, number];
  readonly color: string;
  readonly metalness: number;
  readonly roughness: number;
}

export interface ProceduralModelDescriptor {
  readonly version: typeof RWCOMP_SCHEMA_VERSION;
  readonly primitives: readonly ProceduralPrimitiveNode[];
}

export type MeshUnit = "mm" | "cm" | "m" | "in";

export interface ImportedMeshTransform {
  readonly position: readonly [number, number, number];
  readonly rotationDeg: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}

export interface ComponentAssetEntry {
  readonly assetId: string;
  readonly fileName: string;
  readonly kind: "mesh-stl" | "mesh-gltf" | "texture" | "thumbnail";
  readonly mimeType: string;
  readonly byteLength: number;
}

export interface ComponentIdentity {
  readonly id: string;
  readonly version: string;
  readonly legacyIds: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly description: string;
  readonly datasheetUrl: string;
  readonly tags: readonly string[];
  readonly provenance: ProvenanceMeta;
  readonly assumptions: readonly string[];
}

export interface ComponentSpecifications {
  readonly dimensions: HardwareDimensions;
  readonly massKg: number;
  readonly geometry: ComponentEnvelopeGeometry;
  readonly nominalVoltageV?: number;
  readonly minVoltageV?: number;
  readonly maxVoltageV?: number;
  readonly maxContinuousCurrentA?: number;
  readonly peakCurrentA?: number;
  readonly connectors: readonly ElectricalConnectorSpec[];
  readonly pins: readonly ElectricalPinSpec[];
  readonly mountingHoles: readonly MountingHoleSpec[];
  readonly controllerProfile?: ControllerSpecsProfile;
  readonly sensorProfile?: SensorSpecsProfile;
  readonly motorProfile?: MotorSpecsProfile;
  readonly wheelProfile?: WheelSpecsProfile;
  readonly batteryProfile?: BatterySpecsProfile;
  readonly motorDriverProfile?: MotorDriverSpecsProfile;
  readonly communicationProfile?: CommunicationModuleSpecsProfile;
  readonly structuralProfile?: StructuralSpecsProfile;
}

export interface ComponentModelState {
  readonly modelKind: HardwareAssetManifest["modelKind"];
  readonly primaryColor: string;
  readonly primitives: readonly ProceduralPrimitiveNode[];
  readonly importedMeshAssetId?: string;
  readonly meshUnit: MeshUnit;
  readonly meshTransform: ImportedMeshTransform;
  readonly assets: readonly ComponentAssetEntry[];
}

export interface ComponentLogicState {
  readonly config: DeclarativeLogicConfig;
  readonly simulationSupported: boolean;
  readonly electricalSupported: boolean;
  readonly notes: string;
}

export interface ComponentValidationStatus {
  readonly lastValidatedAt: string | null;
  readonly errorCount: number;
  readonly warningCount: number;
}

export interface ComponentLibraryBinding {
  readonly libraryBaseUrl: string;
  readonly remoteComponentId: string;
  readonly lastSyncedStatus: "draft" | "published" | "archived";
  readonly lastPublishedVersion: string | null;
  readonly lastPublishedRevision: number;
  readonly lastSyncedAt: string;
}

/**
 * Normalized authoring document edited by Zustand slices and persisted as JSON.
 */
export interface ComponentProjectDocument {
  readonly schemaVersion: typeof PROJECT_DOCUMENT_VERSION;
  readonly projectId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly templateCategory: HardwareCategory;
  readonly identity: ComponentIdentity;
  readonly specifications: ComponentSpecifications;
  readonly model: ComponentModelState;
  readonly logic: ComponentLogicState;
  readonly validation: ComponentValidationStatus;
  readonly libraryBinding?: ComponentLibraryBinding;
}

export interface ComponentPackageManifest {
  readonly schemaVersion: typeof RWCOMP_SCHEMA_VERSION;
  readonly packageType: "robot-wars-component";
  readonly id: string;
  readonly version: string;
  readonly legacyIds?: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly description: string;
  readonly specsRef: "specs.json";
  readonly logicRef: "logic.json";
  readonly graphics: {
    readonly modelKind: HardwareAssetManifest["modelKind"];
    readonly modelRef?: "model.json";
    readonly meshFile?: string;
    readonly meshUnit?: MeshUnit;
    readonly meshTransform?: ImportedMeshTransform;
    readonly textureFiles?: readonly string[];
    readonly tags?: readonly string[];
  };
  readonly compatibility: {
    readonly minRobotWarsContractVersion: typeof COMPONENT_BUILDER_CONTRACT_VERSION;
    readonly simulationSupported: boolean;
    readonly electricalSupported: boolean;
  };
}

export interface ComponentPackageBundle {
  readonly manifest: ComponentPackageManifest;
  readonly specs: HardwareComponentSpecs;
  readonly logic: DeclarativeLogicConfig;
  readonly model?: ProceduralModelDescriptor;
}

const CATEGORY_TO_ELECTRICAL_TYPE: Readonly<
  Record<HardwareCategory, ElectricalProfileSummary["componentType"]>
> = {
  controllers: "controller",
  sensors: "sensor",
  motors: "motor",
  wheels: "structural",
  batteries: "battery",
  "motor-drivers": "motor-driver",
  "communication-modules": "communication",
  "structural-components": "structural",
};

export function deriveHardwareComponentSpecs(
  doc: ComponentProjectDocument
): HardwareComponentSpecs {
  const { identity, specifications, model } = doc;
  const electricalSummary: ElectricalProfileSummary | undefined =
    specifications.nominalVoltageV !== undefined ||
    specifications.pins.length > 0 ||
    specifications.connectors.length > 0
      ? {
          componentType: CATEGORY_TO_ELECTRICAL_TYPE[identity.category],
          nominalVoltageV: specifications.nominalVoltageV ?? 0,
          minVoltageV: specifications.minVoltageV,
          maxVoltageV: specifications.maxVoltageV,
          maxContinuousCurrentA: specifications.maxContinuousCurrentA,
          peakCurrentA: specifications.peakCurrentA,
          connectors: specifications.connectors,
          pins: specifications.pins,
        }
      : undefined;

  return {
    id: identity.id,
    legacyIds:
      identity.legacyIds.length > 0 ? [...identity.legacyIds] : undefined,
    name: identity.name,
    description: identity.description,
    category: identity.category,
    subcategory: identity.subcategory,
    dimensions: { ...specifications.dimensions },
    massKg: specifications.massKg,
    color: model.primaryColor,
    geometry: { ...specifications.geometry },
    provenance: { ...identity.provenance },
    datasheetUrl: identity.datasheetUrl || undefined,
    assumptions:
      identity.assumptions.length > 0 ? [...identity.assumptions] : undefined,
    mountingHoles:
      specifications.mountingHoles.length > 0
        ? specifications.mountingHoles.map((hole) => ({ ...hole }))
        : undefined,
    electricalSummary,
    controllerProfile: specifications.controllerProfile,
    sensorProfile: specifications.sensorProfile,
    motorProfile: specifications.motorProfile,
    wheelProfile: specifications.wheelProfile,
    batteryProfile: specifications.batteryProfile,
    motorDriverProfile: specifications.motorDriverProfile,
    communicationProfile: specifications.communicationProfile,
    structuralProfile: specifications.structuralProfile,
  };
}

export function toComponentPackageBundle(
  doc: ComponentProjectDocument
): ComponentPackageBundle {
  const { identity, model, logic } = doc;
  const importedAsset = model.assets.find(
    (entry) => entry.assetId === model.importedMeshAssetId
  );
  const textureFiles = model.assets
    .filter((entry) => entry.kind === "texture")
    .map((entry) => `assets/${entry.fileName}`);

  const manifest: ComponentPackageManifest = {
    schemaVersion: RWCOMP_SCHEMA_VERSION,
    packageType: "robot-wars-component",
    id: identity.id,
    version: identity.version,
    legacyIds:
      identity.legacyIds.length > 0 ? [...identity.legacyIds] : undefined,
    name: identity.name,
    category: identity.category,
    subcategory: identity.subcategory,
    description: identity.description,
    specsRef: "specs.json",
    logicRef: "logic.json",
    graphics: {
      modelKind: model.modelKind,
      modelRef: model.modelKind === "procedural" ? "model.json" : undefined,
      meshFile: importedAsset ? `assets/${importedAsset.fileName}` : undefined,
      meshUnit: model.modelKind !== "procedural" ? model.meshUnit : undefined,
      meshTransform:
        model.modelKind !== "procedural" ? model.meshTransform : undefined,
      textureFiles: textureFiles.length > 0 ? textureFiles : undefined,
      tags: identity.tags.length > 0 ? [...identity.tags] : undefined,
    },
    compatibility: {
      minRobotWarsContractVersion: COMPONENT_BUILDER_CONTRACT_VERSION,
      simulationSupported: logic.simulationSupported,
      electricalSupported: logic.electricalSupported,
    },
  };

  return {
    manifest,
    specs: deriveHardwareComponentSpecs(doc),
    logic: logic.config,
    model:
      model.modelKind === "procedural"
        ? {
            version: RWCOMP_SCHEMA_VERSION,
            primitives: model.primitives.map((node) => ({ ...node })),
          }
        : undefined,
  };
}
