import type { HardwareComponentSpecs } from "../../../../contracts";
import { datasheetProv } from "../../../../shared/electricalBuilders";

const DATASHEET_URL = "A2212 1000KV Brushless Outrunner Datasheet";
const BL_PROV = datasheetProv(DATASHEET_URL);
const BL_ENG_PROV = {
  method: "datasheet" as const,
  verified: true,
  source: DATASHEET_URL,
};

export const brushless2212OutrunnerSpecs: HardwareComponentSpecs = {
  id: "brushless-2212-outrunner",
  legacyIds: ["elec-brushless-2212"],
  name: "2212 Brushless Outrunner (1000KV)",
  description:
    "2212 1000KV 3-phase brushless outrunner motor (2S–4S 7.4–14.8V, 12A rated, 18A peak).",
  category: "motors",
  subcategory: "brushless",
  dimensions: { length: 0.03, height: 0.028, width: 0.028 },
  massKg: 0.055,
  color: "#d97706",
  geometry: {
    shape: "cylinder",
    diameter: 0.028,
    axialWidth: 0.03,
    axis: "x",
  },
  motorProfile: {
    rpm: 11100,
    torque: 0.42,
    mountingFootprint: [0.03, 0.028],
    mechanical: {
      stallTorqueNm: 0.42,
      noLoadRpm: 11100,
    },
    isDrivetrainMotor: false,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushless-dc-sensorless",
    electrical: {
      nominalVoltageV: 11.1,
      minVoltageV: 7.4,
      maxVoltageV: 14.8,
      noLoadCurrentA: 0.7,
      ratedCurrentA: 12.0,
      stallCurrentA: 18.0,
      provenance: BL_ENG_PROV,
    },
    mechanical: {
      stallTorqueNm: 0.42,
      noLoadSpeedRpm: 11100,
      ratedSpeedRpm: 8800,
      ratedTorqueNm: 0.14,
      provenance: BL_ENG_PROV,
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.03, 0, 0.028],
    },
    generalProvenance: BL_ENG_PROV,
  },
  electricalCatalogueProfile: {
    id: "elec-brushless-2212",
    name: "2212 Brushless Outrunner (1000KV)",
    category: "actuators",
    description:
      "2212 1000KV 3-phase brushless outrunner motor (7.4–14.8V, 12A rated, 18A peak).",
    partType: "Motor",
    dimensions: { length: 0.03, height: 0.028, width: 0.028 },
    massKg: 0.055,
    color: "#d97706",
    mechanicalMountCategory: "motor-mount",
    provenance: BL_PROV,
    assumptions: [
      "Requires 3-phase brushless ESC (>= 18A peak / >= 12A continuous); not compatible with brushed DC H-bridges.",
    ],
    electricalSpecTemplate: {
      componentType: "motor",
      model: "2212 Brushless Outrunner",
      interfaces: [
        {
          interfaceId: "bl-motor-drive-input",
          name: "3-Phase Brushless Drive Input (U/V/W)",
          role: "power-input",
          voltageSpec: { minV: 7.4, nominalV: 11.1, maxV: 14.8 },
          currentSpec: { nominalA: 12.0, maxContinuousA: 12.0, peakOrStallA: 18.0 },
          supportedSignals: ["pwm"],
          pinIds: ["pin-bl-phase-a", "pin-bl-phase-b"],
          reversiblePolarity: false,
          provenance: BL_PROV,
        },
      ],
      pins: [
        {
          pinId: "pin-bl-phase-a",
          pinName: "Phase A (U)",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { minV: 7.4, nominalV: 11.1, maxV: 14.8 },
          currentLimits: {
            nominalA: 12.0,
            maxContinuousA: 12.0,
            peakOrStallA: 18.0,
          },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: BL_PROV,
        },
        {
          pinId: "pin-bl-phase-b",
          pinName: "Phase B/C Return (V/W)",
          pinNumber: 2,
          pinType: "mixed",
          role: "power-bidirectional",
          direction: "bidirectional",
          supportedVoltage: { minV: 7.4, nominalV: 11.1, maxV: 14.8 },
          signalTypes: ["pwm"],
          pwmCapable: true,
          isPower: true,
          provenance: BL_PROV,
        },
      ],
      connectors: [],
      motorSpec: {
        nominalVoltageV: 11.1,
        minVoltageV: 7.4,
        maxVoltageV: 14.8,
        ratedCurrentA: 12.0,
        stallCurrentA: 18.0,
        noLoadCurrentA: 0.7,
        reversiblePolarity: false,
      },
      assumptions: [],
      unknownFields: [],
      provenance: BL_PROV,
    },
  },
};
