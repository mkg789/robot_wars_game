import type { HardwareComponentModule } from "../../../../contracts";
import { IR_OBSTACLE_ASSET_MANIFEST } from "./assets";
import { IrObstacleGraphics } from "./Component.graphics";
import { irObstacleLogic } from "./Component.logic";
import { irObstacleSpecs } from "./Component.specs";

export const IrObstacleComponent: HardwareComponentModule = {
  id: irObstacleSpecs.id,
  legacyIds: irObstacleSpecs.legacyIds,
  name: irObstacleSpecs.name,
  category: irObstacleSpecs.category,
  subcategory: irObstacleSpecs.subcategory,
  description: irObstacleSpecs.description,
  specs: irObstacleSpecs,
  Graphics: IrObstacleGraphics,
  logic: irObstacleLogic,
  assets: IR_OBSTACLE_ASSET_MANIFEST,
};
