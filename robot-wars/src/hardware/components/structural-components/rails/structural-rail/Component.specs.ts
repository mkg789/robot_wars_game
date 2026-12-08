import type { HardwareComponentSpecs } from "../../../../contracts";

export const structuralRailSpecs: HardwareComponentSpecs = {
  id: "structural-rail",
  name: "Aluminum Structural Rail",
  description:
    "T-slotted extrusion rail running along robot length (+X) for modular component attachment.",
  category: "structural-components",
  subcategory: "rails",
  dimensions: { length: 1.2, height: 0.06, width: 0.06 },
  massKg: 0.55,
  color: "#94a3b8",
  geometry: {
    shape: "box",
    length: 1.2,
    height: 0.06,
    width: 0.06,
  },
  structuralProfile: {
    structuralCategory: "rail",
    componentType: "Structural Block",
    visualShape: "structural-rail",
    minDimensions: { length: 0.25, height: 0.03, width: 0.03 },
    maxDimensions: { length: 3.5, height: 0.2, width: 0.2 },
  },
  engineeringSpec: {
    category: "structural",
    role: "chassis-frame",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:structural-rail",
      notes: "Generic extruded structural rail preset.",
    },
  },
};
