import type { HardwareComponentSpecs } from "../../../../contracts";

export const flatPlateSpecs: HardwareComponentSpecs = {
  id: "flat-plate",
  name: "Flat Mounting Plate",
  description:
    "Rigid perforated aluminum carrier plate for electronics decks and upper payloads.",
  category: "structural-components",
  subcategory: "plates",
  dimensions: { length: 0.6, height: 0.03, width: 0.45 },
  massKg: 0.42,
  color: "#6b7280",
  geometry: {
    shape: "box",
    length: 0.6,
    height: 0.03,
    width: 0.45,
  },
  structuralProfile: {
    structuralCategory: "plate",
    componentType: "Armor Plate",
    visualShape: "flat-plate",
    minDimensions: { length: 0.15, height: 0.01, width: 0.15 },
    maxDimensions: { length: 2.2, height: 0.12, width: 1.8 },
  },
  engineeringSpec: {
    category: "structural",
    role: "armor-plate",
    plateThicknessM: 0.03,
    generalProvenance: {
      method: "estimated",
      basis: "catalogue:structural:flat-plate",
      notes: "Generic Workshop mounting plate preset.",
    },
  },
};
