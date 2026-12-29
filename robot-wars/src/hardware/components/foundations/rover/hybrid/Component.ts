import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { HybridFoundationGraphics } from "./Component.graphics";
import {
  buildHybridAssembly,
  createHybridDefaultConfig,
} from "./Component.logic";
import { hybridFoundationSpecs } from "./Component.specs";

export const HybridFoundationModule: FoundationModuleContract = {
  id: hybridFoundationSpecs.id,
  archetype: hybridFoundationSpecs.archetype,
  metadata: hybridFoundationSpecs,
  createDefaultConfig: createHybridDefaultConfig,
  buildAssembly: buildHybridAssembly,
  Graphics: HybridFoundationGraphics,
};
