import type { HardwareComponentSpecs } from "../../../../contracts";

export const smallDcSpecs: HardwareComponentSpecs = {
  id: "small-dc",
  name: "Small DC Gear Motor",
  description: "Compact drive motor for lightweight robots.",
  category: "motors",
  subcategory: "dc-geared",
  dimensions: { length: 0.28, height: 0.26, width: 0.34 },
  massKg: 0.22,
  color: "#ef4444",
  geometry: {
    shape: "box",
    length: 0.28,
    height: 0.26,
    width: 0.34,
  },
  motorProfile: {
    rpm: 180,
    torque: 0.35,
    mountingFootprint: [0.42, 0.34],
    mechanical: {
      stallTorqueNm: 0.35,
      noLoadRpm: 180,
    },
    isDrivetrainMotor: true,
  },
  engineeringSpec: {
    category: "motor",
    technology: "brushed-dc",
    mechanical: {
      stallTorqueNm: 0.35,
      noLoadSpeedRpm: 180,
      provenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:motor:small-dc",
        notes:
          "Legacy catalogue preset mechanical values (0.35 N·m stall torque, 180 RPM no-load speed). Rated operating points, gear ratio, and efficiency are unverified and left undefined.",
      },
    },
    mounting: {
      patternType: "face-mount",
      footprintDimensionsM: [0.42, 0, 0.34],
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
        basis: "Derived from catalogue mountingFootprint [0.42, 0.34]",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:motor:small-dc",
      notes:
        "Generic game preset DC gear motor (180 RPM, 0.35 N·m). Not verified against an official manufacturer datasheet; electrical parameters, gearhead ratios, efficiency, and shaft geometry are unverified and left undefined.",
    },
  },
};
