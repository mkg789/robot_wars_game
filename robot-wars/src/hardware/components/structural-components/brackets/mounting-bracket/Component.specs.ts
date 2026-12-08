import type { HardwareComponentSpecs } from "../../../../contracts";

export const mountingBracketSpecs: HardwareComponentSpecs = {
  id: "mounting-bracket",
  name: "Universal Mounting Bracket",
  description:
    "U-channel flanged saddle bracket for securing actuators, rails, and sub-assemblies.",
  category: "structural-components",
  subcategory: "brackets",
  dimensions: { length: 0.16, height: 0.12, width: 0.14 },
  massKg: 0.22,
  color: "#475569",
  geometry: {
    shape: "box",
    length: 0.16,
    height: 0.12,
    width: 0.14,
  },
  structuralProfile: {
    structuralCategory: "bracket",
    componentType: "Structural Block",
    visualShape: "mounting-bracket",
    minDimensions: { length: 0.08, height: 0.06, width: 0.06 },
    maxDimensions: { length: 0.5, height: 0.4, width: 0.5 },
  },
  engineeringSpec: {
    category: "structural",
    role: "bulkhead",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:mounting-bracket",
      notes:
        "Generic Workshop saddle bracket preset; bolt shear and thread ratings left undefined.",
    },
  },
};
