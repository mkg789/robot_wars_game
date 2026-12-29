import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const flatPlateSpecs: ProceduralArchitectureSpec = {
  id: "flat-plate",
  archetype: "rover",
  name: "Flat Plate Chassis",
  shortName: "Flat Plate",
  icon: "▬",
  description:
    "CNC-cut structural base plate with optional weight cutouts, under-ribs, and configurable hole grid.",
  defaultDimensions: { length: 0.20, width: 0.15, height: 0.025, thickness: 0.008 },
};
