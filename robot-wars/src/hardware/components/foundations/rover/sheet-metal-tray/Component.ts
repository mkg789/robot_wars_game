import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { SheetMetalTrayGraphics } from "./Component.graphics";
import {
  buildSheetMetalTrayAssembly,
  createSheetMetalTrayDefaultConfig,
} from "./Component.logic";
import { sheetMetalTraySpecs } from "./Component.specs";

export const SheetMetalTrayFoundationModule: FoundationModuleContract = {
  id: sheetMetalTraySpecs.id,
  archetype: sheetMetalTraySpecs.archetype,
  metadata: sheetMetalTraySpecs,
  createDefaultConfig: createSheetMetalTrayDefaultConfig,
  buildAssembly: buildSheetMetalTrayAssembly,
  Graphics: SheetMetalTrayGraphics,
};
