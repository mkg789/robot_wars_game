import { useMemo, useState } from "react";
import {
  useAllMotorsAndActuatorsCatalogue,
  useBatteryCatalogue,
  useConnectivityCatalogue,
  useControllerCatalogue,
  useHardwareCategoryGroups,
  useHardwareLibraryStatus,
  useMotorDriverCatalogue,
  usePowerModuleCatalogue,
  useSensorCatalogue,
  useWheelCatalogue,
  hardwareRegistry,
  type HardwareCategory,
  type HardwareComponentModule,
} from "../../hardware";
import type { AssemblyValidationReport } from "../../features/robot-builder/logic/assemblyValidation";
import type { DrivetrainValidation } from "../../features/robot-builder/logic/drivetrain";
import { evaluateComponentAttachmentCompatibility } from "../../features/robot-builder/logic/mechanicalCompatibility";
import {
  getMountableParentParts,
  resolvePartMountingInterfaces,
} from "../../features/robot-builder/logic/mountingInterfaces";
import type {
  BatteryDefinition,
  BuildStage,
  ControllerDefinition,
  DrivetrainConfiguration,
  FoundationConfig,
  FoundationMeshTransform,
  ImportedEngineeringProperties,
  MeshAssetInspection,
  CustomCollisionConfig,
  ProceduralFoundationArchitectureId,
  ProceduralFoundationConfig,
  RobotConnection,
  RobotPart,
  BatteryCatalogueId,
  ControllerCatalogueId,
  SensorCatalogueId,
  FoundationModelId,
  MotorCatalogueId,
  StructuralCatalogueId,
  WheelCatalogueId,
} from "../../features/robot-builder/types/robot.types";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import { isPropellerModule } from "../../features/robot-builder/logic/mountingInterfaces";
import { isMultirotorFoundation } from "../../features/robot-builder/logic/multirotorFrame";
import { evaluateMultirotorLaunchReadiness } from "../../features/robot-builder/logic/multirotorReadiness";
import type { StarterDronePresetId } from "../../features/robot-builder/logic/multirotorStarterPresets";
import { AssemblyHierarchyTree } from "./AssemblyHierarchyTree";
import FoundationStagePanel from "./FoundationStagePanel";
import { HardwareLibraryStatusBadge } from "./HardwareLibraryStatusBadge";
import { MvpChecklistCard } from "./MvpChecklistCard";
import StructureStagePanel from "./StructureStagePanel";
import { WorkshopCatalogueCard } from "./WorkshopCatalogueCard";
import {
  getCategoryIcon,
  getSubcategoryChipsForCategory,
  matchesHardwareModuleFilters,
  QUICK_SPEC_FILTER_CHIPS,
  type QuickSpecFilterId,
} from "./workshopHardwareFilters";

export interface WorkshopLeftPanelProps {
  readonly stage: BuildStage;
  readonly foundation: FoundationConfig | null;
  readonly parts: RobotPart[];
  readonly connections: RobotConnection[];
  readonly drivetrain: DrivetrainConfiguration;
  readonly selectedPart: RobotPart | null;
  readonly selectedId: string | null;
  readonly hiddenPartIdSet: Set<string>;
  readonly childrenByParent: Map<string, RobotPart[]>;
  readonly anchoredRootParts: RobotPart[];
  readonly unattachedRootParts: RobotPart[];
  readonly validationReport: AssemblyValidationReport;
  readonly drivetrainValidation: DrivetrainValidation;
  readonly selectedStructuralCatalogueId: StructuralCatalogueId | null;
  readonly selectedBatteryCatalogueId: BatteryCatalogueId | null;
  readonly selectedControllerCatalogueId: ControllerCatalogueId | null;
  readonly selectedSensorCatalogueId: SensorCatalogueId | null;
  readonly selectedMotorCatalogueId: MotorCatalogueId | null;
  readonly selectedWheelCatalogueId: WheelCatalogueId | null;
  readonly selectedWheelMotorId?: string | null;
  readonly installedBatteryDefinition: BatteryDefinition | undefined;
  readonly installedControllerDefinition: ControllerDefinition | undefined;
  readonly onSetStage: (stage: BuildStage) => void;
  readonly onResetRightTabToStage: () => void;
  readonly onSelectHierarchyPart: (partId: string) => void;
  readonly onTogglePartVisibility: (partId: string) => void;
  readonly onDeletePart: (partId: string) => void;
  readonly onSelectFoundationModel: (modelId: FoundationModelId) => void;
  readonly onUpdateFoundationDimensions?: (dimensions: {
    length?: number;
    width?: number;
    height?: number;
  }) => void;
  readonly onConfigureProcedural: (
    patch: Partial<ProceduralFoundationConfig> & {
      architecture?: ProceduralFoundationArchitectureId;
    }
  ) => void;
  readonly onResetProcedural: (architecture?: ProceduralFoundationArchitectureId) => void;
  readonly onLoadDronePreset?: (presetId: StarterDronePresetId) => void;
  readonly onImportFoundationStl: (params: {
    assetId: string;
    fileName: string;
    inspection: MeshAssetInspection;
    transform: FoundationMeshTransform;
    engineering: ImportedEngineeringProperties;
    collision: CustomCollisionConfig;
    name?: string;
  }) => void;
  readonly onSelectStructuralCatalogueItem: (id: StructuralCatalogueId) => void;
  readonly onAddStructuralPart: (
    id: StructuralCatalogueId,
    options?: {
      parentId?: string;
      parentInterfaceId?: string;
      childInterfaceId?: string;
    }
  ) => string | null;
  readonly onReplaceStructuralPart: (partId: string, id: StructuralCatalogueId) => void;
  readonly onDuplicatePart: (partId: string) => string | null;
  readonly onImportStructuralStl: (params: {
    assetId: string;
    fileName: string;
    inspection: MeshAssetInspection;
    transform: FoundationMeshTransform;
    engineering: ImportedEngineeringProperties;
    collision: CustomCollisionConfig;
    name?: string;
    parentId?: string;
    parentInterfaceId?: string;
  }) => string | null;
  readonly onSelectBatteryCatalogueItem: (id: BatteryCatalogueId) => void;
  readonly onSelectControllerCatalogueItem: (id: ControllerCatalogueId) => void;
  readonly onSelectSensorCatalogueItem: (id: SensorCatalogueId) => void;
  readonly onSelectMotorCatalogueItem: (id: MotorCatalogueId) => void;
  readonly onSelectWheelCatalogueItem: (id: WheelCatalogueId) => void;
  readonly onInstallHardwareComponent?: (
    componentId: string,
    options?: {
      parentId?: string;
      parentInterfaceId?: string;
      motorId?: string;
    }
  ) => string | null;
  readonly onFocusInstalledPart?: (partId: string) => void;
  readonly projectName?: string;
  readonly electricalConnections?: readonly ElectricalConnection[];
  readonly onOpenElectricalWorkspace?: () => void;
  readonly onOpenValidation?: () => void;
  readonly onInspectHardwareDetails?: (
    componentId: string,
    siblingIds?: readonly string[]
  ) => void;
}

const BUILD_STEPS = [
  { id: "foundation", label: "Foundation", num: 1 },
  { id: "structure", label: "Structure", num: 2 },
  { id: "battery", label: "Battery", num: 3 },
  { id: "controller", label: "Controller", num: 4 },
  { id: "motors", label: "Motors", num: 5 },
  { id: "wheels", label: "Wheels", num: 6 },
  { id: "drivetrain", label: "Drivetrain", num: 7 },
  { id: "sensors", label: "Sensors", num: 8 },
] as const;

const BUILD_STAGE_ORDER: readonly BuildStage[] = [
  "foundation",
  "structure",
  "battery",
  "controller",
  "motors",
  "wheels",
  "drivetrain",
  "sensors",
  "completed",
];

function mapStageToHardwareCategory(stage: BuildStage): HardwareCategory {
  switch (stage) {
    case "battery":
      return "batteries";
    case "controller":
      return "controllers";
    case "motors":
    case "drivetrain":
      return "motors";
    case "wheels":
      return "wheels";
    case "sensors":
      return "sensors";
    case "foundation":
    case "structure":
    case "completed":
    default:
      return "structural-components";
  }
}

export function WorkshopLeftPanel({
  stage,
  foundation,
  parts,
  connections,
  drivetrain,
  selectedPart,
  selectedId,
  hiddenPartIdSet,
  childrenByParent,
  anchoredRootParts,
  unattachedRootParts,
  validationReport,
  drivetrainValidation,
  selectedStructuralCatalogueId,
  selectedBatteryCatalogueId,
  selectedControllerCatalogueId,
  selectedSensorCatalogueId,
  selectedMotorCatalogueId,
  selectedWheelCatalogueId,
  selectedWheelMotorId,
  installedBatteryDefinition,
  installedControllerDefinition,
  onSetStage,
  onResetRightTabToStage,
  onSelectHierarchyPart,
  onTogglePartVisibility,
  onDeletePart,
  onSelectFoundationModel,
  onUpdateFoundationDimensions,
  onConfigureProcedural,
  onResetProcedural,
  onLoadDronePreset,
  onImportFoundationStl,
  onSelectStructuralCatalogueItem,
  onAddStructuralPart,
  onReplaceStructuralPart,
  onDuplicatePart,
  onImportStructuralStl,
  onSelectBatteryCatalogueItem,
  onSelectControllerCatalogueItem,
  onSelectSensorCatalogueItem,
  onSelectMotorCatalogueItem,
  onSelectWheelCatalogueItem,
  onInstallHardwareComponent,
  onFocusInstalledPart,
  projectName = "Untitled Robot",
  electricalConnections = [],
  onOpenElectricalWorkspace,
  onOpenValidation,
  onInspectHardwareDetails,
}: WorkshopLeftPanelProps) {
  const batteryCatalogue = useBatteryCatalogue();
  const powerModuleCatalogue = usePowerModuleCatalogue();
  const controllerCatalogue = useControllerCatalogue();
  const allMotorsCatalogue = useAllMotorsAndActuatorsCatalogue();
  const motorDriverCatalogue = useMotorDriverCatalogue();
  const connectivityCatalogue = useConnectivityCatalogue();
  const sensorCatalogue = useSensorCatalogue();
  const wheelCatalogue = useWheelCatalogue();
  const categoryGroups = useHardwareCategoryGroups();
  const libraryStatus = useHardwareLibraryStatus();

  const [browserMode, setBrowserMode] = useState<"guided" | "all">("guided");
  const [expandedCategory, setExpandedCategory] =
    useState<HardwareCategory | null>(() => mapStageToHardwareCategory(stage));
  const [searchQuery, setSearchQuery] = useState("");
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>("all");
  const [motorDriverSubcategoryFilter, setMotorDriverSubcategoryFilter] =
    useState<string>("all");
  const [motorsSectionFilter, setMotorsSectionFilter] = useState<
    "all" | "motors" | "drivers"
  >("all");
  const [selectedMotorDriverId, setSelectedMotorDriverId] = useState<
    string | null
  >(null);
  const [connectivitySubcategoryFilter, setConnectivitySubcategoryFilter] =
    useState<string>("all");
  const [controllerSectionFilter, setControllerSectionFilter] = useState<
    "all" | "controllers" | "connectivity"
  >("all");
  const [selectedConnectivityId, setSelectedConnectivityId] = useState<
    string | null
  >(null);
  const [activeSpecFilters, setActiveSpecFilters] = useState<
    Set<QuickSpecFilterId>
  >(() => new Set());
  const [mountParentId, setMountParentId] = useState<string>(
    "foundation-chassis"
  );
  const [placementFeedback, setPlacementFeedback] = useState<string | null>(
    null
  );
  const [collapsedPartIds, setCollapsedPartIds] = useState<Set<string>>(
    () => new Set()
  );

  const remoteComponentIdSet = useMemo(
    () => new Set(Object.keys(libraryStatus.remoteComponentsById)),
    [libraryStatus.remoteComponentsById]
  );

  const totalCatalogCount = useMemo(
    () => categoryGroups.reduce((sum, g) => sum + g.items.length, 0),
    [categoryGroups]
  );

  const installedCountsByModuleId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const part of parts) {
      const mod = hardwareRegistry.resolveForPart(part);
      if (mod) {
        counts.set(mod.id, (counts.get(mod.id) ?? 0) + 1);
      }
    }
    return counts;
  }, [parts]);

  const mountableParents = useMemo(
    () => getMountableParentParts(parts),
    [parts]
  );

  const activeMountParent =
    mountableParents.find((p) => p.id === mountParentId) ??
    mountableParents[0] ??
    null;

  const activeMountParentInterface = useMemo(() => {
    if (!activeMountParent) return null;
    const ifaces = resolvePartMountingInterfaces(activeMountParent, foundation);
    return ifaces.find((i) => i.kind === "foundation-deck") ?? ifaces[0] ?? null;
  }, [activeMountParent, foundation]);

  const mountedMotors = useMemo(
    () => parts.filter((p) => p.type === "Motor"),
    [parts]
  );

  const effectiveWheelMotorId =
    selectedWheelMotorId &&
    mountedMotors.some((m) => m.id === selectedWheelMotorId)
      ? selectedWheelMotorId
      : mountedMotors.length === 1
        ? mountedMotors[0].id
        : undefined;

  const toggleSpecFilter = (chipId: QuickSpecFilterId) => {
    setActiveSpecFilters((prev) => {
      const next = new Set(prev);
      if (next.has(chipId)) next.delete(chipId);
      else next.add(chipId);
      return next;
    });
  };

  const clearFilters = () => {
    setSearchQuery("");
    setSubcategoryFilter("all");
    setMotorDriverSubcategoryFilter("all");
    setMotorsSectionFilter("all");
    setActiveSpecFilters(new Set());
  };

  const hasActiveSearchOrSpecFilter =
    searchQuery.trim().length > 0 || activeSpecFilters.size > 0;

  const handleSelectModule = (mod: HardwareComponentModule) => {
    if (mod.category === "batteries" && mod.specs.batteryProfile) {
      onSelectBatteryCatalogueItem(mod.id);
    } else if (mod.category === "controllers" && mod.specs.controllerProfile) {
      onSelectControllerCatalogueItem(mod.id);
    } else if (
      mod.category === "motors" &&
      mod.specs.motorProfile?.isDrivetrainMotor !== false
    ) {
      onSelectMotorCatalogueItem(mod.id);
    } else if (
      mod.category === "motor-drivers" &&
      mod.specs.motorDriverProfile
    ) {
      setSelectedMotorDriverId(mod.id);
    } else if (
      mod.category === "communication-modules" &&
      mod.specs.connectivityProfile
    ) {
      setSelectedConnectivityId(mod.id);
    } else if (
      mod.category === "wheels" &&
      (mod.specs.wheelProfile || mod.specs.propellerProfile)
    ) {
      onSelectWheelCatalogueItem(mod.id);
    } else if (mod.category === "sensors" && mod.specs.sensorProfile) {
      onSelectSensorCatalogueItem(mod.id);
    } else if (
      mod.category === "structural-components" &&
      mod.specs.structuralProfile
    ) {
      onSelectStructuralCatalogueItem(mod.id);
    }
  };

  const isModuleSelected = (mod: HardwareComponentModule): boolean => {
    switch (mod.category) {
      case "batteries":
        return selectedBatteryCatalogueId === mod.id;
      case "controllers":
        return selectedControllerCatalogueId === mod.id;
      case "motors":
        return selectedMotorCatalogueId === mod.id;
      case "motor-drivers":
        return selectedMotorDriverId === mod.id;
      case "communication-modules":
        return selectedConnectivityId === mod.id;
      case "wheels":
        return selectedWheelCatalogueId === mod.id;
      case "sensors":
        return selectedSensorCatalogueId === mod.id;
      case "structural-components":
        return selectedStructuralCatalogueId === mod.id;
      default:
        return false;
    }
  };

  const getMountStatusForModule = (mod: HardwareComponentModule): string | undefined => {
    if (mod.specs.foundationProfile) {
      return foundation?.modelId === mod.id
        ? "Active chassis preset"
        : "Switches foundation preset";
    }
    if (!foundation?.confirmed) {
      return "Confirm foundation to mount";
    }
    if (mod.category === "wheels") {
      if (effectiveWheelMotorId) {
        const motor = mountedMotors.find((m) => m.id === effectiveWheelMotorId);
        return `Assigns to ${motor?.name ?? "selected motor"}`;
      }
      return "Mount a drivetrain motor first to assign";
    }
    if (
      mod.category === "motors" &&
      mod.specs.motorProfile?.isDrivetrainMotor !== false
    ) {
      if (activeMountParent && activeMountParent.id !== "foundation-chassis") {
        return `Mounts on ${activeMountParent.name}`;
      }
      return "Auto-snaps to next open chassis mount zone";
    }
    if (!activeMountParent) return undefined;
    if (activeMountParent.id === "foundation-chassis") {
      return `Target: ${activeMountParent.name} deck`;
    }
    if (!activeMountParentInterface) {
      return `Target: ${activeMountParent.name}`;
    }
    const dummyChild: RobotPart = {
      id: "preview",
      name: mod.name,
      type:
        mod.specs.electricalCatalogueProfile?.partType ??
        mod.specs.structuralProfile?.componentType ??
        "Structural Block",
      structuralCatalogueId: mod.specs.structuralProfile ? mod.id : undefined,
      structuralCategory: mod.specs.structuralProfile?.structuralCategory,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      size: [
        mod.specs.dimensions.length,
        mod.specs.dimensions.height,
        mod.specs.dimensions.width,
      ],
      color: mod.specs.color,
      mass: mod.specs.massKg,
      massKg: mod.specs.massKg,
      geometry: mod.specs.geometry,
    };
    const childIfaces = resolvePartMountingInterfaces(dummyChild, foundation);
    const compat = evaluateComponentAttachmentCompatibility({
      childPart: dummyChild,
      parentPart: activeMountParent,
      parentInterface: activeMountParentInterface,
      childInterface: childIfaces[0],
      foundation,
    });
    return `Mount: ${activeMountParent.name} · ${compat.status.replace(/-/g, " ").toUpperCase()}`;
  };

  const handleQuickAddModule = (mod: HardwareComponentModule) => {
    handleSelectModule(mod);

    if (mod.specs.foundationProfile) {
      onSelectFoundationModel(mod.id);
      setPlacementFeedback(`Selected foundation: ${mod.name}`);
      return;
    }

    if (!foundation?.confirmed) {
      setPlacementFeedback("Confirm the foundation first before adding parts.");
      return;
    }

    let placedId: string | null = null;
    if (onInstallHardwareComponent) {
      const mountCategory =
        mod.specs.workshopProfile?.mountCategory ??
        mod.specs.electricalCatalogueProfile?.mechanicalMountCategory;
      const shouldAutoRouteQuadX =
        isMultirotorFoundation(foundation) &&
        (!activeMountParent || activeMountParent.id === "foundation-chassis") &&
        (isPropellerModule(mod) ||
          mod.id === "brushless-2212-outrunner" ||
          mountCategory === "fc-stack" ||
          mod.id === "elec-esc-brushless-30a" ||
          mod.id === "elec-esc-brushed-30a");
      placedId = onInstallHardwareComponent(mod.id, {
        parentId: isPropellerModule(mod) ? undefined : activeMountParent?.id,
        parentInterfaceId: shouldAutoRouteQuadX
          ? undefined
          : activeMountParentInterface?.id,
        motorId: mod.category === "wheels" ? effectiveWheelMotorId : undefined,
      });
    } else if (
      mod.category === "structural-components" &&
      mod.specs.structuralProfile
    ) {
      placedId = onAddStructuralPart(mod.id, {
        parentId: activeMountParent?.id,
        parentInterfaceId: activeMountParentInterface?.id,
      });
    }

    if (placedId) {
      onFocusInstalledPart?.(placedId);
      setPlacementFeedback(
        `Added ${mod.name}${
          activeMountParent ? ` on ${activeMountParent.name}` : ""
        }`
      );
    } else if (mod.category === "wheels") {
      setPlacementFeedback(
        "Select a mounted motor in the Wheels stage to attach this wheel."
      );
    } else {
      setPlacementFeedback(`Could not place ${mod.name}. Check mount target.`);
    }
  };

  const renderModuleCard = (
    mod: HardwareComponentModule,
    siblingModules?: readonly HardwareComponentModule[]
  ) => {
    const isFoundation = Boolean(mod.specs.foundationProfile);
    const isWheel = mod.category === "wheels";
    const canQuickAdd = isFoundation
      ? true
      : Boolean(foundation?.confirmed) &&
        (!isWheel || Boolean(effectiveWheelMotorId));

    const actionLabel = isFoundation
      ? "Use Chassis"
      : isWheel
        ? "+ Assign Wheel"
        : mod.category === "batteries" && mod.specs.batteryProfile
          ? "+ Install"
          : mod.category === "controllers"
            ? "+ Install"
            : "+ Add";

    return (
      <WorkshopCatalogueCard
        key={mod.id}
        module={mod}
        selected={isModuleSelected(mod)}
        installedCount={installedCountsByModuleId.get(mod.id) ?? 0}
        remoteMeta={libraryStatus.remoteComponentsById[mod.id]}
        actionLabel={actionLabel}
        actionDisabled={!canQuickAdd}
        mountStatusText={getMountStatusForModule(mod)}
        onSelect={() => handleSelectModule(mod)}
        onQuickAdd={() => handleQuickAddModule(mod)}
        onViewDetails={
          onInspectHardwareDetails
            ? () =>
                onInspectHardwareDetails(
                  mod.id,
                  siblingModules?.map((item) => item.id)
                )
            : undefined
        }
      />
    );
  };

  const guidedCategoryModules = useMemo(() => {
    const resolveModules = (ids: readonly string[]): HardwareComponentModule[] =>
      ids
        .map((id) => hardwareRegistry.get(id))
        .filter((m): m is HardwareComponentModule => Boolean(m));

    switch (stage) {
      case "battery":
        return resolveModules([
          ...batteryCatalogue.map((b) => b.id),
          ...powerModuleCatalogue.map((p) => p.id),
        ]);
      case "controller":
        return resolveModules(controllerCatalogue.map((c) => c.id));
      case "motors":
        return resolveModules(allMotorsCatalogue.map((m) => m.id));
      case "wheels": {
        const wheelIds = wheelCatalogue.map((w) => w.id);
        if (isMultirotorFoundation(foundation)) {
          const propIds = hardwareRegistry
            .getByCategory("wheels")
            .filter((mod) => Boolean(mod.specs.propellerProfile))
            .map((mod) => mod.id);
          return resolveModules([...propIds, ...wheelIds]);
        }
        return resolveModules(wheelIds);
      }
      case "sensors":
        return resolveModules(sensorCatalogue.map((s) => s.id));
      default:
        return [];
    }
  }, [
    stage,
    batteryCatalogue,
    powerModuleCatalogue,
    controllerCatalogue,
    allMotorsCatalogue,
    wheelCatalogue,
    sensorCatalogue,
    foundation,
  ]);

  const guidedMotorDriverModules = useMemo(
    () =>
      motorDriverCatalogue
        .map((d) => hardwareRegistry.get(d.id))
        .filter((m): m is HardwareComponentModule => Boolean(m)),
    [motorDriverCatalogue]
  );

  const filteredGuidedMotorDriverModules = useMemo(
    () =>
      guidedMotorDriverModules.filter((mod) =>
        matchesHardwareModuleFilters({
          module: mod,
          searchQuery,
          subcategoryFilter: motorDriverSubcategoryFilter,
          activeSpecFilters,
          remoteComponentIds: remoteComponentIdSet,
        })
      ),
    [
      guidedMotorDriverModules,
      searchQuery,
      motorDriverSubcategoryFilter,
      activeSpecFilters,
      remoteComponentIdSet,
    ]
  );

  const guidedConnectivityModules = useMemo(
    () =>
      connectivityCatalogue
        .map((c) => hardwareRegistry.get(c.id))
        .filter((m): m is HardwareComponentModule => Boolean(m)),
    [connectivityCatalogue]
  );

  const filteredGuidedConnectivityModules = useMemo(
    () =>
      guidedConnectivityModules.filter((mod) =>
        matchesHardwareModuleFilters({
          module: mod,
          searchQuery,
          subcategoryFilter: connectivitySubcategoryFilter,
          activeSpecFilters,
          remoteComponentIds: remoteComponentIdSet,
        })
      ),
    [
      guidedConnectivityModules,
      searchQuery,
      connectivitySubcategoryFilter,
      activeSpecFilters,
      remoteComponentIdSet,
    ]
  );

  const guidedCategoryForStage = mapStageToHardwareCategory(stage);

  const filteredGuidedModules = useMemo(
    () =>
      guidedCategoryModules.filter((mod) =>
        matchesHardwareModuleFilters({
          module: mod,
          searchQuery,
          subcategoryFilter,
          activeSpecFilters,
          remoteComponentIds: remoteComponentIdSet,
        })
      ),
    [
      guidedCategoryModules,
      searchQuery,
      subcategoryFilter,
      activeSpecFilters,
      remoteComponentIdSet,
    ]
  );

  const filteredCategoryGroups = useMemo(
    () =>
      categoryGroups.map((group) => ({
        ...group,
        filteredItems: group.items.filter((mod) =>
          matchesHardwareModuleFilters({
            module: mod,
            searchQuery,
            subcategoryFilter:
              expandedCategory === group.category ? subcategoryFilter : "all",
            activeSpecFilters,
            remoteComponentIds: remoteComponentIdSet,
          })
        ),
      })),
    [
      categoryGroups,
      searchQuery,
      subcategoryFilter,
      expandedCategory,
      activeSpecFilters,
      remoteComponentIdSet,
    ]
  );

  const showGuidedFilterToolbar =
    browserMode === "guided" &&
    (stage === "battery" ||
      stage === "controller" ||
      stage === "motors" ||
      stage === "wheels" ||
      stage === "sensors");

  return (
    <aside className="left-panel">
      <div className="panel-content">
        <div
          className="workshop-mode-toggle"
          role="tablist"
          aria-label="Workshop catalogue mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={browserMode === "guided"}
            className={`workshop-mode-btn ${browserMode === "guided" ? "active" : ""}`}
            onClick={() => {
              setBrowserMode("guided");
              setSubcategoryFilter("all");
              setMotorDriverSubcategoryFilter("all");
              setMotorsSectionFilter("all");
            }}
          >
            Guided Steps
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={browserMode === "all"}
            className={`workshop-mode-btn ${browserMode === "all" ? "active" : ""}`}
            onClick={() => {
              setBrowserMode("all");
              setExpandedCategory(mapStageToHardwareCategory(stage));
              setSubcategoryFilter("all");
              setMotorDriverSubcategoryFilter("all");
              setMotorsSectionFilter("all");
            }}
          >
            All Hardware ({totalCatalogCount})
          </button>
        </div>

        {(browserMode === "all" || showGuidedFilterToolbar) && (
          <div className="wcc-filter-toolbar">
            <HardwareLibraryStatusBadge compact />
            <input
              type="search"
              className="workshop-search-input"
              aria-label="Search hardware components"
              placeholder={
                browserMode === "all"
                  ? `Search all ${totalCatalogCount} parts, IDs, protocols...`
                  : "Search name, ID, protocol..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div
              className="workshop-filter-chips"
              role="group"
              aria-label="Filter by voltage, bus, or source"
            >
              {QUICK_SPEC_FILTER_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={activeSpecFilters.has(chip.id)}
                  className={`workshop-chip ${activeSpecFilters.has(chip.id) ? "active" : ""}`}
                  onClick={() => toggleSpecFilter(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
              {(hasActiveSearchOrSpecFilter ||
                subcategoryFilter !== "all" ||
                (stage === "motors" &&
                  (motorDriverSubcategoryFilter !== "all" ||
                    motorsSectionFilter !== "all"))) && (
                <button
                  type="button"
                  className="workshop-chip"
                  onClick={clearFilters}
                >
                  Clear
                </button>
              )}
            </div>
            {browserMode === "all" &&
              foundation?.confirmed &&
              mountableParents.length > 0 && (
                <label className="sim-select-field">
                  <span>Mount Target</span>
                  <select
                    aria-label="Workshop mount parent"
                    value={activeMountParent?.id ?? ""}
                    onChange={(e) => setMountParentId(e.target.value)}
                  >
                    {mountableParents.map((parent) => (
                      <option key={parent.id} value={parent.id}>
                        {parent.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            {placementFeedback && (
              <div className="wcc-placement-feedback" role="status">
                <span>{placementFeedback}</span>
                <button
                  type="button"
                  className="sim-clear-selection-btn"
                  onClick={() => setPlacementFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}
          </div>
        )}

        {browserMode === "all" ? (
          <div className="wcc-accordion-list">
            {filteredCategoryGroups.map((group) => {
              const isExpanded = hasActiveSearchOrSpecFilter
                ? group.filteredItems.length > 0
                : expandedCategory === group.category;
              const subChips = getSubcategoryChipsForCategory(group.category);

              return (
                <section key={group.category} className="wcc-accordion-group">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    className={`wcc-accordion-header ${isExpanded ? "expanded" : ""}`}
                    onClick={() => {
                      setExpandedCategory((prev) =>
                        prev === group.category ? null : group.category
                      );
                      setSubcategoryFilter("all");
                    }}
                  >
                    <span className="wcc-accordion-title">
                      <span aria-hidden="true">
                        {getCategoryIcon(group.category)}
                      </span>
                      {group.label}
                    </span>
                    <span className="ecp-count">
                      {hasActiveSearchOrSpecFilter
                        ? `${group.filteredItems.length}/${group.items.length}`
                        : group.items.length}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="wcc-accordion-body">
                      {subChips.length > 1 && (
                        <div
                          className="workshop-filter-chips"
                          role="group"
                          aria-label={`Filter ${group.label} subcategory`}
                        >
                          {subChips.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              aria-pressed={subcategoryFilter === chip.id}
                              className={`workshop-chip ${subcategoryFilter === chip.id ? "active" : ""}`}
                              onClick={() => setSubcategoryFilter(chip.id)}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                      )}
                      {group.filteredItems.length === 0 ? (
                        <p className="builder-intro">
                          No {group.label.toLowerCase()} match current filters.
                        </p>
                      ) : (
                        <div className="ecp-card-list">
                          {group.filteredItems.map((mod) =>
                            renderModuleCard(mod, group.filteredItems)
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <>
            <div className="builder-steps">
              {BUILD_STEPS.map((step) => {
                const currentIdx = BUILD_STAGE_ORDER.indexOf(stage);
                const stepIdx = BUILD_STAGE_ORDER.indexOf(step.id);
                const isComplete = stepIdx < currentIdx;
                const isClickable =
                  step.id === "foundation" || Boolean(foundation?.confirmed);
                const isQuadX = isMultirotorFoundation(foundation);
                const stepLabel =
                  isQuadX && step.id === "wheels"
                    ? "Props"
                    : isQuadX && step.id === "drivetrain"
                      ? "Mixer"
                      : step.label;
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!isClickable}
                    aria-current={stage === step.id ? "step" : undefined}
                    className={`builder-step ${stage === step.id ? "active" : isComplete ? "complete" : ""}`}
                    onClick={() => {
                      if (isClickable) {
                        onSetStage(step.id);
                        onResetRightTabToStage();
                        setSubcategoryFilter("all");
                        setMotorDriverSubcategoryFilter("all");
                        setMotorsSectionFilter("all");
                      }
                    }}
                  >
                    <span>{step.num}</span>
                    {stepLabel}
                  </button>
                );
              })}
            </div>

            {stage === "foundation" && foundation ? (
              <FoundationStagePanel
                foundation={foundation}
                onSelectFoundationModel={onSelectFoundationModel}
                onUpdateFoundationDimensions={onUpdateFoundationDimensions}
                onConfigureProcedural={onConfigureProcedural}
                onResetProcedural={onResetProcedural}
                onLoadDronePreset={onLoadDronePreset}
                onImportFoundationStl={onImportFoundationStl}
                onInspectHardwareDetails={onInspectHardwareDetails}
              />
            ) : stage === "structure" ? (
              <>
                <HardwareLibraryStatusBadge />
                <StructureStagePanel
                  parts={parts}
                  foundation={foundation}
                  selectedPart={selectedPart}
                  selectedCatalogueId={selectedStructuralCatalogueId}
                  onSelectCatalogueItem={onSelectStructuralCatalogueItem}
                  onAddStructuralPart={onAddStructuralPart}
                  onReplaceStructuralPart={onReplaceStructuralPart}
                  onDuplicatePart={onDuplicatePart}
                  onImportStructuralStl={onImportStructuralStl}
                  onContinueToBattery={() => onSetStage("battery")}
                  onBackToFoundation={() => onSetStage("foundation")}
                  onInspectHardwareDetails={onInspectHardwareDetails}
                />
              </>
            ) : stage === "battery" ? (
              <>
                <div className="section-label">
                  POWER &amp; BATTERY CATALOGUE ({filteredGuidedModules.length})
                </div>
                {getSubcategoryChipsForCategory(guidedCategoryForStage).length > 1 && (
                  <div
                    className="workshop-filter-chips"
                    role="group"
                    aria-label="Filter power subcategory"
                  >
                    {getSubcategoryChipsForCategory(guidedCategoryForStage).map(
                      (chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={subcategoryFilter === chip.id}
                          className={`workshop-chip ${subcategoryFilter === chip.id ? "active" : ""}`}
                          onClick={() => setSubcategoryFilter(chip.id)}
                        >
                          {chip.label}
                        </button>
                      )
                    )}
                  </div>
                )}
                <div className="ecp-card-list">
                  {filteredGuidedModules.map((mod) =>
                    renderModuleCard(mod, filteredGuidedModules)
                  )}
                  {filteredGuidedModules.length === 0 && (
                    <p className="builder-intro">
                      No power components match your current filter.
                    </p>
                  )}
                </div>
                <div className="battery-install-status" role="status">
                  {installedBatteryDefinition
                    ? `${installedBatteryDefinition.name} installed`
                    : "No battery installed"}
                </div>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("controller")}
                >
                  Continue to Controller
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("foundation")}
                >
                  ← Back to Foundation
                </button>
              </>
            ) : stage === "controller" ? (
              <>
                <div
                  className="workshop-filter-chips"
                  role="group"
                  aria-label="Controller step sections"
                  style={{ marginBottom: 10 }}
                >
                  <button
                    type="button"
                    aria-pressed={controllerSectionFilter === "all"}
                    className={`workshop-chip ${controllerSectionFilter === "all" ? "active" : ""}`}
                    onClick={() => setControllerSectionFilter("all")}
                  >
                    All ({filteredGuidedModules.length + filteredGuidedConnectivityModules.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={controllerSectionFilter === "controllers"}
                    className={`workshop-chip ${controllerSectionFilter === "controllers" ? "active" : ""}`}
                    onClick={() => setControllerSectionFilter("controllers")}
                  >
                    Controllers ({filteredGuidedModules.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={controllerSectionFilter === "connectivity"}
                    className={`workshop-chip ${controllerSectionFilter === "connectivity" ? "active" : ""}`}
                    onClick={() => setControllerSectionFilter("connectivity")}
                  >
                    Connectivity &amp; Adapters ({filteredGuidedConnectivityModules.length})
                  </button>
                </div>
                {controllerSectionFilter !== "connectivity" && (
                  <>
                    <div className="section-label">
                      CONTROLLER CATALOGUE ({filteredGuidedModules.length})
                    </div>
                    <div className="ecp-card-list">
                      {filteredGuidedModules.map((mod) =>
                        renderModuleCard(mod, filteredGuidedModules)
                      )}
                      {filteredGuidedModules.length === 0 && (
                        <p className="builder-intro">
                          No controllers match your current filter.
                        </p>
                      )}
                    </div>
                    <div className="controller-install-status" role="status">
                      {installedControllerDefinition
                        ? `${installedControllerDefinition.name} installed`
                        : "No controller installed"}
                    </div>
                  </>
                )}
                {controllerSectionFilter !== "controllers" && (
                  <>
                    <div
                      className="section-label"
                      style={{
                        marginTop: controllerSectionFilter === "all" ? 12 : 0,
                      }}
                    >
                      CONNECTIVITY &amp; ADAPTERS ({filteredGuidedConnectivityModules.length})
                    </div>
                    {getSubcategoryChipsForCategory("communication-modules").length > 1 && (
                      <div
                        className="workshop-filter-chips"
                        role="group"
                        aria-label="Filter connectivity subcategory"
                      >
                        {getSubcategoryChipsForCategory("communication-modules").map(
                          (chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              aria-pressed={connectivitySubcategoryFilter === chip.id}
                              className={`workshop-chip ${connectivitySubcategoryFilter === chip.id ? "active" : ""}`}
                              onClick={() =>
                                setConnectivitySubcategoryFilter(chip.id)
                              }
                            >
                              {chip.label}
                            </button>
                          )
                        )}
                      </div>
                    )}
                    <div className="ecp-card-list">
                      {filteredGuidedConnectivityModules.map((mod) =>
                        renderModuleCard(mod, filteredGuidedConnectivityModules)
                      )}
                      {filteredGuidedConnectivityModules.length === 0 && (
                        <p className="builder-intro">
                          No connectivity modules match your current filter.
                        </p>
                      )}
                    </div>
                  </>
                )}
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("motors")}
                >
                  Continue to Motors
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("battery")}
                >
                  ← Back to Battery
                </button>
              </>
            ) : stage === "motors" ? (
              <>
                <div
                  className="workshop-filter-chips"
                  role="group"
                  aria-label="Motors step sections"
                  style={{ marginBottom: 10 }}
                >
                  <button
                    type="button"
                    aria-pressed={motorsSectionFilter === "all"}
                    className={`workshop-chip ${motorsSectionFilter === "all" ? "active" : ""}`}
                    onClick={() => setMotorsSectionFilter("all")}
                  >
                    All ({filteredGuidedModules.length + filteredGuidedMotorDriverModules.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={motorsSectionFilter === "motors"}
                    className={`workshop-chip ${motorsSectionFilter === "motors" ? "active" : ""}`}
                    onClick={() => setMotorsSectionFilter("motors")}
                  >
                    Motors ({filteredGuidedModules.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={motorsSectionFilter === "drivers"}
                    className={`workshop-chip ${motorsSectionFilter === "drivers" ? "active" : ""}`}
                    onClick={() => setMotorsSectionFilter("drivers")}
                  >
                    Motor Drivers ({filteredGuidedMotorDriverModules.length})
                  </button>
                </div>
                {motorsSectionFilter !== "drivers" && (
                  <>
                    <div className="section-label">
                      MOTORS &amp; ACTUATORS ({filteredGuidedModules.length})
                    </div>
                    {getSubcategoryChipsForCategory(guidedCategoryForStage).length > 1 && (
                      <div
                        className="workshop-filter-chips"
                        role="group"
                        aria-label="Filter motor subcategory"
                      >
                        {getSubcategoryChipsForCategory(guidedCategoryForStage).map(
                          (chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              aria-pressed={subcategoryFilter === chip.id}
                              className={`workshop-chip ${subcategoryFilter === chip.id ? "active" : ""}`}
                              onClick={() => setSubcategoryFilter(chip.id)}
                            >
                              {chip.label}
                            </button>
                          )
                        )}
                      </div>
                    )}
                    <div className="ecp-card-list">
                      {filteredGuidedModules.map((mod) =>
                        renderModuleCard(mod, filteredGuidedModules)
                      )}
                      {filteredGuidedModules.length === 0 && (
                        <p className="builder-intro">
                          No motors or actuators match your current filter.
                        </p>
                      )}
                    </div>
                  </>
                )}
                {motorsSectionFilter !== "motors" && (
                  <>
                    <div
                      className="section-label"
                      style={{
                        marginTop: motorsSectionFilter === "all" ? 12 : 0,
                      }}
                    >
                      MOTOR DRIVERS ({filteredGuidedMotorDriverModules.length})
                    </div>
                    {getSubcategoryChipsForCategory("motor-drivers").length > 1 && (
                      <div
                        className="workshop-filter-chips"
                        role="group"
                        aria-label="Filter motor driver subcategory"
                      >
                        {getSubcategoryChipsForCategory("motor-drivers").map(
                          (chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              aria-pressed={motorDriverSubcategoryFilter === chip.id}
                              className={`workshop-chip ${motorDriverSubcategoryFilter === chip.id ? "active" : ""}`}
                              onClick={() =>
                                setMotorDriverSubcategoryFilter(chip.id)
                              }
                            >
                              {chip.label}
                            </button>
                          )
                        )}
                      </div>
                    )}
                    <div className="ecp-card-list">
                      {filteredGuidedMotorDriverModules.map((mod) =>
                        renderModuleCard(mod, filteredGuidedMotorDriverModules)
                      )}
                      {filteredGuidedMotorDriverModules.length === 0 && (
                        <p className="builder-intro">
                          No motor drivers match your current filter.
                        </p>
                      )}
                    </div>
                  </>
                )}
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("wheels")}
                >
                  Continue to Wheels
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("controller")}
                >
                  ← Back to Controller
                </button>
              </>
            ) : stage === "wheels" ? (
              <>
                <div className="section-label">
                  {isMultirotorFoundation(foundation)
                    ? `PROPELLERS & WHEELS (${filteredGuidedModules.length})`
                    : `WHEEL CATALOGUE (${filteredGuidedModules.length})`}
                </div>
                {getSubcategoryChipsForCategory(guidedCategoryForStage).length > 1 && (
                  <div
                    className="workshop-filter-chips"
                    role="group"
                    aria-label="Filter wheel subcategory"
                  >
                    {getSubcategoryChipsForCategory(guidedCategoryForStage).map(
                      (chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={subcategoryFilter === chip.id}
                          className={`workshop-chip ${subcategoryFilter === chip.id ? "active" : ""}`}
                          onClick={() => setSubcategoryFilter(chip.id)}
                        >
                          {chip.label}
                        </button>
                      )
                    )}
                  </div>
                )}
                <div className="ecp-card-list">
                  {filteredGuidedModules.map((mod) =>
                    renderModuleCard(mod, filteredGuidedModules)
                  )}
                </div>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("motors")}
                >
                  ← Back to Motors
                </button>
              </>
            ) : stage === "drivetrain" ? (
              isMultirotorFoundation(foundation) ? (
                (() => {
                  const readiness = evaluateMultirotorLaunchReadiness({
                    foundation,
                    parts,
                    connections,
                    electricalConnections,
                  });
                  return (
                    <>
                      <div className="section-label">MOTOR &amp; MIXER (QUAD-X)</div>
                      <p className="builder-intro">
                        Verify Betaflight Quad-X pilot-perspective assignments for M1
                        (RR CCW), M2 (FR CW), M3 (RL CW), and M4 (FL CCW) in the right
                        panel. Faulted or incomplete builds with at least one motor
                        can still launch hover tests for diagnosis.
                      </p>
                      <div
                        className={`drivetrain-status ${
                          readiness.status === "ready"
                            ? "valid"
                            : readiness.status === "warning"
                              ? "warning"
                              : "invalid"
                        }`}
                        role="status"
                      >
                        {readiness.statusLabel}
                      </div>
                      <button
                        type="button"
                        className="stage-back-button"
                        onClick={() => onSetStage("wheels")}
                      >
                        ← Back to Propellers &amp; Wheels
                      </button>
                    </>
                  );
                })()
              ) : (
                <>
                  <div className="section-label">DRIVETRAIN CONFIGURATION</div>
                  <p className="builder-intro">
                    Map mounted motor and wheel assemblies to the left and right
                    drive groups.
                  </p>
                  <div
                    className={`drivetrain-status ${
                      drivetrainValidation.isValid ? "valid" : "invalid"
                    }`}
                    role="status"
                  >
                    {drivetrainValidation.isValid
                      ? "Configuration ready"
                      : "Configuration needs attention"}
                  </div>
                  <button
                    type="button"
                    className="stage-back-button"
                    onClick={() => onSetStage("wheels")}
                  >
                    ← Back to Wheels
                  </button>
                </>
              )
            ) : stage === "sensors" ? (
              <>
                <div className="section-label">
                  SENSOR CATALOGUE ({filteredGuidedModules.length})
                </div>
                {getSubcategoryChipsForCategory(guidedCategoryForStage).length > 1 && (
                  <div
                    className="workshop-filter-chips"
                    role="group"
                    aria-label="Filter sensor subcategory"
                  >
                    {getSubcategoryChipsForCategory(guidedCategoryForStage).map(
                      (chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={subcategoryFilter === chip.id}
                          className={`workshop-chip ${subcategoryFilter === chip.id ? "active" : ""}`}
                          onClick={() => setSubcategoryFilter(chip.id)}
                        >
                          {chip.label}
                        </button>
                      )
                    )}
                  </div>
                )}
                <div className="ecp-card-list">
                  {filteredGuidedModules.map((mod) =>
                    renderModuleCard(mod, filteredGuidedModules)
                  )}
                  {filteredGuidedModules.length === 0 && (
                    <p className="builder-intro">
                      No sensors match your current filter.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("drivetrain")}
                >
                  ← Back to Drivetrain
                </button>
              </>
            ) : stage === "completed" ? (
              <>
                <div className="section-label">BUILD COMPLETE</div>
                <p className="builder-intro">
                  Your robot configuration is ready to review. Edit Motors for
                  motor drivers, Controller for adapters &amp; connectivity,
                  Battery for regulators, or switch to All Hardware above for
                  the full catalogue.
                </p>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => setBrowserMode("all")}
                >
                  Browse All Hardware ({totalCatalogCount})
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("wheels")}
                >
                  ← Edit Wheels
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("motors")}
                >
                  ← Edit Motors
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("drivetrain")}
                >
                  ← Edit Drivetrain
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("foundation")}
                >
                  ← Edit Foundation
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("structure")}
                >
                  ← Edit Structure
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("battery")}
                >
                  ← Edit Battery
                </button>
                <button
                  type="button"
                  className="stage-back-button"
                  onClick={() => onSetStage("controller")}
                >
                  ← Edit Controller
                </button>
              </>
            ) : (
              <div className="placeholder-content">
                <p>Start a new robot build to continue.</p>
              </div>
            )}
            {stage === "foundation" && !foundation && (
              <>
                <div className="section-label">NEW ROBOT</div>
                <p className="builder-intro">
                  Choose the foundation that will support your motors and wheels.
                </p>
              </>
            )}
          </>
        )}
      </div>

      <MvpChecklistCard
        projectName={projectName}
        foundation={foundation}
        parts={parts}
        connections={connections}
        drivetrain={drivetrain}
        electricalConnections={electricalConnections}
        validationReport={validationReport}
        remoteComponentIds={remoteComponentIdSet}
        onSetStage={onSetStage}
        onResetRightTabToStage={onResetRightTabToStage}
        onOpenElectricalWorkspace={onOpenElectricalWorkspace}
        onOpenValidation={onOpenValidation}
      />
      <div className="panel-heading">
        ROBOT STRUCTURE ({parts.length})
      </div>

      <AssemblyHierarchyTree
        parts={parts}
        connections={connections}
        drivetrain={drivetrain}
        childrenByParent={childrenByParent}
        anchoredRootParts={anchoredRootParts}
        unattachedRootParts={unattachedRootParts}
        hiddenPartIdSet={hiddenPartIdSet}
        collapsedPartIds={collapsedPartIds}
        setCollapsedPartIds={setCollapsedPartIds}
        selectedId={selectedId}
        validationReport={validationReport}
        onSelectPart={onSelectHierarchyPart}
        onToggleVisibility={onTogglePartVisibility}
        onDeletePart={onDeletePart}
      />

      <div className="panel-footer">
        <div className="footer-label">BUILD STATUS</div>
        <div className="build-status">
          <span className="status-dot" />
          Editable Objects
        </div>
      </div>
    </aside>
  );
}
