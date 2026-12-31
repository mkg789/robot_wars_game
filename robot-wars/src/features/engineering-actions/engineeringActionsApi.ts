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
  EngineeringConversationContextProvider,
  EngineeringConversationContextSnapshot,
  EngineeringConversationEpistemicTag,
  EngineeringConversationIntent,
  EngineeringConversationMessage,
  EngineeringConversationRequest,
  EngineeringConversationResponse,
  EngineeringConversationResponseProvider,
  EngineeringConversationSections,
  EngineeringConversationState,
  EngineeringFindingSolution,
  EngineeringPreviewMetric,
  EngineeringRecommendedWorkspace,
  EngineeringSolutionAlternative,
  EngineeringSolutionAutomationStatus,
  MechanicalPositionChange,
  MechanicalComponentReplacementChange,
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
export { mechanicalMassActionHandler } from "./domain/mechanicalMassAction";
export { electricalReplacementActionHandler } from "./domain/electricalReplacementAction";
export { electricalWiringActionHandler } from "./domain/electricalWiringAction";
export {
  executeApprovedEngineeringAction,
  type ExecuteApprovedActionParams,
} from "./domain/actionExecutor";
export { suggestFindingSolution } from "./domain/suggestFindingSolution";
export {
  createDroneAutoWireProposal,
  createDroneBecCutProposal,
  createDroneComRecenterProposal,
  createDroneGpsRaiseProposal,
  createDronePdbUpgradeRecommendation,
  createDronePhaseRestoreProposal,
  createDronePropParityProposal,
} from "./domain/droneQuickFixActions";
export {
  buildGroundedDroneSystemPrompt,
  createLlmConversationAdapter,
  type LlmAdapterConfig,
} from "./domain/llmConversationAdapter";
export {
  askEngineeringConversationAsync,
  buildFindingAlternatives,
  classifyEngineeringConversationIntent,
  createEngineeringConversationEngine,
  defaultEngineeringConversationContextProvider,
  defaultEngineeringConversationEngine,
  deterministicEngineeringConversationProvider,
  retrieveEngineeringConversationContext,
  type EngineeringConversationEngine,
} from "./domain/engineeringConversationEngine";
export { createRobotStoreActionPort } from "./adapters/robotStoreActionPort";
