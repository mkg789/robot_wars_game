import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  builtInHardwareComponents,
  computeBrushlessOperatingPoint,
  createBrushlessOutrunnerLogic,
  estimateLockedRotorCurrentA,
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
  getTorqueConstantNmPerA,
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
import {
  A2212_1000KV_PARAMS,
  BRUSHLESS_2212_GEOMETRY,
  BRUSHLESS_2212_OUTRUNNER_ASSET_MANIFEST,
  Brushless2212OutrunnerGraphics,
  brushless2212OutrunnerSpecs,
} from "../components/motors/brushless/brushless-2212-outrunner";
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

  it("preserves exact Workshop and Electrical catalogue projection counts across all 79 built-ins", () => {
    expect(getFoundationModels()).toHaveLength(3);
    expect(getBatteryCatalogue()).toHaveLength(7);
    expect(getPowerModuleCatalogue()).toHaveLength(7);
    expect(getControllerCatalogue()).toHaveLength(6);
    expect(getControllerCatalogue().map((controller) => controller.id)).toContain(
      "rpi-pico"
    );
    expect(getControllerCatalogue().map((controller) => controller.id)).toContain(
      "arduino-nano"
    );
    expect(getMotorCatalogue()).toHaveLength(4);
    expect(getActuatorCatalogue()).toHaveLength(5);
    expect(getAllMotorsAndActuatorsCatalogue()).toHaveLength(9);
    expect(getMotorDriverCatalogue()).toHaveLength(7);
    expect(getWheelCatalogue()).toHaveLength(4);
    expect(getSensorCatalogue()).toHaveLength(12);
    expect(getSensorCatalogue().map((sensor) => sensor.id)).toContain(
      "elec-vl53l0x-tof"
    );
    expect(getStructuralCatalogue()).toHaveLength(10);
    expect(getConnectivityCatalogue()).toHaveLength(10);
    expect(getElectricalCatalogue().length).toBeGreaterThanOrEqual(30);
    expect(getElectricalCatalogueItem("elec-buck-5v")?.id).toBe(
      "elec-buck-5v"
    );

    const groups = getHardwareCategoryGroups();
    expect(groups).toHaveLength(8);
    const totalGrouped = groups.reduce((sum, g) => sum + g.items.length, 0);
    expect(totalGrouped).toBe(79);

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
    expect(probeMarkup).toContain('data-actuators="5"');
    expect(probeMarkup).toContain('data-drivers="7"');
    expect(probeMarkup).toContain('data-power="7"');
    expect(probeMarkup).toContain('data-connectivity="10"');
    expect(probeMarkup).toContain('data-groups="8"');
  });

  it("standardizes commercial robotics dimensions, masses, and verified voltage/current ratings with zero unknown fields", () => {
    const expectedCommercialFootprints: ReadonlyArray<{
      readonly id: string;
      readonly dims: { length: number; height: number; width: number };
      readonly massKg: number;
    }> = [
      { id: "small-dc", dims: { length: 0.025, height: 0.01, width: 0.012 }, massKg: 0.01 },
      { id: "standard-dc", dims: { length: 0.054, height: 0.025, width: 0.025 }, massKg: 0.095 },
      { id: "high-torque-dc", dims: { length: 0.065, height: 0.037, width: 0.037 }, massKg: 0.2 },
      { id: "rs-550-gearmotor", dims: { length: 0.078, height: 0.036, width: 0.036 }, massKg: 0.28 },
      { id: "brushless-2212-outrunner", dims: { length: 0.03, height: 0.028, width: 0.028 }, massKg: 0.055 },
      { id: "elec-tb6612-dual-dc", dims: { length: 0.02, height: 0.004, width: 0.02 }, massKg: 0.004 },
      { id: "elec-l298n-hbridge", dims: { length: 0.043, height: 0.027, width: 0.043 }, massKg: 0.026 },
      { id: "elec-bts7960-driver", dims: { length: 0.05, height: 0.043, width: 0.05 }, massKg: 0.066 },
      { id: "elec-esc-brushless-30a", dims: { length: 0.045, height: 0.01, width: 0.024 }, massKg: 0.028 },
      { id: "compact-lipo", dims: { length: 0.055, height: 0.016, width: 0.03 }, massKg: 0.055 },
      { id: "standard-lipo", dims: { length: 0.105, height: 0.024, width: 0.034 }, massKg: 0.175 },
      { id: "arduino-nano", dims: { length: 0.045, height: 0.008, width: 0.018 }, massKg: 0.007 },
      { id: "esp32-devkit", dims: { length: 0.055, height: 0.012, width: 0.028 }, massKg: 0.01 },
      { id: "rpi-pico", dims: { length: 0.051, height: 0.004, width: 0.021 }, massKg: 0.004 },
      { id: "arduino-uno", dims: { length: 0.069, height: 0.014, width: 0.053 }, massKg: 0.025 },
      { id: "ultrasonic-hc-sr04", dims: { length: 0.045, height: 0.02, width: 0.015 }, massKg: 0.009 },
      { id: "elec-vl53l0x-tof", dims: { length: 0.025, height: 0.004, width: 0.011 }, massKg: 0.002 },
      { id: "imu-mpu6050", dims: { length: 0.021, height: 0.003, width: 0.016 }, massKg: 0.002 },
      { id: "lidar-rplidar-a1", dims: { length: 0.098, height: 0.055, width: 0.07 }, massKg: 0.17 },
      { id: "small-omni", dims: { length: 0.012, height: 0.036, width: 0.036 }, massKg: 0.018 },
      { id: "standard-rubber", dims: { length: 0.025, height: 0.065, width: 0.065 }, massKg: 0.04 },
      { id: "grip", dims: { length: 0.03, height: 0.065, width: 0.065 }, massKg: 0.055 },
      { id: "heavy-duty", dims: { length: 0.03, height: 0.08, width: 0.08 }, massKg: 0.09 },
    ];

    for (const item of expectedCommercialFootprints) {
      const mod = hardwareRegistry.get(item.id)!;
      expect(mod).toBeDefined();
      expect(mod.specs.dimensions).toEqual(item.dims);
      expect(mod.specs.massKg).toBeCloseTo(item.massKg, 4);
    }

    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();

    const verifiedStandardIds = [
      "small-dc",
      "standard-dc",
      "high-torque-dc",
      "rs-550-gearmotor",
      "brushless-2212-outrunner",
      "elec-dc-motor-actuator",
      "elec-servo-actuator",
      "elec-tb6612-dual-dc",
      "elec-l298n-hbridge",
      "elec-bts7960-driver",
      "elec-esc-brushed-30a",
      "elec-esc-brushless-30a",
      "compact-lipo",
      "standard-lipo",
      "heavy-duty-lipo",
      "elec-buck-5v",
      "elec-boost-12v",
      "elec-reg-7805",
      "arduino-nano",
      "arduino-uno",
      "esp32-devkit",
      "rpi-pico",
      "stm32-nucleo",
      "ultrasonic-hc-sr04",
      "elec-vl53l0x-tof",
      "imu-mpu6050",
      "lidar-rplidar-a1",
    ];

    for (const id of verifiedStandardIds) {
      const mod = hardwareRegistry.get(id)!;
      const spec = resolvePartElectricalSpec({
        id: `test-${id}`,
        name: mod.name,
        type:
          mod.category === "batteries"
            ? "Battery"
            : mod.category === "controllers"
              ? "Controller"
              : mod.category === "motors"
                ? "Motor"
                : mod.category === "sensors"
                  ? "Sensor"
                  : "Structural Block",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [
          mod.specs.dimensions.length,
          mod.specs.dimensions.height,
          mod.specs.dimensions.width,
        ],
        color: mod.specs.color,
        massKg: mod.specs.massKg,
        motorCatalogueId: mod.category === "motors" ? mod.id : undefined,
        batteryCatalogueId: mod.category === "batteries" ? mod.id : undefined,
        controllerCatalogueId: mod.category === "controllers" ? mod.id : undefined,
        sensorCatalogueId: mod.category === "sensors" ? mod.id : undefined,
        electricalCatalogueId: mod.specs.electricalCatalogueProfile?.id,
      })!;

      expect(spec, `${id} should resolve ElectricalComponentSpec`).toBeDefined();
      expect(spec.unknownFields, `${id} unknownFields`).toEqual([]);
      for (const iface of spec.interfaces) {
        if (iface.role === "power-input" || iface.role === "power-output") {
          expect(iface.voltageSpec?.minV, `${id}:${iface.interfaceId} minV`).toBeDefined();
          expect(iface.voltageSpec?.maxV, `${id}:${iface.interfaceId} maxV`).toBeDefined();
        }
      }
    }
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

  it("models brushless-2212-outrunner with calibrated Kt/burst physics, 3-phase U/V/W pins, reusable logic, and procedural graphics", () => {
    const mod = hardwareRegistry.get("brushless-2212-outrunner")!;
    expect(mod).toBeDefined();
    expect(hardwareRegistry.get("elec-brushless-2212")).toBe(mod);

    // 1. Physics & Spec Accuracy (Kt, rated speed/torque, 2S-3S 12.6V ceiling, burst vs locked-rotor)
    const kt = getTorqueConstantNmPerA(A2212_1000KV_PARAMS.kvRpmPerV);
    expect(kt).toBeCloseTo(0.00955, 5);
    const ratedOp = computeBrushlessOperatingPoint(11.1, 12.0, A2212_1000KV_PARAMS);
    expect(ratedOp.rpm).toBeCloseTo(8820, 0);
    expect(ratedOp.torqueNm).toBeCloseTo(0.108, 3);
    expect(ratedOp.isBurstCurrent).toBe(false);

    const burstOp = computeBrushlessOperatingPoint(11.1, 18.0, A2212_1000KV_PARAMS);
    expect(burstOp.torqueNm).toBeCloseTo(0.165, 3);
    expect(burstOp.isBurstCurrent).toBe(true);

    const lockedRotorA = estimateLockedRotorCurrentA(11.1, A2212_1000KV_PARAMS);
    expect(lockedRotorA).toBeGreaterThan(55);
    expect(lockedRotorA).toBeGreaterThan(A2212_1000KV_PARAMS.peakBurstCurrentA * 3);

    const eng = brushless2212OutrunnerSpecs.engineeringSpec!;
    expect(eng.category).toBe("motor");
    if (eng.category === "motor") {
      expect(eng.electrical?.minVoltageV).toBe(7.4);
      expect(eng.electrical?.nominalVoltageV).toBe(11.1);
      expect(eng.electrical?.maxVoltageV).toBe(12.6);
      expect(eng.electrical?.ratedCurrentA).toBe(12.0);
      expect(eng.electrical?.stallCurrentA).toBe(18.0);
      expect(eng.mechanical?.noLoadSpeedRpm).toBe(11100);
      expect(eng.mechanical?.ratedSpeedRpm).toBe(8820);
      expect(eng.mechanical?.ratedTorqueNm).toBeCloseTo(0.108, 3);
      expect(eng.mechanical?.stallTorqueNm).toBeCloseTo(0.165, 3);
      expect(eng.shaft?.diameterM).toBeCloseTo(0.00317, 5);
      expect(eng.shaft?.lengthM).toBeCloseTo(0.012, 4);
      expect(eng.mounting?.footprintDimensionsM).toEqual([0, 0.028, 0.028]);
      expect(eng.mounting?.boltPattern?.rectangularSpacingM).toEqual([0.016, 0.019]);
    }

    // Geometry constants verification
    expect(BRUSHLESS_2212_GEOMETRY.statorDiameterM).toBe(0.022);
    expect(BRUSHLESS_2212_GEOMETRY.statorLengthM).toBe(0.012);
    expect(BRUSHLESS_2212_GEOMETRY.bellDiameterM).toBe(0.0278);
    expect(BRUSHLESS_2212_GEOMETRY.baseCollarLengthM).toBe(0.0085);
    expect(BRUSHLESS_2212_GEOMETRY.bellSkirtGapM).toBe(0.0015);
    expect(BRUSHLESS_2212_GEOMETRY.bodyWithoutShaftLengthM).toBe(0.027);
    expect(BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM).toBe(0.03);
    expect(
      BRUSHLESS_2212_GEOMETRY.xMountArmThicknessM +
        BRUSHLESS_2212_GEOMETRY.baseCollarLengthM +
        BRUSHLESS_2212_GEOMETRY.bellSkirtGapM +
        BRUSHLESS_2212_GEOMETRY.bellLengthM
    ).toBeCloseTo(BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM - 0.002, 5);

    // 2. 3-phase U/V/W electrical spec resolution (both catalogue and motorCatalogueId fallback)
    const templateSpec = resolvePartElectricalSpec({
      id: "motor-bl-cat",
      name: mod.name,
      type: "Motor",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      size: [0.03, 0.028, 0.028],
      color: "#d97706",
      massKg: 0.055,
      motorCatalogueId: "brushless-2212-outrunner",
      electricalCatalogueId: "elec-brushless-2212",
    })!;
    expect(templateSpec.pins.map((p) => p.pinId)).toEqual([
      "pin-bl-phase-u",
      "pin-bl-phase-v",
      "pin-bl-phase-w",
    ]);
    expect(templateSpec.motorSpec?.reversiblePolarity).toBe(false);
    expect(templateSpec.motorSpec?.phaseTopology).toBe("brushless-3phase");
    expect(templateSpec.assumptions.length).toBeGreaterThan(0);

    const motorOnlySpec = mod.logic.resolveElectricalSpec!(
      {
        id: "motor-bl-workshop",
        name: mod.name,
        type: "Motor",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [0.03, 0.028, 0.028],
        color: "#d97706",
        massKg: 0.055,
        motorCatalogueId: "brushless-2212-outrunner",
      },
      mod.specs
    )!;
    expect(motorOnlySpec.pins.map((p) => p.pinId)).toEqual([
      "pin-bl-phase-u",
      "pin-bl-phase-v",
      "pin-bl-phase-w",
    ]);
    expect(motorOnlySpec.motorSpec?.reversiblePolarity).toBe(false);

    // 3. Reusable createBrushlessOutrunnerLogic for other outrunner sizes (e.g. 2205 2300KV)
    const custom2205Logic = createBrushlessOutrunnerLogic({
      kvRpmPerV: 2300,
      noLoadCurrentA: 1.1,
      effectiveResistanceOhm: 0.09,
      ratedCurrentA: 22.0,
      peakBurstCurrentA: 30.0,
    });
    const stallSimCurrent = custom2205Logic.motorBehavior!.estimateCurrent!({
      motor: {
        motorId: "m-2205",
        name: "Custom 2205",
        side: "left",
        slotIndex: 0,
        stallTorqueNm: 0.12,
        noLoadRpm: 34040,
        noLoadAngularVelocityRadPerSec: 3565,
        nominalVoltageV: 14.8,
        stallCurrentA: 30.0,
        provenance: { source: "2205-2300kv-test", verified: true },
      },
      throttle: 1.0,
      currentShaftAngularVelocityRadPerSec: 0,
      operatingVoltageV: 14.8,
    });
    expect(stallSimCurrent).toBe(30.0);

    // 4. Graphics and asset manifest smoke checks (default, preview, selected)
    expect(BRUSHLESS_2212_OUTRUNNER_ASSET_MANIFEST.modelKind).toBe("procedural");
    const defaultHtml = renderToStaticMarkup(
      createElement(Brushless2212OutrunnerGraphics, {
        size: [0.03, 0.028, 0.028],
        color: "#0284c7",
        specs: mod.specs,
        selected: false,
        preview: false,
      })
    );
    expect(defaultHtml).toContain("#0284c7");
    expect(defaultHtml).toContain("#b87333");

    const previewHtml = renderToStaticMarkup(
      createElement(mod.Graphics, {
        size: [0.03, 0.028, 0.028],
        color: "#d97706",
        specs: mod.specs,
        selected: true,
        preview: true,
      })
    );
    expect(previewHtml.length).toBeGreaterThan(0);
  });
});
