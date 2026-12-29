import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { PerimeterFrameGraphics } from "./Component.graphics";
import {
  buildPerimeterFrameAssembly,
  createPerimeterFrameDefaultConfig,
} from "./Component.logic";
import { perimeterFrameSpecs } from "./Component.specs";

export const PerimeterFrameFoundationModule: FoundationModuleContract = {
  id: perimeterFrameSpecs.id,
  archetype: perimeterFrameSpecs.archetype,
  metadata: perimeterFrameSpecs,
  createDefaultConfig: createPerimeterFrameDefaultConfig,
  buildAssembly: buildPerimeterFrameAssembly,
  Graphics: PerimeterFrameGraphics,
};
