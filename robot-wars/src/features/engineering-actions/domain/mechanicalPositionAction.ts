import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import {
  evaluateComponentAttachmentCompatibility,
  resolveActiveDeckSurface,
  type FoundationConfig,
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
  MechanicalPositionChange,
} from "../types/engineeringActions.types";
import {
  createDroneComRecenterProposal,
  createDroneGpsRaiseProposal,
} from "./droneQuickFixActions";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

const SUPPORTED_MECHANICAL_CODES = new Set<string>([
  "high-center-of-mass",
  "off-center-com-bias",
  "lateral-weight-imbalance",
  "below-ground",
  "outside-foundation-bounds",
]);

function roundM(value: number): number {
  return Number(value.toFixed(3));
}

function formatVec3(pos: readonly [number, number, number]): string {
  return `(${pos[0].toFixed(3)}, ${pos[1].toFixed(3)}, ${pos[2].toFixed(3)}) m`;
}

function findParentConnection(
  partId: string,
  connections: readonly RobotConnection[]
): RobotConnection | undefined {
  return connections.find(
    (c) => (c.childId ?? c.targetId) === partId && c.type !== "Motor-Wheel"
  );
}

function collectDescendantIds(
  rootId: string,
  connections: readonly RobotConnection[]
): string[] {
  const result: string[] = [];
  const visited = new Set<string>([rootId]);
  const queue = [rootId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const conn of connections) {
      const parentId = conn.parentId ?? conn.sourceId;
      const childId = conn.childId ?? conn.targetId;
      if (parentId === current && !visited.has(childId)) {
        visited.add(childId);
        result.push(childId);
        queue.push(childId);
      }
    }
  }

  return result;
}

function checkTransformLock(
  part: RobotPart,
  parts: readonly RobotPart[],
  connections: readonly RobotConnection[]
): string | null {
  if (part.id === "foundation-chassis" || part.id.startsWith("foundation-")) {
    return `"${part.name}" is part of the structural foundation and is locked against automatic repositioning.`;
  }

  if (part.type === "Motor" || part.type === "Wheel") {
    return `"${part.name}" is a drivetrain component and cannot be moved automatically by Engineering Actions.`;
  }

  const descendants = collectDescendantIds(part.id, connections);
  const partsById = new Map(parts.map((p) => [p.id, p]));
  const hasDrivetrainDescendant = descendants.some((id) => {
    const child = partsById.get(id);
    return child?.type === "Motor" || child?.type === "Wheel";
  });
  if (hasDrivetrainDescendant) {
    return `"${part.name}" supports mounted drivetrain motors/wheels; adjust drivetrain geometry explicitly in the Workshop instead.`;
  }

  return null;
}

function computeTargetPosition(params: {
  readonly finding: EngineeringFinding;
  readonly part: RobotPart;
  readonly parentPart: RobotPart | undefined;
  readonly foundation: FoundationConfig | null;
  readonly parts: readonly RobotPart[];
}): {
  readonly afterPosition: readonly [number, number, number];
  readonly explanation: string;
} | null {
  const { finding, part, parentPart, foundation, parts } = params;
  const [x, y, z] = part.position;
  const halfHeight = Math.max(0.005, part.size[1] * 0.5);

  const supportTopY = parentPart
    ? parentPart.position[1] + parentPart.size[1] * 0.5
    : 0.05;

  if (finding.code === "high-center-of-mass") {
    const targetY = roundM(supportTopY + halfHeight);
    if (targetY >= y - 0.005) {
      return null;
    }
    return {
      afterPosition: [roundM(x), targetY, roundM(z)],
      explanation: `Lower ${part.name} onto the ${parentPart?.name ?? "support deck"} surface (${(y - targetY).toFixed(3)} m lower) to reduce center-of-mass height.`,
    };
  }

  if (finding.code === "below-ground") {
    const minGroundSafeY = roundM(halfHeight + 0.02);
    const targetY = parentPart
      ? roundM(Math.max(minGroundSafeY, supportTopY + halfHeight))
      : minGroundSafeY;
    if (targetY <= y + 0.005) {
      return null;
    }
    return {
      afterPosition: [roundM(x), targetY, roundM(z)],
      explanation: `Raise ${part.name} to Y = ${targetY.toFixed(3)} m so its bottom envelope clears ground level safely.`,
    };
  }

  const anchorX = parentPart ? parentPart.position[0] : 0;
  const anchorZ = parentPart ? parentPart.position[2] : 0;
  const useActiveDeckBounds =
    foundation !== null &&
    foundation.mode !== "imported" &&
    (!parentPart || parentPart.id === "foundation-chassis");
  const activeDeck = useActiveDeckBounds
    ? resolveActiveDeckSurface(foundation, parts)
    : null;
  const envelopeLength = activeDeck
    ? activeDeck.halfSpanU * 2
    : (parentPart?.size[0] ?? foundation?.length ?? 0.5);
  const envelopeWidth = activeDeck
    ? activeDeck.halfSpanV * 2
    : (parentPart?.size[2] ?? foundation?.width ?? 0.5);
  const edgePad = activeDeck ? 0.002 : 0;
  const maxHalfX = Math.max(
    0,
    envelopeLength * 0.5 - part.size[0] * 0.5 - edgePad
  );
  const maxHalfZ = Math.max(
    0,
    envelopeWidth * 0.5 - part.size[2] * 0.5 - edgePad
  );

  if (finding.code === "outside-foundation-bounds") {
    const clampedX = roundM(
      Math.max(anchorX - maxHalfX, Math.min(anchorX + maxHalfX, x))
    );
    const clampedZ = roundM(
      Math.max(anchorZ - maxHalfZ, Math.min(anchorZ + maxHalfZ, z))
    );
    if (Math.abs(clampedX - x) < 0.01 && Math.abs(clampedZ - z) < 0.01) {
      return null;
    }
    return {
      afterPosition: [clampedX, roundM(y), clampedZ],
      explanation: `Reposition ${part.name} inside the ${parentPart?.name ?? "foundation"} support footprint (${x.toFixed(3)}, ${z.toFixed(3)} → ${clampedX.toFixed(3)}, ${clampedZ.toFixed(3)} m).`,
    };
  }

  if (finding.code === "lateral-weight-imbalance") {
    const clampedZ = roundM(
      Math.max(anchorZ - maxHalfZ, Math.min(anchorZ + maxHalfZ, 0))
    );
    if (Math.abs(clampedZ - z) < 0.01) {
      return null;
    }
    return {
      afterPosition: [roundM(x), roundM(y), clampedZ],
      explanation: `Shift ${part.name} laterally toward centerline Z = ${clampedZ.toFixed(3)} m to reduce left/right weight imbalance.`,
    };
  }

  if (finding.code === "off-center-com-bias") {
    const dx = Math.abs(x - anchorX);
    const dz = Math.abs(z - anchorZ);
    if (dx >= dz) {
      const clampedX = roundM(
        Math.max(anchorX - maxHalfX, Math.min(anchorX + maxHalfX, anchorX))
      );
      if (Math.abs(clampedX - x) < 0.01) {
        return null;
      }
      return {
        afterPosition: [clampedX, roundM(y), roundM(z)],
        explanation: `Recenter ${part.name} along the longitudinal X axis (${x.toFixed(3)} m → ${clampedX.toFixed(3)} m) toward support center.`,
      };
    }

    const clampedZ = roundM(
      Math.max(anchorZ - maxHalfZ, Math.min(anchorZ + maxHalfZ, anchorZ))
    );
    if (Math.abs(clampedZ - z) < 0.01) {
      return null;
    }
    return {
      afterPosition: [roundM(x), roundM(y), clampedZ],
      explanation: `Recenter ${part.name} along the lateral Z axis (${z.toFixed(3)} m → ${clampedZ.toFixed(3)} m) toward support center.`,
    };
  }

  return null;
}

function validateMechanicalPositionChange(
  change: MechanicalPositionChange,
  context: EngineeringActionContext
): ActionValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const targetPart = context.parts.find((p) => p.id === change.partId);
  if (!targetPart) {
    return {
      valid: false,
      issues: [`Target component "${change.partName}" (${change.partId}) no longer exists.`],
      warnings: [],
      blockingReason: "Target component was removed from the robot assembly.",
    };
  }

  const lockError = checkTransformLock(
    targetPart,
    context.parts,
    context.connections
  );
  if (lockError) {
    return {
      valid: false,
      issues: [lockError],
      warnings: [],
      blockingReason: lockError,
    };
  }

  if (change.afterPosition.some((v) => !Number.isFinite(v))) {
    issues.push("Proposed coordinates contain non-finite values.");
  }

  const halfHeight = Math.max(0.005, targetPart.size[1] * 0.5);
  if (change.afterPosition[1] - halfHeight < -0.001) {
    issues.push(
      `Proposed Y position (${change.afterPosition[1].toFixed(3)} m) places the component bottom below ground level.`
    );
  }

  const movedDelta = Math.hypot(
    change.afterPosition[0] - targetPart.position[0],
    change.afterPosition[1] - targetPart.position[1],
    change.afterPosition[2] - targetPart.position[2]
  );
  if (movedDelta < 0.002) {
    issues.push("Component is already at the proposed target position.");
  }

  const parentConn = findParentConnection(targetPart.id, context.connections);
  const parentPart = parentConn
    ? context.parts.find(
        (p) => p.id === (parentConn.parentId ?? parentConn.sourceId)
      )
    : undefined;

  if (parentConn && !parentPart) {
    issues.push("Mounted parent component could not be resolved.");
  } else if (parentConn && parentPart) {
    const movedPart: RobotPart = {
      ...targetPart,
      position: [...change.afterPosition],
    };
    const compat = evaluateComponentAttachmentCompatibility({
      childPart: movedPart,
      parentPart,
      foundation: context.foundation,
      existingConnections: context.connections,
    });
    if (compat.status === "incompatible") {
      issues.push(...compat.checks.filter((c) => c.status === "error").map((c) => c.message));
      if (issues.length === 0) {
        issues.push(compat.summary);
      }
    } else if (compat.status === "compatible-with-warnings" || compat.status === "unknown") {
      warnings.push(compat.summary);
    }

    const halfSpanX = parentPart.size[0] * 0.5 + 0.02;
    const halfSpanZ = parentPart.size[2] * 0.5 + 0.02;
    if (
      Math.abs(change.afterPosition[0] - parentPart.position[0]) > halfSpanX ||
      Math.abs(change.afterPosition[2] - parentPart.position[2]) > halfSpanZ
    ) {
      issues.push(
        `Proposed position lies outside the horizontal mounting footprint of ${parentPart.name}.`
      );
    }
  }

  const childIds = collectDescendantIds(targetPart.id, context.connections);
  if (childIds.length > 0) {
    warnings.push(
      `Preserves ${childIds.length} attached child component(s) via relative mounting transforms.`
    );
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
    blockingReason: issues[0],
  };
}

export const mechanicalPositionActionHandler: EngineeringActionHandler = {
  kind: "mechanical-adjust-position",
  domain: "mechanical",

  supportsFinding(finding) {
    if (
      finding.domain === "mechanical" &&
      (finding.code === "drone-com-cot-offset" ||
        finding.code === "drone-emi-proximity")
    ) {
      return true;
    }
    return (
      finding.domain === "mechanical" &&
      SUPPORTED_MECHANICAL_CODES.has(finding.code) &&
      Boolean(finding.target?.partId)
    );
  },

  createProposal(finding, context) {
    if (finding.code === "drone-com-cot-offset") {
      return createDroneComRecenterProposal(finding, context);
    }
    if (finding.code === "drone-emi-proximity") {
      return createDroneGpsRaiseProposal(finding, context);
    }
    const partId = finding.target?.partId;
    if (!partId) return null;

    const part = context.parts.find((p) => p.id === partId);
    if (!part) return null;

    const lockError = checkTransformLock(
      part,
      context.parts,
      context.connections
    );
    if (lockError) {
      return null;
    }

    const parentConn = findParentConnection(part.id, context.connections);
    const parentPart = parentConn
      ? context.parts.find(
          (p) => p.id === (parentConn.parentId ?? parentConn.sourceId)
        )
      : context.parts.find((p) => p.id === "foundation-chassis");

    const computed = computeTargetPosition({
      finding,
      part,
      parentPart,
      foundation: context.foundation,
      parts: context.parts,
    });
    if (!computed) {
      return null;
    }

    const change: MechanicalPositionChange = {
      kind: "part-position",
      partId: part.id,
      partName: part.name,
      beforePosition: [...part.position],
      afterPosition: [...computed.afterPosition],
      parentPartId: parentPart?.id ?? null,
      connectionId: parentConn?.id ?? null,
    };

    const validation = validateMechanicalPositionChange(change, context);
    const childIds = collectDescendantIds(part.id, context.connections);
    const actionId = `action:mech-move:${part.id}:${finding.code}`;

    const preview: EngineeringActionPreview = {
      beforeSummary: [
        { label: "Component", value: part.name },
        { label: "Current Position", value: formatVec3(part.position) },
        { label: "Height (Y)", value: `${part.position[1].toFixed(3)} m` },
      ],
      afterSummary: [
        { label: "Component", value: part.name },
        { label: "Proposed Position", value: formatVec3(change.afterPosition) },
        { label: "Height (Y)", value: `${change.afterPosition[1].toFixed(3)} m` },
        ...(childIds.length > 0
          ? [
              {
                label: "Mounted Children",
                value: `${childIds.length} subassembly part(s) preserved`,
              },
            ]
          : []),
      ],
      warnings: validation.warnings,
      affectedConnections: parentConn
        ? [
            {
              connectionId: parentConn.id,
              peerPartId: parentPart?.id ?? parentConn.parentId,
              peerName: parentPart?.name ?? parentConn.parentId,
              outcome: "preserved",
              detail: "Parent-child mechanical connection relative transform updated.",
            },
          ]
        : [],
    };

    const proposal: EngineeringActionProposal = {
      proposalId: `proposal:${actionId}:${Date.now()}`,
      actionId,
      findingId: finding.id,
      findingCode: finding.code,
      domain: "mechanical",
      kind: "mechanical-adjust-position",
      title: `Reposition ${part.name}`,
      explanation: computed.explanation,
      stateFingerprint: computeAssemblyActionFingerprint(context),
      changes: [change],
      affectedPartIds: Array.from(
        new Set([part.id, ...(parentPart ? [parentPart.id] : []), ...childIds])
      ),
      affectedConnectionIds: parentConn ? [parentConn.id] : [],
      validation,
      isApplicable: validation.valid,
      preview,
      createdAtIso: new Date().toISOString(),
    };

    return proposal;
  },

  validateProposal(proposal, context) {
    const change = proposal.changes.find(
      (c): c is MechanicalPositionChange => c.kind === "part-position"
    );
    if (!change) {
      return {
        valid: false,
        issues: ["Proposal contains no mechanical position change."],
        warnings: [],
        blockingReason: "Malformed mechanical position proposal.",
      };
    }
    return validateMechanicalPositionChange(change, context);
  },

  applyProposal(
    proposal: EngineeringActionProposal,
    port: EngineeringActionMutationPort
  ): EngineeringActionApplyOutcome {
    const change = proposal.changes.find(
      (c): c is MechanicalPositionChange => c.kind === "part-position"
    );
    if (!change) {
      return { success: false, error: "Proposal missing part-position change." };
    }

    const context = port.getContext();
    const targetPart = context.parts.find((p) => p.id === change.partId);
    if (!targetPart) {
      return { success: false, error: `Part "${change.partId}" no longer exists.` };
    }

    return port.updatePartTransform(
      targetPart.id,
      [...change.afterPosition],
      [...targetPart.rotation]
    );
  },
};
