import {
  analyzeRobotEngineering,
  type EngineeringGuideInput,
  type EngineeringGuideReport,
} from "../../engineering-guide/engineeringGuideApi";
import type {
  EngineeringActionContext,
  EngineeringActionMutationPort,
  EngineeringActionProposal,
  EngineeringActionResult,
} from "../types/engineeringActions.types";
import {
  defaultEngineeringActionRegistry,
  type EngineeringActionRegistry,
} from "./actionRegistry";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

export interface ExecuteApprovedActionParams {
  readonly proposal: EngineeringActionProposal;
  readonly approved: boolean;
  readonly port: EngineeringActionMutationPort;
  readonly registry?: EngineeringActionRegistry;
  readonly analyzeGuide?: (input: EngineeringGuideInput) => EngineeringGuideReport;
}

function buildGuideInputFromContext(
  context: EngineeringActionContext
): EngineeringGuideInput {
  return {
    parts: context.parts,
    connections: context.connections,
    electricalConnections: context.electricalConnections,
    foundation: context.foundation,
    drivetrain: context.drivetrain,
    visualProgram: context.visualProgram ?? null,
    selectedArenaId: context.selectedArenaId,
    stage: context.stage,
    projectRevision: context.projectRevision,
  };
}

/**
 * Validates, verifies freshness, applies ONLY explicitly approved proposals
 * through the mutation port, and re-runs Engineering Guide analysis to confirm
 * whether the original finding was resolved.
 */
export function executeApprovedEngineeringAction(
  params: ExecuteApprovedActionParams
): EngineeringActionResult {
  const {
    proposal,
    approved,
    port,
    registry = defaultEngineeringActionRegistry,
    analyzeGuide = analyzeRobotEngineering,
  } = params;

  if (!approved) {
    return {
      status: "validation-failed",
      actionId: proposal.actionId,
      findingId: proposal.findingId,
      proposalId: proposal.proposalId,
      message: "Action execution aborted: explicit user approval is required.",
      validation: {
        valid: false,
        issues: ["Explicit user approval was not provided."],
        warnings: [],
        blockingReason: "User approval required.",
      },
      error: "Approval required.",
    };
  }

  const handler = registry.getHandler(proposal.kind);
  if (!handler) {
    return {
      status: "validation-failed",
      actionId: proposal.actionId,
      findingId: proposal.findingId,
      proposalId: proposal.proposalId,
      message: `No registered action handler supports kind "${proposal.kind}".`,
      validation: {
        valid: false,
        issues: [`Unsupported action kind "${proposal.kind}".`],
        warnings: [],
        blockingReason: "Unsupported action kind.",
      },
      error: "Unsupported action kind.",
    };
  }

  const preContext = port.getContext();
  const currentFingerprint = computeAssemblyActionFingerprint(preContext);
  if (currentFingerprint !== proposal.stateFingerprint) {
    return {
      status: "stale",
      actionId: proposal.actionId,
      findingId: proposal.findingId,
      proposalId: proposal.proposalId,
      message:
        "Proposal rejected: the robot configuration changed after this preview was generated.",
      validation: {
        valid: false,
        issues: [
          "Underlying assembly or electrical state changed since preview.",
        ],
        warnings: [],
        blockingReason: "Stale proposal — generate a fresh preview before applying.",
      },
      error: "Stale proposal.",
    };
  }

  const validation = handler.validateProposal(proposal, preContext);
  if (!validation.valid) {
    return {
      status: "validation-failed",
      actionId: proposal.actionId,
      findingId: proposal.findingId,
      proposalId: proposal.proposalId,
      message:
        validation.blockingReason ??
        validation.issues[0] ??
        "Pre-application validation failed.",
      validation,
      error: validation.blockingReason ?? validation.issues[0],
    };
  }

  const applyOutcome = handler.applyProposal(proposal, port);
  if (!applyOutcome.success) {
    return {
      status: "apply-failed",
      actionId: proposal.actionId,
      findingId: proposal.findingId,
      proposalId: proposal.proposalId,
      message:
        applyOutcome.error ??
        "Failed to apply approved action to robot configuration.",
      validation,
      error: applyOutcome.error ?? "State mutation rejected.",
    };
  }

  const postContext = port.getContext();
  const postReport = analyzeGuide(buildGuideInputFromContext(postContext));
  const stillOpen = postReport.findings.some(
    (f) =>
      f.id === proposal.findingId &&
      f.code === proposal.findingCode &&
      (f.kind === "error" || f.kind === "warning" || f.kind === "suggestion")
  );

  const verificationNote = stillOpen
    ? "Changes applied, but reanalysis shows the original finding still persists. Review updated findings for further steps."
    : "Changes applied and verified: reanalysis confirms the original finding is resolved.";

  return {
    status: "applied",
    actionId: proposal.actionId,
    findingId: proposal.findingId,
    proposalId: proposal.proposalId,
    message: proposal.title,
    validation,
    postReport,
    findingResolved: !stillOpen,
    verificationNote,
  };
}
