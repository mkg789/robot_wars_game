import type { HardwareComponentSpecs } from "../../../../contracts";

export const longFrameSpecs: HardwareComponentSpecs = {
  id: "long-frame",
  name: "Long Frame",
  description: "Heavy 37D/RS-550 chassis (35 × 28 × 8 cm) for larger payloads.",
  category: "structural-components",
  subcategory: "chassis",
  dimensions: { length: 0.35, height: 0.08, width: 0.28 },
  massKg: 0.75,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 0.35,
    height: 0.08,
    width: 0.28,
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
          "Generic game preset chassis frame (0.35m × 0.28m × 0.08m / 35 × 28 × 8 cm). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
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
        "Generic game preset chassis frame (0.35m × 0.28m × 0.08m / 35 × 28 × 8 cm). Not verified against an official manufacturer specification; material alloy, wall thickness, and structural load capacity are unverified and left undefined.",
    },
  },
};
