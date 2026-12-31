import { buildElectricalSpecFromCatalogueTemplate } from "../../../../shared/electricalBuilders";
import type { HardwareComponentLogic } from "../../../../contracts";

export const buzzerPiezo5vLogic: HardwareComponentLogic = {
  resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
};
