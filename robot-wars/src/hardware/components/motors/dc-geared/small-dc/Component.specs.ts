import type { HardwareComponentSpecs } from "../../../../contracts";

export const smallDcSpecs: HardwareComponentSpecs = {
  id: "small-dc",
  name: "N20 Micro Metal Gearmotor",
  description: "Compact 6V micro metal gearmotor for lightweight combat and sumo robots.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.025, height: 0.01, width: 0.012 },
  massKg: 0.01,
  color: "#ef4444",
  geometry: {
    shape: "box",
    length: 0.025,
    height: 0.01,
    width: 0.012,
  },
  motorProfile: {
    rpm: 200,
    torque: 0.12,
    mountingFootprint: [0.025, 0.012],
    mechanical: {
      stallTorqueNm: 0.12,
      noLoadRpm: 200,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    electrical: {
      nominalVoltageV: 6.0,
      minVoltageV: 3.0,
      maxVoltageV: 9.0,
      noLoadCurrentA: 0.05,
      ratedCurrentA: 0.1,
      stallCurrentA: 1.2,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "N20 6V Micro Metal Gearmotor Datasheet",
      },
    },
    mechanical: {
      stallTorqueNm: 0.12,
      noLoadSpeedRpm: 200,
      ratedSpeedRpm: 165,
      ratedTorqueNm: 0.03,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "N20 6V Micro Metal Gearmotor Datasheet",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.025, 0, 0.012],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "N20 6V Micro Metal Gearmotor Datasheet",
    },
  },
};
