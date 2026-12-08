import type { HardwareComponentSpecs } from "../../../../contracts";

export const crossbarSpecs: HardwareComponentSpecs = {
  id: "crossbar",
  name: "Crossbar Support",
  description:
    "Lateral cross-brace spanning chassis width (+Z/-Z) to stiffen side rails and frame bays.",
  category: "structural-components",
  subcategory: "crossbars",
  dimensions: { length: 0.08, height: 0.06, width: 1.2 },
  massKg: 0.45,
  color: "#7c8b99",
  geometry: {
    shape: "box",
    length: 0.08,
    height: 0.06,
    width: 1.2,
  },
  structuralProfile: {
    structuralCategory: "crossbar",
    componentType: "Structural Block",
    visualShape: "crossbar",
    minDimensions: { length: 0.03, height: 0.03, width: 0.25 },
    maxDimensions: { length: 0.3, height: 0.2, width: 2.8 },
  },
  engineeringSpec: {
    category: "structural",
    role: "bulkhead",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:crossbar",
      notes: "Generic lateral structural brace preset.",
    },
  },
};
