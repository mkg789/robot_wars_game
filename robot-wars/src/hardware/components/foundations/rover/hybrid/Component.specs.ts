import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const hybridFoundationSpecs: ProceduralArchitectureSpec = {
  id: "hybrid",
  archetype: "rover",
  name: "Hybrid Reinforced Chassis",
  shortName: "Hybrid Frame",
  icon: "⊟",
  description:
    "Combined perimeter rails, internal crossmembers, mounting deck plate, brackets, and structural ribs.",
  defaultDimensions: { length: 0.35, width: 0.28, height: 0.08, thickness: 0.01 },
};
