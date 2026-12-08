import type { HardwareComponentModule } from "../../../../contracts";
import { IR_LINE_ARRAY_ASSET_MANIFEST } from "./assets";
import { IrLineArrayGraphics } from "./Component.graphics";
import { irLineArrayLogic } from "./Component.logic";
import { irLineArraySpecs } from "./Component.specs";

export const IrLineArrayComponent: HardwareComponentModule = {
  id: irLineArraySpecs.id,
  legacyIds: irLineArraySpecs.legacyIds,
  name: irLineArraySpecs.name,
  category: irLineArraySpecs.category,
  subcategory: irLineArraySpecs.subcategory,
  description: irLineArraySpecs.description,
  specs: irLineArraySpecs,
  Graphics: IrLineArrayGraphics,
  logic: irLineArrayLogic,
  assets: IR_LINE_ARRAY_ASSET_MANIFEST,
};
