import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const perimeterFrameSpecs: ProceduralArchitectureSpec = {
  id: "perimeter-frame",
  archetype: "rover",
  name: "Perimeter Structural Frame",
  shortName: "Perimeter Frame",
  icon: "▢",
  description:
    "Modular front, rear, left, and right structural rails bridged by configurable crossmembers.",
  defaultDimensions: { length: 0.25, width: 0.20, height: 0.06, thickness: 0.008 },
};
