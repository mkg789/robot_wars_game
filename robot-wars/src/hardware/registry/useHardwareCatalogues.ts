import { useSyncExternalStore } from "react";
import type { ElectricalCatalogueItem } from "../../features/electrical/types/electrical.types";
import type {
  BatteryDefinition,
  ConnectivityModuleDefinition,
  ControllerDefinition,
  FoundationModel,
  MotorDefinition,
  MotorDriverDefinition,
  PowerModuleDefinition,
  SensorDefinition,
  StructuralDefinition,
  WheelDefinition,
} from "../../features/robot-builder/types/robot.types";
import {
  getActuatorCatalogue,
  getAllMotorsAndActuatorsCatalogue,
  getBatteryCatalogue,
  getConnectivityCatalogue,
  getControllerCatalogue,
  getElectricalCatalogue,
  getFoundationModels,
  getHardwareCategoryGroups,
  getMotorCatalogue,
  getMotorDriverCatalogue,
  getPowerModuleCatalogue,
  getSensorCatalogue,
  getStructuralCatalogue,
  getWheelCatalogue,
  type WorkshopHardwareCategoryGroup,
} from "./catalogueProjections";
import { hardwareRegistry } from "./hardwareRegistry";

const subscribeToHardwareRegistry = (listener: () => void): (() => void) =>
  hardwareRegistry.subscribe(listener);

const getVersionSnapshot = (): number => hardwareRegistry.getSnapshotVersion();

export function useHardwareRegistryVersion(): number {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getVersionSnapshot,
    getVersionSnapshot
  );
}

export function useBatteryCatalogue(): readonly BatteryDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getBatteryCatalogue,
    getBatteryCatalogue
  );
}

export function useControllerCatalogue(): readonly ControllerDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getControllerCatalogue,
    getControllerCatalogue
  );
}

export function useMotorCatalogue(): readonly MotorDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getMotorCatalogue,
    getMotorCatalogue
  );
}

export function useSensorCatalogue(): readonly SensorDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getSensorCatalogue,
    getSensorCatalogue
  );
}

export function useWheelCatalogue(): readonly WheelDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getWheelCatalogue,
    getWheelCatalogue
  );
}

export function useStructuralCatalogue(): readonly StructuralDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getStructuralCatalogue,
    getStructuralCatalogue
  );
}

export function useFoundationModels(): readonly FoundationModel[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getFoundationModels,
    getFoundationModels
  );
}

export function useElectricalCatalogue(): readonly ElectricalCatalogueItem[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getElectricalCatalogue,
    getElectricalCatalogue
  );
}

export function useActuatorCatalogue(): readonly MotorDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getActuatorCatalogue,
    getActuatorCatalogue
  );
}

export function useAllMotorsAndActuatorsCatalogue(): readonly MotorDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getAllMotorsAndActuatorsCatalogue,
    getAllMotorsAndActuatorsCatalogue
  );
}

export function useMotorDriverCatalogue(): readonly MotorDriverDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getMotorDriverCatalogue,
    getMotorDriverCatalogue
  );
}

export function usePowerModuleCatalogue(): readonly PowerModuleDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getPowerModuleCatalogue,
    getPowerModuleCatalogue
  );
}

export function useConnectivityCatalogue(): readonly ConnectivityModuleDefinition[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getConnectivityCatalogue,
    getConnectivityCatalogue
  );
}

export function useHardwareCategoryGroups(): readonly WorkshopHardwareCategoryGroup[] {
  return useSyncExternalStore(
    subscribeToHardwareRegistry,
    getHardwareCategoryGroups,
    getHardwareCategoryGroups
  );
}
