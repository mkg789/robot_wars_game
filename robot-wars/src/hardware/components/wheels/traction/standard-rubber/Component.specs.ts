import type { HardwareComponentSpecs } from "../../../../contracts";

export const standardRubberSpecs: HardwareComponentSpecs = {
  id: "standard-rubber",
  name: "Standard Rubber Wheel",
  description: "Versatile rubber tire for everyday robot builds.",
  category: "wheels",
  subcategory: "traction",
  dimensions: { length: 0.07, height: 0.22, width: 0.22 },
  massKg: 0.16,
  color: "#20242b",
  geometry: {
    shape: "cylinder",
    diameter: 0.22,
    axialWidth: 0.07,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.22,
    width: 0.07,
    wheelCategory: "Rubber",
    compatibleMotorIds: ["small-dc", "standard-dc", "high-torque-dc"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "rubber",
    fieldProvenance: {
      treadType: {
        method: "estimated",
        basis:
          "Adapted from catalogue category 'Rubber' and physical description",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:wheel:standard-rubber",
      notes:
        "Generic game preset wheel (220mm diameter, 70mm width). Not verified against an official manufacturer datasheet; hub bore dimensions, mechanical coupling tolerances, and traction coefficients are unverified and left undefined.",
    },
  },
};
