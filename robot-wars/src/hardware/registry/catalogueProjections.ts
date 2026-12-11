import type {
  ElectricalCatalogueCategory,
  ElectricalCatalogueItem,
} from "../../features/electrical/types/electrical.types";
import type { BoxGeometry, CylinderGeometry } from "../../features/robot-builder/types/dimensions.types";
import type {
  BatteryDefinition,
  ConnectivityModuleDefinition,
  ControllerDefinition,
  FoundationModel,
  MotorCatalogueId,
  MotorDefinition,
  MotorDriverDefinition,
  PowerModuleDefinition,
  SensorDefinition,
  StructuralDefinition,
  WheelDefinition,
} from "../../features/robot-builder/types/robot.types";
import {
  HARDWARE_CATEGORY_LABELS,
  type HardwareCategory,
  type HardwareComponentModule,
} from "../contracts";
import "./builtInComponents";
import { hardwareRegistry } from "./hardwareRegistry";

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

const ELECTRICAL_CATEGORY_ORDER: readonly ElectricalCatalogueCategory[] = [
  "power",
  "motor-control",
  "controllers",
  "sensors",
  "actuators",
  "connectivity",
];

export const HARDWARE_CATEGORY_ORDER: readonly HardwareCategory[] = [
  "structural-components",
  "batteries",
  "motor-drivers",
  "controllers",
  "motors",
  "wheels",
  "sensors",
  "communication-modules",
];

export interface WorkshopHardwareCategoryGroup {
  readonly category: HardwareCategory;
  readonly label: string;
  readonly items: readonly HardwareComponentModule[];
}

function isWorkshopCatalogueModule(mod: HardwareComponentModule): boolean {
  return mod.specs.workshopProfile?.selectable !== false;
}

function toBatteryDefinition(mod: HardwareComponentModule): BatteryDefinition {
  const { specs } = mod;
  const profile = specs.batteryProfile!;
  return {
    id: specs.id as BatteryDefinition["id"],
    name: specs.name,
    chemistry: profile.chemistry as BatteryDefinition["chemistry"],
    voltage: profile.voltage,
    capacityMah: profile.capacityMah,
    dimensions: { ...specs.dimensions },
    weight: specs.massKg,
    color: specs.color,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    electrical: { ...profile.workshopElectrical },
    engineeringSpec:
      specs.engineeringSpec?.category === "battery"
        ? specs.engineeringSpec
        : undefined,
  };
}

function toControllerDefinition(
  mod: HardwareComponentModule
): ControllerDefinition {
  const { specs } = mod;
  const profile = specs.controllerProfile!;
  return {
    id: specs.id as ControllerDefinition["id"],
    name: specs.name,
    controllerType: profile.controllerType,
    processor: profile.processor,
    clockMHz: profile.clockMHz,
    operatingVoltage: profile.operatingVoltage,
    dimensions: { ...specs.dimensions },
    weight: specs.massKg,
    color: specs.color,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    electrical: { ...profile.workshopElectrical },
    engineeringSpec:
      specs.engineeringSpec?.category === "controller"
        ? specs.engineeringSpec
        : undefined,
  };
}

function toMotorDefinition(mod: HardwareComponentModule): MotorDefinition {
  const { specs } = mod;
  const profile = specs.motorProfile!;
  return {
    id: specs.id as MotorCatalogueId,
    name: specs.name,
    description: specs.description,
    dimensions: [
      specs.dimensions.length,
      specs.dimensions.height,
      specs.dimensions.width,
    ],
    weight: specs.massKg,
    rpm: profile.rpm,
    torque: profile.torque,
    mountingFootprint: [...profile.mountingFootprint],
    color: specs.color,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    mechanical: { ...profile.mechanical },
    isDrivetrainMotor: profile.isDrivetrainMotor !== false,
    subcategory: specs.subcategory,
    engineeringSpec:
      specs.engineeringSpec?.category === "motor"
        ? specs.engineeringSpec
        : undefined,
  };
}

function toMotorDriverDefinition(
  mod: HardwareComponentModule
): MotorDriverDefinition {
  const { specs } = mod;
  const profile = specs.motorDriverProfile!;
  return {
    id: specs.id,
    name: specs.name,
    description: specs.description,
    subcategory: specs.subcategory,
    channelCount: profile.channelCount,
    driverTopology: profile.driverTopology,
    continuousCurrentPerChannelA: profile.continuousCurrentPerChannelA,
    peakCurrentPerChannelA: profile.peakCurrentPerChannelA,
    maxSupplyVoltageV: profile.maxSupplyVoltageV,
    logicControlVoltageV: profile.logicControlVoltageV,
    dimensions: { ...specs.dimensions },
    color: specs.color,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    electrical: { ...profile.workshopElectrical },
  };
}

function toPowerModuleDefinition(
  mod: HardwareComponentModule
): PowerModuleDefinition {
  const { specs } = mod;
  const profile = specs.powerModuleProfile!;
  return {
    id: specs.id,
    name: specs.name,
    description: specs.description,
    subcategory: specs.subcategory,
    powerRole: profile.powerRole,
    inputVoltageRangeV: profile.inputVoltageRangeV
      ? { ...profile.inputVoltageRangeV }
      : undefined,
    outputVoltageRangeV: profile.outputVoltageRangeV
      ? { ...profile.outputVoltageRangeV }
      : undefined,
    continuousCurrentA: profile.continuousCurrentA,
    peakCurrentA: profile.peakCurrentA,
    channelCount: profile.channelCount,
    efficiency: profile.efficiency,
    dimensions: { ...specs.dimensions },
    color: specs.color,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    electrical: { ...profile.workshopElectrical },
  };
}

function toConnectivityModuleDefinition(
  mod: HardwareComponentModule
): ConnectivityModuleDefinition {
  const { specs } = mod;
  const profile = specs.connectivityProfile!;
  return {
    id: specs.id,
    name: specs.name,
    description: specs.description,
    subcategory: specs.subcategory,
    connectivityKind: profile.connectivityKind,
    protocol: profile.protocol,
    logicVoltageV: profile.logicVoltageV,
    maxVoltageV: profile.maxVoltageV,
    maxCurrentA: profile.maxCurrentA,
    dataRateKbps: profile.dataRateKbps,
    frequencyBand: profile.frequencyBand,
    dimensions: { ...specs.dimensions },
    color: specs.color,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    electrical: profile.workshopElectrical
      ? { ...profile.workshopElectrical }
      : undefined,
  };
}

function toSensorDefinition(mod: HardwareComponentModule): SensorDefinition {
  const { specs } = mod;
  const profile = specs.sensorProfile!;
  return {
    id: specs.id as SensorDefinition["id"],
    name: specs.name,
    description: specs.description,
    sensorType: profile.sensorType,
    dimensions: { ...specs.dimensions },
    weight: specs.massKg,
    color: specs.color,
    interfaceProtocol: profile.interfaceProtocol,
    operatingVoltage: profile.operatingVoltage,
    rangeOrSpec: profile.rangeOrSpec,
    geometry: { ...(specs.geometry as BoxGeometry) },
    massKg: specs.massKg,
    electrical: { ...profile.workshopElectrical },
  };
}

function toWheelDefinition(mod: HardwareComponentModule): WheelDefinition {
  const { specs } = mod;
  const profile = specs.wheelProfile!;
  return {
    id: specs.id as WheelDefinition["id"],
    name: specs.name,
    description: specs.description,
    diameter: profile.diameter,
    width: profile.width,
    weight: specs.massKg,
    category: profile.wheelCategory,
    color: specs.color,
    compatibleMotorIds: [...profile.compatibleMotorIds],
    geometry: { ...(specs.geometry as CylinderGeometry) },
    massKg: specs.massKg,
    engineeringSpec:
      specs.engineeringSpec?.category === "wheel"
        ? specs.engineeringSpec
        : undefined,
  };
}

function toStructuralDefinition(
  mod: HardwareComponentModule
): StructuralDefinition {
  const { specs } = mod;
  const profile = specs.structuralProfile!;
  return {
    id: specs.id as StructuralDefinition["id"],
    name: specs.name,
    category: profile.structuralCategory,
    description: specs.description,
    componentType: profile.componentType,
    visualShape: profile.visualShape,
    dimensions: { ...specs.dimensions },
    minDimensions: { ...profile.minDimensions },
    maxDimensions: { ...profile.maxDimensions },
    color: specs.color,
    massKg: specs.massKg,
    geometry: { ...specs.geometry },
    engineeringSpec:
      specs.engineeringSpec?.category === "structural"
        ? specs.engineeringSpec
        : {
            category: "structural",
            role: "chassis-frame",
          },
  };
}

function toFoundationModel(mod: HardwareComponentModule): FoundationModel {
  const { specs } = mod;
  const profile = specs.foundationProfile!;
  return {
    id: specs.id as FoundationModel["id"],
    name: specs.name,
    description: specs.description,
    length: specs.dimensions.length,
    width: specs.dimensions.width,
    height: specs.dimensions.height,
    icon: profile.icon,
    geometry: { ...(specs.geometry as BoxGeometry) },
    engineeringSpec: profile.engineeringSpec,
  };
}

function toElectricalCatalogueItem(
  mod: HardwareComponentModule
): ElectricalCatalogueItem {
  const { specs } = mod;
  const profile = specs.electricalCatalogueProfile!;
  return {
    id: profile.id,
    name: profile.name,
    category: profile.category,
    description: profile.description,
    componentType: profile.electricalSpecTemplate.componentType,
    partType: profile.partType,
    dimensions: { ...(profile.dimensions ?? specs.dimensions) },
    massKg: profile.massKg ?? specs.massKg,
    color: profile.color ?? specs.color,
    mechanicalMountCategory: profile.mechanicalMountCategory,
    datasheetUrl: profile.datasheetUrl ?? specs.datasheetUrl,
    provenance: profile.provenance,
    assumptions: [...profile.assumptions],
    electricalSpecTemplate: profile.electricalSpecTemplate,
  };
}

type CachedProjection<T> = {
  version: number;
  value: T;
};

function createVersionedSelector<T>(compute: () => T): () => T {
  let cache: CachedProjection<T> | null = null;
  return () => {
    const version = hardwareRegistry.getSnapshotVersion();
    if (!cache || cache.version !== version) {
      cache = { version, value: compute() };
    }
    return cache.value;
  };
}

export const getBatteryCatalogue: () => BatteryDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("batteries")
      .filter((mod) => isWorkshopCatalogueModule(mod) && mod.specs.batteryProfile)
      .map(toBatteryDefinition)
  );

export const getControllerCatalogue: () => ControllerDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("controllers")
      .filter(
        (mod) => isWorkshopCatalogueModule(mod) && mod.specs.controllerProfile
      )
      .map(toControllerDefinition)
  );

export const getMotorCatalogue: () => MotorDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("motors")
      .filter(
        (mod) =>
          isWorkshopCatalogueModule(mod) &&
          mod.specs.motorProfile &&
          mod.specs.motorProfile.isDrivetrainMotor !== false
      )
      .map(toMotorDefinition)
  );

export const getActuatorCatalogue: () => MotorDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("motors")
      .filter(
        (mod) =>
          isWorkshopCatalogueModule(mod) &&
          mod.specs.motorProfile &&
          mod.specs.motorProfile.isDrivetrainMotor === false
      )
      .map(toMotorDefinition)
  );

export const getAllMotorsAndActuatorsCatalogue: () => MotorDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("motors")
      .filter((mod) => isWorkshopCatalogueModule(mod) && mod.specs.motorProfile)
      .map(toMotorDefinition)
  );

export const getMotorDriverCatalogue: () => MotorDriverDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("motor-drivers")
      .filter(
        (mod) =>
          isWorkshopCatalogueModule(mod) && mod.specs.motorDriverProfile
      )
      .map(toMotorDriverDefinition)
  );

export const getPowerModuleCatalogue: () => PowerModuleDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("batteries")
      .filter(
        (mod) =>
          isWorkshopCatalogueModule(mod) && mod.specs.powerModuleProfile
      )
      .map(toPowerModuleDefinition)
  );

export const getConnectivityCatalogue: () => ConnectivityModuleDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("communication-modules")
      .filter(
        (mod) =>
          isWorkshopCatalogueModule(mod) && mod.specs.connectivityProfile
      )
      .map(toConnectivityModuleDefinition)
  );

export const getHardwareCategoryGroups: () => WorkshopHardwareCategoryGroup[] =
  createVersionedSelector(() =>
    HARDWARE_CATEGORY_ORDER.map((category) => ({
      category,
      label: HARDWARE_CATEGORY_LABELS[category],
      items: hardwareRegistry
        .getByCategory(category)
        .filter(isWorkshopCatalogueModule),
    }))
  );

export const getSensorCatalogue: () => SensorDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("sensors")
      .filter((mod) => isWorkshopCatalogueModule(mod) && mod.specs.sensorProfile)
      .map(toSensorDefinition)
  );

export const getWheelCatalogue: () => WheelDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("wheels")
      .filter((mod) => isWorkshopCatalogueModule(mod) && mod.specs.wheelProfile)
      .map(toWheelDefinition)
  );

export const getStructuralCatalogue: () => StructuralDefinition[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getByCategory("structural-components")
      .filter(
        (mod) => isWorkshopCatalogueModule(mod) && mod.specs.structuralProfile
      )
      .map(toStructuralDefinition)
  );

export const getFoundationModels: () => FoundationModel[] =
  createVersionedSelector(() =>
    hardwareRegistry
      .getBySubcategory("structural-components", "chassis")
      .filter((mod) => mod.specs.foundationProfile)
      .map(toFoundationModel)
  );

export const getElectricalCatalogue: () => ElectricalCatalogueItem[] =
  createVersionedSelector(() => {
    const items = hardwareRegistry
      .getAll()
      .filter((mod) => mod.specs.electricalCatalogueProfile !== undefined)
      .map(toElectricalCatalogueItem);

    items.sort((a, b) => {
      const aOrder = ELECTRICAL_CATEGORY_ORDER.indexOf(a.category);
      const bOrder = ELECTRICAL_CATEGORY_ORDER.indexOf(b.category);
      if (aOrder !== bOrder) return aOrder - bOrder;
      return 0;
    });

    return items;
  });

export function getElectricalCatalogueItem(
  catalogueId?: string | null
): ElectricalCatalogueItem | undefined {
  if (!catalogueId) return undefined;
  const mod = hardwareRegistry.get(catalogueId);
  if (!mod?.specs.electricalCatalogueProfile) return undefined;
  return toElectricalCatalogueItem(mod);
}

// Initial snapshot aliases retained only for legacy test compatibility;
// runtime consumers use the registry-backed selectors and reactive hooks above.
export const batteryCatalogue: BatteryDefinition[] = getBatteryCatalogue();
export const controllerCatalogue: ControllerDefinition[] =
  getControllerCatalogue();
export const motorCatalogue: MotorDefinition[] = getMotorCatalogue();
export const actuatorCatalogue: MotorDefinition[] = getActuatorCatalogue();
export const motorDriverCatalogue: MotorDriverDefinition[] =
  getMotorDriverCatalogue();
export const powerModuleCatalogue: PowerModuleDefinition[] =
  getPowerModuleCatalogue();
export const connectivityCatalogue: ConnectivityModuleDefinition[] =
  getConnectivityCatalogue();
export const hardwareCategoryGroups: WorkshopHardwareCategoryGroup[] =
  getHardwareCategoryGroups();
export const sensorCatalogue: SensorDefinition[] = getSensorCatalogue();
export const wheelCatalogue: WheelDefinition[] = getWheelCatalogue();
export const structuralCatalogue: StructuralDefinition[] =
  getStructuralCatalogue();
export const foundationModels: FoundationModel[] = getFoundationModels();
export const electricalCatalogue: ElectricalCatalogueItem[] =
  getElectricalCatalogue();
