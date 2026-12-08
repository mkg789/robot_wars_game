import type { HardwareComponentLogic } from "../../../../contracts";
import { buildSensorElectricalSpecFromSpecs } from "../../../../shared/componentLogicHelpers";

export const lidarRplidarA1Logic: HardwareComponentLogic = {
  resolveElectricalSpec: buildSensorElectricalSpecFromSpecs,
};
