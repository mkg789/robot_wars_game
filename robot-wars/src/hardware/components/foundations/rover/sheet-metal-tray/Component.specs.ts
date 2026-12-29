import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const sheetMetalTraySpecs: ProceduralArchitectureSpec = {
  id: "sheet-metal-tray",
  archetype: "rover",
  name: "Sheet-Metal Folded Tray",
  shortName: "Sheet Tray",
  icon: "⊔",
  description:
    "Folded sheet base pan with configurable upright edge flanges, deck thickness, and mounting grid.",
  defaultDimensions: { length: 0.25, width: 0.20, height: 0.06, thickness: 0.006 },
};
