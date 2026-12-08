import type { HardwareComponentSpecs } from "../../../../contracts";

export const standardRectangularSpecs: HardwareComponentSpecs = {
  id: "standard-rectangular",
  name: "Standard Rectangle",
  description: "Versatile four-wheel base with ample mounting room.",
  category: "structural-components",
  subcategory: "chassis",
  dimensions: { length: 2, height: 0.35, width: 1.5 },
  massKg: 2.5,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 2,
    height: 0.35,
    width: 1.5,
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
          "Generic game preset chassis frame (2.0m × 1.5m × 0.35m). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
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
        "Generic game preset chassis frame (2.0m × 1.5m × 0.35m). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
    },
  },
};
