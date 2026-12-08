import { useSyncExternalStore } from "react";
import type { ElectricalCatalogueItem } from "../../features/electrical/types/electrical.types";
import type {
  BatteryDefinition,
  ControllerDefinition,
  FoundationModel,
  MotorDefinition,
  SensorDefinition,
  StructuralDefinition,
  WheelDefinition,
} from "../../features/robot-builder/types/robot.types";
import {
  getBatteryCatalogue,
  getControllerCatalogue,
  getElectricalCatalogue,
  getFoundationModels,
  getMotorCatalogue,
  getSensorCatalogue,
  getStructuralCatalogue,
  getWheelCatalogue,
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
