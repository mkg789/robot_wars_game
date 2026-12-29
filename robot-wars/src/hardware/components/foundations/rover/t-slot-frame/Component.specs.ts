import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const tSlotFrameSpecs: ProceduralArchitectureSpec = {
  id: "t-slot-frame",
  archetype: "rover",
  name: "T-Slot Extrusion Frame",
  shortName: "T-Slot Frame",
  icon: "⊞",
  description:
    "Simplified extruded T-slot rails with crossmembers, corner brackets, and linear slot channels.",
  defaultDimensions: { length: 0.28, width: 0.22, height: 0.06, thickness: 0.008 },
};
