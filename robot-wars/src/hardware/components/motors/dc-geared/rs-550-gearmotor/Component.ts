import type { HardwareComponentModule } from "../../../../contracts";
import { RS_550_GEARMOTOR_ASSET_MANIFEST } from "./assets";
import { Rs550GearmotorGraphics } from "./Component.graphics";
import { rs550GearmotorLogic } from "./Component.logic";
import { rs550GearmotorSpecs } from "./Component.specs";

export const Rs550GearmotorComponent: HardwareComponentModule = {
  id: rs550GearmotorSpecs.id,
  name: rs550GearmotorSpecs.name,
  category: rs550GearmotorSpecs.category,
  subcategory: rs550GearmotorSpecs.subcategory,
  description: rs550GearmotorSpecs.description,
  specs: rs550GearmotorSpecs,
  Graphics: Rs550GearmotorGraphics,
  logic: rs550GearmotorLogic,
  assets: RS_550_GEARMOTOR_ASSET_MANIFEST,
};
