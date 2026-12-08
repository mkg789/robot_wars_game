import type { HardwareComponentSpecs } from "../../../../contracts";

export const spacerSpecs: HardwareComponentSpecs = {
  id: "spacer",
  name: "Chassis Spacer Collar",
  description:
    "Compact cylindrical spacer bushing for fine vertical offset or shaft/bracket clearance.",
  category: "structural-components",
  subcategory: "spacers",
  dimensions: { length: 0.05, height: 0.04, width: 0.05 },
  massKg: 0.03,
  color: "#94a3b8",
  geometry: {
    shape: "cylinder",
    diameter: 0.05,
    axialWidth: 0.04,
    axis: "y",
  },
  structuralProfile: {
    structuralCategory: "spacer",
    componentType: "Structural Block",
    visualShape: "spacer",
    minDimensions: { length: 0.02, height: 0.01, width: 0.02 },
    maxDimensions: { length: 0.15, height: 0.2, width: 0.15 },
  },
  engineeringSpec: {
    category: "structural",
    role: "standoff",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:spacer",
      notes: "Generic cylindrical spacer preset.",
    },
  },
};
