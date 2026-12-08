import type { HardwareComponentSpecs } from "../../../../contracts";

export const gripSpecs: HardwareComponentSpecs = {
  id: "grip",
  name: "Grip Wheel",
  description: "Soft high-grip tread for improved traction.",
  category: "wheels",
  subcategory: "traction",
  dimensions: { length: 0.09, height: 0.24, width: 0.24 },
  massKg: 0.24,
  color: "#30343b",
  geometry: {
    shape: "cylinder",
    diameter: 0.24,
    axialWidth: 0.09,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.24,
    width: 0.09,
    wheelCategory: "Grip",
    compatibleMotorIds: ["small-dc", "standard-dc", "high-torque-dc"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "rubber",
    fieldProvenance: {
      treadType: {
        method: "estimated",
        basis:
          "Adapted from catalogue category 'Grip' soft high-traction tread specification",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:wheel:grip",
      notes:
        "Generic game preset wheel (240mm diameter, 90mm width). Not verified against an official manufacturer datasheet; hub bore dimensions, mechanical coupling tolerances, and traction coefficients are unverified and left undefined.",
    },
  },
};
