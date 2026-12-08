import type { HardwareComponentModule } from "../../../../contracts";
import { BOX_BEAM_ASSET_MANIFEST } from "./assets";
import { BoxBeamGraphics } from "./Component.graphics";
import { boxBeamLogic } from "./Component.logic";
import { boxBeamSpecs } from "./Component.specs";

export const BoxBeamComponent: HardwareComponentModule = {
  id: boxBeamSpecs.id,
  name: boxBeamSpecs.name,
  category: boxBeamSpecs.category,
  subcategory: boxBeamSpecs.subcategory,
  description: boxBeamSpecs.description,
  specs: boxBeamSpecs,
  Graphics: BoxBeamGraphics,
  logic: boxBeamLogic,
  assets: BOX_BEAM_ASSET_MANIFEST,
};
