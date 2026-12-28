import type { HardwareComponentModule } from "../../../../contracts";
import { FC_F405_STACK_ASSET_MANIFEST } from "./assets";
import { FcF405StackGraphics } from "./Component.graphics";
import { fcF405StackLogic } from "./Component.logic";
import { fcF405StackSpecs } from "./Component.specs";

export const FcF405StackComponent: HardwareComponentModule = {
  id: fcF405StackSpecs.id,
  legacyIds: fcF405StackSpecs.legacyIds,
  name: fcF405StackSpecs.name,
  category: fcF405StackSpecs.category,
  subcategory: fcF405StackSpecs.subcategory,
  description: fcF405StackSpecs.description,
  specs: fcF405StackSpecs,
  Graphics: FcF405StackGraphics,
  logic: fcF405StackLogic,
  assets: FC_F405_STACK_ASSET_MANIFEST,
};
