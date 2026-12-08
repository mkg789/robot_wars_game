import type { HardwareComponentModule } from "../../../../contracts";
import { RpiPicoGraphics } from "./Component.graphics";
import { rpiPicoLogic } from "./Component.logic";
import { rpiPicoSpecs } from "./Component.specs";

export const RpiPicoComponent: HardwareComponentModule = {
  id: rpiPicoSpecs.id,
  legacyIds: rpiPicoSpecs.legacyIds,
  name: rpiPicoSpecs.name,
  category: rpiPicoSpecs.category,
  subcategory: rpiPicoSpecs.subcategory,
  description: rpiPicoSpecs.description,
  specs: rpiPicoSpecs,
  Graphics: RpiPicoGraphics,
  logic: rpiPicoLogic,
  assets: {
    modelKind: "procedural",
    tags: ["rp2040", "arm", "3.3v", "microcontroller"],
  },
};
