import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { FlatPlateGraphics } from "./Component.graphics";
import {
  buildFlatPlateAssembly,
  createFlatPlateDefaultConfig,
} from "./Component.logic";
import { flatPlateSpecs } from "./Component.specs";

export const FlatPlateFoundationModule: FoundationModuleContract = {
  id: flatPlateSpecs.id,
  archetype: flatPlateSpecs.archetype,
  metadata: flatPlateSpecs,
  createDefaultConfig: createFlatPlateDefaultConfig,
  buildAssembly: buildFlatPlateAssembly,
  Graphics: FlatPlateGraphics,
};
