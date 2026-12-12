/**
 * Geometric cross-sectional profile of a rotating drive or idler shaft.
 */
export type ShaftProfile =
  | "round"
  | "d-shaft"
  | "hex"
  | "spline"
  | "keyed"
  | "threaded";

/**
 * Mechanical interface specification for an output or idler shaft on a motor,
 * gearbox, or axle.
 */
export type ShaftInterface = {
  readonly identifier?: string;
  readonly profile: ShaftProfile;
  /** Shaft outer diameter in canonical meters (e.g. 0.004 for 4mm) */
  readonly diameterM?: number;
  /** Usable axial shaft length in canonical meters */
  readonly lengthM?: number;
  /** Flat depth in canonical meters for D-shafts (distance from outer diameter to flat surface) */
  readonly flatDepthM?: number;
  /** Keyway width in canonical meters for keyed shafts */
  readonly keywayWidthM?: number;
  /** Thread specification if threaded (e.g. 'M4x0.7', 'M5', '5/16-24') */
  readonly threadSpec?: string;
};

/**
 * Mechanical interface specification for a receiving bore/hub on a wheel, gear,
 * pulley, or coupling.
 */
export type HubInterface = {
  readonly identifier?: string;
  readonly profile: ShaftProfile;
  /** Inner bore diameter in canonical meters */
  readonly boreDiameterM?: number;
  /** Axial engagement depth of the hub in canonical meters */
  readonly engagementDepthM?: number;
  /** Hub retention or clamping mechanism */
  readonly retentionType?:
    | "set-screw"
    | "clamping"
    | "press-fit"
    | "nut"
    | "retaining-ring"
    | "pin";
  /** Fastener specification for retention (e.g. 'M3 set-screw') */
  readonly fastenerSpec?: string;
};

/**
 * Structural pattern for mounting components to chassis, bulkheads, or brackets.
 */
export type MountingPatternType =
  | "face-mount"
  | "foot-mount"
  | "flange-mount"
  | "bracket"
  | "clamp"
  | "plate-grid"
  | "custom";

/**
 * Bolt pattern layout and fastener dimensions.
 */
export type BoltPattern = {
  /** Fastener size / thread specification, e.g. 'M3', 'M4', '#6-32' */
  readonly boltSize: string;
  /** Number of bolt holes in the pattern */
  readonly holeCount: number;
  /** Bolt circle diameter (BCD) in canonical meters for circular/radial patterns */
  readonly boltCircleDiameterM?: number;
  /** Rectangular hole spacing [spacingX, spacingZ] in canonical meters */
  readonly rectangularSpacingM?: readonly [spacingX: number, spacingZ: number];
  /** Depth of tapped holes or max allowed thread engagement in meters */
  readonly maxThreadDepthM?: number;
};

/**
 * Mechanical mounting interface specification for attaching components structurally.
 */
export type MountingInterface = {
  readonly identifier?: string;
  readonly patternType: MountingPatternType;
  readonly boltPattern?: BoltPattern;
  /** Outer mounting footprint [length, height, width] in meters */
  readonly footprintDimensionsM?: readonly [number, number, number];
  /** Pilot boss / circular centering ring diameter in meters */
  readonly pilotDiameterM?: number;
};
