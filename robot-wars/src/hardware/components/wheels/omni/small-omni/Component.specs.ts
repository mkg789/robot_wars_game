import type { HardwareComponentSpecs } from "../../../../contracts";

export const smallOmniSpecs: HardwareComponentSpecs = {
  id: "small-omni",
  name: "Small Omni Wheel (36mm)",
  description: "Compact 36mm omni-directional wheel with side rollers for N20 micro robots.",
  category: "wheels",
  subcategory: "omni",
  dimensions: { length: 0.012, height: 0.036, width: 0.036 },
  massKg: 0.018,
  color: "#272b32",
  geometry: {
    shape: "cylinder",
    diameter: 0.036,
    axialWidth: 0.012,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.036,
    width: 0.012,
    wheelCategory: "Omni",
    compatibleMotorIds: ["small-dc", "standard-dc"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "omni-directional",
    generalProvenance: {
      method: "datasheet",
      verified: true,
      source: "36mm Commercial Micro Omni Wheel Specification",
    },
  },
};
