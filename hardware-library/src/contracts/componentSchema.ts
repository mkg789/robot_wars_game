import { z } from "zod";

export const API_CONTRACT_VERSION = "1.0.0" as const;
export const RWCOMP_SCHEMA_VERSION = "1.0.0" as const;

export const HARDWARE_CATEGORIES = [
  "controllers",
  "sensors",
  "motors",
  "wheels",
  "batteries",
  "motor-drivers",
  "communication-modules",
  "structural-components",
] as const;

export const HardwareCategorySchema = z.enum(HARDWARE_CATEGORIES);
export type HardwareCategory = z.infer<typeof HardwareCategorySchema>;

export const ComponentLifecycleStatusSchema = z.enum([
  "draft",
  "published",
  "archived",
]);
export type ComponentLifecycleStatus = z.infer<
  typeof ComponentLifecycleStatusSchema
>;

export const KEBAB_CASE_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export const DimensionsSchema = z.object({
  length: z.number().positive().finite(),
  width: z.number().positive().finite(),
  height: z.number().positive().finite(),
});
export type HardwareDimensions = z.infer<typeof DimensionsSchema>;

export const EnvelopeGeometrySchema = z.discriminatedUnion("shape", [
  z.object({
    shape: z.literal("box"),
    length: z.number().positive().finite(),
    width: z.number().positive().finite(),
    height: z.number().positive().finite(),
  }),
  z.object({
    shape: z.literal("cylinder"),
    radius: z.number().positive().finite(),
    length: z.number().positive().finite(),
    axis: z.enum(["x", "y", "z"]),
  }),
]);

export const ProvenanceSchema = z.object({
  method: z.enum(["datasheet", "measured", "estimated", "user-authored"]),
  verified: z.boolean(),
  source: z.string().optional(),
  notes: z.string().optional(),
});

export const PricingSchema = z.object({
  unitPriceUsd: z.number().nonnegative().finite().optional(),
  currency: z.string().trim().min(1).default("USD"),
  sku: z.string().trim().min(1).optional(),
  vendor: z.string().trim().min(1).optional(),
  notes: z.string().trim().optional(),
});
export type HardwarePricingSpec = z.infer<typeof PricingSchema>;

export const ElectricalConnectorSchema = z.object({
  connectorId: z.string().trim().min(1),
  label: z.string().trim().min(1),
  connectorType: z.string().trim().min(1),
  pitchMm: z.number().positive().optional(),
  pinCount: z.number().int().positive(),
  positionM: z.tuple([z.number(), z.number(), z.number()]).optional(),
});
export type ElectricalConnectorSpec = z.infer<typeof ElectricalConnectorSchema>;

export const MountingHoleSchema = z.object({
  holeId: z.string().trim().min(1),
  label: z.string().trim().min(1),
  diameterM: z.number().positive().finite(),
  positionM: z.tuple([z.number().finite(), z.number().finite()]),
});
export type MountingHoleSpec = z.infer<typeof MountingHoleSchema>;

export const ElectricalPinSchema = z.object({
  pinId: z.string().trim().min(1),
  pinName: z.string().trim().min(1),
  pinNumber: z.number().int().positive(),
  pinType: z.enum(["power", "ground", "signal", "motor"]),
  role: z.enum([
    "power-input",
    "power-output",
    "ground",
    "signal-input",
    "signal-output",
    "signal-bidirectional",
    "motor-output",
  ]),
  direction: z.enum(["input", "output", "bidirectional"]),
  supportedVoltage: z
    .object({
      nominalV: z.number().nonnegative().optional(),
      minV: z.number().nonnegative().optional(),
      maxV: z.number().nonnegative().optional(),
      logicLevelV: z.number().nonnegative().optional(),
    })
    .optional(),
  currentLimits: z
    .object({
      nominalA: z.number().nonnegative().optional(),
      maxContinuousA: z.number().nonnegative().optional(),
      peakOrStallA: z.number().nonnegative().optional(),
    })
    .optional(),
  signalTypes: z.array(
    z.enum([
      "digital",
      "pwm",
      "analog",
      "i2c",
      "uart",
      "spi",
      "can",
      "usb",
      "motor-drive",
    ])
  ),
  digitalCapable: z.boolean().optional(),
  pwmCapable: z.boolean().optional(),
  analogCapable: z.boolean().optional(),
  isPower: z.boolean().optional(),
  isGround: z.boolean().optional(),
  connectorId: z.string().trim().min(1).optional(),
});
export type ElectricalPinSpec = z.infer<typeof ElectricalPinSchema>;

const WorkshopElectricalSchema = z.object({
  nominalVoltageV: z.number().nonnegative(),
  minVoltageV: z.number().nonnegative().optional(),
  maxVoltageV: z.number().nonnegative().optional(),
  continuousCurrentA: z.number().nonnegative().optional(),
  peakCurrentA: z.number().nonnegative().optional(),
});

export const DeclarativeLogicSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("controller") }),
  z.object({
    kind: z.literal("sensor-distance"),
    sensorKind: z.enum(["ultrasonic", "tof-distance", "lidar"]),
    minRangeMeters: z.number().nonnegative(),
    maxRangeMeters: z.number().positive(),
  }),
  z.object({
    kind: z.literal("sensor-ir"),
    thresholdMeters: z.number().positive(),
  }),
  z.object({ kind: z.literal("sensor-line") }),
  z.object({ kind: z.literal("sensor-imu") }),
  z.object({
    kind: z.literal("sensor-encoder"),
    ticksPerRevolution: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal("sensor-unsupported"),
    sensorKind: z.string().min(1),
    unsupportedReason: z.string().min(1),
  }),
  z.object({
    kind: z.literal("motor-dc"),
    isDrivetrainMotor: z.boolean(),
  }),
  z.object({ kind: z.literal("battery") }),
  z.object({ kind: z.literal("wheel") }),
  z.object({ kind: z.literal("structural") }),
  z.object({ kind: z.literal("electrical-module") }),
]);
export type DeclarativeLogicConfig = z.infer<typeof DeclarativeLogicSchema>;

export const ProceduralPrimitiveSchema = z.object({
  nodeId: z.string().min(1),
  label: z.string().min(1),
  shape: z.enum([
    "box",
    "cylinder",
    "rounded-box",
    "pin-header",
    "mounting-hole",
  ]),
  position: z.tuple([z.number(), z.number(), z.number()]),
  rotation: z.tuple([z.number(), z.number(), z.number()]),
  dimensions: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
  color: z.string().min(1),
  metalness: z.number().min(0).max(1),
  roughness: z.number().min(0).max(1),
});

export const MeshTransformSchema = z.object({
  position: z.tuple([z.number(), z.number(), z.number()]),
  rotationDeg: z.tuple([z.number(), z.number(), z.number()]),
  scale: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
});

export const CanonicalComponentObjectSchema = z.object({
    id: z
      .string()
      .trim()
      .regex(KEBAB_CASE_ID_REGEX, "id must be lowercase kebab-case"),
    version: z
      .string()
      .trim()
      .regex(SEMVER_REGEX, "version must be valid SemVer")
      .default("1.0.0"),
    legacyIds: z.array(z.string().trim().min(1)).default([]),
    name: z.string().trim().min(1),
    category: HardwareCategorySchema,
    subcategory: z.string().trim().min(1),
    description: z.string().trim().min(1),
    datasheetUrl: z.string().trim().optional(),
    tags: z.array(z.string().trim().min(1)).default([]),
    provenance: ProvenanceSchema.default({
      method: "user-authored",
      verified: false,
    }),
    assumptions: z.array(z.string()).default([]),
    pricing: PricingSchema.optional(),

    mechanical: z.object({
      dimensions: DimensionsSchema,
      massKg: z.number().positive().finite(),
      geometry: EnvelopeGeometrySchema,
      mountingHoles: z.array(MountingHoleSchema).default([]),
    }),

    electrical: z.object({
      nominalVoltageV: z.number().nonnegative().optional(),
      minVoltageV: z.number().nonnegative().optional(),
      maxVoltageV: z.number().nonnegative().optional(),
      maxContinuousCurrentA: z.number().nonnegative().optional(),
      peakCurrentA: z.number().nonnegative().optional(),
      connectors: z.array(ElectricalConnectorSchema).default([]),
      pins: z.array(ElectricalPinSchema).default([]),
      controllerProfile: z
        .object({
          controllerType: z.string().min(1),
          processor: z.string().min(1),
          clockMHz: z.number().positive(),
          operatingVoltage: z.string().min(1),
          digitalPins: z.number().int().nonnegative(),
          pwmChannels: z.number().int().nonnegative(),
          analogInputs: z.number().int().nonnegative(),
          boardVariant: z.string().min(1),
          workshopElectrical: WorkshopElectricalSchema,
        })
        .optional(),
      sensorProfile: z
        .object({
          sensorType: z.string().min(1),
          interfaceProtocol: z.string().min(1),
          operatingVoltage: z.string().min(1),
          rangeOrSpec: z.string().min(1),
          workshopElectrical: WorkshopElectricalSchema,
          simulationKind: z.string().min(1),
          minRangeMeters: z.number().nonnegative().optional(),
          maxRangeMeters: z.number().positive().optional(),
          thresholdMeters: z.number().positive().optional(),
          ticksPerRevolution: z.number().int().positive().optional(),
        })
        .optional(),
      motorProfile: z
        .object({
          rpm: z.number().positive(),
          stallTorqueNm: z.number().nonnegative(),
          noLoadCurrentA: z.number().nonnegative(),
          stallCurrentA: z.number().nonnegative(),
          operatingVoltage: z.string().min(1),
          mountingFootprint: z.tuple([z.number().positive(), z.number().positive()]),
          workshopElectrical: WorkshopElectricalSchema,
          isDrivetrainMotor: z.boolean(),
          shaftProfile: z.string().trim().min(1).optional(),
          shaftDiameterM: z.number().positive().finite().optional(),
        })
        .optional(),
      wheelProfile: z
        .object({
          diameter: z.number().positive(),
          width: z.number().positive(),
          wheelCategory: z.string().min(1),
          compatibleMotorIds: z.array(z.string().min(1)),
          hubProfile: z.string().trim().min(1).optional(),
          boreDiameterM: z.number().positive().finite().optional(),
        })
        .optional(),
      batteryProfile: z
        .object({
          chemistry: z.string().min(1),
          voltage: z.number().positive(),
          capacityMah: z.number().positive(),
          cellCount: z.number().int().positive(),
          maxDischargeC: z.number().positive(),
          internalResistanceOhm: z.number().nonnegative(),
          workshopElectrical: WorkshopElectricalSchema,
          visualDesign: z.string().min(1),
        })
        .optional(),
      motorDriverProfile: z
        .object({
          channelCount: z.number().int().positive(),
          driverTopology: z.string().min(1),
          continuousCurrentPerChannelA: z.number().positive(),
          peakCurrentPerChannelA: z.number().positive(),
          maxSupplyVoltageV: z.number().positive(),
          workshopElectrical: WorkshopElectricalSchema,
        })
        .optional(),
      communicationProfile: z
        .object({
          protocol: z.string().min(1),
          dataRateKbps: z.number().positive().optional(),
          frequencyBand: z.string().optional(),
          logicVoltageV: z.number().positive(),
          workshopElectrical: WorkshopElectricalSchema,
        })
        .optional(),
      structuralProfile: z
        .object({
          structuralCategory: z.string().min(1),
          material: z.string().min(1),
          visualShape: z.string().min(1),
          minDimensions: DimensionsSchema,
          maxDimensions: DimensionsSchema,
        })
        .optional(),
    }),

    graphics: z.object({
      modelKind: z.enum(["procedural", "stl", "gltf"]).default("procedural"),
      primaryColor: z.string().trim().min(1).default("#0f766e"),
      primitives: z.array(ProceduralPrimitiveSchema).default([]),
      meshUnit: z.enum(["mm", "cm", "m", "in"]).optional(),
      meshTransform: MeshTransformSchema.optional(),
      textureIds: z.array(z.string()).default([]),
    }),

    logic: DeclarativeLogicSchema,
  });

function validateComponentInvariants(
  data: {
    readonly mechanical: z.infer<typeof CanonicalComponentObjectSchema.shape.mechanical>;
    readonly electrical: z.infer<typeof CanonicalComponentObjectSchema.shape.electrical>;
  },
  ctx: z.RefinementCtx
): void {
    const e = data.electrical;
    if (
      e.minVoltageV !== undefined &&
      e.maxVoltageV !== undefined &&
      e.minVoltageV > e.maxVoltageV
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["electrical", "minVoltageV"],
        message: "minVoltageV cannot exceed maxVoltageV",
      });
    }
    if (
      e.maxContinuousCurrentA !== undefined &&
      e.peakCurrentA !== undefined &&
      e.maxContinuousCurrentA > e.peakCurrentA
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["electrical", "maxContinuousCurrentA"],
        message: "maxContinuousCurrentA cannot exceed peakCurrentA",
      });
    }

    const pinIds = new Set<string>();
    const pinNums = new Set<number>();
    for (const pin of e.pins) {
      if (pinIds.has(pin.pinId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["electrical", "pins"],
          message: `Duplicate pinId "${pin.pinId}"`,
        });
      }
      pinIds.add(pin.pinId);

      if (pinNums.has(pin.pinNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["electrical", "pins"],
          message: `Duplicate pinNumber ${pin.pinNumber}`,
        });
      }
      pinNums.add(pin.pinNumber);
    }

    const connectorIds = new Set<string>();
    for (const conn of e.connectors) {
      if (connectorIds.has(conn.connectorId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["electrical", "connectors"],
          message: `Duplicate connectorId "${conn.connectorId}"`,
        });
      }
      connectorIds.add(conn.connectorId);
    }

    const holeIds = new Set<string>();
    for (const hole of data.mechanical.mountingHoles) {
      if (holeIds.has(hole.holeId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["mechanical", "mountingHoles"],
          message: `Duplicate mounting holeId "${hole.holeId}"`,
        });
      }
      holeIds.add(hole.holeId);
    }
}

export const CanonicalComponentPayloadSchema =
  CanonicalComponentObjectSchema.superRefine(validateComponentInvariants);

export type CanonicalComponentPayload = z.infer<
  typeof CanonicalComponentPayloadSchema
>;

export const UpdateComponentPayloadSchema = CanonicalComponentObjectSchema.omit({
  id: true,
}).superRefine(validateComponentInvariants);
export type UpdateComponentPayload = z.infer<
  typeof UpdateComponentPayloadSchema
>;

export const PublishComponentRequestSchema = z
  .object({
    version: z
      .string()
      .trim()
      .regex(SEMVER_REGEX, "version must be valid SemVer")
      .optional(),
    releaseNotes: z.string().trim().max(2000).optional(),
  })
  .default({});

export interface StoredAssetDescriptor {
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

export interface PublishedComponentSnapshot {
  readonly schemaVersion: typeof API_CONTRACT_VERSION;
  readonly componentId: string;
  readonly version: string;
  readonly revision: number;
  readonly releaseNotes?: string;
  readonly publishedAt: string;
  readonly checksumSha256: string;
  readonly component: CanonicalComponentPayload;
  readonly assets: readonly StoredAssetDescriptor[];
}

export interface ComponentRecordSummary {
  readonly id: string;
  readonly legacyIds: readonly string[];
  readonly name: string;
  readonly category: HardwareCategory;
  readonly subcategory: string;
  readonly status: ComponentLifecycleStatus;
  readonly latestDraftVersion: string;
  readonly latestPublishedVersion: string | null;
  readonly latestPublishedRevision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
}

export interface ComponentDetailResponse extends ComponentRecordSummary {
  readonly draft: CanonicalComponentPayload;
  readonly published: PublishedComponentSnapshot | null;
  readonly assets: readonly StoredAssetDescriptor[];
}
