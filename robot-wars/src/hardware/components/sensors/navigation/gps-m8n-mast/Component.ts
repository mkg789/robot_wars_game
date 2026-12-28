import type { HardwareComponentModule } from "../../../../contracts";
import { GPS_M8N_MAST_ASSET_MANIFEST } from "./assets";
import { GpsM8nMastGraphics } from "./Component.graphics";
import { gpsM8nMastLogic } from "./Component.logic";
import { gpsM8nMastSpecs } from "./Component.specs";

export const GpsM8nMastComponent: HardwareComponentModule = {
  id: gpsM8nMastSpecs.id,
  legacyIds: gpsM8nMastSpecs.legacyIds,
  name: gpsM8nMastSpecs.name,
  category: gpsM8nMastSpecs.category,
  subcategory: gpsM8nMastSpecs.subcategory,
  description: gpsM8nMastSpecs.description,
  specs: gpsM8nMastSpecs,
  Graphics: GpsM8nMastGraphics,
  logic: gpsM8nMastLogic,
  assets: GPS_M8N_MAST_ASSET_MANIFEST,
};
