import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const patternedFrameSpecs: ProceduralArchitectureSpec = {
  id: "patterned-frame",
  archetype: "rover",
  name: "Patterned Robotics Frame",
  shortName: "Patterned Frame",
  icon: "⸬",
  description:
    "Standardized perforated robotics channels with configurable pitch pattern and joining plates.",
  defaultDimensions: { length: 0.25, width: 0.20, height: 0.05, thickness: 0.008 },
};
