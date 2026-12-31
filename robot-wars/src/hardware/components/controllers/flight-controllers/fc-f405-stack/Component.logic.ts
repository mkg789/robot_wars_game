import { resolveControllerEngineeringSpecFromSpecs } from "../../../../shared/componentLogicHelpers";
import { buildElectricalSpecFromCatalogueTemplate } from "../../../../shared/electricalBuilders";
import type { HardwareComponentLogic } from "../../../../contracts";

export const fcF405StackLogic: HardwareComponentLogic = {
  resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
  resolveEngineeringSpec: resolveControllerEngineeringSpecFromSpecs,
};
