import type { ProceduralArchitectureSpec } from "../../../../contracts/foundation.contracts";

export const quadXFoundationSpecs: ProceduralArchitectureSpec = {
  id: "quad-x",
  archetype: "multirotor",
  name: "Quad-X Multirotor Frame",
  shortName: "Quad-X Drone",
  icon: "✕",
  description:
    "Parametric 450-class X-frame with 4 diagonal arms, motor-mount pads, central FC stack plates, nose arrow, and landing skids.",
  defaultDimensions: { length: 0.36, width: 0.36, height: 0.05, thickness: 0.003 },
};
