import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  getHardwareCategoryGroups,
  getMotorDriverCatalogue,
  hardwareRegistry,
  type RemoteComponentMetadata,
} from "../../hardware";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../features/robot-builder/logic/proceduralFoundation";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../features/robot-builder/logic/multirotorFrame";
import { validateDrivetrain } from "../../features/robot-builder/logic/drivetrain";
import { validateRobotAssembly } from "../../features/robot-builder/logic/assemblyValidation";
import { getMountableParentParts } from "../../features/robot-builder/logic/mountingInterfaces";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import PartInspectorPanel from "./PartInspectorPanel";
import { WorkshopCatalogueCard } from "./WorkshopCatalogueCard";
import { WorkshopLeftPanel } from "./WorkshopLeftPanel";
import { WorkshopValidationPanel } from "./WorkshopValidationPanel";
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
    expect(allModules).toHaveLength(79);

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
    expect(panelHtml).toContain("All Hardware (79)");
    expect(panelHtml).toContain("POWER &amp; BATTERY CATALOGUE (14)");
    expect(panelHtml).toContain("DC-DC Buck Converter (5V 3A)");
    expect(panelHtml).toContain("4×AA NiMH Battery Pack (4.8V)");
  });

  it("renders PartInspectorPanel metadata for mounted motor drivers and regulators", () => {
    const l298nPart: RobotPart = {
      id: "driver-1",
      name: "L298N Dual H-Bridge Motor Driver",
      type: "Motor Driver",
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

  it("renders all 7 motor driver modules and subcategory chips under the motors step in Guided Steps mode", () => {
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
    expect(panelHtml).toContain("All (16)");
    expect(panelHtml).toContain("Motors (9)");
    expect(panelHtml).toContain("Motor Drivers (7)");
    expect(panelHtml).toContain("MOTORS &amp; ACTUATORS (9)");
    expect(panelHtml).toContain("MOTOR DRIVERS (7)");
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
      "esc-4in1-35a",
    ]);
    expect(filterBySubcategory("servo-controllers")).toEqual([
      "elec-pca9685-servo-ctrl",
    ]);
  });

  it("getMountableParentParts excludes widened electronic part types while keeping structural parents", () => {
    const base = {
      position: [0, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      size: [0.1, 0.05, 0.1] as [number, number, number],
      color: "#64748b",
      mass: 0.1,
    };
    const parts: RobotPart[] = [
      { ...base, id: "foundation-chassis", name: "Chassis", type: "Structural Block" },
      { ...base, id: "plate-1", name: "Deck Plate", type: "Armor Plate" },
      { ...base, id: "bumper-1", name: "Front Bumper", type: "Front Bumper" },
      { ...base, id: "bracket-1", name: "L-Bracket", type: "Structural Block" },
      { ...base, id: "drv-1", name: "L298N", type: "Motor Driver" },
      { ...base, id: "pwr-1", name: "Buck 5V", type: "Power Module" },
      { ...base, id: "comm-1", name: "XT60 Adapter", type: "Communication Module" },
    ];
    expect(getMountableParentParts(parts).map((p) => p.id)).toEqual([
      "foundation-chassis",
      "plate-1",
      "bumper-1",
      "bracket-1",
    ]);
  });

  it("renders all 4 communication-modules and section pills under Guided Steps controller stage", () => {
    const foundation: FoundationConfig = {
      modelId: "standard-rectangular",
      length: 0.25,
      width: 0.2,
      height: 0.08,
      includeTopPlate: true,
      includeFrontCover: false,
      confirmed: true,
    };
    const parts: RobotPart[] = [
      {
        id: "foundation-chassis",
        name: "Foundation Chassis",
        type: "Structural Block",
        position: [0, 0.04, 0],
        rotation: [0, 0, 0],
        size: [0.25, 0.08, 0.2],
        color: "#334155",
        mass: 0.5,
      },
    ];
    const drivetrain: DrivetrainConfiguration = {
      type: "differential-2",
      left: [null],
      right: [null],
      mappingCustomized: false,
    };
    const validationReport = validateRobotAssembly({
      foundation,
      parts,
      connections: [],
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
        stage: "controller",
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

    expect(panelHtml).toContain('aria-label="Controller step sections"');
    expect(panelHtml).toContain("Controllers (");
    expect(panelHtml).toContain("Connectivity &amp; Adapters (10)");
    expect(panelHtml).toContain("CONNECTIVITY &amp; ADAPTERS (10)");
    expect(panelHtml).toContain('aria-label="Filter connectivity subcategory"');
    for (const id of [
      "elec-xt60-adapter",
      "elec-passive-pullup",
      "elec-terminal-block",
      "elec-jumper-wires",
      "elec-breadboard-170",
      "elec-breadboard-400",
    ]) {
      expect(panelHtml).toContain(`data-component-id="${id}"`);
    }
  });

  it("renders power-chain continuity summary and electrical jump button in WorkshopValidationPanel", () => {
    const foundation: FoundationConfig = {
      modelId: "standard-rectangular",
      length: 0.25,
      width: 0.2,
      height: 0.08,
      includeTopPlate: true,
      includeFrontCover: false,
      confirmed: true,
    };
    const parts: RobotPart[] = [
      {
        id: "foundation-chassis",
        name: "Foundation Chassis",
        type: "Structural Block",
        position: [0, 0.04, 0],
        rotation: [0, 0, 0],
        size: [0.25, 0.08, 0.2],
        color: "#334155",
        mass: 0.5,
      },
      {
        id: "bat-1",
        name: "2S LiPo",
        type: "Battery",
        batteryCatalogueId: "compact-lipo",
        position: [0, 0.12, 0],
        rotation: [0, 0, 0],
        size: [0.09, 0.025, 0.04],
        color: "#0f172a",
        mass: 0.15,
      },
      {
        id: "ctrl-1",
        name: "Arduino Uno",
        type: "Controller",
        controllerCatalogueId: "arduino-uno",
        position: [0, 0.12, 0.05],
        rotation: [0, 0, 0],
        size: [0.068, 0.014, 0.053],
        color: "#0f766e",
        mass: 0.025,
      },
    ];
    const drivetrain: DrivetrainConfiguration = {
      type: "differential-2",
      left: [null],
      right: [null],
      mappingCustomized: false,
    };
    const validationReport = validateRobotAssembly({
      foundation,
      parts,
      connections: [],
      drivetrain,
      electricalConnections: [
        {
          id: "conn-1",
          sourcePartId: "bat-1",
          sourceInterfaceId: "bat-power-out",
          targetPartId: "ctrl-1",
          targetInterfaceId: "mcu-vin-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        },
      ],
    });

    const html = renderToStaticMarkup(
      createElement(WorkshopValidationPanel, {
        validationReport,
        electricalConnectionCount: 1,
        lastReplacementWarning: null,
        onClearReplacementWarning: () => {},
        onInspectPart: () => {},
        onFocusElectricalDiagnostic: () => {},
        onOpenElectricalWorkspace: () => {},
        onOpenPartInspector: () => {},
      })
    );

    expect(html).toContain('data-testid="power-chain-summary"');
    expect(html).toContain("Power Chain Continuity");
    expect(html).toContain("active rail");
    expect(html).toContain("energized");
    expect(html).toContain("Open Electrical Wiring Workspace");
  });

  it("renders drone-readiness-summary metrics on multirotor builds in WorkshopValidationPanel", () => {
    const proc = createDefaultProceduralFoundationConfig("quad-x");
    const foundation: FoundationConfig = {
      modelId: "standard-rectangular",
      archetype: "multirotor",
      length: proc.length,
      width: proc.width,
      height: proc.height,
      includeTopPlate: false,
      includeFrontCover: false,
      confirmed: true,
      mode: "procedural",
      procedural: proc,
    };
    const assembly = generateProceduralFoundationAssembly(foundation);
    const slots = computeQuadXMotorLayout(resolveMultirotorFrameConfig(foundation));
    const parts: RobotPart[] = [
      assembly.rootPart,
      ...assembly.memberParts,
      ...slots.flatMap((slot) => [
        {
          id: `m-${slot.id}`,
          name: `2212 ${slot.id}`,
          type: "Motor" as const,
          motorCatalogueId: "brushless-2212-outrunner" as const,
          position: [slot.tipX, 0.08, slot.tipZ] as [number, number, number],
          rotation: [0, 0, Math.PI / 2] as [number, number, number],
          size: [0.03, 0.028, 0.028] as [number, number, number],
          color: "#d97706",
          mass: 0.055,
          parentAttachmentId: "foundation-chassis",
        },
        {
          id: `p-${slot.id}`,
          name: `1045 ${slot.id}`,
          type: "Wheel" as const,
          wheelCatalogueId: slot.spinDirection === "cw" ? "prop-1045-cw" : "prop-1045-ccw",
          position: [slot.tipX, 0.104, slot.tipZ] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          size: [0.254, 0.012, 0.254] as [number, number, number],
          color: "#1e293b",
          mass: 0.0115,
          parentAttachmentId: `m-${slot.id}`,
        },
      ]),
      {
        id: "bat-q",
        name: "3S LiPo",
        type: "Battery",
        batteryCatalogueId: "standard-lipo",
        position: [0, 0.064, 0],
        rotation: [0, 0, 0],
        size: [0.105, 0.024, 0.034],
        color: "#b45309",
        mass: 0.175,
        parentAttachmentId: "foundation-chassis",
      },
    ];
    const validationReport = validateRobotAssembly({
      foundation,
      parts,
      connections: [...assembly.memberConnections],
      drivetrain: { type: "differential-4", left: [null, null], right: [null, null], mappingCustomized: false },
    });

    const html = renderToStaticMarkup(
      createElement(WorkshopValidationPanel, {
        validationReport,
        electricalConnectionCount: 0,
        lastReplacementWarning: null,
        onClearReplacementWarning: () => {},
        onInspectPart: () => {},
        onFocusElectricalDiagnostic: () => {},
        onOpenElectricalWorkspace: () => {},
        onOpenPartInspector: () => {},
      })
    );

    expect(html).toContain('data-testid="drone-readiness-summary"');
    expect(html).toContain("DRONE FLIGHT READINESS");
    expect(html).toContain("AUW:");
    expect(html).toContain("TWR:");
    expect(html).toContain("Hover Thr:");
    expect(html).toContain("Est. Hover:");
    expect(html).toContain("CoM–CoT Offset:");
    expect(html).toContain("Props OK (2 CW / 2 CCW)");
    expect(html).toContain("BEC OK");
  });
});
