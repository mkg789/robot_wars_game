import type { HardwareComponentModule } from "../../../../contracts";
import { COMPACT_SQUARE_ASSET_MANIFEST } from "./assets";
import { CompactSquareGraphics } from "./Component.graphics";
import { compactSquareLogic } from "./Component.logic";
import { compactSquareSpecs } from "./Component.specs";

export const CompactSquareComponent: HardwareComponentModule = {
  id: compactSquareSpecs.id,
  name: compactSquareSpecs.name,
  category: compactSquareSpecs.category,
  subcategory: compactSquareSpecs.subcategory,
  description: compactSquareSpecs.description,
  specs: compactSquareSpecs,
  Graphics: CompactSquareGraphics,
  logic: compactSquareLogic,
  assets: COMPACT_SQUARE_ASSET_MANIFEST,
};
