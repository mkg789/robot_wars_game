import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv } from "../../../../shared/electricalBuilders";
import {
  computeBrushlessOperatingPoint,
  RS2205_2300KV_PARAMS,
} from "./Component.logic";

const DATASHEET_URL = "RS2205 2300KV FPV Brushless Outrunner Reference Spec";
const BL_PROV = datasheetProv(DATASHEET_URL);
const BL_ENG_PROV = {
  method: "datasheet" as const,
  verified: true,
  source: DATASHEET_URL,
  notes: "3S–4S LiPo (11.1–16.8 V) 5-inch FPV freestyle motor; 16×16 / 16×19 mm M3 mount.",
};

export const BRUSHLESS_2205_GEOMETRY = {
  bodyLengthM: 0.025,
  bellDiameterM: 0.0275,
  shaftDiameterM: 0.005,
  shaftProtrusionLengthM: 0.012,
  xMountHoleSpacingYM: 0.016,
  xMountHoleSpacingZM: 0.019,
} as const;

const NOMINAL_V = 14.8;
const MIN_V = 11.1;
const MAX_V = 16.8;
const NO_LOAD_RPM = Math.round(NOMINAL_V * RS2205_2300KV_PARAMS.kvRpmPerV);
const RATED_POINT = computeBrushlessOperatingPoint(
  NOMINAL_V,
  RS2205_2300KV_PARAMS.ratedCurrentA,
  RS2205_2300KV_PARAMS
);
const BURST_POINT = computeBrushlessOperatingPoint(
  NOMINAL_V,
  RS2205_2300KV_PARAMS.peakBurstCurrentA,
  RS2205_2300KV_PARAMS
);
const RATED_TORQUE_NM = Number(RATED_POINT.torqueNm.toFixed(3));
const BURST_TORQUE_NM = Number(BURST_POINT.torqueNm.toFixed(3));

const ASSUMPTIONS = [
  "Designed for 5-inch props on 3S–4S LiPo packs; do not power directly on 6S (25.2 V).",
  "Requires a 3-phase brushless ESC (>= 30 A continuous / 35 A burst).",
  "Swap any two phase leads (U/V/W) or configure ESC firmware to reverse rotation.",
] as const;

export const brushless22052300kvSpecs: HardwareComponentSpecs = {
  id: "brushless-2205-2300kv",
  legacyIds: ["elec-brushless-2205"],
  name: "2205 FPV Brushless Motor (2300KV)",
  description:
    "Compact 2205 2300KV 3-phase FPV freestyle brushless motor (3S–4S 11.1–16.8 V, 30 g, 14 A rated / 26 A burst, 16×16/16×19 mm M3 mount).",
  category: "motors",
  subcategory: "brushless",
  dimensions: {
    length: BRUSHLESS_2205_GEOMETRY.bodyLengthM,
    height: BRUSHLESS_2205_GEOMETRY.bellDiameterM,
    width: BRUSHLESS_2205_GEOMETRY.bellDiameterM,
  },
  massKg: 0.03,
  color: "#2563eb",
  geometry: {
    shape: "cylinder",
    diameter: BRUSHLESS_2205_GEOMETRY.bellDiameterM,
    axialWidth: BRUSHLESS_2205_GEOMETRY.bodyLengthM,
    axis: "x",
  },
  datasheetUrl: DATASHEET_URL,
  provenance: BL_ENG_PROV,
  assumptions: [...ASSUMPTIONS],
  motorProfile: {
    rpm: NO_LOAD_RPM,
    torque: BURST_TORQUE_NM,
    kvRpmPerV: RS2205_2300KV_PARAMS.kvRpmPerV,
    mountingFootprint: [0.028, 0.028],
    mechanical: {
      stallTorqueNm: BURST_TORQUE_NM,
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
      noLoadCurrentA: RS2205_2300KV_PARAMS.noLoadCurrentA,
      ratedCurrentA: RS2205_2300KV_PARAMS.ratedCurrentA,
      stallCurrentA: RS2205_2300KV_PARAMS.peakBurstCurrentA,
      terminalResistanceOhm: RS2205_2300KV_PARAMS.effectiveResistanceOhm,
      provenance: BL_ENG_PROV,
    },
    mechanical: {
      stallTorqueNm: BURST_TORQUE_NM,
      noLoadSpeedRpm: NO_LOAD_RPM,
      ratedSpeedRpm: Math.round(RATED_POINT.rpm),
      ratedTorqueNm: RATED_TORQUE_NM,
      provenance: BL_ENG_PROV,
    },
    shaft: {
      profile: "round",
      diameterM: BRUSHLESS_2205_GEOMETRY.shaftDiameterM,
      lengthM: BRUSHLESS_2205_GEOMETRY.shaftProtrusionLengthM,
    },
    mounting: {
      patternType: "face-mount",
      boltPattern: {
        boltSize: "M3",
        holeCount: 4,
        rectangularSpacingM: [
          BRUSHLESS_2205_GEOMETRY.xMountHoleSpacingYM,
          BRUSHLESS_2205_GEOMETRY.xMountHoleSpacingZM,
        ],
      },
      footprintDimensionsM: [0, 0.028, 0.028],
    },
    generalProvenance: BL_ENG_PROV,
  },
  electricalCatalogueProfile: {
    id: "elec-brushless-2205",
    name: "2205 FPV Brushless Motor (2300KV)",
    category: "actuators",
    description:
      "2205 2300KV 3-phase FPV brushless motor (3S–4S 11.1–16.8 V, 14 A rated, 26 A burst).",
    partType: "Motor",
    dimensions: {
      length: BRUSHLESS_2205_GEOMETRY.bodyLengthM,
      height: BRUSHLESS_2205_GEOMETRY.bellDiameterM,
      width: BRUSHLESS_2205_GEOMETRY.bellDiameterM,
    },
    massKg: 0.03,
    color: "#2563eb",
    mechanicalMountCategory: "motor-mount",
    datasheetUrl: DATASHEET_URL,
    provenance: BL_PROV,
    assumptions: [...ASSUMPTIONS],
    electricalSpecTemplate: {
      componentType: "motor",
      model: "2205 2300KV FPV Brushless",
      interfaces: [
        {
          interfaceId: "bl-motor-drive-input",
          name: "3-Phase Brushless Drive Input (U/V/W)",
          role: "power-input",
          voltageSpec: { minV: MIN_V, nominalV: NOMINAL_V, maxV: MAX_V },
          currentSpec: {
            nominalA: RS2205_2300KV_PARAMS.ratedCurrentA,
            maxContinuousA: RS2205_2300KV_PARAMS.ratedCurrentA,
            peakOrStallA: RS2205_2300KV_PARAMS.peakBurstCurrentA,
          },
          supportedSignals: ["pwm"],
          pinIds: ["pin-bl-phase-u", "pin-bl-phase-v", "pin-bl-phase-w"],
          reversiblePolarity: false,
          constraints: ["3S–4S 3-phase brushless ESC only."],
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
            nominalA: RS2205_2300KV_PARAMS.ratedCurrentA,
            maxContinuousA: RS2205_2300KV_PARAMS.ratedCurrentA,
            peakOrStallA: RS2205_2300KV_PARAMS.peakBurstCurrentA,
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
            nominalA: RS2205_2300KV_PARAMS.ratedCurrentA,
            maxContinuousA: RS2205_2300KV_PARAMS.ratedCurrentA,
            peakOrStallA: RS2205_2300KV_PARAMS.peakBurstCurrentA,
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
            nominalA: RS2205_2300KV_PARAMS.ratedCurrentA,
            maxContinuousA: RS2205_2300KV_PARAMS.ratedCurrentA,
            peakOrStallA: RS2205_2300KV_PARAMS.peakBurstCurrentA,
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
        ratedCurrentA: RS2205_2300KV_PARAMS.ratedCurrentA,
        stallCurrentA: RS2205_2300KV_PARAMS.peakBurstCurrentA,
        noLoadCurrentA: RS2205_2300KV_PARAMS.noLoadCurrentA,
        reversiblePolarity: false,
      },
      assumptions: [...ASSUMPTIONS],
      unknownFields: [],
      provenance: BL_PROV,
    },
  },
};
