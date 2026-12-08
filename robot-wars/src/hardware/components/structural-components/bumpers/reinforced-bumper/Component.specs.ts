import type { HardwareComponentSpecs } from "../../../../contracts";

export const reinforcedBumperSpecs: HardwareComponentSpecs = {
  id: "reinforced-bumper",
  name: "Reinforced Front Bumper",
  description:
    "Chamfered steel-style impact bar with rib stiffeners for frontal chassis protection.",
  category: "structural-components",
  subcategory: "bumpers",
  dimensions: { length: 0.14, height: 0.18, width: 1.35 },
  massKg: 0.85,
  color: "#f59e0b",
  geometry: {
    shape: "box",
    length: 0.14,
    height: 0.18,
    width: 1.35,
  },
  structuralProfile: {
    structuralCategory: "bumper",
    componentType: "Front Bumper",
    visualShape: "reinforced-bumper",
    minDimensions: { length: 0.06, height: 0.08, width: 0.5 },
    maxDimensions: { length: 0.4, height: 0.45, width: 2.8 },
  },
  engineeringSpec: {
    category: "structural",
    role: "protective-bumper",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:reinforced-bumper",
      notes:
        "Generic reinforced front bumper preset; impact energy ratings left undefined.",
    },
  },
};
