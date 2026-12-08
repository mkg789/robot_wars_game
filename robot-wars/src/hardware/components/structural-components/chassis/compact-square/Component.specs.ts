import type { HardwareComponentSpecs } from "../../../../contracts";

export const compactSquareSpecs: HardwareComponentSpecs = {
  id: "compact-square",
  name: "Compact Square",
  description: "Balanced small chassis for lightweight robots.",
  category: "structural-components",
  subcategory: "chassis",
  dimensions: { length: 1.6, height: 0.28, width: 1.4 },
  massKg: 2.0,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 1.6,
    height: 0.28,
    width: 1.4,
  },
  foundationProfile: {
    icon: "▣",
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
        source: "catalogue:foundation:compact-square",
        notes:
          "Generic game preset chassis frame (1.6m × 1.4m × 0.28m). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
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
      source: "catalogue:foundation:compact-square",
      notes:
        "Generic game preset chassis frame (1.6m × 1.4m × 0.28m). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
    },
  },
};
