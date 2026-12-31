import { createUnsupportedSensorLogic } from "../../../../shared/componentLogicHelpers";
import { buildElectricalSpecFromCatalogueTemplate } from "../../../../shared/electricalBuilders";
import type { HardwareComponentLogic } from "../../../../contracts";

export const gpsM8nMastLogic: HardwareComponentLogic = {
  ...createUnsupportedSensorLogic({
    sensorKind: "imu",
    unsupportedReason:
      "GPS/magnetometer mast elevation, EMI clearance diagnostics, and electrical wiring are modeled; live satellite lock and heading-drift simulation are not yet modeled.",
  }),
  resolveElectricalSpec: buildElectricalSpecFromCatalogueTemplate,
};
