import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv } from "../../../../shared/electricalBuilders";
import {
  A2212_1000KV_PARAMS,
  computeBrushlessOperatingPoint,
} from "./Component.logic";

const DATASHEET_URL = "A2212 1000KV Brushless Outrunner Datasheet";
const BL_PROV = datasheetProv(DATASHEET_URL);
const BL_ENG_PROV = {
  method: "datasheet" as const,
  verified: true,
  source: DATASHEET_URL,
  notes:
    "2S–3S LiPo (7.4–12.6V); 18.0A rating is an ESC-safe short-duration burst ceiling (theoretical locked-rotor draw at 11.1V exceeds 55A and risks winding burnout).",
};

/**
 * Calibrated physical dimensions (SI meters) for standard 2212-size brushless outrunners.
 * Axis convention: +X = shaft-forward, +Y = up, +Z = left.
 */
export const BRUSHLESS_2212_GEOMETRY = {
  statorDiameterM: 0.022,
  statorLengthM: 0.012,
  statorToothCount: 12,
  bellDiameterM: 0.0278,
  bellLengthM: 0.016,
  bodyWithoutShaftLengthM: 0.027,
  bodyWithBaseCollarLengthM: 0.03,
  baseCollarDiameterM: 0.0278,
  baseCollarLengthM: 0.0085,
  bellSkirtGapM: 0.0015,
  shaftDiameterM: 0.00317,
  shaftProtrusionLengthM: 0.012,
  xMountHoleSpacingYM: 0.016,
  xMountHoleSpacingZM: 0.019,
  xMountBoltDiameterM: 0.003,
  xMountArmThicknessM: 0.002,
} as const;

const NOMINAL_V = 11.1;
const MIN_V = 7.4;
const MAX_V = 12.6;
const NO_LOAD_RPM = Math.round(NOMINAL_V * A2212_1000KV_PARAMS.kvRpmPerV);
const RATED_POINT = computeBrushlessOperatingPoint(
  NOMINAL_V,
  A2212_1000KV_PARAMS.ratedCurrentA,
  A2212_1000KV_PARAMS
);
const BURST_POINT = computeBrushlessOperatingPoint(
  NOMINAL_V,
  A2212_1000KV_PARAMS.peakBurstCurrentA,
  A2212_1000KV_PARAMS
);
const RATED_TORQUE_NM = Number(RATED_POINT.torqueNm.toFixed(3));
const RATED_SPEED_RPM = Math.round(RATED_POINT.rpm);
const BURST_PEAK_TORQUE_NM = Number(BURST_POINT.torqueNm.toFixed(3));

const BRUSHLESS_PHASE_ASSUMPTIONS = [
  "Requires a 3-phase sensorless/sensored brushless ESC (>= 18A burst / >= 12A continuous); never connect directly to brushed DC H-bridges or raw battery rails.",
  "18.0A peak current is an ESC-safe short-duration burst limit; theoretical locked-rotor current at 11.1V exceeds ~55A and will overheat stator windings.",
  "Direction cannot be reversed by DC supply polarity reversal (`reversiblePolarity: false`); swap any two phase leads (U/V/W) or configure ESC firmware.",
] as const;

export const brushless2212OutrunnerSpecs: HardwareComponentSpecs = {
  id: "brushless-2212-outrunner",
  legacyIds: ["elec-brushless-2212"],
  name: "2212 Brushless Outrunner (1000KV)",
  description:
    "2212 1000KV 3-phase brushless outrunner motor (2S–3S 7.4–12.6V, 12A rated / ~0.108 N·m, 18A ESC-safe burst).",
  category: "motors",
  subcategory: "brushless",
  dimensions: {
    length: BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM,
    height: 0.028,
    width: 0.028,
  },
  massKg: 0.055,
  color: "#d97706",
  geometry: {
    shape: "cylinder",
    diameter: 0.028,
    axialWidth: BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM,
    axis: "x",
  },
  datasheetUrl: DATASHEET_URL,
  provenance: BL_ENG_PROV,
  assumptions: [...BRUSHLESS_PHASE_ASSUMPTIONS],
  motorProfile: {
    rpm: NO_LOAD_RPM,
    torque: BURST_PEAK_TORQUE_NM,
    kvRpmPerV: A2212_1000KV_PARAMS.kvRpmPerV,
    mountingFootprint: [0.028, 0.028],
    mechanical: {
      stallTorqueNm: BURST_PEAK_TORQUE_NM,
      noLoadRpm: NO_LOAD_RPM,
    },
    isDrivetrainMotor: false,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushless-dc-sensorless",
    isDrivetrainMotor: false,
    electrical: {
      nominalVoltageV: NOMINAL_V,
      minVoltageV: MIN_V,
      maxVoltageV: MAX_V,
      noLoadCurrentA: A2212_1000KV_PARAMS.noLoadCurrentA,
      ratedCurrentA: A2212_1000KV_PARAMS.ratedCurrentA,
      stallCurrentA: A2212_1000KV_PARAMS.peakBurstCurrentA,
      terminalResistanceOhm: A2212_1000KV_PARAMS.effectiveResistanceOhm,
      provenance: BL_ENG_PROV,
    },
    mechanical: {
      stallTorqueNm: BURST_PEAK_TORQUE_NM,
      noLoadSpeedRpm: NO_LOAD_RPM,
      ratedSpeedRpm: RATED_SPEED_RPM,
      ratedTorqueNm: RATED_TORQUE_NM,
      provenance: BL_ENG_PROV,
    },
    shaft: {
      profile: "round",
      diameterM: BRUSHLESS_2212_GEOMETRY.shaftDiameterM,
      lengthM: BRUSHLESS_2212_GEOMETRY.shaftProtrusionLengthM,
    },
    mounting: {
      patternType: "face-mount",
      boltPattern: {
        boltSize: "M3",
        holeCount: 4,
        rectangularSpacingM: [
          BRUSHLESS_2212_GEOMETRY.xMountHoleSpacingYM,
          BRUSHLESS_2212_GEOMETRY.xMountHoleSpacingZM,
        ],
      },
      // Mounting flange lies in the Y-Z plane perpendicular to +X shaft axis.
      footprintDimensionsM: [0, 0.028, 0.028],
    },
    generalProvenance: BL_ENG_PROV,
  },
  electricalCatalogueProfile: {
    id: "elec-brushless-2212",
    name: "2212 Brushless Outrunner (1000KV)",
    category: "actuators",
    description:
      "2212 1000KV 3-phase brushless outrunner motor (2S–3S 7.4–12.6V, 12A rated, 18A burst).",
    partType: "Motor",
    dimensions: {
      length: BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM,
      height: 0.028,
      width: 0.028,
    },
    massKg: 0.055,
    color: "#d97706",
    mechanicalMountCategory: "motor-mount",
    datasheetUrl: DATASHEET_URL,
    provenance: BL_PROV,
    assumptions: [...BRUSHLESS_PHASE_ASSUMPTIONS],
    electricalSpecTemplate: {
      componentType: "motor",
      model: "2212 Brushless Outrunner",
      interfaces: [
        {
          interfaceId: "bl-motor-drive-input",
          name: "3-Phase Brushless Drive Input (U/V/W)",
          role: "power-input",
          voltageSpec: { minV: MIN_V, nominalV: NOMINAL_V, maxV: MAX_V },
          currentSpec: {
            nominalA: A2212_1000KV_PARAMS.ratedCurrentA,
            maxContinuousA: A2212_1000KV_PARAMS.ratedCurrentA,
            peakOrStallA: A2212_1000KV_PARAMS.peakBurstCurrentA,
          },
          supportedSignals: ["pwm"],
          pinIds: ["pin-bl-phase-u", "pin-bl-phase-v", "pin-bl-phase-w"],
          reversiblePolarity: false,
          constraints: [
            "Connect all 3 phases (U, V, W) to a 3-phase brushless ESC only.",
          ],
          provenance: BL_PROV,
        },
      ],
      pins: [
        {
          pinId: "pin-bl-phase-u",
          pinName: "Phase U",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: MIN_V, nominalV: NOMINAL_V, maxV: MAX_V },
          currentLimits: {
            nominalA: A2212_1000KV_PARAMS.ratedCurrentA,
            maxContinuousA: A2212_1000KV_PARAMS.ratedCurrentA,
            peakOrStallA: A2212_1000KV_PARAMS.peakBurstCurrentA,
          },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: BL_PROV,
        },
        {
          pinId: "pin-bl-phase-v",
          pinName: "Phase V",
          pinNumber: 2,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: MIN_V, nominalV: NOMINAL_V, maxV: MAX_V },
          currentLimits: {
            nominalA: A2212_1000KV_PARAMS.ratedCurrentA,
            maxContinuousA: A2212_1000KV_PARAMS.ratedCurrentA,
            peakOrStallA: A2212_1000KV_PARAMS.peakBurstCurrentA,
          },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: BL_PROV,
        },
        {
          pinId: "pin-bl-phase-w",
          pinName: "Phase W",
          pinNumber: 3,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: MIN_V, nominalV: NOMINAL_V, maxV: MAX_V },
          currentLimits: {
            nominalA: A2212_1000KV_PARAMS.ratedCurrentA,
            maxContinuousA: A2212_1000KV_PARAMS.ratedCurrentA,
            peakOrStallA: A2212_1000KV_PARAMS.peakBurstCurrentA,
          },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: BL_PROV,
        },
      ],
      connectors: [],
      motorSpec: {
        phaseTopology: "brushless-3phase",
        nominalVoltageV: NOMINAL_V,
        minVoltageV: MIN_V,
        maxVoltageV: MAX_V,
        ratedCurrentA: A2212_1000KV_PARAMS.ratedCurrentA,
        stallCurrentA: A2212_1000KV_PARAMS.peakBurstCurrentA,
        noLoadCurrentA: A2212_1000KV_PARAMS.noLoadCurrentA,
        reversiblePolarity: false,
      },
      assumptions: [...BRUSHLESS_PHASE_ASSUMPTIONS],
      unknownFields: [],
      provenance: BL_PROV,
    },
  },
};
