import type { StateCreator } from "zustand";
import {
  type BatterySpecsProfile,
  type CommunicationModuleSpecsProfile,
  type ComponentAssetEntry,
  type ComponentEnvelopeGeometry,
  type ComponentIdentity,
  type ComponentModelState,
  type ComponentProjectDocument,
  type ControllerSpecsProfile,
  type DeclarativeLogicConfig,
  type ElectricalConnectorSpec,
  type ElectricalPinSpec,
  type HardwareCategory,
  type HardwareDimensions,
  type ImportedMeshTransform,
  type LibraryComponentDetail,
  type LibraryComponentSummary,
  type LibraryLifecycleStatus,
  type LibraryPublishedSnapshot,
  type MeshUnit,
  type MotorDriverSpecsProfile,
  type MotorSpecsProfile,
  type MountingHoleSpec,
  type ProceduralPrimitiveNode,
  type SensorSpecsProfile,
  type StructuralSpecsProfile,
  type ValidationReport,
  type WheelSpecsProfile,
} from "../contracts";
import { validateComponentDocument } from "../domain/validation";
import type { StoredDraftSummary } from "../persistence/indexedDbAdapter";

export const MAX_UNDO_HISTORY = 50;

export type PersistenceStatus = "idle" | "saving" | "saved" | "error";

export type WorkspaceSection =
  | "identity"
  | "specifications"
  | "designer3d"
  | "logic"
  | "validation"
  | "publishing"
  | "library";

export interface WorkspaceSectionDescriptor {
  readonly id: WorkspaceSection;
  readonly label: string;
  readonly subtitle: string;
}

export const WORKSPACE_SECTIONS: readonly WorkspaceSectionDescriptor[] = [
  {
    id: "identity",
    label: "Identity",
    subtitle: "ID, category, metadata & provenance",
  },
  {
    id: "specifications",
    label: "Specifications",
    subtitle: "Mechanical envelope, holes, connectors & pins",
  },
  {
    id: "designer3d",
    label: "3D Designer",
    subtitle: "Procedural geometry, STL/GLTF & materials",
  },
  {
    id: "logic",
    label: "Logic",
    subtitle: "Simulation & electrical behavior contract",
  },
  {
    id: "validation",
    label: "Validation",
    subtitle: "Schema, electrical & bounds checks",
  },
  {
    id: "publishing",
    label: "Publishing",
    subtitle: "Validate, publish to Library & .rwcomp tools",
  },
  {
    id: "library",
    label: "Component Library",
    subtitle: "Browse, filter & retrieve published components",
  },
];

export interface IdentitySlice {
  updateIdentity: (patch: Partial<ComponentIdentity>) => void;
  addLegacyId: (legacyId: string) => void;
  removeLegacyId: (legacyId: string) => void;
}

export interface SpecsSlice {
  updateDimensions: (dimensions: HardwareDimensions) => void;
  updateMassKg: (massKg: number) => void;
  updateGeometry: (geometry: ComponentEnvelopeGeometry) => void;
  updateElectricalRatings: (ratings: {
    readonly nominalVoltageV?: number;
    readonly minVoltageV?: number;
    readonly maxVoltageV?: number;
    readonly maxContinuousCurrentA?: number;
    readonly peakCurrentA?: number;
  }) => void;
  addConnector: (connector: ElectricalConnectorSpec) => void;
  updateConnector: (
    connectorId: string,
    patch: Partial<ElectricalConnectorSpec>
  ) => void;
  removeConnector: (connectorId: string) => void;
  addElectricalPin: (pin: ElectricalPinSpec) => void;
  updateElectricalPin: (
    pinId: string,
    patch: Partial<ElectricalPinSpec>
  ) => void;
  removeElectricalPin: (pinId: string) => void;
  addMountingHole: (hole: MountingHoleSpec) => void;
  updateMountingHole: (
    holeId: string,
    patch: Partial<MountingHoleSpec>
  ) => void;
  removeMountingHole: (holeId: string) => void;
  updateControllerProfile: (patch: Partial<ControllerSpecsProfile>) => void;
  updateSensorProfile: (patch: Partial<SensorSpecsProfile>) => void;
  updateMotorProfile: (patch: Partial<MotorSpecsProfile>) => void;
  updateWheelProfile: (patch: Partial<WheelSpecsProfile>) => void;
  updateBatteryProfile: (patch: Partial<BatterySpecsProfile>) => void;
  updateMotorDriverProfile: (patch: Partial<MotorDriverSpecsProfile>) => void;
  updateCommunicationProfile: (
    patch: Partial<CommunicationModuleSpecsProfile>
  ) => void;
  updateStructuralProfile: (patch: Partial<StructuralSpecsProfile>) => void;
}

export interface ModelSlice {
  setModelKind: (modelKind: ComponentModelState["modelKind"]) => void;
  updatePrimaryColor: (color: string) => void;
  addProceduralPrimitive: (node: ProceduralPrimitiveNode) => void;
  updateProceduralPrimitive: (
    nodeId: string,
    patch: Partial<ProceduralPrimitiveNode>
  ) => void;
  removeProceduralPrimitive: (nodeId: string) => void;
  setImportedMeshAsset: (assetId: string | undefined) => void;
  updateMeshUnit: (meshUnit: MeshUnit) => void;
  updateMeshTransform: (patch: Partial<ImportedMeshTransform>) => void;
  registerAssetEntry: (asset: ComponentAssetEntry) => void;
  removeAssetEntry: (assetId: string) => void;
}

export interface LogicSlice {
  setLogicConfig: (config: DeclarativeLogicConfig) => void;
  setSimulationSupported: (supported: boolean) => void;
  setElectricalSupported: (supported: boolean) => void;
  setLogicNotes: (notes: string) => void;
}

export interface LibraryFilterState {
  readonly category: HardwareCategory | "all";
  readonly status: LibraryLifecycleStatus | "all";
  readonly q: string;
  readonly page: number;
}

export type LibraryConnectionStatus =
  | "unknown"
  | "checking"
  | "connected"
  | "error";

export interface LibrarySlice {
  libraryBaseUrl: string;
  connectionStatus: LibraryConnectionStatus;
  connectionError: string | null;
  libraryFilter: LibraryFilterState;
  libraryItems: readonly LibraryComponentSummary[];
  libraryTotal: number;
  libraryPage: number;
  libraryTotalPages: number;
  libraryLoading: boolean;
  libraryError: string | null;
  selectedLibraryDetail: LibraryComponentDetail | null;
  selectedLibraryVersions: readonly LibraryPublishedSnapshot[];
  libraryDetailLoading: boolean;
  savingLibraryDraft: boolean;
  publishBusy: boolean;
  publishError: string | null;
  publishFieldErrors: readonly string[];
  lastPublishedSnapshot: LibraryPublishedSnapshot | null;

  setLibraryBaseUrl: (baseUrl: string) => void;
  setLibraryFilter: (patch: Partial<LibraryFilterState>) => void;
  checkLibraryConnection: () => Promise<boolean>;
  fetchLibraryComponents: (
    overrides?: Partial<LibraryFilterState>
  ) => Promise<void>;
  inspectLibraryComponent: (id: string, version?: string) => Promise<void>;
  openLibraryComponentInEditor: (
    id: string,
    version?: string
  ) => Promise<boolean>;
  saveDraftToLibrary: () => Promise<LibraryComponentDetail | null>;
  publishCurrentComponent: (options?: {
    readonly releaseNotes?: string;
  }) => Promise<LibraryPublishedSnapshot | null>;
  clearPublishFeedback: () => void;
}

export interface WorkspaceSlice {
  project: ComponentProjectDocument;
  validationReport: ValidationReport;
  activeSection: WorkspaceSection;
  past: readonly ComponentProjectDocument[];
  future: readonly ComponentProjectDocument[];
  isDirty: boolean;
  lastSavedAt: string | null;
  persistenceStatus: PersistenceStatus;
  persistenceError: string | null;
  draftSummaries: readonly StoredDraftSummary[];
  setActiveSection: (section: WorkspaceSection) => void;
  loadCategoryTemplate: (category: HardwareCategory) => void;
  loadProjectDocument: (doc: ComponentProjectDocument) => void;
  markSaved: (savedAtIso?: string) => void;
  setPersistenceStatus: (status: PersistenceStatus, error?: string | null) => void;
  setDraftSummaries: (summaries: readonly StoredDraftSummary[]) => void;
  undo: () => void;
  redo: () => void;
}

export type BuilderStoreState = IdentitySlice &
  SpecsSlice &
  ModelSlice &
  LogicSlice &
  LibrarySlice &
  WorkspaceSlice;

export type BuilderSliceCreator<TSlice> = StateCreator<
  BuilderStoreState,
  [],
  [],
  TSlice
>;

export function withComputedValidation(doc: ComponentProjectDocument): {
  readonly project: ComponentProjectDocument;
  readonly validationReport: ValidationReport;
} {
  const report = validateComponentDocument(doc);
  return {
    project: {
      ...doc,
      validation: {
        lastValidatedAt: report.validatedAt,
        errorCount: report.errorCount,
        warningCount: report.warningCount,
      },
    },
    validationReport: report,
  };
}

export function applyProjectMutation(
  state: BuilderStoreState,
  transform: (project: ComponentProjectDocument) => ComponentProjectDocument
): Partial<BuilderStoreState> {
  const nextProject = transform(state.project);
  if (nextProject === state.project) {
    return {};
  }

  const stampedRaw: ComponentProjectDocument = {
    ...nextProject,
    updatedAt: new Date().toISOString(),
  };
  const { project: validatedProject, validationReport } =
    withComputedValidation(stampedRaw);

  const nextPast = [...state.past, state.project];
  const boundedPast =
    nextPast.length > MAX_UNDO_HISTORY
      ? nextPast.slice(nextPast.length - MAX_UNDO_HISTORY)
      : nextPast;

  return {
    project: validatedProject,
    validationReport,
    past: boundedPast,
    future: [],
    isDirty: true,
    persistenceStatus:
      state.persistenceStatus === "error" ? "idle" : state.persistenceStatus,
  };
}
