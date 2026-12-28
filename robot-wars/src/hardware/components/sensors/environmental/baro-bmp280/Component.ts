import type { HardwareComponentModule } from "../../../../contracts";
import { BARO_BMP280_ASSET_MANIFEST } from "./assets";
import { BaroBmp280Graphics } from "./Component.graphics";
import { baroBmp280Logic } from "./Component.logic";
import { baroBmp280Specs } from "./Component.specs";

export const BaroBmp280Component: HardwareComponentModule = {
  id: baroBmp280Specs.id,
  legacyIds: baroBmp280Specs.legacyIds,
  name: baroBmp280Specs.name,
  category: baroBmp280Specs.category,
  subcategory: baroBmp280Specs.subcategory,
  description: baroBmp280Specs.description,
  specs: baroBmp280Specs,
  Graphics: BaroBmp280Graphics,
  logic: baroBmp280Logic,
  assets: BARO_BMP280_ASSET_MANIFEST,
};
