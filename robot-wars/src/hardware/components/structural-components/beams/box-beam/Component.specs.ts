import type { HardwareComponentSpecs } from "../../../../contracts";

export const boxBeamSpecs: HardwareComponentSpecs = {
  id: "box-beam",
  name: "Structural Box Beam",
  description:
    "Heavy-wall square hollow structural beam for high-load booms and sub-frames.",
  category: "structural-components",
  subcategory: "beams",
  dimensions: { length: 0.85, height: 0.09, width: 0.09 },
  massKg: 0.62,
  color: "#526071",
  geometry: {
    shape: "box",
    length: 0.85,
    height: 0.09,
    width: 0.09,
  },
  structuralProfile: {
    structuralCategory: "beam",
    componentType: "Structural Block",
    visualShape: "box-beam",
    minDimensions: { length: 0.2, height: 0.04, width: 0.04 },
    maxDimensions: { length: 3.5, height: 0.3, width: 0.3 },
  },
  engineeringSpec: {
    category: "structural",
    role: "chassis-frame",
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:box-beam",
      notes: "Generic square box beam preset.",
    },
  },
};
