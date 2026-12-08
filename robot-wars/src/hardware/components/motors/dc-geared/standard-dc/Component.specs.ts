import type { HardwareComponentSpecs } from "../../../../contracts";

export const standardDcSpecs: HardwareComponentSpecs = {
  id: "standard-dc",
  name: "Standard DC Gear Motor",
  description: "Balanced motor for general-purpose mobile bases.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.38, height: 0.34, width: 0.42 },
  massKg: 0.48,
  color: "#f97316",
  geometry: {
    shape: "box",
    length: 0.38,
    height: 0.34,
    width: 0.42,
  },
  motorProfile: {
    rpm: 150,
    torque: 0.8,
    mountingFootprint: [0.54, 0.42],
    mechanical: {
      stallTorqueNm: 0.8,
      noLoadRpm: 150,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    mechanical: {
      stallTorqueNm: 0.8,
      noLoadSpeedRpm: 150,
      provenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:motor:standard-dc",
        notes:
          "Legacy catalogue preset mechanical values (0.8 N·m stall torque, 150 RPM no-load speed). Rated operating points, gear ratio, and efficiency are unverified and left undefined.",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.54, 0, 0.42],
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
        basis: "Derived from catalogue mountingFootprint [0.54, 0.42]",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:motor:standard-dc",
      notes:
        "Generic game preset DC gear motor (150 RPM, 0.8 N·m). Not verified against an official manufacturer datasheet; electrical parameters, gearhead ratios, efficiency, and shaft geometry are unverified and left undefined.",
    },
  },
};
