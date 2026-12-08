import type { HardwareComponentModule } from "../../../../contracts";
import { TEMP_SENSOR_ASSET_MANIFEST } from "./assets";
import { TempSensorGraphics } from "./Component.graphics";
import { tempSensorLogic } from "./Component.logic";
import { tempSensorSpecs } from "./Component.specs";

export const TempSensorComponent: HardwareComponentModule = {
  id: tempSensorSpecs.id,
  legacyIds: tempSensorSpecs.legacyIds,
  name: tempSensorSpecs.name,
  category: tempSensorSpecs.category,
  subcategory: tempSensorSpecs.subcategory,
  description: tempSensorSpecs.description,
  specs: tempSensorSpecs,
  Graphics: TempSensorGraphics,
  logic: tempSensorLogic,
  assets: TEMP_SENSOR_ASSET_MANIFEST,
};
