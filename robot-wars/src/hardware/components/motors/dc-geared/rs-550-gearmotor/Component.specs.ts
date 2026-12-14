import type { HardwareComponentSpecs } from "../../../../contracts";

export const rs550GearmotorSpecs: HardwareComponentSpecs = {
  id: "rs-550-gearmotor",
  name: "RS-550 Planetary Gearmotor",
  description:
    "High-power 550-class planetary DC gearmotor (12V nom, 2.8A rated, 28A stall) for combat drivetrains.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.078, height: 0.036, width: 0.036 },
  massKg: 0.28,
  color: "#991b1b",
  geometry: {
    shape: "box",
    length: 0.078,
    height: 0.036,
    width: 0.036,
  },
  motorProfile: {
    rpm: 400,
    torque: 2.8,
    mountingFootprint: [0.078, 0.036],
    mechanical: {
      stallTorqueNm: 2.8,
      noLoadRpm: 400,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    electrical: {
      nominalVoltageV: 12.0,
      minVoltageV: 7.2,
      maxVoltageV: 18.0,
      noLoadCurrentA: 0.75,
      ratedCurrentA: 2.8,
      stallCurrentA: 28.0,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "RS-550 Planetary Gearmotor (12V) Commercial Datasheet",
      },
    },
    mechanical: {
      stallTorqueNm: 2.8,
      noLoadSpeedRpm: 400,
      ratedSpeedRpm: 320,
      ratedTorqueNm: 0.72,
      provenance: {
        method: "datasheet",
        verified: true,
        source: "RS-550 Planetary Gearmotor (12V) Commercial Datasheet",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.078, 0, 0.036],
    },
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "RS-550 Planetary Gearmotor (12V) Commercial Datasheet",
    },
  },
};
