import type { HardwareComponentSpecs } from "../../../../contracts";

export const standardDcSpecs: HardwareComponentSpecs = {
  id: "standard-dc",
  name: "JGA25-370 DC Gearmotor",
  description: "25mm metal gearmotor (12V) for general-purpose differential drivetrains.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.054, height: 0.025, width: 0.025 },
  massKg: 0.095,
  color: "#f97316",
  geometry: {
    shape: "box",
    length: 0.054,
    height: 0.025,
    width: 0.025,
  },
  motorProfile: {
    rpm: 220,
    torque: 0.45,
    mountingFootprint: [0.054, 0.025],
    mechanical: {
      stallTorqueNm: 0.45,
      noLoadRpm: 220,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    electrical: {
      nominalVoltageV: 12.0,
      minVoltageV: 6.0,
      maxVoltageV: 15.0,
      noLoadCurrentA: 0.12,
      ratedCurrentA: 0.35,
      stallCurrentA: 2.4,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "JGA25-370 12V DC Gearmotor Datasheet",
      },
    },
    mechanical: {
      stallTorqueNm: 0.45,
      noLoadSpeedRpm: 220,
      ratedSpeedRpm: 170,
      ratedTorqueNm: 0.12,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "JGA25-370 12V DC Gearmotor Datasheet",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.054, 0, 0.025],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "JGA25-370 12V DC Gearmotor Datasheet",
    },
  },
};
