import { buildElectricalSpecFromCatalogueTemplate } from "../../../../shared/electricalBuilders";
import type { HardwareComponentLogic } from "../../../../contracts";

export const fpvCameraMicroLogic: HardwareComponentLogic = {
  resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
};
