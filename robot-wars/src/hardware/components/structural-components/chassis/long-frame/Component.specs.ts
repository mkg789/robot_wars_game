import type { HardwareComponentSpecs } from "../../../../contracts";

export const longFrameSpecs: HardwareComponentSpecs = {
  id: "long-frame",
  name: "Long Frame",
  description: "Extended chassis for larger assemblies and payloads.",
  category: "structural-components",
  subcategory: "chassis",
  dimensions: { length: 2.6, height: 0.32, width: 1.25 },
  massKg: 3.0,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 2.6,
    height: 0.32,
    width: 1.25,
  },
  foundationProfile: {
    icon: "▰",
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
        source: "catalogue:foundation:long-frame",
        notes:
          "Generic game preset chassis frame (2.6m × 1.25m × 0.32m). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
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
      source: "catalogue:foundation:long-frame",
      notes:
        "Generic game preset chassis frame (2.6m × 1.25m × 0.32m). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
    },
  },
};
