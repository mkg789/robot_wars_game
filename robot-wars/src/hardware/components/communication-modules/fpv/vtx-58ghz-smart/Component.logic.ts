import { buildElectricalSpecFromCatalogueTemplate } from "../../../../shared/electricalBuilders";
import type { HardwareComponentLogic } from "../../../../contracts";

export const vtx58ghzSmartLogic: HardwareComponentLogic = {
  resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
};
