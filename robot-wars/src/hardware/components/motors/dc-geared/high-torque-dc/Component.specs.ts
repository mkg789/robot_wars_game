import type { HardwareComponentSpecs } from "../../../../contracts";

export const highTorqueDcSpecs: HardwareComponentSpecs = {
  id: "high-torque-dc",
  name: "37D Metal Gearmotor (GB37Y3530)",
  description: "37mm heavy-duty 12V spur/planetary metal gearmotor for mid-weight combat drivetrains.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.065, height: 0.037, width: 0.037 },
  massKg: 0.2,
  color: "#dc2626",
  geometry: {
    shape: "box",
    length: 0.065,
    height: 0.037,
    width: 0.037,
  },
  motorProfile: {
    rpm: 330,
    torque: 1.4,
    mountingFootprint: [0.065, 0.037],
    mechanical: {
      stallTorqueNm: 1.4,
      noLoadRpm: 330,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    electrical: {
      nominalVoltageV: 12.0,
      minVoltageV: 6.0,
      maxVoltageV: 16.0,
      noLoadCurrentA: 0.25,
      ratedCurrentA: 0.85,
      stallCurrentA: 5.2,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "GB37Y3530 / 37D 12V Metal Gearmotor Datasheet",
      },
    },
    mechanical: {
      stallTorqueNm: 1.4,
      noLoadSpeedRpm: 330,
      ratedSpeedRpm: 260,
      ratedTorqueNm: 0.35,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "GB37Y3530 / 37D 12V Metal Gearmotor Datasheet",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.065, 0, 0.037],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "GB37Y3530 / 37D 12V Metal Gearmotor Datasheet",
    },
  },
};
