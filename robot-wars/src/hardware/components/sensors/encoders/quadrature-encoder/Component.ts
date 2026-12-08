import type { HardwareComponentModule } from "../../../../contracts";
import { QUADRATURE_ENCODER_ASSET_MANIFEST } from "./assets";
import { QuadratureEncoderGraphics } from "./Component.graphics";
import { quadratureEncoderLogic } from "./Component.logic";
import { quadratureEncoderSpecs } from "./Component.specs";

export const QuadratureEncoderComponent: HardwareComponentModule = {
  id: quadratureEncoderSpecs.id,
  legacyIds: quadratureEncoderSpecs.legacyIds,
  name: quadratureEncoderSpecs.name,
  category: quadratureEncoderSpecs.category,
  subcategory: quadratureEncoderSpecs.subcategory,
  description: quadratureEncoderSpecs.description,
  specs: quadratureEncoderSpecs,
  Graphics: QuadratureEncoderGraphics,
  logic: quadratureEncoderLogic,
  assets: QUADRATURE_ENCODER_ASSET_MANIFEST,
};
