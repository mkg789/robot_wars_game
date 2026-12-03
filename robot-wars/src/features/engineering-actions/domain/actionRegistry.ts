import type {
  EngineeringFinding,
  EngineeringGuideReport,
} from "../../engineering-guide/engineeringGuideApi";
import type {
  EngineeringAction,
  EngineeringActionContext,
  EngineeringActionHandler,
  EngineeringActionKind,
  EngineeringActionProposal,
} from "../types/engineeringActions.types";
import { electricalReplacementActionHandler } from "./electricalReplacementAction";
import { electricalWiringActionHandler } from "./electricalWiringAction";
import { mechanicalAttachmentActionHandler } from "./mechanicalAttachmentAction";
import { mechanicalPositionActionHandler } from "./mechanicalPositionAction";
import { mechanicalMassActionHandler } from "./mechanicalMassAction";

export class EngineeringActionRegistry {
  private readonly handlers = new Map<
    EngineeringActionKind,
    EngineeringActionHandler
  >();

  register(handler: EngineeringActionHandler): void {
    this.handlers.set(handler.kind, handler);
  }

  getHandler(kind: EngineeringActionKind): EngineeringActionHandler | undefined {
    return this.handlers.get(kind);
  }

  getRegisteredKinds(): readonly EngineeringActionKind[] {
    return Array.from(this.handlers.keys());
  }

  resolveProposalsForFinding(
    finding: EngineeringFinding,
    context: EngineeringActionContext
  ): readonly EngineeringActionProposal[] {
    const proposals: EngineeringActionProposal[] = [];
    for (const handler of this.handlers.values()) {
      if (!handler.supportsFinding(finding)) continue;
      const proposal = handler.createProposal(finding, context);
      if (proposal && proposal.isApplicable) {
        proposals.push(proposal);
      }
    }
    return proposals;
  }

  resolveActionsForFinding(
    finding: EngineeringFinding,
    context: EngineeringActionContext
  ): readonly EngineeringAction[] {
    return this.resolveProposalsForFinding(finding, context).map((proposal) => ({
      actionId: proposal.actionId,
      findingId: proposal.findingId,
      findingCode: proposal.findingCode,
      domain: proposal.domain,
      kind: proposal.kind,
      title: proposal.title,
      explanation: proposal.explanation,
      isApplicable: proposal.isApplicable,
      inapplicabilityReason: proposal.validation.blockingReason,
      affectedPartIds: proposal.affectedPartIds,
      affectedConnectionIds: proposal.affectedConnectionIds,
      validationStatus: proposal.validation.valid ? "valid" : "invalid",
    }));
  }

  resolveActionsForReport(
    report: EngineeringGuideReport | null,
    context: EngineeringActionContext
  ): Readonly<Record<string, readonly EngineeringAction[]>> {
    if (!report) return {};

    const result: Record<string, readonly EngineeringAction[]> = {};
    for (const finding of report.findings) {
      const actions = this.resolveActionsForFinding(finding, context);
      if (actions.length > 0) {
        result[finding.id] = actions;
      }
    }
    return result;
  }

  planProposalForFinding(
    finding: EngineeringFinding,
    actionId: string,
    context: EngineeringActionContext
  ): EngineeringActionProposal | null {
    const proposals = this.resolveProposalsForFinding(finding, context);
    return proposals.find((p) => p.actionId === actionId) ?? null;
  }
}

export function createDefaultEngineeringActionRegistry(): EngineeringActionRegistry {
  const registry = new EngineeringActionRegistry();
  registry.register(mechanicalPositionActionHandler);
  registry.register(mechanicalAttachmentActionHandler);
  registry.register(mechanicalMassActionHandler);
  registry.register(electricalReplacementActionHandler);
  registry.register(electricalWiringActionHandler);
  return registry;
}

export const defaultEngineeringActionRegistry =
  createDefaultEngineeringActionRegistry();
