export {
  SIMULATION_ADVISOR_THRESHOLDS,
} from "./domain/simulationAdvisorRules";
export {
  createSimulationRuntimeMonitor,
  DEFAULT_RUNTIME_MONITOR_THROTTLE_MS,
  type SimulationRuntimeMonitor,
  type SimulationRuntimeMonitorOptions,
  type SimulationWorldObserverTarget,
} from "./domain/simulationRuntimeMonitor";
export {
  PROGRAMMING_ADVISOR_THRESHOLDS,
} from "./domain/programmingAdvisorRules";
export {
  DRONE_ADVICE_BY_CODE,
  DRONE_ENGINEERING_KNOWLEDGE,
  resolveDroneAdviceMetadata,
  type DroneAdviceMetadata,
  type DroneKnowledgeEntry,
} from "./domain/droneAdvisorRules";
export {
  buildDroneCausalGroups,
  type DroneCausalGroup,
  type DroneCausalGroupId,
} from "./domain/droneCausalGraph";
export {
  CONNECTIVITY_AND_CONNECTOR_GUIDANCE,
  ELECTRICAL_ADVISOR_THRESHOLDS,
  type ConnectivityGuidanceEntry,
} from "./domain/electricalAdvisorRules";
export {
  MECHANICAL_ADVISOR_THRESHOLDS,
} from "./domain/mechanicalAdvisorRules";
export {
  createLazyWholeRobotSnapshot,
  type PrecomputedEngineeringSnapshot,
} from "./domain/wholeRobotSnapshot";
export {
  analyzeRobotEngineering,
  DEFAULT_ENGINEERING_GUIDE_ADAPTERS,
  type AnalyzeRobotEngineeringOptions,
} from "./domain/guideOrchestrator";
export {
  buildFindingDeduplicationKey,
  compareEngineeringFindings,
  normalizeEngineeringFinding,
  normalizeSemanticCheckId,
} from "./domain/findingNormalizer";
export {
  ENGINEERING_GUIDE_FILTERS,
  filterEngineeringFindings,
  getEngineeringGuideFilterCount,
  type EngineeringGuideFilter,
} from "./domain/guideFiltering";
export {
  createEngineeringGuideScheduler,
  DEFAULT_ENGINEERING_GUIDE_DEBOUNCE_MS,
  type EngineeringGuideExecutionState,
  type EngineeringGuideScheduleOptions,
  type EngineeringGuideScheduler,
  type EngineeringGuideSchedulerOptions,
} from "./domain/guideScheduler";
export {
  MechanicalGuideAdapter,
  mechanicalGuideAdapter,
} from "./adapters/mechanicalGuideAdapter";
export {
  ElectricalGuideAdapter,
  electricalGuideAdapter,
} from "./adapters/electricalGuideAdapter";
export {
  ProgrammingGuideAdapter,
  programmingGuideAdapter,
} from "./adapters/programmingGuideAdapter";
export {
  SimulationGuideAdapter,
  simulationGuideAdapter,
} from "./adapters/simulationGuideAdapter";
export type {
  EngineeringDomainAnalyzerPort,
  EngineeringFinding,
  EngineeringFindingDomain,
  EngineeringFindingKind,
  EngineeringFindingOrigin,
  EngineeringFindingTarget,
  EngineeringGuideAdapterError,
  EngineeringGuideCounts,
  EngineeringGuideInput,
  EngineeringGuideOverallStatus,
  EngineeringGuideReport,
  EngineeringVerificationStatus,
  SimulationMotorProtectionObservation,
  SimulationRuntimeObservation,
} from "./types/engineeringGuide.types";
