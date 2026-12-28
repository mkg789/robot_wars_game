import type { HardwareComponentModule } from "../../../../contracts";
import { RC_RX_ELRS_24G_ASSET_MANIFEST } from "./assets";
import { RcRxElrs24gGraphics } from "./Component.graphics";
import { rcRxElrs24gLogic } from "./Component.logic";
import { rcRxElrs24gSpecs } from "./Component.specs";

export const RcRxElrs24gComponent: HardwareComponentModule = {
  id: rcRxElrs24gSpecs.id,
  legacyIds: rcRxElrs24gSpecs.legacyIds,
  name: rcRxElrs24gSpecs.name,
  category: rcRxElrs24gSpecs.category,
  subcategory: rcRxElrs24gSpecs.subcategory,
  description: rcRxElrs24gSpecs.description,
  specs: rcRxElrs24gSpecs,
  Graphics: RcRxElrs24gGraphics,
  logic: rcRxElrs24gLogic,
  assets: RC_RX_ELRS_24G_ASSET_MANIFEST,
};
