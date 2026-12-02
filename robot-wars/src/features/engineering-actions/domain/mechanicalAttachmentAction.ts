import {
  computeAttachedChildTransform,
  evaluateComponentAttachmentCompatibility,
  evaluateInterfaceCompatibility,
  hasAttachmentCycle,
  resolvePartMountingInterfaces,
  type AttachmentInterface,
  type RobotConnection,
  type RobotPart,
} from "../../robot-builder/mechanicalApi";
import type {
  ActionValidationResult,
  EngineeringActionApplyOutcome,
  EngineeringActionContext,
  EngineeringActionHandler,
  EngineeringActionMutationPort,
  EngineeringActionPreview,
  EngineeringActionProposal,
  PartAttachmentChange,
} from "../types/engineeringActions.types";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

const SUPPORTED_ATTACHMENT_CODES = new Set<string>(["unattached-part"]);

function formatVec3(pos: readonly [number, number, number]): string {
  return `(${pos[0].toFixed(3)}, ${pos[1].toFixed(3)}, ${pos[2].toFixed(3)}) m`;
}

function collectAnchoredPartIds(
  parts: readonly RobotPart[],
  connections: readonly RobotConnection[]
): Set<string> {
  const anchored = new Set<string>();
  const partsById = new Map(parts.map((p) => [p.id, p]));
  if (!partsById.has("foundation-chassis")) return anchored;

  anchored.add("foundation-chassis");
  const queue = ["foundation-chassis"];
  while (queue.length > 0) {
    const parentId = queue.shift()!;
    for (const conn of connections) {
      const pId = conn.parentId ?? conn.sourceId;
      const cId = conn.childId ?? conn.targetId;
      if (pId === parentId && partsById.has(cId) && !anchored.has(cId)) {
        anchored.add(cId);
        queue.push(cId);
      }
    }
  }
  return anchored;
}

function checkAttachmentLock(part: RobotPart): string | null {
  if (part.id === "foundation-chassis" || part.id.startsWith("foundation-")) {
    return `"${part.name}" is the structural foundation anchor and cannot be attached to another part.`;
  }
  if (part.type === "Motor" || part.type === "Wheel") {
    return `"${part.name}" is a drivetrain component; configure motor/wheel mounting explicitly in the Workshop.`;
  }
  return null;
}

function validateAttachmentChange(
  change: PartAttachmentChange,
  context: EngineeringActionContext
): ActionValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const childPart = context.parts.find((p) => p.id === change.childId);
  const parentPart = context.parts.find((p) => p.id === change.parentId);

  if (!childPart) {
    return {
      valid: false,
      issues: [`Component "${change.childName}" (${change.childId}) no longer exists.`],
      warnings: [],
      blockingReason: "Target component was removed.",
    };
  }
  if (!parentPart) {
    return {
      valid: false,
      issues: [`Parent anchor "${change.parentName}" (${change.parentId}) no longer exists.`],
      warnings: [],
      blockingReason: "Proposed parent mounting component was removed.",
    };
  }

  const lockError = checkAttachmentLock(childPart);
  if (lockError) {
    return {
      valid: false,
      issues: [lockError],
      warnings: [],
      blockingReason: lockError,
    };
  }

  const filteredConns = context.connections.filter(
    (c) => (c.childId ?? c.targetId) !== childPart.id
  );
  if (hasAttachmentCycle(filteredConns, parentPart.id, childPart.id)) {
    issues.push(
      `Attaching ${childPart.name} to ${parentPart.name} would introduce an attachment cycle.`
    );
  }

  const anchored = collectAnchoredPartIds(context.parts, context.connections);
  if (!anchored.has(parentPart.id)) {
    issues.push(
      `Parent "${parentPart.name}" is not anchored to foundation-chassis.`
    );
  }

  const parentIfaces = resolvePartMountingInterfaces(
    parentPart,
    context.foundation
  );
  const childIfaces = resolvePartMountingInterfaces(
    childPart,
    context.foundation
  );
  const parentIface = parentIfaces.find(
    (i) => i.id === change.parentInterfaceId
  );
  const childIface = childIfaces.find((i) => i.id === change.childInterfaceId);

  if (!parentIface || !childIface) {
    issues.push(
      "Selected mounting interface on parent or child could not be resolved."
    );
  } else {
    const ifaceCompat = evaluateInterfaceCompatibility(parentIface, childIface);
    if (ifaceCompat.status === "incompatible") {
      issues.push(ifaceCompat.reason);
    } else if (ifaceCompat.status === "unknown") {
      issues.push(
        `Interface compatibility between ${parentIface.label} and ${childIface.label} is unverified.`
      );
    } else if (ifaceCompat.status === "compatible-with-warnings") {
      warnings.push(ifaceCompat.reason);
    }

    const compat = evaluateComponentAttachmentCompatibility({
      childPart: {
        ...childPart,
        position: [...change.afterPosition],
      },
      parentPart,
      parentInterface: parentIface,
      childInterface: childIface,
      foundation: context.foundation,
      existingConnections: context.connections,
    });

    if (compat.status === "incompatible") {
      issues.push(
        ...compat.checks
          .filter((c) => c.status === "error")
          .map((c) => c.message)
      );
      if (issues.length === 0) issues.push(compat.summary);
    } else if (compat.status === "compatible-with-warnings") {
      warnings.push(compat.summary);
    }
  }

  const halfHeight = Math.max(0.005, childPart.size[1] * 0.5);
  if (change.afterPosition[1] - halfHeight < -0.001) {
    issues.push(
      `Mounted position places ${childPart.name} below ground level (${change.afterPosition[1].toFixed(3)} m).`
    );
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
    blockingReason: issues[0],
  };
}

interface MountCandidate {
  readonly parentPart: RobotPart;
  readonly parentIface: AttachmentInterface;
  readonly childIface: AttachmentInterface;
  readonly afterPosition: [number, number, number];
  readonly score: number;
}

export const mechanicalAttachmentActionHandler: EngineeringActionHandler = {
  kind: "mechanical-repair-attachment",
  domain: "mechanical",

  supportsFinding(finding) {
    return (
      finding.domain === "mechanical" &&
      SUPPORTED_ATTACHMENT_CODES.has(finding.code) &&
      Boolean(finding.target?.partId)
    );
  },

  createProposal(finding, context) {
    const childId = finding.target?.partId;
    if (!childId) return null;

    const childPart = context.parts.find((p) => p.id === childId);
    if (!childPart) return null;

    if (checkAttachmentLock(childPart)) {
      return null;
    }

    const anchoredIds = collectAnchoredPartIds(
      context.parts,
      context.connections
    );
    const candidateParents = context.parts
      .filter(
        (p) =>
          p.id !== childPart.id &&
          p.type !== "Wheel" &&
          p.type !== "Motor" &&
          anchoredIds.has(p.id)
      )
      .sort((a, b) => {
        if (a.id === "foundation-chassis") return -1;
        if (b.id === "foundation-chassis") return 1;
        return a.id.localeCompare(b.id);
      });

    const childIfaces = resolvePartMountingInterfaces(
      childPart,
      context.foundation
    );

    const validCandidates: MountCandidate[] = [];
    for (const parentPart of candidateParents) {
      if (hasAttachmentCycle(context.connections, parentPart.id, childPart.id)) {
        continue;
      }

      const parentIfaces = resolvePartMountingInterfaces(
        parentPart,
        context.foundation
      );

      for (const pIface of parentIfaces) {
        for (const cIface of childIfaces) {
          const ifaceCompat = evaluateInterfaceCompatibility(pIface, cIface);
          if (
            ifaceCompat.status !== "compatible" &&
            ifaceCompat.status !== "compatible-with-warnings"
          ) {
            continue;
          }

          const transformed = computeAttachedChildTransform(
            parentPart,
            pIface,
            childPart,
            cIface
          );

          const compat = evaluateComponentAttachmentCompatibility({
            childPart: {
              ...childPart,
              position: [...transformed.worldPosition],
            },
            parentPart,
            parentInterface: pIface,
            childInterface: cIface,
            foundation: context.foundation,
            existingConnections: context.connections,
          });
          if (compat.status === "incompatible") continue;

          const halfHeight = Math.max(0.005, childPart.size[1] * 0.5);
          if (transformed.worldPosition[1] - halfHeight < -0.001) continue;

          let score = 0;
          if (parentPart.id === "foundation-chassis") score += 100;
          if (ifaceCompat.status === "compatible") score += 50;
          if (compat.status === "compatible") score += 25;

          validCandidates.push({
            parentPart,
            parentIface: pIface,
            childIface: cIface,
            afterPosition: [
              Number(transformed.worldPosition[0].toFixed(3)),
              Number(transformed.worldPosition[1].toFixed(3)),
              Number(transformed.worldPosition[2].toFixed(3)),
            ],
            score,
          });
        }
      }
    }

    validCandidates.sort((a, b) => b.score - a.score);
    const chosen = validCandidates[0];
    if (!chosen) return null;

    const change: PartAttachmentChange = {
      kind: "part-attachment",
      childId: childPart.id,
      childName: childPart.name,
      parentId: chosen.parentPart.id,
      parentName: chosen.parentPart.name,
      parentInterfaceId: chosen.parentIface.id,
      childInterfaceId: chosen.childIface.id,
      beforePosition: [...childPart.position],
      afterPosition: [...chosen.afterPosition],
    };

    const validation = validateAttachmentChange(change, context);
    if (!validation.valid) return null;

    const actionId = `action:mech-attach:${childPart.id}:${chosen.parentPart.id}`;
    const preview: EngineeringActionPreview = {
      beforeSummary: [
        { label: "Component", value: childPart.name },
        { label: "Attachment", value: "Unattached (floating)" },
        { label: "Current Position", value: formatVec3(childPart.position) },
      ],
      afterSummary: [
        { label: "Parent Anchor", value: chosen.parentPart.name },
        {
          label: "Mounting Interface",
          value: `${chosen.parentIface.label} → ${chosen.childIface.label}`,
        },
        { label: "Proposed Position", value: formatVec3(change.afterPosition) },
      ],
      warnings: validation.warnings,
      affectedConnections: [
        {
          connectionId: `new-mech-${childPart.id}`,
          peerPartId: chosen.parentPart.id,
          peerName: chosen.parentPart.name,
          outcome: "added",
          detail: `Creates Mechanical mount (${chosen.parentIface.label} → ${chosen.childIface.label}).`,
        },
      ],
    };

    const proposal: EngineeringActionProposal = {
      proposalId: `proposal:${actionId}:${Date.now()}`,
      actionId,
      findingId: finding.id,
      findingCode: finding.code,
      domain: "mechanical",
      kind: "mechanical-repair-attachment",
      title: `Mount ${childPart.name} to ${chosen.parentPart.name}`,
      explanation: `Creates a compatible Mechanical attachment between ${childPart.name} (${chosen.childIface.label}) and ${chosen.parentPart.name} (${chosen.parentIface.label}).`,
      stateFingerprint: computeAssemblyActionFingerprint(context),
      changes: [change],
      affectedPartIds: [childPart.id, chosen.parentPart.id],
      affectedConnectionIds: [],
      validation,
      isApplicable: validation.valid,
      preview,
      createdAtIso: new Date().toISOString(),
    };

    return proposal;
  },

  validateProposal(proposal, context) {
    const change = proposal.changes.find(
      (c): c is PartAttachmentChange => c.kind === "part-attachment"
    );
    if (!change) {
      return {
        valid: false,
        issues: ["Proposal contains no mechanical attachment repair."],
        warnings: [],
        blockingReason: "Malformed mechanical attachment proposal.",
      };
    }
    return validateAttachmentChange(change, context);
  },

  applyProposal(
    proposal: EngineeringActionProposal,
    port: EngineeringActionMutationPort
  ): EngineeringActionApplyOutcome {
    const change = proposal.changes.find(
      (c): c is PartAttachmentChange => c.kind === "part-attachment"
    );
    if (!change) {
      return { success: false, error: "Proposal missing attachment details." };
    }

    return port.attachPart(
      change.childId,
      change.parentId,
      change.parentInterfaceId,
      change.childInterfaceId
    );
  },
};
