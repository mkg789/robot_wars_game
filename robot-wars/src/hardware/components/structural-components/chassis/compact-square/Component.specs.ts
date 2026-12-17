import type { HardwareComponentSpecs } from "../../../../contracts";

export const compactSquareSpecs: HardwareComponentSpecs = {
  id: "compact-square",
  name: "Compact Square",
  description: "Compact N20-class chassis (15 × 12 × 4 cm) for lightweight micro robots.",
  category: "structural-components",
  subcategory: "chassis",
  dimensions: { length: 0.15, height: 0.04, width: 0.12 },
  massKg: 0.25,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 0.15,
    height: 0.04,
    width: 0.12,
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
          "Generic game preset chassis frame (0.15m × 0.12m × 0.04m / 15 × 12 × 4 cm). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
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
        "Generic game preset chassis frame (0.15m × 0.12m × 0.04m / 15 × 12 × 4 cm). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
    },
  },
};
