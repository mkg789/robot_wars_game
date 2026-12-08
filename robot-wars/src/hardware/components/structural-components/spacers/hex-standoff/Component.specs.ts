import type { HardwareComponentSpecs } from "../../../../contracts";

export const hexStandoffSpecs: HardwareComponentSpecs = {
  id: "hex-standoff",
  name: "Hex Standoff Post",
  description:
    "Hexagonal vertical standoff column for elevating plates, electronics trays, or covers.",
  category: "structural-components",
  subcategory: "spacers",
  dimensions: { length: 0.04, height: 0.1, width: 0.04 },
  massKg: 0.06,
  color: "#cbd5e1",
  geometry: {
    shape: "cylinder",
    diameter: 0.04,
    axialWidth: 0.1,
    axis: "y",
  },
  structuralProfile: {
    structuralCategory: "spacer",
    componentType: "Structural Block",
    visualShape: "hex-standoff",
    minDimensions: { length: 0.02, height: 0.02, width: 0.02 },
    maxDimensions: { length: 0.12, height: 0.4, width: 0.12 },
  },
  engineeringSpec: {
    category: "structural",
    role: "standoff",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:hex-standoff",
      notes: "Generic cylindrical hex standoff preset.",
    },
  },
};
