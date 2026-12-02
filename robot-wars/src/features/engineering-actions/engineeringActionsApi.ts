export type {
  ActionValidationResult,
  AffectedConnectionOutcome,
  ElectricalComponentReplacementChange,
  ElectricalWiringRepairChange,
  EngineeringAction,
  EngineeringActionApplyOutcome,
  EngineeringActionChange,
  EngineeringActionContext,
  EngineeringActionDomain,
  EngineeringActionHandler,
  EngineeringActionKind,
  EngineeringActionMutationPort,
  EngineeringActionPreview,
  EngineeringActionProposal,
  EngineeringActionResult,
  EngineeringActionStatus,
  EngineeringFindingSolution,
  EngineeringPreviewMetric,
  EngineeringRecommendedWorkspace,
  EngineeringSolutionAutomationStatus,
  MechanicalPositionChange,
  PartAttachmentChange,
} from "./types/engineeringActions.types";
export { computeAssemblyActionFingerprint } from "./domain/stateFingerprint";
export {
  EngineeringActionRegistry,
  createDefaultEngineeringActionRegistry,
  defaultEngineeringActionRegistry,
} from "./domain/actionRegistry";
export { mechanicalPositionActionHandler } from "./domain/mechanicalPositionAction";
export { mechanicalAttachmentActionHandler } from "./domain/mechanicalAttachmentAction";
export { electricalReplacementActionHandler } from "./domain/electricalReplacementAction";
export { electricalWiringActionHandler } from "./domain/electricalWiringAction";
export {
  executeApprovedEngineeringAction,
  type ExecuteApprovedActionParams,
} from "./domain/actionExecutor";
export { suggestFindingSolution } from "./domain/suggestFindingSolution";
export { createRobotStoreActionPort } from "./adapters/robotStoreActionPort";
