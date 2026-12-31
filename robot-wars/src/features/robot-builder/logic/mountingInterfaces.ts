import { Euler, Quaternion, Vector3 } from "three";
import { hardwareRegistry } from "../../../hardware";
import { getPropellerHubHeight } from "../../../hardware/shared/dronePrimitives";
import {
  getFoundationGeometryDescriptor,
  getPartBoundingExtents,
  getPartBoxExtents,
  resolveActiveDeckSurface,
} from "./geometryAdapters";
import { patternToAttachmentInterfaces } from "./mountingPatterns";
import {
  getQuadXMountInterfaces,
  isMultirotorFoundation,
} from "./multirotorFrame";
import type { ProvenanceMeta } from "../types/engineering.types";
import type {
  AttachmentCompatibilityStatus,
  AttachmentInterface,
  AttachmentInterfaceKind,
  ComponentType,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";

const ESTIMATED_INTERFACE_PROVENANCE: ProvenanceMeta = {
  method: "estimated",
  basis: "Derived parametrically from Workshop component bounding geometry",
  notes: "Nominal envelope constraint; physical fastener patterns are unverified.",
};

const UNKNOWN_INTERFACE_PROVENANCE: ProvenanceMeta = {
  method: "unknown",
  notes: "Interface specifications are absent or unverified for this component.",
};

export interface InterfaceCompatibilityResult {
  readonly status: AttachmentCompatibilityStatus;
  readonly reason: string;
}

export interface AttachedTransformResult {
  readonly relativePosition: [number, number, number];
  readonly relativeRotation: [number, number, number];
  readonly worldPosition: [number, number, number];
  readonly worldRotation: [number, number, number];
}

const KNOWN_COMPATIBILITY: Readonly<
  Record<AttachmentInterfaceKind, readonly AttachmentInterfaceKind[]>
> = {
  "foundation-deck": [
    "plate-mount",
    "bracket-face",
    "rail-slot",
    "generic-structural",
    "motor-mount",
  ],
  "foundation-rail": [
    "rail-slot",
    "bracket-face",
    "generic-structural",
    "motor-mount",
  ],
  "foundation-bumper": ["generic-structural", "bracket-face", "motor-mount"],
  "rail-slot": [
    "rail-slot",
    "bracket-face",
    "plate-mount",
    "generic-structural",
    "motor-mount",
  ],
  "bracket-face": [
    "bracket-face",
    "rail-slot",
    "plate-mount",
    "foundation-deck",
    "foundation-rail",
    "foundation-bumper",
    "generic-structural",
    "motor-mount",
  ],
  "plate-mount": [
    "foundation-deck",
    "rail-slot",
    "bracket-face",
    "plate-mount",
    "arm-zip-channel",
    "fc-stack",
    "generic-structural",
    "motor-mount",
  ],
  "motor-mount": [
    "foundation-deck",
    "foundation-rail",
    "foundation-bumper",
    "rail-slot",
    "bracket-face",
    "plate-mount",
    "arm-motor-pad",
    "generic-structural",
  ],
  "motor-shaft": ["wheel-hub", "prop-shaft"],
  "wheel-hub": ["motor-shaft"],
  "arm-motor-pad": ["motor-mount", "arm-motor-pad"],
  "arm-zip-channel": ["arm-zip-channel", "plate-mount", "generic-structural"],
  "fc-stack": ["fc-stack", "plate-mount", "generic-structural"],
  "prop-shaft": ["motor-shaft", "prop-shaft"],
  "generic-structural": [
    "foundation-deck",
    "foundation-rail",
    "foundation-bumper",
    "rail-slot",
    "bracket-face",
    "plate-mount",
    "generic-structural",
    "motor-mount",
  ],
  unknown: [],
};

export interface InterfaceCompatibilityOptions {
  readonly parentType?: ComponentType;
  readonly childType?: ComponentType;
}

/**
 * Evaluates compatibility between a parent interface and a child interface without
 * fabricating engineering certainty when metadata or interface kind is unknown.
 */
export function evaluateInterfaceCompatibility(
  parentInterface: AttachmentInterface | null | undefined,
  childInterface: AttachmentInterface | null | undefined,
  options?: InterfaceCompatibilityOptions
): InterfaceCompatibilityResult {
  if (!parentInterface || !childInterface) {
    return {
      status: "unknown",
      reason: "Mounting interface metadata unavailable; compatibility is unverified.",
    };
  }

  if (
    parentInterface.kind === "unknown" ||
    childInterface.kind === "unknown" ||
    parentInterface.compatibilityStatus === "unknown" ||
    childInterface.compatibilityStatus === "unknown"
  ) {
    return {
      status: "unknown",
      reason: `Compatibility between "${parentInterface.label}" and "${childInterface.label}" is unverified.`,
    };
  }

  if (
    options?.childType &&
    parentInterface.supportedTypes &&
    parentInterface.supportedTypes.length > 0 &&
    !parentInterface.supportedTypes.includes(options.childType)
  ) {
    return {
      status: "incompatible",
      reason: `"${parentInterface.label}" does not accept component type "${options.childType}".`,
    };
  }

  if (
    options?.parentType &&
    childInterface.supportedTypes &&
    childInterface.supportedTypes.length > 0 &&
    !childInterface.supportedTypes.includes(options.parentType)
  ) {
    return {
      status: "incompatible",
      reason: `"${childInterface.label}" cannot attach to component type "${options.parentType}".`,
    };
  }

  // Non-empty explicit compatibleWith lists are authoritative over heuristic defaults.
  const parentAllowedList =
    parentInterface.compatibleWith.length > 0
      ? parentInterface.compatibleWith
      : KNOWN_COMPATIBILITY[parentInterface.kind] ?? [];
  const childAllowedList =
    childInterface.compatibleWith.length > 0
      ? childInterface.compatibleWith
      : KNOWN_COMPATIBILITY[childInterface.kind] ?? [];

  const parentAcceptsChild = parentAllowedList.includes(childInterface.kind);
  const childAcceptsParent = childAllowedList.includes(parentInterface.kind);

  if (parentAcceptsChild && childAcceptsParent) {
    return {
      status: "compatible",
      reason: `"${parentInterface.label}" matches "${childInterface.label}".`,
    };
  }

  return {
    status: "incompatible",
    reason: `Interface "${parentInterface.kind}" is incompatible with "${childInterface.kind}".`,
  };
}

/**
 * Generates reusable local attachment interfaces anchored on a foundation chassis.
 */
export function getFoundationMountingInterfaces(
  foundation: FoundationConfig
): AttachmentInterface[] {
  if (isMultirotorFoundation(foundation)) {
    return getQuadXMountInterfaces(foundation);
  }
  const halfL = foundation.length * 0.5;
  const halfH = foundation.height * 0.5;
  const halfW = foundation.width * 0.5;
  const activeDeck = resolveActiveDeckSurface(foundation);
  const topSurfaceLocalY = activeDeck.deckLocalY;
  const topDeckLength = activeDeck.halfSpanU * 2;
  const topDeckWidth = activeDeck.halfSpanV * 2;
  const descriptor = getFoundationGeometryDescriptor(foundation);
  const deckMaxLengthM = foundation.includeTopPlate
    ? descriptor.topPlateSize[0]
    : topDeckLength * 0.9;
  const deckMaxWidthM = foundation.includeTopPlate
    ? descriptor.topPlateSize[2]
    : topDeckWidth * 0.85;
  const bayMaxLengthM = foundation.includeTopPlate
    ? descriptor.topPlateSize[0] * 0.5
    : topDeckLength * 0.45;
  const bayMaxWidthM = foundation.includeTopPlate
    ? descriptor.topPlateSize[2]
    : topDeckWidth * 0.8;

  return [
    {
      id: "foundation-top-center",
      label: "Deck Center Mount",
      kind: "foundation-deck",
      position: [0, topSurfaceLocalY, 0],
      rotation: [0, 0, 0],
      compatibleWith: [
        "plate-mount",
        "bracket-face",
        "rail-slot",
        "generic-structural",
        "motor-mount",
      ],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: deckMaxLengthM,
        maxWidthM: deckMaxWidthM,
        maxPayloadKg: 15,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-top-front",
      label: "Front Deck Bay",
      kind: "foundation-deck",
      position: [activeDeck.halfSpanU * 0.45, topSurfaceLocalY, 0],
      rotation: [0, 0, 0],
      compatibleWith: [
        "plate-mount",
        "bracket-face",
        "rail-slot",
        "generic-structural",
        "motor-mount",
      ],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: bayMaxLengthM,
        maxWidthM: bayMaxWidthM,
        maxPayloadKg: 10,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-top-rear",
      label: "Rear Deck Bay",
      kind: "foundation-deck",
      position: [-activeDeck.halfSpanU * 0.45, topSurfaceLocalY, 0],
      rotation: [0, 0, 0],
      compatibleWith: [
        "plate-mount",
        "bracket-face",
        "rail-slot",
        "generic-structural",
        "motor-mount",
      ],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: bayMaxLengthM,
        maxWidthM: bayMaxWidthM,
        maxPayloadKg: 10,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-bottom-center",
      label: "Chassis Underside Mount (-Y)",
      kind: "foundation-deck",
      position: [0, -halfH, 0],
      rotation: [Math.PI, 0, 0],
      compatibleWith: [
        "plate-mount",
        "bracket-face",
        "rail-slot",
        "generic-structural",
        "motor-mount",
      ],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: foundation.length * 0.9,
        maxWidthM: foundation.width * 0.85,
        maxPayloadKg: 10,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-front-face",
      label: "Front Bumper Face (+X)",
      kind: "foundation-bumper",
      position: [halfL, 0, 0],
      rotation: [0, 0, 0],
      compatibleWith: ["generic-structural", "bracket-face", "motor-mount"],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: 0.45,
        maxWidthM: foundation.width * 1.15,
        maxPayloadKg: 8,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-rear-face",
      label: "Rear Bumper Face (-X)",
      kind: "foundation-bumper",
      position: [-halfL, 0, 0],
      rotation: [0, Math.PI, 0],
      compatibleWith: ["generic-structural", "bracket-face", "motor-mount"],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: 0.45,
        maxWidthM: foundation.width * 1.15,
        maxPayloadKg: 8,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-left-rail",
      label: "Left Side Rail (+Z)",
      kind: "foundation-rail",
      position: [0, halfH * 0.35, halfW],
      rotation: [0, -Math.PI / 2, 0],
      compatibleWith: ["rail-slot", "bracket-face", "generic-structural", "motor-mount"],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: foundation.length,
        maxWidthM: 0.55,
        maxPayloadKg: 8,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
    {
      id: "foundation-right-rail",
      label: "Right Side Rail (-Z)",
      kind: "foundation-rail",
      position: [0, halfH * 0.35, -halfW],
      rotation: [0, Math.PI / 2, 0],
      compatibleWith: ["rail-slot", "bracket-face", "generic-structural", "motor-mount"],
      compatibilityStatus: "compatible",
      dimensionConstraint: {
        maxLengthM: foundation.length,
        maxWidthM: 0.55,
        maxPayloadKg: 8,
      },
      provenance: ESTIMATED_INTERFACE_PROVENANCE,
    },
  ];
}

/** Returns parts eligible to act as mechanical mounting parents in workshop pickers. */
export function getMountableParentParts(
  parts: readonly RobotPart[]
): RobotPart[] {
  return parts.filter(
    (p) =>
      p.id === "foundation-chassis" ||
      p.type === "Structural Block" ||
      p.type === "Armor Plate" ||
      p.type === "Front Bumper"
  );
}

/**
 * Resolves available mounting interfaces in a part's local coordinate frame
 * based on canonical component dimensions and structural category.
 */
function isBoardElectronicsPart(part: RobotPart): boolean {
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
    part.sensorCatalogueId ||
      part.motorDriverCatalogueId ||
      part.powerModuleCatalogueId ||
      part.communicationCatalogueId ||
      part.electricalCatalogueId
  );
}

export function resolvePartMountingInterfaces(
  part: RobotPart,
  foundation?: FoundationConfig | null
): AttachmentInterface[] {
  const customList = part.customMountingInterfaces ?? [];
  const patternList = (part.mountingPatterns ?? []).flatMap((pattern) =>
    patternToAttachmentInterfaces(pattern)
  );
  const authoredList = [...customList, ...patternList];

  if (part.id === "foundation-chassis" && foundation) {
    if (foundation.mode === "imported" && authoredList.length > 0) {
      const baseInterfaces = getFoundationMountingInterfaces(foundation);
      const authoredIds = new Set(authoredList.map((iface) => iface.id));
      return [
        ...authoredList,
        ...baseInterfaces.filter((iface) => !authoredIds.has(iface.id)),
      ];
    }
    return [...getFoundationMountingInterfaces(foundation), ...authoredList];
  }

  const envelopeInterfaces = resolveStandardEnvelopeInterfaces(part);
  if (part.meshAssetId && authoredList.length > 0) {
    const authoredIds = new Set(authoredList.map((iface) => iface.id));
    return [
      ...authoredList,
      ...envelopeInterfaces.filter((iface) => !authoredIds.has(iface.id)),
    ];
  }

  return envelopeInterfaces;
}

/** Returns true when a hardware registry module is a multirotor propeller. */
export function isPropellerModule(
  mod: { readonly id?: string; readonly specs?: { readonly propellerProfile?: unknown; readonly workshopProfile?: { readonly mountCategory?: string } } } | null | undefined
): boolean {
  if (!mod) return false;
  if (mod.specs?.propellerProfile) return true;
  if (mod.specs?.workshopProfile?.mountCategory === "prop-shaft") return true;
  return Boolean(mod.id && /^prop-\d+/i.test(mod.id));
}

/** Returns true when a placed RobotPart is a multirotor propeller (distinct from rover wheels). */
export function isPropellerPart(part: RobotPart | null | undefined): boolean {
  if (!part) return false;
  const mod = hardwareRegistry.resolveForPart(part);
  if (isPropellerModule(mod)) return true;
  return Boolean(part.wheelCatalogueId && /^prop-\d+/i.test(part.wheelCatalogueId));
}

/** Returns true for axial face-mount brushless motors (e.g., 2212 outrunners). */
export function isAxialBrushlessMotorPart(part: RobotPart | null | undefined): boolean {
  if (!part || part.type !== "Motor") return false;
  return (
    part.motorCatalogueId === "brushless-2212-outrunner" ||
    part.motorCatalogueId === "brushless-2205-2300kv" ||
    part.electricalCatalogueId === "elec-brushless-2212" ||
    part.electricalCatalogueId === "elec-brushless-2205" ||
    (part.engineeringSpec?.category === "motor" &&
      Boolean(part.engineeringSpec.technology?.startsWith("brushless-dc")) &&
      part.engineeringSpec.mounting?.patternType === "face-mount")
  );
}

function resolveStandardEnvelopeInterfaces(part: RobotPart): AttachmentInterface[] {
  const extents =
    part.geometry?.shape === "cylinder"
      ? getPartBoundingExtents(part)
      : getPartBoxExtents(part);
  const [lx, hy, wz] = extents;
  const hx = lx * 0.5;
  const hhy = hy * 0.5;
  const hz = wz * 0.5;

  if (part.type === "Motor") {
    const isAxialFaceMountBrushless = isAxialBrushlessMotorPart(part);
    // Use unrotated local size along the motor shaft (+X) so upright [0,0,PI/2] motors keep exact half-length.
    const localMotorLen = isAxialFaceMountBrushless ? Math.max(0.01, part.size[0]) : lx;
    const localMotorHx = localMotorLen * 0.5;

    return [
      {
        id: "motor-mount",
        label: isAxialFaceMountBrushless
          ? "Rear X-Mount Base (-X)"
          : "Motor Housing Base",
        kind: "motor-mount",
        position: isAxialFaceMountBrushless ? [-localMotorHx, 0, 0] : [0, -hhy, 0],
        rotation: isAxialFaceMountBrushless ? [0, 0, -Math.PI / 2] : [0, 0, 0],
        compatibleWith: [
          "foundation-deck",
          "foundation-rail",
          "foundation-bumper",
          "rail-slot",
          "bracket-face",
          "plate-mount",
          "arm-motor-pad",
          "generic-structural",
        ],
        compatibilityStatus: "compatible",
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "motor-shaft",
        label: "Motor Output Shaft",
        kind: "motor-shaft",
        position: [localMotorHx + localMotorLen * 0.55, 0, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["wheel-hub"],
        compatibilityStatus:
          part.engineeringSpec?.category === "motor" && part.engineeringSpec.shaft
            ? "compatible"
            : "unknown",
        provenance:
          part.engineeringSpec?.category === "motor" && part.engineeringSpec.shaft
            ? part.engineeringSpec.generalProvenance ?? ESTIMATED_INTERFACE_PROVENANCE
            : UNKNOWN_INTERFACE_PROVENANCE,
      },
      ...(isAxialFaceMountBrushless
        ? [
            {
              id: "prop-shaft",
              label: "Propeller Hub Shaft (+X / +Y coaxial)",
              kind: "prop-shaft" as const,
              // Seats prop hub flush on the 2212 bearing boss shoulder (2.4 mm past bell cap, shaft extends 12 mm).
              // Rotation [0, 0, -PI/2] aligns child prop local +Y along motor local +X (world +Y when upright).
              position: [localMotorHx + 0.0024, 0, 0] as [number, number, number],
              rotation: [0, 0, -Math.PI / 2] as [number, number, number],
              compatibleWith: ["prop-shaft" as const],
              compatibilityStatus: "compatible" as const,
              provenance: ESTIMATED_INTERFACE_PROVENANCE,
            },
          ]
        : []),
    ];
  }

  if (isPropellerPart(part)) {
    // Matches PropellerGraphics hub height (getPropellerHubHeight(size[1]), centered at y = 0).
    const hubH = getPropellerHubHeight(part.size[1]);
    return [
      {
        id: "prop-hub",
        label: "Propeller Hub Bore",
        kind: "prop-shaft",
        position: [0, -hubH * 0.5, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["prop-shaft"],
        compatibilityStatus: "compatible",
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
    ];
  }

  if (part.type === "Wheel") {
    const cylAxis =
      part.geometry?.shape === "cylinder" ? part.geometry.axis : "x";
    const hubPosition: [number, number, number] =
      cylAxis === "z"
        ? [0, 0, -hz]
        : cylAxis === "y"
          ? [0, -hhy, 0]
          : [-hx, 0, 0];
    return [
      {
        id: "wheel-hub",
        label: "Wheel Hub Bore",
        kind: "wheel-hub",
        position: hubPosition,
        rotation: [0, 0, 0],
        compatibleWith: ["motor-shaft"],
        compatibilityStatus:
          part.engineeringSpec?.category === "wheel" && part.engineeringSpec.hub
            ? "compatible"
            : "unknown",
        provenance:
          part.engineeringSpec?.category === "wheel" && part.engineeringSpec.hub
            ? part.engineeringSpec.generalProvenance ?? ESTIMATED_INTERFACE_PROVENANCE
            : UNKNOWN_INTERFACE_PROVENANCE,
      },
    ];
  }

  if (isBoardElectronicsPart(part)) {
    const mod = hardwareRegistry.resolveForPart(part);
    const mountCategory =
      mod?.specs.workshopProfile?.mountCategory ??
      mod?.specs.electricalCatalogueProfile?.mechanicalMountCategory;
    if (mountCategory === "bracket-face") {
      return [
        {
          id: "component-base",
          label: "Bracket / Wall Mounting Face",
          kind: "bracket-face",
          position: [0, -hhy, 0],
          rotation: [0, 0, 0],
          compatibleWith: [
            "foundation-rail",
            "foundation-bumper",
            "foundation-deck",
            "bracket-face",
            "plate-mount",
            "rail-slot",
            "generic-structural",
          ],
          compatibilityStatus: "compatible",
          provenance: ESTIMATED_INTERFACE_PROVENANCE,
        },
      ];
    }
    if (mountCategory === "inline-harness") {
      return [
        {
          id: "component-base",
          label: "Inline Harness Tie-Down",
          kind: "generic-structural",
          position: [0, -hhy, 0],
          rotation: [0, 0, 0],
          compatibleWith: [
            "foundation-deck",
            "foundation-rail",
            "foundation-bumper",
            "plate-mount",
            "bracket-face",
            "rail-slot",
            "generic-structural",
          ],
          compatibilityStatus: "compatible",
          provenance: ESTIMATED_INTERFACE_PROVENANCE,
        },
      ];
    }
    if (mountCategory === "fc-stack") {
      return [
        {
          id: "component-base",
          label: "FC Stack Mount (30.5×30.5 mm)",
          kind: "fc-stack",
          position: [0, -hhy, 0],
          rotation: [0, 0, 0],
          compatibleWith: [
            "fc-stack",
            "foundation-deck",
            "plate-mount",
            "generic-structural",
          ],
          compatibilityStatus: "compatible",
          provenance: ESTIMATED_INTERFACE_PROVENANCE,
        },
      ];
    }
    return [
      {
        id: "component-base",
        label: "Bottom Mounting Pad",
        kind: "plate-mount",
        position: [0, -hhy, 0],
        rotation: [0, 0, 0],
        compatibleWith: [
          "foundation-deck",
          "plate-mount",
          "arm-zip-channel",
          "rail-slot",
          "generic-structural",
        ],
        compatibilityStatus: "compatible",
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
    ];
  }

  if (part.type === "Front Bumper" || part.structuralCategory === "bumper") {
    return [
      {
        id: "bumper-rear-mount",
        label: "Rear Mounting Face (-X)",
        kind: "generic-structural",
        position: [-hx, 0, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["foundation-bumper", "bracket-face", "rail-slot", "generic-structural"],
        compatibilityStatus: "compatible",
      },
      {
        id: "bumper-top-mount",
        label: "Top Flange (+Y)",
        kind: "plate-mount",
        position: [0, hhy, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["bracket-face", "generic-structural"],
        compatibilityStatus: "compatible",
      },
    ];
  }

  if (part.structuralCategory === "rail" || part.structuralCategory === "beam" || part.structuralCategory === "crossbar") {
    const kind: AttachmentInterfaceKind = "rail-slot";
    const spanConstraint = {
      maxLengthM: Math.max(lx, wz) * 1.4,
      maxWidthM: Math.max(lx, wz) * 1.1,
      maxPayloadKg: part.structuralCategory === "beam" ? 10 : 6,
    };
    return [
      {
        id: "rail-bottom",
        label: "Bottom Mounting Face",
        kind,
        position: [0, -hhy, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["foundation-deck", "foundation-rail", "bracket-face", "plate-mount", "rail-slot", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: spanConstraint,
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "rail-top",
        label: "Top Slot Channel",
        kind,
        position: [0, hhy, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["bracket-face", "plate-mount", "rail-slot", "motor-mount", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: spanConstraint,
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "rail-left-flange",
        label: "Side Slot (+Z)",
        kind,
        position: [0, 0, hz],
        rotation: [0, -Math.PI / 2, 0],
        compatibleWith: ["bracket-face", "rail-slot", "motor-mount", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: spanConstraint,
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "rail-right-flange",
        label: "Side Slot (-Z)",
        kind,
        position: [0, 0, -hz],
        rotation: [0, Math.PI / 2, 0],
        compatibleWith: ["bracket-face", "rail-slot", "motor-mount", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: spanConstraint,
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "rail-front-end",
        label: "Front End Cap (+X)",
        kind,
        position: [hx, 0, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["bracket-face", "rail-slot", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: { maxLengthM: 0.6, maxWidthM: 0.6, maxPayloadKg: 4 },
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "rail-rear-end",
        label: "Rear End Cap (-X)",
        kind,
        position: [-hx, 0, 0],
        rotation: [0, Math.PI, 0],
        compatibleWith: ["bracket-face", "rail-slot", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: { maxLengthM: 0.6, maxWidthM: 0.6, maxPayloadKg: 4 },
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
    ];
  }

  if (part.structuralCategory === "bracket") {
    const bracketConstraint = {
      maxLengthM: Math.max(0.55, lx * 3.5),
      maxWidthM: Math.max(0.55, wz * 3.5),
      maxPayloadKg: 4,
    };
    return [
      {
        id: "bracket-base",
        label: "Bracket Base Face (-Y)",
        kind: "bracket-face",
        position: [0, -hhy, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["foundation-deck", "foundation-rail", "rail-slot", "plate-mount", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: bracketConstraint,
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
      {
        id: "bracket-side-flange",
        label: "Vertical Flange (+X)",
        kind: "bracket-face",
        position: [hx, 0, 0],
        rotation: [0, 0, 0],
        compatibleWith: ["rail-slot", "plate-mount", "motor-mount", "generic-structural"],
        compatibilityStatus: "compatible",
        dimensionConstraint: bracketConstraint,
        provenance: ESTIMATED_INTERFACE_PROVENANCE,
      },
    ];
  }

  // Generic plate / spacer / standoff / structural block / armor plate
  const genericKind: AttachmentInterfaceKind =
    part.type === "Armor Plate" || part.structuralCategory === "plate"
      ? "plate-mount"
      : "generic-structural";
  return [
    {
      id: "mount-bottom",
      label: "Bottom Surface (-Y)",
      kind: genericKind,
      position: [0, -hhy, 0],
      rotation: [0, 0, 0],
      compatibleWith: [
        "foundation-deck",
        "foundation-rail",
        "rail-slot",
        "bracket-face",
        "plate-mount",
        "generic-structural",
      ],
      compatibilityStatus: "compatible",
    },
    {
      id: "mount-top",
      label: "Top Surface (+Y)",
      kind: genericKind,
      position: [0, hhy, 0],
      rotation: [0, 0, 0],
      compatibleWith: [
        "plate-mount",
        "bracket-face",
        "rail-slot",
        "generic-structural",
      ],
      compatibilityStatus: "compatible",
    },
    {
      id: "mount-left",
      label: "Side Face (+Z)",
      kind: "generic-structural",
      position: [0, 0, hz],
      rotation: [0, -Math.PI / 2, 0],
      compatibleWith: ["bracket-face", "rail-slot", "generic-structural"],
      compatibilityStatus: "compatible",
    },
    {
      id: "mount-right",
      label: "Side Face (-Z)",
      kind: "generic-structural",
      position: [0, 0, -hz],
      rotation: [0, Math.PI / 2, 0],
      compatibleWith: ["bracket-face", "rail-slot", "generic-structural"],
      compatibilityStatus: "compatible",
    },
  ];
}

/**
 * Checks whether connecting `parentId -> childId` introduces a parent-child cycle.
 */
export function hasAttachmentCycle(
  connections: readonly RobotConnection[],
  parentId: string,
  childId: string
): boolean {
  if (parentId === childId) return true;
  let current = parentId;
  const visited = new Set<string>();

  while (current) {
    if (visited.has(current)) return true;
    visited.add(current);
    if (current === childId) return true;
    const parentLink = connections.find(
      (conn) => (conn.childId ?? conn.targetId) === current
    );
    current = parentLink ? parentLink.parentId ?? parentLink.sourceId : "";
  }
  return false;
}

/** Composes parent and relative XYZ Euler rotations properly via Quaternion multiplication. */
export function composeEulerRotations(
  parentRotation: readonly [number, number, number],
  relativeRotation: readonly [number, number, number]
): [number, number, number] {
  if (
    Math.abs(parentRotation[0]) < 1e-12 &&
    Math.abs(parentRotation[1]) < 1e-12 &&
    Math.abs(parentRotation[2]) < 1e-12
  ) {
    return [relativeRotation[0], relativeRotation[1], relativeRotation[2]];
  }
  if (
    Math.abs(relativeRotation[0]) < 1e-12 &&
    Math.abs(relativeRotation[1]) < 1e-12 &&
    Math.abs(relativeRotation[2]) < 1e-12
  ) {
    return [parentRotation[0], parentRotation[1], parentRotation[2]];
  }
  const qParent = new Quaternion().setFromEuler(
    new Euler(parentRotation[0], parentRotation[1], parentRotation[2], "XYZ")
  );
  const qRel = new Quaternion().setFromEuler(
    new Euler(
      relativeRotation[0],
      relativeRotation[1],
      relativeRotation[2],
      "XYZ"
    )
  );
  const e = new Euler().setFromQuaternion(qParent.multiply(qRel), "XYZ");
  return [e.x, e.y, e.z];
}

/** Computes child XYZ Euler rotation relative to parent via exact Quaternion inversion. */
export function computeRelativeEulerRotation(
  parentRotation: readonly [number, number, number],
  worldRotation: readonly [number, number, number]
): [number, number, number] {
  if (
    Math.abs(parentRotation[0]) < 1e-12 &&
    Math.abs(parentRotation[1]) < 1e-12 &&
    Math.abs(parentRotation[2]) < 1e-12
  ) {
    return [worldRotation[0], worldRotation[1], worldRotation[2]];
  }
  const qParent = new Quaternion().setFromEuler(
    new Euler(parentRotation[0], parentRotation[1], parentRotation[2], "XYZ")
  );
  const qWorld = new Quaternion().setFromEuler(
    new Euler(worldRotation[0], worldRotation[1], worldRotation[2], "XYZ")
  );
  const qRel = qParent.invert().multiply(qWorld);
  const e = new Euler().setFromQuaternion(qRel, "XYZ");
  return [e.x, e.y, e.z];
}

/**
 * Computes relative & world transforms so that `childPart`'s mounting interface
 * rests flush at `parentPart`'s selected attachment interface using quaternion rotation composition.
 */
export function computeAttachedChildTransform(
  parentPart: RobotPart,
  parentInterface: AttachmentInterface,
  childPart: RobotPart,
  childInterface: AttachmentInterface
): AttachedTransformResult {
  const qParentIface = new Quaternion().setFromEuler(
    new Euler(...parentInterface.rotation, "XYZ")
  );
  const qChildIface = new Quaternion().setFromEuler(
    new Euler(...childInterface.rotation, "XYZ")
  );
  const qRel = qParentIface.multiply(qChildIface.invert());
  const relEuler = new Euler().setFromQuaternion(qRel, "XYZ");
  const relativeRotation: [number, number, number] = [
    relEuler.x,
    relEuler.y,
    relEuler.z,
  ];

  const rotatedChildOffset = new Vector3(...childInterface.position).applyQuaternion(
    qRel
  );

  const relativePosition: [number, number, number] = [
    parentInterface.position[0] - rotatedChildOffset.x,
    parentInterface.position[1] - rotatedChildOffset.y,
    parentInterface.position[2] - rotatedChildOffset.z,
  ];

  const parentRot = parentPart.rotation ?? [0, 0, 0];
  const qParent = new Quaternion().setFromEuler(new Euler(...parentRot, "XYZ"));
  const worldOffset = new Vector3(...relativePosition).applyQuaternion(qParent);

  const worldPosition: [number, number, number] = [
    parentPart.position[0] + worldOffset.x,
    parentPart.position[1] + worldOffset.y,
    parentPart.position[2] + worldOffset.z,
  ];

  const worldRotation = composeEulerRotations(parentRot, relativeRotation);

  void childPart;
  return {
    relativePosition,
    relativeRotation,
    worldPosition,
    worldRotation,
  };
}

/**
 * Converts a child's current world transform into parent-relative coordinates so manual
 * position/rotation tweaks can persist seamlessly in RobotConnection.
 */
export function computeRelativeTransformBetweenParts(
  parentPart: RobotPart,
  childWorldPosition: readonly [number, number, number],
  childWorldRotation: readonly [number, number, number]
): {
  readonly relativePosition: [number, number, number];
  readonly relativeRotation: [number, number, number];
} {
  const parentRot = parentPart.rotation ?? [0, 0, 0];
  const qParentInv = new Quaternion()
    .setFromEuler(new Euler(...parentRot, "XYZ"))
    .invert();
  const localPos = new Vector3(
    childWorldPosition[0] - parentPart.position[0],
    childWorldPosition[1] - parentPart.position[1],
    childWorldPosition[2] - parentPart.position[2]
  ).applyQuaternion(qParentInv);

  return {
    relativePosition: [localPos.x, localPos.y, localPos.z],
    relativeRotation: computeRelativeEulerRotation(parentRot, childWorldRotation),
  };
}
