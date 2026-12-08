import type { HardwareComponentSpecs } from "../../../../contracts";

export const lBracketSpecs: HardwareComponentSpecs = {
  id: "l-bracket",
  name: "90° L-Bracket",
  description:
    "Right-angle gusseted aluminum bracket for perpendicular rail, plate, and chassis mounting.",
  category: "structural-components",
  subcategory: "brackets",
  dimensions: { length: 0.14, height: 0.14, width: 0.08 },
  massKg: 0.18,
  color: "#64748b",
  geometry: {
    shape: "box",
    length: 0.14,
    height: 0.14,
    width: 0.08,
  },
  structuralProfile: {
    structuralCategory: "bracket",
    componentType: "Structural Block",
    visualShape: "l-bracket",
    minDimensions: { length: 0.06, height: 0.06, width: 0.04 },
    maxDimensions: { length: 0.45, height: 0.45, width: 0.35 },
  },
  engineeringSpec: {
    category: "structural",
    role: "bulkhead",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:l-bracket",
      notes: "Generic Workshop L-bracket preset with nominal SI envelope.",
    },
  },
};
