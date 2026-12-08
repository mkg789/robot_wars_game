import type { HardwareComponentSpecs } from "../../../../contracts";

export const highTorqueDcSpecs: HardwareComponentSpecs = {
  id: "high-torque-dc",
  name: "High-Torque DC Gear Motor",
  description: "Heavy-duty motor for larger or demanding builds.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.46, height: 0.42, width: 0.5 },
  massKg: 0.82,
  color: "#dc2626",
  geometry: {
    shape: "box",
    length: 0.46,
    height: 0.42,
    width: 0.5,
  },
  motorProfile: {
    rpm: 90,
    torque: 1.6,
    mountingFootprint: [0.66, 0.52],
    mechanical: {
      stallTorqueNm: 1.6,
      noLoadRpm: 90,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    mechanical: {
      stallTorqueNm: 1.6,
      noLoadSpeedRpm: 90,
      provenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:motor:high-torque-dc",
        notes:
          "Legacy catalogue preset mechanical values (1.6 N·m stall torque, 90 RPM no-load speed). Rated operating points, gear ratio, and efficiency are unverified and left undefined.",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.66, 0, 0.52],
    },
    fieldProvenance: {
      "mechanical.stallTorqueNm": {
        method: "estimated",
        basis: "Legacy catalogue preset value",
        notes: "Stall torque represents arbitrary game preset",
      },
      "mechanical.noLoadSpeedRpm": {
        method: "estimated",
        basis: "Legacy catalogue preset value",
        notes: "No-load RPM represents arbitrary game preset",
      },
      "mounting.footprintDimensionsM": {
        method: "estimated",
        basis: "Derived from catalogue mountingFootprint [0.66, 0.52]",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:motor:high-torque-dc",
      notes:
        "Generic game preset DC gear motor (90 RPM, 1.6 N·m). Not verified against an official manufacturer datasheet; electrical parameters, gearhead ratios, efficiency, and shaft geometry are unverified and left undefined.",
    },
  },
};
