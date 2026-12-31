import { buildElectricalSpecFromCatalogueTemplate } from "../../../../shared/electricalBuilders";
import type { HardwareComponentLogic } from "../../../../contracts";

export const capLowEsr1000ufLogic: HardwareComponentLogic = {
  resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
};
