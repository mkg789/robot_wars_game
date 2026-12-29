import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { PatternedFrameGraphics } from "./Component.graphics";
import {
  buildPatternedFrameAssembly,
  createPatternedFrameDefaultConfig,
} from "./Component.logic";
import { patternedFrameSpecs } from "./Component.specs";

export const PatternedFrameFoundationModule: FoundationModuleContract = {
  id: patternedFrameSpecs.id,
  archetype: patternedFrameSpecs.archetype,
  metadata: patternedFrameSpecs,
  createDefaultConfig: createPatternedFrameDefaultConfig,
  buildAssembly: buildPatternedFrameAssembly,
  Graphics: PatternedFrameGraphics,
};
