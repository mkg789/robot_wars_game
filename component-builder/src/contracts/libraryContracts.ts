import type {
  BatterySpecsProfile,
  CommunicationModuleSpecsProfile,
  ComponentEnvelopeGeometry,
  ControllerSpecsProfile,
  DeclarativeLogicConfig,
  ElectricalConnectorSpec,
  ElectricalPinSpec,
  HardwareCategory,
  HardwareDimensions,
  MotorDriverSpecsProfile,
  MotorSpecsProfile,
  MountingHoleSpec,
  ProvenanceMeta,
  SensorSpecsProfile,
  StructuralSpecsProfile,
  WheelSpecsProfile,
} from "./hardwareContracts";
import type {
  ImportedMeshTransform,
  MeshUnit,
  ProceduralPrimitiveNode,
} from "./packageSchema";

export const DEFAULT_HARDWARE_LIBRARY_URL = "http://127.0.0.1:4180" as const;

export type LibraryLifecycleStatus = "draft" | "published" | "archived";

/**
 * Canonical payload expected by Hardware Library `/api/v1/components`.
 * Composed strictly from Component Builder's canonical contract types.
 */
export interface CanonicalLibraryPayload {
  readonly id: string;
  readonly version: string;
  readonly legacyIds: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly description: string;
  readonly datasheetUrl?: string;
  readonly tags: readonly string[];
  readonly provenance: ProvenanceMeta;
  readonly assumptions: readonly string[];
  readonly mechanical: {
    readonly dimensions: HardwareDimensions;
    readonly massKg: number;
    readonly geometry: ComponentEnvelopeGeometry;
    readonly mountingHoles: readonly MountingHoleSpec[];
  };
  readonly electrical: {
    readonly nominalVoltageV?: number;
    readonly minVoltageV?: number;
    readonly maxVoltageV?: number;
    readonly maxContinuousCurrentA?: number;
    readonly peakCurrentA?: number;
    readonly connectors: readonly ElectricalConnectorSpec[];
    readonly pins: readonly ElectricalPinSpec[];
    readonly controllerProfile?: ControllerSpecsProfile;
    readonly sensorProfile?: SensorSpecsProfile;
    readonly motorProfile?: MotorSpecsProfile;
    readonly wheelProfile?: WheelSpecsProfile;
    readonly batteryProfile?: BatterySpecsProfile;
    readonly motorDriverProfile?: MotorDriverSpecsProfile;
    readonly communicationProfile?: CommunicationModuleSpecsProfile;
    readonly structuralProfile?: StructuralSpecsProfile;
  };
  readonly graphics: {
    readonly modelKind: "procedural" | "stl" | "gltf";
    readonly primaryColor: string;
    readonly primitives: readonly ProceduralPrimitiveNode[];
    readonly meshUnit?: MeshUnit;
    readonly meshTransform?: ImportedMeshTransform;
    readonly textureIds: readonly string[];
  };
  readonly logic: DeclarativeLogicConfig;
}

export type UpdateLibraryPayload = Omit<CanonicalLibraryPayload, "id">;

export interface LibraryStoredAssetDescriptor {
  readonly assetId: string;
  readonly componentId: string;
  readonly fileName: string;
  readonly kind: string;
  readonly mimeType: string;
  readonly byteLength: number;
  readonly sha256: string;
  readonly createdAt: string;
  readonly downloadUrl: string;
}

export interface LibraryPublishedSnapshot {
  readonly contractVersion?: string;
  readonly schemaVersion: string;
  readonly componentId: string;
  readonly version: string;
  readonly revision: number;
  readonly releaseNotes?: string;
  readonly publishedAt: string;
  readonly checksumSha256: string;
  readonly component: CanonicalLibraryPayload;
  readonly assets: readonly LibraryStoredAssetDescriptor[];
}

export interface LibraryComponentSummary {
  readonly id: string;
  readonly legacyIds: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly status: LibraryLifecycleStatus;
  readonly latestDraftVersion: string;
  readonly latestPublishedVersion: string | null;
  readonly latestPublishedRevision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
}

export interface LibraryComponentDetail extends LibraryComponentSummary {
  readonly contractVersion?: string;
  readonly draft: CanonicalLibraryPayload;
  readonly published: LibraryPublishedSnapshot | null;
  readonly assets: readonly LibraryStoredAssetDescriptor[];
}

export interface LibraryComponentsListResponse {
  readonly contractVersion: string;
  readonly items: readonly LibraryComponentSummary[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export interface LibraryVersionsListResponse {
  readonly contractVersion: string;
  readonly componentId: string;
  readonly versions: readonly LibraryPublishedSnapshot[];
}

export interface LibraryHealthResponse {
  readonly status: string;
  readonly contractVersion: string;
  readonly timestamp: string;
}
