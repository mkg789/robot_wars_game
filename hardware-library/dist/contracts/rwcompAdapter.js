import { z } from "zod";
import { CanonicalComponentObjectSchema, CanonicalComponentPayloadSchema, DeclarativeLogicSchema, DimensionsSchema, ElectricalConnectorSchema, ElectricalPinSchema, EnvelopeGeometrySchema, HardwareCategorySchema, MeshTransformSchema, MountingHoleSchema, ProceduralPrimitiveSchema, ProvenanceSchema, RWCOMP_SCHEMA_VERSION, SEMVER_REGEX, } from "./componentSchema.js";
/**
 * Schema accepting `.rwcomp` bundles emitted by Component Builder.
 */
export const RwcompBundleSchema = z.object({
    manifest: z.object({
        schemaVersion: z.string().default(RWCOMP_SCHEMA_VERSION),
        packageType: z.literal("robot-wars-component"),
        id: z.string().trim().min(1),
        version: z.string().trim().regex(SEMVER_REGEX),
        legacyIds: z.array(z.string()).optional(),
        name: z.string().trim().min(1),
        category: HardwareCategorySchema,
        subcategory: z.string().trim().min(1),
        description: z.string().trim().min(1),
        specsRef: z.string().default("specs.json"),
        logicRef: z.string().default("logic.json"),
        graphics: z.object({
            modelKind: z.enum(["procedural", "stl", "gltf"]),
            modelRef: z.string().optional(),
            meshFile: z.string().optional(),
            meshUnit: z.enum(["mm", "cm", "m", "in"]).optional(),
            meshTransform: MeshTransformSchema.optional(),
            textureFiles: z.array(z.string()).optional(),
            tags: z.array(z.string()).optional(),
        }),
        compatibility: z.object({
            minRobotWarsContractVersion: z.string(),
            simulationSupported: z.boolean(),
            electricalSupported: z.boolean(),
        }),
    }),
    specs: z.object({
        id: z.string().trim().min(1),
        legacyIds: z.array(z.string()).optional(),
        name: z.string().trim().min(1),
        description: z.string().trim().min(1),
        category: HardwareCategorySchema,
        subcategory: z.string().trim().min(1),
        dimensions: DimensionsSchema,
        massKg: z.number().positive(),
        color: z.string().min(1),
        geometry: EnvelopeGeometrySchema,
        provenance: ProvenanceSchema.optional(),
        datasheetUrl: z.string().optional(),
        assumptions: z.array(z.string()).optional(),
        mountingHoles: z.array(MountingHoleSchema).optional(),
        electricalSummary: z
            .object({
            nominalVoltageV: z.number().nonnegative(),
            minVoltageV: z.number().nonnegative().optional(),
            maxVoltageV: z.number().nonnegative().optional(),
            maxContinuousCurrentA: z.number().nonnegative().optional(),
            peakCurrentA: z.number().nonnegative().optional(),
            connectors: z.array(ElectricalConnectorSchema).default([]),
            pins: z.array(ElectricalPinSchema).default([]),
        })
            .optional(),
        controllerProfile: CanonicalComponentObjectSchema.shape.electrical.shape.controllerProfile,
        sensorProfile: CanonicalComponentObjectSchema.shape.electrical.shape.sensorProfile,
        motorProfile: CanonicalComponentObjectSchema.shape.electrical.shape.motorProfile,
        wheelProfile: CanonicalComponentObjectSchema.shape.electrical.shape.wheelProfile,
        batteryProfile: CanonicalComponentObjectSchema.shape.electrical.shape.batteryProfile,
        motorDriverProfile: CanonicalComponentObjectSchema.shape.electrical.shape.motorDriverProfile,
        communicationProfile: CanonicalComponentObjectSchema.shape.electrical.shape.communicationProfile,
        structuralProfile: CanonicalComponentObjectSchema.shape.electrical.shape.structuralProfile,
    }),
    logic: DeclarativeLogicSchema,
    model: z
        .object({
        version: z.string().optional(),
        primitives: z.array(ProceduralPrimitiveSchema),
    })
        .optional(),
});
export function fromRwcompBundle(bundleInput) {
    const bundle = RwcompBundleSchema.parse(bundleInput);
    const { manifest, specs, logic, model } = bundle;
    return CanonicalComponentPayloadSchema.parse({
        id: manifest.id,
        version: manifest.version,
        legacyIds: manifest.legacyIds ?? specs.legacyIds ?? [],
        name: manifest.name,
        category: manifest.category,
        subcategory: manifest.subcategory,
        description: manifest.description,
        datasheetUrl: specs.datasheetUrl,
        tags: manifest.graphics.tags ?? [],
        provenance: specs.provenance ?? {
            method: "user-authored",
            verified: false,
        },
        assumptions: specs.assumptions ?? [],
        mechanical: {
            dimensions: specs.dimensions,
            massKg: specs.massKg,
            geometry: specs.geometry,
            mountingHoles: specs.mountingHoles ?? [],
        },
        electrical: {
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
        graphics: {
            modelKind: manifest.graphics.modelKind,
            primaryColor: specs.color,
            primitives: model?.primitives ?? [],
            meshUnit: manifest.graphics.meshUnit,
            meshTransform: manifest.graphics.meshTransform,
            textureIds: manifest.graphics.textureFiles ?? [],
        },
        logic,
    });
}
export function normalizeIncomingComponentPayload(rawBody) {
    if (typeof rawBody === "object" &&
        rawBody !== null &&
        "manifest" in rawBody &&
        "specs" in rawBody) {
        return fromRwcompBundle(rawBody);
    }
    return CanonicalComponentPayloadSchema.parse(rawBody);
}
//# sourceMappingURL=rwcompAdapter.js.map