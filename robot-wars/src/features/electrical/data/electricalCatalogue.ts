import type {
  ElectricalCatalogueCategory,
  ElectricalCatalogueItem,
} from "../types/electrical.types";
import { actuatorCatalogue } from "./catalogue/actuators";
import { connectivityCatalogue } from "./catalogue/connectivity";
import { controllerCatalogue } from "./catalogue/controllers";
import { motorControlCatalogue } from "./catalogue/motorControl";
import { powerCatalogue } from "./catalogue/power";
import { sensorCatalogue } from "./catalogue/sensors";

export const ELECTRICAL_CATALOGUE_CATEGORY_LABELS: Readonly<
  Record<ElectricalCatalogueCategory, string>
> = {
  power: "Power",
  "motor-control": "Motor Control",
  controllers: "Controllers",
  sensors: "Sensors",
  actuators: "Actuators",
  connectivity: "Connectivity",
};

export const electricalCatalogue: ElectricalCatalogueItem[] = [
  ...powerCatalogue,
  ...motorControlCatalogue,
  ...controllerCatalogue,
  ...sensorCatalogue,
  ...actuatorCatalogue,
  ...connectivityCatalogue,
];

const catalogueById = new Map<string, ElectricalCatalogueItem>(
  electricalCatalogue.map((item) => [item.id, item])
);

export function getElectricalCatalogueItem(
  catalogueId?: string | null
): ElectricalCatalogueItem | undefined {
  if (!catalogueId) return undefined;
  return catalogueById.get(catalogueId);
}