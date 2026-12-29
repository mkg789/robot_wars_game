import type { FoundationModuleContract } from "../../../../contracts/foundation.contracts";
import { TSlotFrameGraphics } from "./Component.graphics";
import {
  buildTSlotFrameAssembly,
  createTSlotFrameDefaultConfig,
} from "./Component.logic";
import { tSlotFrameSpecs } from "./Component.specs";

export const TSlotFrameFoundationModule: FoundationModuleContract = {
  id: tSlotFrameSpecs.id,
  archetype: tSlotFrameSpecs.archetype,
  metadata: tSlotFrameSpecs,
  createDefaultConfig: createTSlotFrameDefaultConfig,
  buildAssembly: buildTSlotFrameAssembly,
  Graphics: TSlotFrameGraphics,
};
