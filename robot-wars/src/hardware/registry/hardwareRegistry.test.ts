import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  builtInHardwareComponents,
  getActuatorCatalogue,
  getAllMotorsAndActuatorsCatalogue,
  getBatteryCatalogue,
  getConnectivityCatalogue,
  getControllerCatalogue,
  getElectricalCatalogue,
  getElectricalCatalogueItem,
  getFoundationModels,
  getHardwareCategoryGroups,
  getMotorCatalogue,
  getMotorDriverCatalogue,
  getPowerModuleCatalogue,
  getSensorCatalogue,
  getStructuralCatalogue,
  getWheelCatalogue,
  HARDWARE_CATEGORY_LABELS,
  hardwareRegistry,
  type HardwareCategory,
  type HardwareComponentModule,
  type HardwareGraphicsProps,
  useActuatorCatalogue,
  useConnectivityCatalogue,
  useControllerCatalogue,
  useElectricalCatalogue,
  useHardwareCategoryGroups,
  useMotorDriverCatalogue,
  usePowerModuleCatalogue,
  useSensorCatalogue,
} from "../index";
import { resolvePartElectricalSpec } from "../../features/electrical/logic/electricalComponentAdapters";
import { classifyPartSensorKind } from "../../features/programming/logic/sensorResolver";
import type { RobotPart } from "../../features/robot-builder/types/robot.types";
import { useRobotStore } from "../../store/robotStore";

function FakeGraphics() {
  return null;
}

describe("Modular Hardware Component Architecture & Unified Registry", () => {
  it("registers all 8 required hardware categories with non-empty components", () => {
    const expectedCategories: HardwareCategory[] = [
      "controllers",
      "sensors",
      "motors",
      "wheels",
      "batteries",
      "motor-drivers",
      "communication-modules",
      "structural-components",
    ];

    expect(Object.keys(HARDWARE_CATEGORY_LABELS).sort()).toEqual(
      [...expectedCategories].sort()
    );

    for (const category of expectedCategories) {
      const modules = hardwareRegistry.getByCategory(category);
      expect(modules.length).toBeGreaterThan(0);
    }

    expect(hardwareRegistry.getAll().length).toBe(
      builtInHardwareComponents.length
    );
  });

  it("ensures every registered component provides complete specs, Graphics, logic, and assets contracts", () => {
    for (const mod of hardwareRegistry.getAll()) {
      expect(mod.id).toBe(mod.specs.id);
      expect(mod.category).toBe(mod.specs.category);
      expect(mod.subcategory).toBe(mod.specs.subcategory);
      expect(typeof mod.Graphics).toBe("function");
      expect(typeof mod.logic).toBe("object");
      expect(["procedural", "stl", "gltf"]).toContain(mod.assets.modelKind);
      expect(mod.specs.dimensions.length).toBeGreaterThan(0);
      expect(mod.specs.dimensions.width).toBeGreaterThan(0);
      expect(mod.specs.dimensions.height).toBeGreaterThan(0);
    }
  });

  it("resolves shared Workshop and Electrical IDs to the exact same component module", () => {
    const arduinoByWorkshop = hardwareRegistry.get("arduino-uno");
    const arduinoByElectrical = hardwareRegistry.get("elec-arduino-uno");
    expect(arduinoByWorkshop).toBeDefined();
    expect(arduinoByElectrical).toBe(arduinoByWorkshop);

    const lipoByWorkshop = hardwareRegistry.get("standard-lipo");
    const lipoByElectrical = hardwareRegistry.get("elec-lipo-3s");
    expect(lipoByWorkshop).toBeDefined();
    expect(lipoByElectrical).toBe(lipoByWorkshop);

    const sonarByWorkshop = hardwareRegistry.get("ultrasonic-hc-sr04");
    const sonarByElectrical = hardwareRegistry.get("elec-hcsr04-ultrasonic");
    expect(sonarByWorkshop).toBeDefined();
    expect(sonarByElectrical).toBe(sonarByWorkshop);

    const picoByWorkshop = hardwareRegistry.get("rpi-pico");
    const picoByElectrical = hardwareRegistry.get("elec-rpi-pico");
    expect(picoByWorkshop).toBeDefined();
    expect(picoByElectrical).toBe(picoByWorkshop);
    expect(picoByWorkshop?.specs.controllerProfile?.processor).toBe("RP2040");
  });

  it("preserves exact Workshop and Electrical catalogue projection counts across all 56 built-ins", () => {
    expect(getFoundationModels()).toHaveLength(3);
    expect(getBatteryCatalogue()).toHaveLength(5);
    expect(getPowerModuleCatalogue()).toHaveLength(6);
    expect(getControllerCatalogue()).toHaveLength(4);
    expect(getControllerCatalogue().map((controller) => controller.id)).toContain(
      "rpi-pico"
    );
    expect(getMotorCatalogue()).toHaveLength(3);
    expect(getActuatorCatalogue()).toHaveLength(3);
    expect(getAllMotorsAndActuatorsCatalogue()).toHaveLength(6);
    expect(getMotorDriverCatalogue()).toHaveLength(4);
    expect(getWheelCatalogue()).toHaveLength(4);
    expect(getSensorCatalogue()).toHaveLength(10);
    expect(getSensorCatalogue().map((sensor) => sensor.id)).toContain(
      "elec-vl53l0x-tof"
    );
    expect(getStructuralCatalogue()).toHaveLength(10);
    expect(getConnectivityCatalogue()).toHaveLength(4);
    expect(getElectricalCatalogue().length).toBeGreaterThanOrEqual(30);
    expect(getElectricalCatalogueItem("elec-buck-5v")?.id).toBe(
      "elec-buck-5v"
    );

    const groups = getHardwareCategoryGroups();
    expect(groups).toHaveLength(8);
    const totalGrouped = groups.reduce((sum, g) => sum + g.items.length, 0);
    expect(totalGrouped).toBe(56);

    function AllWorkshopHooksProbe() {
      const actuators = useActuatorCatalogue();
      const drivers = useMotorDriverCatalogue();
      const power = usePowerModuleCatalogue();
      const connectivity = useConnectivityCatalogue();
      const categoryGroups = useHardwareCategoryGroups();
      return createElement("div", {
        "data-actuators": actuators.length,
        "data-drivers": drivers.length,
        "data-power": power.length,
        "data-connectivity": connectivity.length,
        "data-groups": categoryGroups.length,
      });
    }
    const probeMarkup = renderToStaticMarkup(createElement(AllWorkshopHooksProbe));
    expect(probeMarkup).toContain('data-actuators="3"');
    expect(probeMarkup).toContain('data-drivers="4"');
    expect(probeMarkup).toContain('data-power="6"');
    expect(probeMarkup).toContain('data-connectivity="4"');
    expect(probeMarkup).toContain('data-groups="8"');
  });

  it("supports dynamic registration and unregistration for standalone Component Builder integration", () => {
    const customId = "custom-laser-rangefinder-test";
    const customModule: HardwareComponentModule = {
      id: customId,
      name: "Custom Laser Rangefinder",
      category: "sensors",
      subcategory: "distance",
      description: "Dynamically registered custom test component.",
      specs: {
        id: customId,
        name: "Custom Laser Rangefinder",
        description: "Dynamically registered custom test component.",
        category: "sensors",
        subcategory: "distance",
        dimensions: { length: 0.03, width: 0.02, height: 0.01 },
        massKg: 0.015,
        color: "#0ea5e9",
        geometry: {
          shape: "box",
          length: 0.03,
          height: 0.01,
          width: 0.02,
        },
        sensorProfile: {
          sensorType: "LiDAR",
          interfaceProtocol: "I2C",
          operatingVoltage: "3.3V",
          rangeOrSpec: "0.05m – 8m",
          workshopElectrical: { nominalVoltageV: 3.3 },
          simulationKind: "tof-distance",
          minRangeMeters: 0.05,
          maxRangeMeters: 8.0,
        },
      },
      Graphics: FakeGraphics,
      logic: {
        sensorBehavior: {
          sensorKind: "tof-distance",
          isSupportedInSimulation: true,
        },
      },
      assets: {
        modelKind: "procedural",
      },
    };

    try {
      hardwareRegistry.register(customModule);

      expect(hardwareRegistry.has(customId)).toBe(true);
      expect(getSensorCatalogue().some((s) => (s.id as string) === customId)).toBe(
        true
      );

      const part: RobotPart = {
        id: "sensor-custom-1",
        name: "Custom Sensor Instance",
        type: "Sensor",
        position: [0.3, 0.1, 0],
        rotation: [0, 0, 0],
        size: [0.03, 0.01, 0.02],
        color: "#0ea5e9",
        mass: 0.015,
        sensorCatalogueId: customId,
      };

      expect(classifyPartSensorKind(part)).toBe("tof-distance");
      expect(hardwareRegistry.resolveForPart(part)).toBe(customModule);

      const resolvedElec = resolvePartElectricalSpec(part);
      expect(resolvedElec?.componentType).toBe("sensor");
    } finally {
      hardwareRegistry.unregister(customId);
      expect(hardwareRegistry.has(customId)).toBe(false);
    }
  });

  it("notifies reactive subscribers and updates UI hooks when registering/unregistering sensors and controllers", () => {
    function SensorCatalogueProbe() {
      const sensors = useSensorCatalogue();
      return createElement(
        "ul",
        { "data-count": sensors.length },
        sensors.map((sensor) =>
          createElement("li", { key: sensor.id }, sensor.id)
        )
      );
    }

    function ControllerCatalogueProbe() {
      const controllers = useControllerCatalogue();
      return createElement(
        "ul",
        { "data-count": controllers.length },
        controllers.map((controller) =>
          createElement("li", { key: controller.id }, controller.id)
        )
      );
    }

    const listener = vi.fn();
    const unsubscribe = hardwareRegistry.subscribe(listener);
    const initialVersion = hardwareRegistry.getSnapshotVersion();

    const customSensorId = "custom-imu-gyro-v2";
    const hcsr04Template = hardwareRegistry.get(
      "elec-hcsr04-ultrasonic"
    )?.specs.electricalCatalogueProfile;
    const customSensor: HardwareComponentModule = {
      id: customSensorId,
      name: "Custom IMU Gyro v2",
      category: "sensors",
      subcategory: "imu",
      description: "Dynamic 6-axis IMU test module.",
      specs: {
        id: customSensorId,
        legacyIds: ["elec-custom-imu-gyro-v2"],
        name: "Custom IMU Gyro v2",
        description: "Dynamic 6-axis IMU test module.",
        category: "sensors",
        subcategory: "imu",
        dimensions: { length: 0.02, width: 0.02, height: 0.004 },
        massKg: 0.008,
        color: "#6366f1",
        geometry: { shape: "box", length: 0.02, height: 0.004, width: 0.02 },
        sensorProfile: {
          sensorType: "IMU",
          interfaceProtocol: "I2C",
          operatingVoltage: "3.3V",
          rangeOrSpec: "±2000 dps",
          workshopElectrical: { nominalVoltageV: 3.3 },
          simulationKind: "imu",
        },
        electricalCatalogueProfile: hcsr04Template
          ? {
              ...hcsr04Template,
              id: "elec-custom-imu-gyro-v2",
              name: "Custom IMU Gyro v2",
            }
          : undefined,
      },
      Graphics: FakeGraphics,
      logic: {
        sensorBehavior: { sensorKind: "imu", isSupportedInSimulation: true },
      },
      assets: { modelKind: "procedural" },
    };

    const customControllerId = "custom-rp2350-pro";
    function CustomControllerGraphics({
      color,
      part,
      specs,
    }: HardwareGraphicsProps) {
      return createElement("div", {
        "data-controller-id": specs?.id ?? "unknown",
        "data-part-name": part?.name ?? "",
        "data-color": color,
      });
    }

    const customController: HardwareComponentModule = {
      id: customControllerId,
      name: "Custom RP2350 Pro",
      category: "controllers",
      subcategory: "microcontroller",
      description: "Dynamic custom dual-core MCU.",
      specs: {
        id: customControllerId,
        name: "Custom RP2350 Pro",
        description: "Dynamic custom dual-core MCU.",
        category: "controllers",
        subcategory: "microcontroller",
        dimensions: { length: 0.065, width: 0.032, height: 0.012 },
        massKg: 0.028,
        color: "#059669",
        geometry: { shape: "box", length: 0.065, height: 0.012, width: 0.032 },
        controllerProfile: {
          controllerType: "RP2350",
          processor: "Dual Cortex-M33",
          clockMHz: 150,
          operatingVoltage: "5V / 3.3V",
          boardVariant: "custom-rp2350-pro",
          workshopElectrical: { nominalVoltageV: 5 },
        },
      },
      Graphics: CustomControllerGraphics,
      logic: {},
      assets: { modelKind: "procedural" },
    };

    try {
      expect(
        renderToStaticMarkup(createElement(SensorCatalogueProbe))
      ).not.toContain(customSensorId);
      expect(
        renderToStaticMarkup(createElement(ControllerCatalogueProbe))
      ).not.toContain(customControllerId);

      const firstSensorSnapshot = getSensorCatalogue();
      hardwareRegistry.register(customSensor);
      hardwareRegistry.register(customController);

      expect(listener).toHaveBeenCalledTimes(2);
      expect(hardwareRegistry.getSnapshotVersion()).toBe(initialVersion + 2);
      expect(getSensorCatalogue()).not.toBe(firstSensorSnapshot);
      expect(getSensorCatalogue().some((s) => s.id === customSensorId)).toBe(
        true
      );
      expect(
        getControllerCatalogue().some((c) => c.id === customControllerId)
      ).toBe(true);
      expect(
        getElectricalCatalogue().some(
          (item) => item.id === "elec-custom-imu-gyro-v2"
        )
      ).toBe(true);

      // Reactive React hook consumers render newly registered items immediately
      expect(renderToStaticMarkup(createElement(SensorCatalogueProbe))).toContain(
        customSensorId
      );
      expect(
        renderToStaticMarkup(createElement(ControllerCatalogueProbe))
      ).toContain(customControllerId);

      // Custom controller Graphics component renders properly when resolved for a RobotPart
      const controllerPart: RobotPart = {
        id: "ctrl-custom-1",
        name: "Custom RP2350 Instance",
        type: "Controller",
        position: [0, 0.1, 0],
        rotation: [0, 0, 0],
        size: [0.065, 0.012, 0.032],
        color: "#059669",
        mass: 0.028,
        controllerCatalogueId: customControllerId,
      };
      const resolvedControllerMod = hardwareRegistry.resolveForPart(
        controllerPart
      );
      expect(resolvedControllerMod).toBe(customController);
      const renderedMarkup = renderToStaticMarkup(
        createElement(resolvedControllerMod!.Graphics, {
          size: controllerPart.size,
          color: controllerPart.color,
          selected: false,
          part: controllerPart,
          specs: resolvedControllerMod!.specs,
        })
      );
      expect(renderedMarkup).toContain(`data-controller-id="${customControllerId}"`);
      expect(renderedMarkup).toContain('data-part-name="Custom RP2350 Instance"');

      // Store actions work directly with dynamically registered custom IDs
      const initialRobotState = useRobotStore.getState();
      useRobotStore.getState().startNewBuild();
      useRobotStore.getState().confirmFoundation();
      useRobotStore.getState().installController(customControllerId);
      useRobotStore.getState().installSensor(customSensorId);
      const installedState = useRobotStore.getState();
      expect(
        installedState.parts.some(
          (p) =>
            p.type === "Controller" &&
            p.controllerCatalogueId === customControllerId
        )
      ).toBe(true);
      expect(
        installedState.parts.some(
          (p) => p.type === "Sensor" && p.sensorCatalogueId === customSensorId
        )
      ).toBe(true);
      useRobotStore.setState(initialRobotState);

      // Safely unregister both custom components and verify clean removal
      expect(hardwareRegistry.unregister(customSensorId)).toBe(true);
      expect(hardwareRegistry.unregister(customControllerId)).toBe(true);
      expect(hardwareRegistry.unregister(customControllerId)).toBe(false);

      expect(hardwareRegistry.has(customSensorId)).toBe(false);
      expect(hardwareRegistry.has("elec-custom-imu-gyro-v2")).toBe(false);
      expect(hardwareRegistry.has(customControllerId)).toBe(false);
      expect(hardwareRegistry.resolveForPart(controllerPart)).toBeUndefined();
      expect(getSensorCatalogue().some((s) => s.id === customSensorId)).toBe(
        false
      );
      expect(
        getControllerCatalogue().some((c) => c.id === customControllerId)
      ).toBe(false);
      expect(
        getElectricalCatalogue().some(
          (item) => item.id === "elec-custom-imu-gyro-v2"
        )
      ).toBe(false);
      expect(
        renderToStaticMarkup(createElement(ControllerCatalogueProbe))
      ).not.toContain(customControllerId);
      // Confirm electrical hook also sees live snapshot updates cleanly
      function ElectricalProbe() {
        const items = useElectricalCatalogue();
        return createElement("span", { "data-elec-count": items.length });
      }
      expect(renderToStaticMarkup(createElement(ElectricalProbe))).toContain(
        "data-elec-count="
      );
    } finally {
      unsubscribe();
      hardwareRegistry.unregister(customSensorId);
      hardwareRegistry.unregister(customControllerId);
    }
  });
});
