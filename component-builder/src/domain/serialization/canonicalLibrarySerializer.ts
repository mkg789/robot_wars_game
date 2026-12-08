import {
  DEFAULT_HARDWARE_LIBRARY_URL,
  PROJECT_DOCUMENT_VERSION,
  type CanonicalLibraryPayload,
  type ComponentPackageBundle,
  type ComponentProjectDocument,
  type LibraryComponentDetail,
  type UpdateLibraryPayload,
} from "../../contracts";

export function toCanonicalLibraryPayload(
  doc: ComponentProjectDocument
): CanonicalLibraryPayload {
  const { identity, specifications, model, logic } = doc;
  const textureIds = model.assets
    .filter((entry) => entry.kind === "texture")
    .map((entry) => entry.fileName);

  return {
    id: identity.id.trim(),
    version: identity.version.trim(),
    legacyIds: [...identity.legacyIds],
    name: identity.name.trim(),
    category: identity.category,
    subcategory: identity.subcategory.trim(),
    description: identity.description.trim(),
    datasheetUrl: identity.datasheetUrl.trim() || undefined,
    tags: [...identity.tags],
    provenance: {
      ...identity.provenance,
      source: identity.provenance.source?.trim() || undefined,
      notes: identity.provenance.notes?.trim() || undefined,
    },
    assumptions: [...identity.assumptions],
    mechanical: {
      dimensions: { ...specifications.dimensions },
      massKg: specifications.massKg,
      geometry: { ...specifications.geometry },
      mountingHoles: specifications.mountingHoles.map((hole) => ({
        ...hole,
        positionM: [hole.positionM[0], hole.positionM[1]],
      })),
    },
    electrical: {
      nominalVoltageV: specifications.nominalVoltageV,
      minVoltageV: specifications.minVoltageV,
      maxVoltageV: specifications.maxVoltageV,
      maxContinuousCurrentA: specifications.maxContinuousCurrentA,
      peakCurrentA: specifications.peakCurrentA,
      connectors: specifications.connectors.map((c) => ({ ...c })),
      pins: specifications.pins.map((p) => ({
        ...p,
        signalTypes: [...p.signalTypes],
      })),
      controllerProfile: specifications.controllerProfile,
      sensorProfile: specifications.sensorProfile,
      motorProfile: specifications.motorProfile,
      wheelProfile: specifications.wheelProfile,
      batteryProfile: specifications.batteryProfile,
      motorDriverProfile: specifications.motorDriverProfile,
      communicationProfile: specifications.communicationProfile,
      structuralProfile: specifications.structuralProfile,
    },
    graphics: {
      modelKind: model.modelKind,
      primaryColor: model.primaryColor,
      primitives: model.primitives.map((node) => ({ ...node })),
      meshUnit: model.modelKind !== "procedural" ? model.meshUnit : undefined,
      meshTransform:
        model.modelKind !== "procedural" ? model.meshTransform : undefined,
      textureIds,
    },
    logic: structuredClone(logic.config),
  };
}

export function toUpdateLibraryPayload(
  doc: ComponentProjectDocument
): UpdateLibraryPayload {
  const full = toCanonicalLibraryPayload(doc);
  const { id: omittedId, ...rest } = full;
  void omittedId;
  return rest;
}

export function fromLibraryComponentDetail(
  detail: LibraryComponentDetail,
  options?: {
    readonly libraryBaseUrl?: string;
    readonly sourceMode?: "published" | "draft";
    readonly projectId?: string;
  }
): ComponentProjectDocument {
  const usePublished =
    options?.sourceMode !== "draft" && detail.published !== null;
  const source: CanonicalLibraryPayload = usePublished
    ? detail.published!.component
    : detail.draft;

  const nowIso = new Date().toISOString();
  const projectId = options?.projectId ?? `library-${detail.id}`;

  return {
    schemaVersion: PROJECT_DOCUMENT_VERSION,
    projectId,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    templateCategory: source.category,
    identity: {
      id: source.id,
      version: source.version,
      legacyIds: [...source.legacyIds],
      name: source.name,
      category: source.category,
      subcategory: source.subcategory,
      description: source.description,
      datasheetUrl: source.datasheetUrl ?? "",
      tags: [...source.tags],
      provenance: { ...source.provenance },
      assumptions: [...source.assumptions],
    },
    specifications: {
      dimensions: { ...source.mechanical.dimensions },
      massKg: source.mechanical.massKg,
      geometry: { ...source.mechanical.geometry },
      mountingHoles: source.mechanical.mountingHoles.map((hole) => ({
        ...hole,
      })),
      nominalVoltageV: source.electrical.nominalVoltageV,
      minVoltageV: source.electrical.minVoltageV,
      maxVoltageV: source.electrical.maxVoltageV,
      maxContinuousCurrentA: source.electrical.maxContinuousCurrentA,
      peakCurrentA: source.electrical.peakCurrentA,
      connectors: source.electrical.connectors.map((c) => ({ ...c })),
      pins: source.electrical.pins.map((p) => ({
        ...p,
        signalTypes: [...p.signalTypes],
      })),
      controllerProfile: source.electrical.controllerProfile,
      sensorProfile: source.electrical.sensorProfile,
      motorProfile: source.electrical.motorProfile,
      wheelProfile: source.electrical.wheelProfile,
      batteryProfile: source.electrical.batteryProfile,
      motorDriverProfile: source.electrical.motorDriverProfile,
      communicationProfile: source.electrical.communicationProfile,
      structuralProfile: source.electrical.structuralProfile,
    },
    model: {
      modelKind: source.graphics.modelKind,
      primaryColor: source.graphics.primaryColor,
      primitives: source.graphics.primitives.map((node) => ({ ...node })),
      meshUnit: source.graphics.meshUnit ?? "mm",
      meshTransform: source.graphics.meshTransform ?? {
        position: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
      },
      assets: detail.assets.map((asset) => ({
        assetId: asset.assetId,
        fileName: asset.fileName,
        kind:
          asset.kind === "mesh-stl" ||
          asset.kind === "mesh-gltf" ||
          asset.kind === "thumbnail"
            ? asset.kind
            : "texture",
        mimeType: asset.mimeType,
        byteLength: asset.byteLength,
      })),
    },
    logic: {
      config: structuredClone(source.logic),
      simulationSupported: true,
      electricalSupported:
        source.electrical.pins.length > 0 ||
        source.electrical.nominalVoltageV !== undefined,
      notes: "",
    },
    validation: {
      lastValidatedAt: null,
      errorCount: 0,
      warningCount: 0,
    },
    libraryBinding: {
      libraryBaseUrl: options?.libraryBaseUrl ?? DEFAULT_HARDWARE_LIBRARY_URL,
      remoteComponentId: detail.id,
      lastSyncedStatus: detail.status,
      lastPublishedVersion:
        detail.published?.version ?? detail.latestPublishedVersion,
      lastPublishedRevision:
        detail.published?.revision ?? detail.latestPublishedRevision,
      lastSyncedAt: nowIso,
    },
  };
}

export function fromRwcompBundleJson(rawJson: string): ComponentProjectDocument {
  const parsed = JSON.parse(rawJson) as ComponentPackageBundle;
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !parsed.manifest ||
    parsed.manifest.packageType !== "robot-wars-component" ||
    !parsed.specs ||
    !parsed.logic
  ) {
    throw new Error("Invalid .rwcomp package JSON format.");
  }

  const nowIso = new Date().toISOString();
  const { manifest, specs, logic, model } = parsed;

  return {
    schemaVersion: PROJECT_DOCUMENT_VERSION,
    projectId: `rwcomp-${manifest.id}-${Date.now()}`,
    createdAt: nowIso,
    updatedAt: nowIso,
    templateCategory: manifest.category,
    identity: {
      id: manifest.id,
      version: manifest.version,
      legacyIds: manifest.legacyIds ? [...manifest.legacyIds] : [],
      name: manifest.name,
      category: manifest.category,
      subcategory: manifest.subcategory,
      description: manifest.description,
      datasheetUrl: specs.datasheetUrl ?? "",
      tags: manifest.graphics.tags ? [...manifest.graphics.tags] : [],
      provenance: specs.provenance
        ? { ...specs.provenance }
        : { method: "user-authored", verified: false },
      assumptions: specs.assumptions ? [...specs.assumptions] : [],
    },
    specifications: {
      dimensions: { ...specs.dimensions },
      massKg: specs.massKg,
      geometry: { ...specs.geometry },
      mountingHoles: specs.mountingHoles ? [...specs.mountingHoles] : [],
      nominalVoltageV: specs.electricalSummary?.nominalVoltageV,
      minVoltageV: specs.electricalSummary?.minVoltageV,
      maxVoltageV: specs.electricalSummary?.maxVoltageV,
      maxContinuousCurrentA: specs.electricalSummary?.maxContinuousCurrentA,
      peakCurrentA: specs.electricalSummary?.peakCurrentA,
      connectors: specs.electricalSummary?.connectors ?? [],
      pins: specs.electricalSummary?.pins ?? [],
      controllerProfile: specs.controllerProfile,
      sensorProfile: specs.sensorProfile,
      motorProfile: specs.motorProfile,
      wheelProfile: specs.wheelProfile,
      batteryProfile: specs.batteryProfile,
      motorDriverProfile: specs.motorDriverProfile,
      communicationProfile: specs.communicationProfile,
      structuralProfile: specs.structuralProfile,
    },
    model: {
      modelKind: manifest.graphics.modelKind,
      primaryColor: specs.color,
      primitives: model?.primitives ? [...model.primitives] : [],
      meshUnit: manifest.graphics.meshUnit ?? "mm",
      meshTransform: manifest.graphics.meshTransform ?? {
        position: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
      },
      assets: [],
    },
    logic: {
      config: structuredClone(logic),
      simulationSupported: manifest.compatibility.simulationSupported,
      electricalSupported: manifest.compatibility.electricalSupported,
      notes: "",
    },
    validation: {
      lastValidatedAt: null,
      errorCount: 0,
      warningCount: 0,
    },
  };
}

export function bumpPatchSemver(version: string): string {
  const match = /^(\d+)\.(\d+)\.(\d+)(.*)$/.exec(version.trim());
  if (!match) return "1.0.1";
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]) + 1;
  return `${major}.${minor}.${patch}`;
}
