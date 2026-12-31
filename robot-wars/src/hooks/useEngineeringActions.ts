import { useCallback, useMemo, useState } from "react";
import {
  computeAssemblyActionFingerprint,
  createRobotStoreActionPort,
  defaultEngineeringActionRegistry,
  defaultEngineeringConversationEngine,
  executeApprovedEngineeringAction,
  suggestFindingSolution,
  type EngineeringAction,
  type EngineeringActionContext,
  type EngineeringActionProposal,
  type EngineeringActionResult,
  type EngineeringConversationMessage,
  type EngineeringConversationState,
  type EngineeringFindingSolution,
} from "../features/engineering-actions/engineeringActionsApi";
import type {
  EngineeringFinding,
  EngineeringGuideReport,
} from "../features/engineering-guide/engineeringGuideApi";
import type { MultirotorHoverTestSummary } from "../features/simulation/simulationApi";
import { useRobotStore } from "../store/robotStore";

export interface UseEngineeringActionsOptions {
  readonly report: EngineeringGuideReport | null;
  readonly enabled?: boolean;
  readonly allowAutomaticActions?: boolean;
  readonly latestFlightTest?: MultirotorHoverTestSummary | null;
  readonly onRefreshGuide?: () => void;
}

export interface UseEngineeringActionsResult {
  readonly actionsByFindingId: Readonly<
    Record<string, readonly EngineeringAction[]>
  >;
  readonly activeSolution: EngineeringFindingSolution | null;
  readonly activeConversation: EngineeringConversationState | null;
  readonly activeProposal: EngineeringActionProposal | null;
  readonly lastActionResult: EngineeringActionResult | null;
  readonly isActiveProposalStale: boolean;
  readonly requestSolution: (
    finding: EngineeringFinding
  ) => EngineeringFindingSolution | null;
  readonly dismissSolution: () => void;
  readonly openConversation: (finding: EngineeringFinding) => void;
  readonly closeConversation: () => void;
  readonly sendConversationMessage: (
    finding: EngineeringFinding,
    question: string,
    flightTestOverride?: MultirotorHoverTestSummary | null
  ) => EngineeringConversationMessage | null;
  readonly refreshConversationContext: (finding: EngineeringFinding) => void;
  readonly requestActionPreview: (
    finding: EngineeringFinding,
    actionId: string
  ) => EngineeringActionProposal | null;
  readonly approveActiveProposal: () => EngineeringActionResult | null;
  readonly cancelActiveProposal: () => void;
  readonly clearActionResult: () => void;
}

/**
 * Coordinates Quick Fix solution suggestions, immutable preview planning,
 * explicit approval execution through the action port, and post-apply
 * Engineering Guide reanalysis without exposing direct Zustand mutators to UI.
 */
export function useEngineeringActions(
  options: UseEngineeringActionsOptions
): UseEngineeringActionsResult {
  const {
    report,
    enabled = true,
    allowAutomaticActions = true,
    latestFlightTest = null,
    onRefreshGuide,
  } = options;

  const parts = useRobotStore((s) => s.parts);
  const connections = useRobotStore((s) => s.connections);
  const electricalConnections = useRobotStore((s) => s.electricalConnections);
  const foundation = useRobotStore((s) => s.foundation);
  const drivetrain = useRobotStore((s) => s.drivetrain);
  const visualProgram = useRobotStore((s) => s.visualProgram);
  const selectedArenaId = useRobotStore((s) => s.selectedArenaId);
  const stage = useRobotStore((s) => s.stage);
  const projectRevision = useRobotStore((s) => s.projectRevision);

  const actionContext: EngineeringActionContext = useMemo(
    () => ({
      parts,
      connections,
      electricalConnections,
      foundation,
      drivetrain,
      visualProgram,
      selectedArenaId,
      stage,
      projectRevision,
    }),
    [
      parts,
      connections,
      electricalConnections,
      foundation,
      drivetrain,
      visualProgram,
      selectedArenaId,
      stage,
      projectRevision,
    ]
  );

  const currentFingerprint = useMemo(
    () => computeAssemblyActionFingerprint(actionContext),
    [actionContext]
  );

  const storePort = useMemo(() => createRobotStoreActionPort(), []);

  const actionsByFindingId = useMemo(() => {
    if (!enabled || !allowAutomaticActions || !report) return {};
    return defaultEngineeringActionRegistry.resolveActionsForReport(
      report,
      actionContext
    );
  }, [enabled, allowAutomaticActions, report, actionContext]);

  const [activeSolution, setActiveSolution] =
    useState<EngineeringFindingSolution | null>(null);
  const [conversationsByFindingId, setConversationsByFindingId] = useState<
    Readonly<Record<string, EngineeringConversationState>>
  >({});
  const [activeConversationFindingId, setActiveConversationFindingId] =
    useState<string | null>(null);
  const [activeProposal, setActiveProposal] =
    useState<EngineeringActionProposal | null>(null);
  const [lastActionResult, setLastActionResult] =
    useState<EngineeringActionResult | null>(null);

  const isActiveProposalStale = Boolean(
    activeProposal && activeProposal.stateFingerprint !== currentFingerprint
  );

  const activeConversation = useMemo<EngineeringConversationState | null>(() => {
    if (!activeConversationFindingId) return null;
    const conv = conversationsByFindingId[activeConversationFindingId];
    if (!conv) return null;
    const isStale =
      conv.isStale || conv.contextFingerprint !== currentFingerprint;
    return isStale === conv.isStale ? conv : { ...conv, isStale: true };
  }, [activeConversationFindingId, conversationsByFindingId, currentFingerprint]);

  const requestSolution = useCallback(
    (finding: EngineeringFinding) => {
      if (!enabled) return null;
      if (activeSolution?.findingId === finding.id) {
        setActiveSolution(null);
        return null;
      }
      const latestContext = storePort.getContext();
      const solution = suggestFindingSolution({
        finding,
        context: latestContext,
        allowAutomaticActions,
      });
      setActiveSolution(solution);
      return solution;
    },
    [activeSolution, allowAutomaticActions, enabled, storePort]
  );

  const dismissSolution = useCallback(() => {
    setActiveSolution(null);
  }, []);

  const requestActionPreview = useCallback(
    (finding: EngineeringFinding, actionId: string) => {
      if (!enabled || !allowAutomaticActions) return null;
      const latestContext = storePort.getContext();
      const proposal = defaultEngineeringActionRegistry.planProposalForFinding(
        finding,
        actionId,
        latestContext
      );
      setActiveProposal(proposal);
      setLastActionResult(null);
      return proposal;
    },
    [allowAutomaticActions, enabled, storePort]
  );

  const openConversation = useCallback(
    (finding: EngineeringFinding) => {
      if (!enabled) return;
      if (activeConversationFindingId === finding.id) {
        setActiveConversationFindingId(null);
        return;
      }
      setActiveConversationFindingId(finding.id);
      setConversationsByFindingId((prev) => {
        if (prev[finding.id]) return prev;
        const created = defaultEngineeringConversationEngine.createConversation({
          finding,
          actionContext: storePort.getContext(),
          report,
          latestFlightTest,
          allowAutomaticActions,
        });
        return {
          ...prev,
          [finding.id]: created,
        };
      });
    },
    [
      activeConversationFindingId,
      allowAutomaticActions,
      enabled,
      latestFlightTest,
      report,
      storePort,
    ]
  );

  const closeConversation = useCallback(() => {
    setActiveConversationFindingId(null);
  }, []);

  const sendConversationMessage = useCallback(
    (
      finding: EngineeringFinding,
      question: string,
      flightTestOverride?: MultirotorHoverTestSummary | null
    ) => {
      if (!enabled) return null;
      const effectiveFlightTest =
        flightTestOverride !== undefined ? flightTestOverride : latestFlightTest;
      const latestContext = storePort.getContext();
      const existing =
        conversationsByFindingId[finding.id] ??
        defaultEngineeringConversationEngine.createConversation({
          finding,
          actionContext: latestContext,
          report,
          latestFlightTest: effectiveFlightTest,
          allowAutomaticActions,
        });

      const outcome = defaultEngineeringConversationEngine.sendMessage({
        conversation: existing,
        question,
        finding,
        actionContext: latestContext,
        report,
        latestFlightTest: effectiveFlightTest,
        allowAutomaticActions,
      });

      setActiveConversationFindingId(finding.id);
      setConversationsByFindingId((prev) => ({
        ...prev,
        [finding.id]: outcome.conversation,
      }));

      if (outcome.openFixPreviewActionId && allowAutomaticActions) {
        requestActionPreview(finding, outcome.openFixPreviewActionId);
      }

      return outcome.assistantMessage;
    },
    [
      allowAutomaticActions,
      conversationsByFindingId,
      enabled,
      latestFlightTest,
      report,
      requestActionPreview,
      storePort,
    ]
  );

  const refreshConversationContext = useCallback(
    (finding: EngineeringFinding) => {
      if (!enabled) return;
      const latestContext = storePort.getContext();
      setConversationsByFindingId((prev) => {
        const existing =
          prev[finding.id] ??
          defaultEngineeringConversationEngine.createConversation({
            finding,
            actionContext: latestContext,
            report,
            latestFlightTest,
            allowAutomaticActions,
          });
        const refreshed = defaultEngineeringConversationEngine.refreshContext({
          conversation: existing,
          finding,
          actionContext: latestContext,
          report,
          latestFlightTest,
          allowAutomaticActions,
        });
        return {
          ...prev,
          [finding.id]: refreshed,
        };
      });
    },
    [allowAutomaticActions, enabled, latestFlightTest, report, storePort]
  );

  const approveActiveProposal = useCallback(() => {
    if (!enabled || !allowAutomaticActions || !activeProposal) return null;

    const result = executeApprovedEngineeringAction({
      proposal: activeProposal,
      approved: true,
      port: storePort,
    });

    setLastActionResult(result);
    if (result.status === "applied") {
      setActiveProposal(null);
      setActiveSolution(null);
      setActiveConversationFindingId(null);
      onRefreshGuide?.();
    }
    return result;
  }, [
    activeProposal,
    allowAutomaticActions,
    enabled,
    onRefreshGuide,
    storePort,
  ]);

  const cancelActiveProposal = useCallback(() => {
    setActiveProposal(null);
  }, []);

  const clearActionResult = useCallback(() => {
    setLastActionResult(null);
  }, []);

  return {
    actionsByFindingId,
    activeSolution,
    activeConversation,
    activeProposal,
    lastActionResult,
    isActiveProposalStale,
    requestSolution,
    dismissSolution,
    openConversation,
    closeConversation,
    sendConversationMessage,
    refreshConversationContext,
    requestActionPreview,
    approveActiveProposal,
    cancelActiveProposal,
    clearActionResult,
  };
}
