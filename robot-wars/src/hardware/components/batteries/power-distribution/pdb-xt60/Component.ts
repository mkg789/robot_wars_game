import type { HardwareComponentModule } from "../../../../contracts";
import { PDB_XT60_ASSET_MANIFEST } from "./assets";
import { PdbXt60Graphics } from "./Component.graphics";
import { pdbXt60Logic } from "./Component.logic";
import { pdbXt60Specs } from "./Component.specs";

export const PdbXt60Component: HardwareComponentModule = {
  id: pdbXt60Specs.id,
  legacyIds: pdbXt60Specs.legacyIds,
  name: pdbXt60Specs.name,
  category: pdbXt60Specs.category,
  subcategory: pdbXt60Specs.subcategory,
  description: pdbXt60Specs.description,
  specs: pdbXt60Specs,
  Graphics: PdbXt60Graphics,
  logic: pdbXt60Logic,
  assets: PDB_XT60_ASSET_MANIFEST,
};
