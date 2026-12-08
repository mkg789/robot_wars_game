import type { HardwareComponentModule } from "../../../../contracts";
import { LINEAR_REG_7805_ASSET_MANIFEST } from "./assets";
import { LinearReg7805Graphics } from "./Component.graphics";
import { linearReg7805Logic } from "./Component.logic";
import { linearReg7805Specs } from "./Component.specs";

export const LinearReg7805Component: HardwareComponentModule = {
  id: linearReg7805Specs.id,
  legacyIds: linearReg7805Specs.legacyIds,
  name: linearReg7805Specs.name,
  category: linearReg7805Specs.category,
  subcategory: linearReg7805Specs.subcategory,
  description: linearReg7805Specs.description,
  specs: linearReg7805Specs,
  Graphics: LinearReg7805Graphics,
  logic: linearReg7805Logic,
  assets: LINEAR_REG_7805_ASSET_MANIFEST,
};
