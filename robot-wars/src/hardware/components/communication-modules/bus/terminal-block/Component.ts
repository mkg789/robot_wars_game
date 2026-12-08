import type { HardwareComponentModule } from "../../../../contracts";
import { TERMINAL_BLOCK_ASSET_MANIFEST } from "./assets";
import { TerminalBlockGraphics } from "./Component.graphics";
import { terminalBlockLogic } from "./Component.logic";
import { terminalBlockSpecs } from "./Component.specs";

export const TerminalBlockComponent: HardwareComponentModule = {
  id: terminalBlockSpecs.id,
  legacyIds: terminalBlockSpecs.legacyIds,
  name: terminalBlockSpecs.name,
  category: terminalBlockSpecs.category,
  subcategory: terminalBlockSpecs.subcategory,
  description: terminalBlockSpecs.description,
  specs: terminalBlockSpecs,
  Graphics: TerminalBlockGraphics,
  logic: terminalBlockLogic,
  assets: TERMINAL_BLOCK_ASSET_MANIFEST,
};
