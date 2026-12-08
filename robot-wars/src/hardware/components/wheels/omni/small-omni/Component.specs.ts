import type { HardwareComponentSpecs } from "../../../../contracts";

export const smallOmniSpecs: HardwareComponentSpecs = {
  id: "small-omni",
  name: "Small Omni Wheel",
  description: "Compact omni-directional wheel with side rollers.",
  category: "wheels",
  subcategory: "omni",
  dimensions: { length: 0.055, height: 0.16, width: 0.16 },
  massKg: 0.12,
  color: "#272b32",
  geometry: {
    shape: "cylinder",
    diameter: 0.16,
    axialWidth: 0.055,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.16,
    width: 0.055,
    wheelCategory: "Omni",
    compatibleMotorIds: ["small-dc", "standard-dc"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "omni-directional",
    fieldProvenance: {
      treadType: {
        method: "estimated",
        basis:
          "Adapted from catalogue category 'Omni' multi-directional roller wheel specification",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:wheel:small-omni",
      notes:
        "Generic game preset wheel (160mm diameter, 55mm width). Not verified against an official manufacturer datasheet; hub bore dimensions, mechanical coupling tolerances, and traction coefficients are unverified and left undefined.",
    },
  },
};
