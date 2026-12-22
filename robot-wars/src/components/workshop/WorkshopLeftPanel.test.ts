import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  getHardwareCategoryGroups,
  getMotorDriverCatalogue,
  hardwareRegistry,
  type RemoteComponentMetadata,
} from "../../hardware";
import { validateDrivetrain } from "../../features/robot-builder/logic/drivetrain";
import { validateRobotAssembly } from "../../features/robot-builder/logic/assemblyValidation";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import PartInspectorPanel from "./PartInspectorPanel";
import { WorkshopCatalogueCard } from "./WorkshopCatalogueCard";
import { WorkshopLeftPanel } from "./WorkshopLeftPanel";
import {
  getModuleSpecStrip,
  handleCatalogueCardDetailsClick,
  matchesHardwareModuleFilters,
  type QuickSpecFilterId,
} from "./workshopHardwareFilters";

describe("Workshop Catalogue Browser, Filters & Cards", () => {
  it("filters modules by name, ID, legacyIds, voltage, protocol, and Library origin", () => {
    const groups = getHardwareCategoryGroups();
    const allModules = groups.flatMap((g) => g.items);
    expect(allModules).toHaveLength(61);

    const tof = hardwareRegistry.get("elec-vl53l0x-tof")!;
    const l298n = hardwareRegistry.get("elec-l298n-hbridge")!;
    const buck5v = hardwareRegistry.get("elec-buck-5v")!;
    const servo = hardwareRegistry.get("elec-servo-actuator")!;
    const aaPack = hardwareRegistry.get("elec-battery-pack-aa")!;
    const remoteSet = new Set<string>(["elec-vl53l0x-tof"]);

    // Legacy ID search
    expect(
      matchesHardwareModuleFilters({
        module: tof,
        searchQuery: "vl53l0x-tof",
        subcategoryFilter: "all",
        activeSpecFilters: new Set(),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);

    // I2C + 3.3V spec filter
    expect(
      matchesHardwareModuleFilters({
        module: tof,
        searchQuery: "",
        subcategoryFilter: "all",
        activeSpecFilters: new Set<QuickSpecFilterId>(["i2c", "3.3v"]),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);
    expect(
      matchesHardwareModuleFilters({
        module: l298n,
        searchQuery: "",
        subcategoryFilter: "all",
        activeSpecFilters: new Set<QuickSpecFilterId>(["i2c"]),
        remoteComponentIds: remoteSet,
      })
    ).toBe(false);

    // PWM + 5V filter on H-bridge driver
    expect(
      matchesHardwareModuleFilters({
        module: l298n,
        searchQuery: "",
        subcategoryFilter: "all",
        activeSpecFilters: new Set<QuickSpecFilterId>(["pwm", "5v"]),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);

    // Subcategory buckets for batteries (packs vs regulators) and motors (auxiliary)
    expect(
      matchesHardwareModuleFilters({
        module: aaPack,
        searchQuery: "",
        subcategoryFilter: "packs",
        activeSpecFilters: new Set(),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);
    expect(
      matchesHardwareModuleFilters({
        module: buck5v,
        searchQuery: "",
        subcategoryFilter: "regulators",
        activeSpecFilters: new Set(),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);
    expect(
      matchesHardwareModuleFilters({
        module: servo,
        searchQuery: "",
        subcategoryFilter: "auxiliary",
        activeSpecFilters: new Set(),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);

    // Library Only filter
    expect(
      matchesHardwareModuleFilters({
        module: tof,
        searchQuery: "",
        subcategoryFilter: "all",
        activeSpecFilters: new Set<QuickSpecFilterId>(["library"]),
        remoteComponentIds: remoteSet,
      })
    ).toBe(true);
    expect(
      matchesHardwareModuleFilters({
        module: buck5v,
        searchQuery: "",
        subcategoryFilter: "all",
        activeSpecFilters: new Set<QuickSpecFilterId>(["library"]),
        remoteComponentIds: remoteSet,
      })
    ).toBe(false);
  });

  it("renders WorkshopCatalogueCard with spec strip, count badge, origin tag, and quick-add", () => {
    const l298n = hardwareRegistry.get("elec-l298n-hbridge")!;
    const specCells = getModuleSpecStrip(l298n);
    expect(specCells).toHaveLength(3);

    const builtInHtml = renderToStaticMarkup(
      createElement(WorkshopCatalogueCard, {
        module: l298n,
        selected: true,
        installedCount: 2,
        actionLabel: "+ Add",
        mountStatusText: "Target: Compact Square deck",
        onSelect: () => {},
        onQuickAdd: () => {},
      })
    );
    expect(builtInHtml).toContain("L298N Dual H-Bridge Motor Driver");
    expect(builtInHtml).toContain("×2");
    expect(builtInHtml).toContain("Built-in");
    expect(builtInHtml).toContain("+ Add");
    expect(builtInHtml).toContain("Target: Compact Square deck");

    const remoteMeta: RemoteComponentMetadata = {
      source: "hardware-library",
      componentId: l298n.id,
      version: "2.1.0",
      revision: 3,
      publishedAt: "2026-01-01T00:00:00.000Z",
      checksumSha256: "abc",
      unsupportedCapabilities: [],
      graphicsModelKind: "procedural",
      assets: [],
      electricalPinsCount: 6,
      electricalConnectorsCount: 2,
    };
    const remoteHtml = renderToStaticMarkup(
      createElement(WorkshopCatalogueCard, {
        module: l298n,
        remoteMeta,
        onQuickAdd: () => {},
      })
    );
    expect(remoteHtml).toContain("Library v2.1.0");
  });

  it("renders WorkshopLeftPanel mode switch with total 56-part count and all guided battery/power modules", () => {
    const foundation: FoundationConfig = {
      modelId: "compact-square",
      length: 0.4,
      width: 0.3,
      height: 0.08,
      includeTopPlate: true,
      includeFrontCover: false,
      confirmed: true,
    };
    const drivetrain: DrivetrainConfiguration = {
      type: "differential-2",
      left: [null],
      right: [null],
      mappingCustomized: false,
    };
    const chassisPart: RobotPart = {
      id: "foundation-chassis",
      name: "Compact Square",
      type: "Structural Block",
      foundationModelId: "compact-square",
      position: [0, 0.04, 0],
      rotation: [0, 0, 0],
      size: [0.4, 0.08, 0.3],
      color: "#475569",
      mass: 1.5,
    };
    const parts = [chassisPart];
    const validationReport = validateRobotAssembly({
      parts,
      connections: [],
      foundation,
      drivetrain,
    });
    const drivetrainValidation = validateDrivetrain(
      drivetrain,
      parts,
      [],
      foundation
    );

    const panelHtml = renderToStaticMarkup(
      createElement(WorkshopLeftPanel, {
        stage: "battery",
        foundation,
        parts,
        connections: [],
        drivetrain,
        selectedPart: null,
        selectedId: null,
        hiddenPartIdSet: new Set<string>(),
        childrenByParent: new Map<string, RobotPart[]>(),
        anchoredRootParts: parts,
        unattachedRootParts: [],
        validationReport,
        drivetrainValidation,
        selectedStructuralCatalogueId: "structural-rail",
        selectedBatteryCatalogueId: "standard-lipo",
        selectedControllerCatalogueId: "arduino-uno",
        selectedSensorCatalogueId: "ultrasonic-hc-sr04",
        selectedMotorCatalogueId: null,
        selectedWheelCatalogueId: null,
        installedBatteryDefinition: undefined,
        installedControllerDefinition: undefined,
        onSetStage: () => {},
        onResetRightTabToStage: () => {},
        onSelectHierarchyPart: () => {},
        onTogglePartVisibility: () => {},
        onDeletePart: () => {},
        onSelectFoundationModel: () => {},
        onConfigureProcedural: () => {},
        onResetProcedural: () => {},
        onImportFoundationStl: () => {},
        onSelectStructuralCatalogueItem: () => {},
        onAddStructuralPart: () => null,
        onReplaceStructuralPart: () => {},
        onDuplicatePart: () => null,
        onImportStructuralStl: () => null,
        onSelectBatteryCatalogueItem: () => {},
        onSelectControllerCatalogueItem: () => {},
        onSelectSensorCatalogueItem: () => {},
        onSelectMotorCatalogueItem: () => {},
        onSelectWheelCatalogueItem: () => {},
      })
    );

    expect(panelHtml).toContain("Guided Steps");
    expect(panelHtml).toContain("All Hardware (61)");
    expect(panelHtml).toContain("POWER &amp; BATTERY CATALOGUE (11)");
    expect(panelHtml).toContain("DC-DC Buck Converter (5V 3A)");
    expect(panelHtml).toContain("4×AA NiMH Battery Pack (4.8V)");
  });

  it("renders PartInspectorPanel metadata for mounted motor drivers and regulators", () => {
    const l298nPart: RobotPart = {
      id: "driver-1",
      name: "L298N Dual H-Bridge Motor Driver",
      type: "Structural Block",
      electricalCatalogueId: "elec-l298n-hbridge",
      position: [0, 0.1, 0],
      rotation: [0, 0, 0],
      size: [0.043, 0.027, 0.043],
      color: "#b91c1c",
      mass: 0.032,
      massKg: 0.032,
    };

    const inspectorHtml = renderToStaticMarkup(
      createElement(PartInspectorPanel, {
        part: l298nPart,
        parts: [l298nPart],
        connections: [],
        foundation: null,
        diagnostics: [],
        onPreviewTransform: () => {},
        onApplyTransform: () => {},
        onReplaceStructuralPart: () => {},
        onDuplicatePart: () => {},
        onAttachPart: () => {},
        onDetachPart: () => {},
        onDeletePart: () => {},
      })
    );

    expect(inspectorHtml).toContain("Motor Drivers");
    expect(inspectorHtml).toContain("HARDWARE MODULE");
    expect(inspectorHtml).toContain("elec-l298n-hbridge");
    expect(inspectorHtml).toContain("Official Datasheet");
    expect(inspectorHtml).toContain("Remove Part");
  });

  it("invokes onViewDetails with stopPropagation without triggering installation or selection", () => {
    const l298n = hardwareRegistry.get("elec-l298n-hbridge")!;
    const onSelect = vi.fn();
    const onQuickAdd = vi.fn();
    const toggleInline = vi.fn();
    const inspectedIds: string[] = [];

    const cardHtml = renderToStaticMarkup(
      createElement(WorkshopCatalogueCard, {
        module: l298n,
        onSelect,
        onQuickAdd,
        onViewDetails: () => inspectedIds.push(l298n.id),
      })
    );
    expect(cardHtml).toContain(`title="View details for ${l298n.name}"`);
    expect(cardHtml).toContain("Details");

    const stopPropagation = vi.fn();
    handleCatalogueCardDetailsClick(
      { stopPropagation },
      () => inspectedIds.push(l298n.id),
      toggleInline
    );

    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(inspectedIds).toEqual(["elec-l298n-hbridge"]);
    expect(toggleInline).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onQuickAdd).not.toHaveBeenCalled();
  });

  it("renders View Component Details button in PartInspectorPanel for installed parts", () => {
    const motorPart: RobotPart = {
      id: "motor-1",
      name: "2212 Brushless Outrunner (1000KV)",
      type: "Motor",
      motorCatalogueId: "brushless-2212-outrunner",
      position: [0.1, 0.05, 0],
      rotation: [0, 0, 0],
      size: [0.03, 0.028, 0.028],
      color: "#d97706",
      mass: 0.055,
      massKg: 0.055,
    };

    const inspectorHtml = renderToStaticMarkup(
      createElement(PartInspectorPanel, {
        part: motorPart,
        parts: [motorPart],
        connections: [],
        foundation: null,
        diagnostics: [],
        onPreviewTransform: () => {},
        onApplyTransform: () => {},
        onReplaceStructuralPart: () => {},
        onDuplicatePart: () => {},
        onAttachPart: () => {},
        onDetachPart: () => {},
        onDeletePart: () => {},
        onViewComponentDetails: () => {},
      })
    );

    expect(inspectorHtml).toContain("View Component Details");
  });

  it("renders all 6 motor driver modules and subcategory chips under the motors step in Guided Steps mode", () => {
    const foundation: FoundationConfig = {
      modelId: "compact-square",
      length: 0.4,
      width: 0.3,
      height: 0.08,
      includeTopPlate: true,
      includeFrontCover: false,
      confirmed: true,
    };
    const drivetrain: DrivetrainConfiguration = {
      type: "differential-2",
      left: [null],
      right: [null],
      mappingCustomized: false,
    };
    const chassisPart: RobotPart = {
      id: "foundation-chassis",
      name: "Compact Square",
      type: "Structural Block",
      foundationModelId: "compact-square",
      position: [0, 0.04, 0],
      rotation: [0, 0, 0],
      size: [0.4, 0.08, 0.3],
      color: "#475569",
      mass: 1.5,
    };
    const parts = [chassisPart];
    const validationReport = validateRobotAssembly({
      parts,
      connections: [],
      foundation,
      drivetrain,
    });
    const drivetrainValidation = validateDrivetrain(
      drivetrain,
      parts,
      [],
      foundation
    );

    const panelHtml = renderToStaticMarkup(
      createElement(WorkshopLeftPanel, {
        stage: "motors",
        foundation,
        parts,
        connections: [],
        drivetrain,
        selectedPart: null,
        selectedId: null,
        hiddenPartIdSet: new Set<string>(),
        childrenByParent: new Map<string, RobotPart[]>(),
        anchoredRootParts: parts,
        unattachedRootParts: [],
        validationReport,
        drivetrainValidation,
        selectedStructuralCatalogueId: "structural-rail",
        selectedBatteryCatalogueId: "standard-lipo",
        selectedControllerCatalogueId: "arduino-uno",
        selectedSensorCatalogueId: "ultrasonic-hc-sr04",
        selectedMotorCatalogueId: null,
        selectedWheelCatalogueId: null,
        installedBatteryDefinition: undefined,
        installedControllerDefinition: undefined,
        onSetStage: () => {},
        onResetRightTabToStage: () => {},
        onSelectHierarchyPart: () => {},
        onTogglePartVisibility: () => {},
        onDeletePart: () => {},
        onSelectFoundationModel: () => {},
        onConfigureProcedural: () => {},
        onResetProcedural: () => {},
        onImportFoundationStl: () => {},
        onSelectStructuralCatalogueItem: () => {},
        onAddStructuralPart: () => null,
        onReplaceStructuralPart: () => {},
        onDuplicatePart: () => null,
        onImportStructuralStl: () => null,
        onSelectBatteryCatalogueItem: () => {},
        onSelectControllerCatalogueItem: () => {},
        onSelectSensorCatalogueItem: () => {},
        onSelectMotorCatalogueItem: () => {},
        onSelectWheelCatalogueItem: () => {},
      })
    );

    expect(panelHtml).toContain('aria-label="Motors step sections"');
    expect(panelHtml).toContain("All (14)");
    expect(panelHtml).toContain("Motors (8)");
    expect(panelHtml).toContain("Motor Drivers (6)");
    expect(panelHtml).toContain("MOTORS &amp; ACTUATORS (8)");
    expect(panelHtml).toContain("MOTOR DRIVERS (6)");
    expect(panelHtml).toContain('aria-label="Filter motor driver subcategory"');
    expect(panelHtml).toContain(">H-Bridge<");
    expect(panelHtml).toContain(">ESC<");
    expect(panelHtml).toContain(">Servo Ctrl<");

    const expectedDriverIds = [
      "elec-bts7960-driver",
      "elec-l298n-hbridge",
      "elec-tb6612-dual-dc",
      "elec-pca9685-servo-ctrl",
      "elec-esc-brushed-30a",
      "elec-esc-brushless-30a",
    ];
    for (const driverId of expectedDriverIds) {
      expect(panelHtml).toContain(`data-component-id="${driverId}"`);
    }

    const driverModules = getMotorDriverCatalogue().map(
      (d) => hardwareRegistry.get(d.id)!
    );
    const filterBySubcategory = (subcategory: string) =>
      driverModules
        .filter((mod) =>
          matchesHardwareModuleFilters({
            module: mod,
            searchQuery: "",
            subcategoryFilter: subcategory,
            activeSpecFilters: new Set(),
            remoteComponentIds: new Set(),
          })
        )
        .map((mod) => mod.id)
        .sort();

    expect(filterBySubcategory("h-bridge")).toEqual([
      "elec-bts7960-driver",
      "elec-l298n-hbridge",
      "elec-tb6612-dual-dc",
    ]);
    expect(filterBySubcategory("esc")).toEqual([
      "elec-esc-brushed-30a",
      "elec-esc-brushless-30a",
    ]);
    expect(filterBySubcategory("servo-controllers")).toEqual([
      "elec-pca9685-servo-ctrl",
    ]);
  });
});
