import type { HardwareComponentSpecs } from "../../../../contracts";

export const standardRectangularSpecs: HardwareComponentSpecs = {
  id: "standard-rectangular",
  name: "Standard Rectangle",
  description: "Standard JGA25-class chassis (25 × 20 × 6 cm) with balanced mounting room.",
  category: "structural-components",
  subcategory: "chassis",
  dimensions: { length: 0.25, height: 0.06, width: 0.20 },
  massKg: 0.45,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 0.25,
    height: 0.06,
    width: 0.20,
  },
  foundationProfile: {
    icon: "▬",
    engineeringSpec: {
      category: "structural",
      role: "chassis-frame",
      fieldProvenance: {
        role: {
          method: "estimated",
          basis: "Designated structural role as robot foundation chassis frame",
        },
      },
      generalProvenance: {
        method: "datasheet",
        verified: false,
        source: "catalogue:foundation:standard-rectangular",
        notes:
          "Generic game preset chassis frame (0.25m × 0.20m × 0.06m / 25 × 20 × 6 cm). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
      },
    },
  },
  engineeringSpec: {
    category: "structural",
    role: "chassis-frame",
    fieldProvenance: {
      role: {
        method: "estimated",
        basis: "Designated structural role as robot foundation chassis frame",
      },
    },
    generalProvenance: {
      method: "datasheet",
      verified: false,
      source: "catalogue:foundation:standard-rectangular",
      notes:
        "Generic game preset chassis frame (0.25m × 0.20m × 0.06m / 25 × 20 × 6 cm). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
    },
  },
};
