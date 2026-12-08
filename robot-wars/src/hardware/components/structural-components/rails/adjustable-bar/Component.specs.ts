import type { HardwareComponentSpecs } from "../../../../contracts";

export const adjustableBarSpecs: HardwareComponentSpecs = {
  id: "adjustable-bar",
  name: "Slotted Mounting Bar",
  description:
    "Dual-slot adjustable carrier bar allowing flexible fore/aft or lateral hardware alignment.",
  category: "structural-components",
  subcategory: "rails",
  dimensions: { length: 0.72, height: 0.04, width: 0.1 },
  massKg: 0.34,
  color: "#38bdf8",
  geometry: {
    shape: "box",
    length: 0.72,
    height: 0.04,
    width: 0.1,
  },
  structuralProfile: {
    structuralCategory: "rail",
    componentType: "Structural Block",
    visualShape: "adjustable-bar",
    minDimensions: { length: 0.2, height: 0.02, width: 0.05 },
    maxDimensions: { length: 2.5, height: 0.15, width: 0.4 },
  },
  engineeringSpec: {
    category: "structural",
    role: "chassis-frame",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:adjustable-bar",
      notes: "Generic slotted bar preset.",
    },
  },
};
