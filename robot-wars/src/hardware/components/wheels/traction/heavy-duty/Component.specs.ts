import type { HardwareComponentSpecs } from "../../../../contracts";

export const heavyDutySpecs: HardwareComponentSpecs = {
  id: "heavy-duty",
  name: "Heavy-Duty Wheel",
  description: "Wider, reinforced tire for heavier assemblies.",
  category: "wheels",
  subcategory: "traction",
  dimensions: { length: 0.1, height: 0.28, width: 0.28 },
  massKg: 0.32,
  color: "#171a20",
  geometry: {
    shape: "cylinder",
    diameter: 0.28,
    axialWidth: 0.1,
    axis: "x",
  },
  wheelProfile: {
    diameter: 0.28,
    width: 0.1,
    wheelCategory: "Heavy-duty",
    compatibleMotorIds: ["standard-dc", "high-torque-dc"],
  },
  engineeringSpec: {
    category: "wheel",
    treadType: "polyurethane",
    fieldProvenance: {
      treadType: {
        method: "estimated",
        basis:
          "Adapted from catalogue category 'Heavy-duty' reinforced tire specification",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:wheel:heavy-duty",
      notes:
        "Generic game preset wheel (280mm diameter, 100mm width). Not verified against an official manufacturer datasheet; hub bore dimensions, mechanical coupling tolerances, and traction coefficients are unverified and left undefined.",
    },
  },
};
