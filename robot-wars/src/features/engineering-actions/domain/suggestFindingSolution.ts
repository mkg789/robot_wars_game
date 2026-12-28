import {
  getElectricalCatalogueItem,
  resolvePartElectricalSpec,
  validateMotorReplacementElectricalCompatibility,
} from "../../electrical/electricalApi";
import {
  buildReplacementMotorPart,
  compileRobotPerformanceProfile,
  compileRobotStabilityProfile,
  generateMotorMountZones,
  motorCatalogue,
  prepareStructuralPartReplacement,
  realignMotorWheelConnections,
  structuralCatalogue,
  syncAssemblyTransforms,
  validateRobotAssembly,
  wheelCatalogue,
  type MotorCatalogueId,
} from "../../robot-builder/mechanicalApi";
import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import type {
  EngineeringAction,
  EngineeringActionContext,
  EngineeringFindingSolution,
  EngineeringRecommendedWorkspace,
} from "../types/engineeringActions.types";
import {
  defaultEngineeringActionRegistry,
  type EngineeringActionRegistry,
} from "./actionRegistry";
import { createDronePdbUpgradeRecommendation } from "./droneQuickFixActions";
import {
  isCatalogueStructuralPart,
  isCompatibleStructuralReplacement,
} from "./mechanicalMassAction";

function resolveRecommendedWorkspace(
  finding: EngineeringFinding
): EngineeringRecommendedWorkspace {
  if (finding.domain === "electrical") return "Electrical";
  if (finding.domain === "programming") return "Program Builder";
  if (finding.domain === "simulation") {
    if (finding.target?.instructionId) return "Program Builder";
    if (finding.code.includes("battery") || finding.code.includes("fuse") || finding.code.includes("electrical")) {
      return "Electrical";
    }
    return "Simulation";
  }
  return "Workshop";
}

function resolveAffectedTargets(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): readonly string[] {
  const targets: string[] = [];
  const seen = new Set<string>();
  const partsById = new Map(context.parts.map((p) => [p.id, p]));
  const elecConnsById = new Map(
    context.electricalConnections.map((c) => [c.id, c])
  );

  const pushUnique = (label: string) => {
    if (!seen.has(label)) {
      seen.add(label);
      targets.push(label);
    }
  };

  const partIds = [
    finding.target?.partId,
    finding.target?.relatedPartId,
    ...(finding.target?.affectedPartIds ?? []),
  ].filter((id): id is string => Boolean(id));

  for (const id of partIds) {
    const part = partsById.get(id);
    pushUnique(part ? `${part.name} (${part.type})` : id);
  }

  if (finding.target?.connectionId) {
    const elecConn = elecConnsById.get(finding.target.connectionId);
    if (elecConn) {
      const src = partsById.get(elecConn.sourcePartId)?.name ?? elecConn.sourcePartId;
      const dst = partsById.get(elecConn.targetPartId)?.name ?? elecConn.targetPartId;
      pushUnique(`Wire: ${src} → ${dst} (${elecConn.connectionType})`);
    } else {
      pushUnique(`Connection: ${finding.target.connectionId}`);
    }
  }

  if (finding.target?.interfaceId) {
    pushUnique(`Interface: ${finding.target.interfaceId}`);
  }
  if (finding.target?.pinId) {
    pushUnique(`Pin: ${finding.target.pinId}`);
  }
  if (finding.target?.instructionId) {
    const block = context.visualProgram?.instructions.find(
      (instr) => instr.id === finding.target?.instructionId
    );
    pushUnique(
      block
        ? `Instruction: ${block.kind} (${block.id})`
        : `Instruction: ${finding.target.instructionId}`
    );
  }
  if (finding.target?.sensorId) {
    pushUnique(`Sensor: ${finding.target.sensorId}`);
  }
  if (finding.target?.subsystem && targets.length === 0) {
    pushUnique(`Subsystem: ${finding.target.subsystem}`);
  }

  return targets;
}

function buildWhyItIsHappening(finding: EngineeringFinding): string {
  const parts: string[] = [];
  if (finding.conditionEvaluated) {
    parts.push(`Check triggered: ${finding.conditionEvaluated}.`);
  }
  if (finding.metrics) {
    const metricEntries = Object.entries(finding.metrics)
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(", ");
    if (metricEntries) {
      parts.push(`Measured values: ${metricEntries}.`);
    }
  }
  if (parts.length > 0) {
    return `${finding.explanation} ${parts.join(" ")}`;
  }
  return finding.explanation;
}

function buildManualSteps(
  finding: EngineeringFinding,
  workspace: EngineeringRecommendedWorkspace,
  affectedTargets: readonly string[]
): readonly string[] {
  const steps: string[] = [];
  const primaryTarget = affectedTargets[0] ?? "the highlighted subsystem";

  if (finding.correctiveAction) {
    steps.push(finding.correctiveAction);
  }

  if (finding.domain === "mechanical") {
    if (
      finding.code === "excessive-mass-for-drivetrain" ||
      finding.code === "heavy-mass-to-thrust-ratio"
    ) {
      steps.push(
        `Trim mass from the heaviest structural or payload contributor: ${primaryTarget}.`
      );
      steps.push(
        "Alternatively, verify traction assumptions and upgrade all powered motors symmetrically only when compatible wheels and mounting zones allow it."
      );
      steps.push(
        "Review the Quick Fix preview for exact total-mass and push-to-weight changes before approval."
      );
    } else if (
      finding.code === "motor-missing-wheel" ||
      finding.code === "wheel-unattached" ||
      finding.code === "drivetrain-invalid"
    ) {
      steps.push(
        `Open Workshop → Drivetrain / Wheels and mount or map ${primaryTarget} explicitly.`
      );
    } else if (finding.code === "missing-foundation") {
      steps.push("Select and confirm a chassis foundation in Workshop before adding parts.");
    } else if (
      finding.code === "component-overlap" ||
      finding.code === "tight-clearance"
    ) {
      steps.push(
        `Inspect ${primaryTarget} in Workshop Inspector and adjust coordinates or clearances to eliminate physical interference.`
      );
    } else {
      steps.push(`Open ${workspace} and inspect ${primaryTarget} in the Assembly Tree / Inspector.`);
    }
  } else if (finding.domain === "electrical") {
    if (finding.code === "electrical-wiring-missing") {
      steps.push(
        "Open Electrical Workspace and wire the battery power output, switches/fuses, motor drivers, motors, and common ground."
      );
    } else if (
      finding.code === "breadboard-high-current-load" ||
      finding.code === "jumper-wire-current-exceeded" ||
      (finding.code === "rail-current-exceeded" &&
        (finding.target?.partId?.includes("breadboard") ||
          primaryTarget.toLowerCase().includes("breadboard") ||
          primaryTarget.toLowerCase().includes("jumper")))
    ) {
      steps.push(
        `Replace ${primaryTarget} with a high-current power distribution board (elec-pdb-xt60, up to 40A) or barrier screw terminal block (elec-terminal-block, up to 20A) and use appropriately gauged wire.`
      );
    } else if (
      finding.code === "voltage-mismatch" ||
      finding.code === "current-limit-exceeded" ||
      finding.code === "rail-current-exceeded"
    ) {
      steps.push(
        `Open Electrical Workspace to inspect ${primaryTarget}, choose a matching voltage regulator/supply or higher-rated component, and verify connected wires.`
      );
    } else {
      steps.push(
        `Open Electrical Workspace to update wiring or verified specifications for ${primaryTarget}.`
      );
    }
  } else if (finding.domain === "programming") {
    steps.push(
      `Open Program Builder${finding.target?.instructionId ? ` and review instruction "${finding.target.instructionId}"` : " to inspect the highlighted logic block"}.`
    );
    if (
      finding.code.includes("sensor") ||
      finding.code.includes("ultrasonic") ||
      finding.code.includes("encoder") ||
      finding.code.includes("imu")
    ) {
      steps.push(
        "If the referenced sensor is missing or unwired, install it in Workshop and wire VCC/GND/signal lines in Electrical."
      );
    }
  } else {
    if (finding.origin === "runtime") {
      steps.push(
        "Reset the simulation session after adjusting speed limits, obstacle clearance, battery capacity, or controller routines."
      );
    } else {
      steps.push(
        "Resolve blocking hardware or electrical prerequisites in Workshop / Electrical, then restart Simulation."
      );
    }
  }

  return Array.from(new Set(steps));
}

function diagnoseMassActionUnavailability(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): string {
  const stability = compileRobotStabilityProfile(
    [...context.parts],
    [...context.connections],
    context.drivetrain
  );
  const performance = compileRobotPerformanceProfile(
    [...context.parts],
    [...context.connections],
    context.drivetrain,
    stability
  );

  if (
    performance.pushForceLimiter === "tire-traction" &&
    stability.wheelLoadDistribution.validity !== "valid"
  ) {
    return "Automatic fix is unavailable because push-to-weight relies on unverified tire traction and wheel normal-load assumptions; Robot Wars will not auto-modify drivetrain or structural hardware without verified load distribution.";
  }

  if (
    finding.verificationStatus === "unverified" ||
    performance.pushToWeightRatio === undefined
  ) {
    return "Automatic fix is unavailable because required component mass, drivetrain, or engineering specifications are unverified; Robot Wars will not guess parameters to auto-modify this assembly.";
  }

  // 1. Diagnose why structural replacement was unavailable
  const targetIds = new Set(
    [finding.target?.partId, ...(finding.target?.affectedPartIds ?? [])].filter(
      (id): id is string => Boolean(id)
    )
  );
  const nonDrivePool = context.parts.filter(
    (p) =>
      p.type !== "Wheel" &&
      p.type !== "Motor" &&
      (targetIds.size === 0 || targetIds.has(p.id))
  );
  const catalogueStructural = nonDrivePool.filter(isCatalogueStructuralPart);
  const nonReplaceable = nonDrivePool.filter((p) => !isCatalogueStructuralPart(p));

  let structuralReason: string;
  if (catalogueStructural.length === 0) {
    const customNames = nonReplaceable
      .filter((p) => !p.id.startsWith("foundation-"))
      .map((p) => p.name);
    const displayNames =
      customNames.length > 0
        ? customNames.slice(0, 2)
        : nonReplaceable.map((p) => p.name).slice(0, 2);
    structuralReason =
      displayNames.length > 0
        ? `heavy contributor(s) (${displayNames.join(", ")}) are custom, foundation, or non-catalogue parts that cannot be auto-replaced`
        : "no catalogue-backed structural part is available to trim mass";
  } else {
    let hasLighterCompatibleOption = false;
    let mountingBlocked = false;
    for (const part of catalogueStructural) {
      const currentMass = part.massKg ?? part.mass ?? 0;
      const lighterCompatible = structuralCatalogue.filter(
        (item) =>
          item.id !== part.structuralCatalogueId &&
          item.massKg < currentMass &&
          isCompatibleStructuralReplacement(part, item)
      );
      if (lighterCompatible.length > 0) {
        hasLighterCompatibleOption = true;
        for (const def of lighterCompatible) {
          const plan = prepareStructuralPartReplacement({
            originalPart: part,
            definition: def,
            parts: context.parts,
            connections: context.connections,
            foundation: context.foundation,
          });
          if (!plan.parentCompatible || plan.replacementImpact.brokenCount > 0) {
            mountingBlocked = true;
          }
        }
      }
    }
    const catNames = catalogueStructural.map((p) => p.name).slice(0, 2);
    if (!hasLighterCompatibleOption) {
      structuralReason = `installed catalogue structural part(s) (${catNames.join(", ")}) have no lighter compatible alternative in their structural category and role`;
    } else if (mountingBlocked) {
      structuralReason = `lighter compatible structural alternatives for ${catNames.join(", ")} were blocked by parent or child mounting compatibility`;
    } else {
      structuralReason = `lighter compatible structural alternatives for ${catNames.join(", ")} failed assembly validation or did not improve push-to-weight`;
    }
  }

  // 2. Diagnose why drivetrain motor replacement was unavailable
  let drivetrainReason: string;
  if (performance.pushForceLimiter === "tire-traction") {
    drivetrainReason =
      "drivetrain push force is limited by tire traction rather than motor torque, so upgrading motors cannot increase push-to-weight";
  } else {
    const motors = context.parts.filter(
      (p) =>
        p.type === "Motor" &&
        Boolean(p.mountingZoneId) &&
        Boolean(p.motorCatalogueId)
    );
    if (motors.length === 0) {
      drivetrainReason =
        "drivetrain motors are custom or lack standard catalogue mount zones for symmetric upgrade";
    } else {
      const currentMinTorque = Math.min(
        ...motors.map((m) => {
          const def = motorCatalogue.find((d) => d.id === m.motorCatalogueId);
          return m.mechanical?.stallTorqueNm ?? def?.torque ?? 0;
        })
      );
      const higherTorqueDefs = motorCatalogue.filter(
        (d) => (d.mechanical?.stallTorqueNm ?? d.torque) > currentMinTorque
      );

      if (higherTorqueDefs.length === 0) {
        drivetrainReason =
          "installed motors already provide the highest torque available in the motor catalogue";
      } else {
        const incompatibleWheelNames = new Set<string>();
        let zoneBlocked = false;
        let unverifiedReplacementSpecsBlocked = false;
        let electricalBlocked = false;
        let assemblyBlocked = false;
        const mountZones = context.foundation
          ? generateMotorMountZones(context.foundation)
          : [];
        const motorIds = new Set(motors.map((m) => m.id));

        for (const def of higherTorqueDefs) {
          const zonesOk = motors.every((m) => {
            const z = mountZones.find((item) => item.id === m.mountingZoneId);
            return Boolean(z?.accepts.includes(def.id as MotorCatalogueId));
          });
          if (!zonesOk) {
            zoneBlocked = true;
            continue;
          }

          let wheelsOk = true;
          for (const m of motors) {
            for (const conn of context.connections) {
              if (
                conn.type === "Motor-Wheel" &&
                (conn.parentId ?? conn.sourceId) === m.id
              ) {
                const wheel = context.parts.find(
                  (p) => p.id === (conn.childId ?? conn.targetId)
                );
                const wheelDef = wheel?.wheelCatalogueId
                  ? wheelCatalogue.find((w) => w.id === wheel.wheelCatalogueId)
                  : undefined;
                if (
                  !wheelDef ||
                  !wheelDef.compatibleMotorIds.includes(def.id)
                ) {
                  wheelsOk = false;
                  incompatibleWheelNames.add(wheel?.name ?? wheel?.id ?? "wheel");
                }
              }
            }
          }
          if (!wheelsOk) continue;

          const nextParts = context.parts.map((part) =>
            motorIds.has(part.id) && part.type === "Motor"
              ? buildReplacementMotorPart(part, def)
              : part
          );
          const nextConnections = realignMotorWheelConnections(
            nextParts,
            context.connections,
            motorIds
          );
          const syncedParts = syncAssemblyTransforms(nextParts, nextConnections);
          const elecCheck = validateMotorReplacementElectricalCompatibility({
            preParts: context.parts,
            postParts: syncedParts,
            motorIds,
            electricalConnections: context.electricalConnections,
          });
          if (!elecCheck.valid) {
            if (elecCheck.hasUnverifiedReplacementSpecs) {
              unverifiedReplacementSpecsBlocked = true;
            } else {
              electricalBlocked = true;
            }
            continue;
          }

          const report = validateRobotAssembly({
            parts: syncedParts,
            connections: nextConnections,
            foundation: context.foundation,
            drivetrain: context.drivetrain,
          });
          if (report.diagnostics.some((d) => d.severity === "error")) {
            assemblyBlocked = true;
          }
        }

        if (incompatibleWheelNames.size > 0) {
          drivetrainReason = `installed wheel(s) (${Array.from(incompatibleWheelNames).join(", ")}) are incompatible with higher-torque catalogue motors`;
        } else if (unverifiedReplacementSpecsBlocked && !electricalBlocked) {
          drivetrainReason =
            "installed motors are electrically wired, but available higher-torque catalogue motor replacements lack verified electrical voltage and current specifications, so electrical and driver compatibility cannot be verified automatically";
        } else if (electricalBlocked) {
          drivetrainReason =
            "upgrading to higher-torque catalogue motors violates verified electrical wiring compatibility or motor driver current limits";
        } else if (zoneBlocked) {
          drivetrainReason =
            "installed motor mounting zones do not accept higher-torque catalogue motors";
        } else if (assemblyBlocked) {
          drivetrainReason =
            "higher-torque catalogue motors fail mechanical clearance or assembly validation";
        } else {
          drivetrainReason =
            "no higher-torque catalogue motor increases push-to-weight after accounting for motor mass";
        }
      }
    }
  }

  return `Automatic fix is unavailable because ${drivetrainReason}, and ${structuralReason}.`;
}

function explainUnavailability(params: {
  readonly finding: EngineeringFinding;
  readonly context: EngineeringActionContext;
  readonly workspace: EngineeringRecommendedWorkspace;
  readonly allowAutomaticActions: boolean;
}): string {
  const { finding, context, workspace, allowAutomaticActions } = params;

  if (!allowAutomaticActions) {
    return "Automatic edits are disabled in Simulation view so live physics state is never altered unexpectedly. Apply fixes in Workshop or Electrical.";
  }

  if (finding.domain === "programming" || finding.domain === "simulation") {
    return `Automatic Quick Fix is currently restricted to safe mechanical and electrical hardware actions; update this issue in ${workspace}.`;
  }

  if (
    finding.code === "excessive-mass-for-drivetrain" ||
    finding.code === "heavy-mass-to-thrust-ratio"
  ) {
    return diagnoseMassActionUnavailability(finding, context);
  }

  if (finding.verificationStatus === "unverified") {
    return "Required component engineering or electrical specifications are missing/unverified; Robot Wars will not guess parameters to auto-modify this item.";
  }

  const targetPartId = finding.target?.partId;
  const targetPart = targetPartId
    ? context.parts.find((p) => p.id === targetPartId)
    : undefined;

  if (targetPart) {
    if (
      targetPart.id === "foundation-chassis" ||
      targetPart.id.startsWith("foundation-")
    ) {
      return `"${targetPart.name}" is part of the structural foundation anchor and is locked against automatic changes.`;
    }
    if (targetPart.type === "Motor" || targetPart.type === "Wheel") {
      return `"${targetPart.name}" is a drivetrain motor/wheel component; adjust drivetrain layout explicitly in Workshop.`;
    }
    if (
      finding.domain === "mechanical" &&
      (finding.code === "high-center-of-mass" ||
        finding.code === "off-center-com-bias" ||
        finding.code === "lateral-weight-imbalance")
    ) {
      const hasDriveChildren = context.connections.some((c) => {
        const pId = c.parentId ?? c.sourceId;
        const cId = c.childId ?? c.targetId;
        const child = context.parts.find((p) => p.id === cId);
        return (
          pId === targetPart.id &&
          (child?.type === "Motor" || child?.type === "Wheel")
        );
      });
      if (hasDriveChildren) {
        return `"${targetPart.name}" supports mounted drivetrain hardware and cannot be shifted automatically.`;
      }
      return `"${targetPart.name}" is already at the closest safe position within its mounting footprint; widen the wheel stance or adjust hardware layout manually.`;
    }
  }

  if (finding.domain === "electrical") {
    if (
      finding.code === "voltage-mismatch" ||
      finding.code === "current-limit-exceeded" ||
      finding.code === "rail-current-exceeded" ||
      finding.code === "breadboard-high-current-load" ||
      finding.code === "driver-peak-current-exceeded" ||
      finding.code === "rail-peak-current-demand" ||
      finding.code === "rail-current-headroom-tight"
    ) {
      const candidateParts = [
        finding.target?.partId,
        finding.target?.relatedPartId,
      ]
        .filter((id): id is string => Boolean(id))
        .map((id) => context.parts.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

      const hasCataloguePart = candidateParts.some((p) =>
        Boolean(p.electricalCatalogueId && getElectricalCatalogueItem(p.electricalCatalogueId))
      );
      if (!hasCataloguePart) {
        return "Affected part was not installed from the Electrical Catalogue or lacks a verified catalogue mapping for drop-in replacement.";
      }
      return "No drop-in replacement in the Electrical Catalogue solves this issue while preserving all existing wires and terminal mappings safely.";
    }

    if (finding.code === "missing-power-connection") {
      const targetSpec = targetPart
        ? resolvePartElectricalSpec(targetPart)
        : null;
      const inputCount =
        targetSpec?.interfaces.filter((i) => i.role === "power-input").length ??
        0;
      if (inputCount > 1) {
        return "Component exposes multiple power input interfaces; auto-wiring rejects ambiguous terminal selection.";
      }
      return "Either zero or multiple compatible power sources match this input; wire the intended supply rail manually in Electrical Workspace.";
    }

    if (finding.code === "missing-ground-reference") {
      return "Multiple or zero unambiguous ground reference terminals exist in the circuit; select the target ground bus manually.";
    }
  }

  return `No safe automatic fix handler covers "${finding.code}"; review the manual correction steps for ${workspace}.`;
}

export function suggestFindingSolution(params: {
  readonly finding: EngineeringFinding;
  readonly context: EngineeringActionContext;
  readonly registry?: EngineeringActionRegistry;
  readonly allowAutomaticActions?: boolean;
}): EngineeringFindingSolution {
  const {
    finding,
    context,
    registry = defaultEngineeringActionRegistry,
    allowAutomaticActions = true,
  } = params;

  const workspace = resolveRecommendedWorkspace(finding);
  const affectedTargets = resolveAffectedTargets(finding, context);
  const availableActions: readonly EngineeringAction[] =
    allowAutomaticActions && finding.kind !== "passed"
      ? registry.resolveActionsForFinding(finding, context)
      : [];

  if (finding.kind === "passed") {
    return {
      findingId: finding.id,
      findingCode: finding.code,
      domain: finding.domain,
      summary: `Passed verification: ${finding.title}`,
      whatIsWrong: "No defect detected — this engineering check passed.",
      whyItIsHappening: buildWhyItIsHappening(finding),
      impactOnRobot:
        finding.consequence ??
        "Verified subsystem behavior operates within expected limits.",
      recommendedCorrection: "No corrective action is needed.",
      manualSteps: [],
      affectedTargets,
      recommendedWorkspace: workspace,
      automationStatus: "informational-passed",
      availableActions: [],
    };
  }

  const hasAuto = availableActions.length > 0;
  const pdbUpgrade =
    finding.code === "drone-current-headroom-exceeded"
      ? createDronePdbUpgradeRecommendation(context)
      : null;
  const recommendedCorrection = hasAuto
    ? `Automatic Quick Fix available (${availableActions[0].title}). Review the Before/After preview before approving.${finding.correctiveAction ? ` Manual alternative: ${finding.correctiveAction}` : ""}`
    : pdbUpgrade
      ? pdbUpgrade.summary
      : finding.correctiveAction ??
        `Inspect ${affectedTargets[0] ?? "the affected component"} in ${workspace} and resolve the underlying configuration condition.`;
  const baseSteps = buildManualSteps(finding, workspace, affectedTargets);
  const manualSteps = pdbUpgrade ? [...pdbUpgrade.steps, ...baseSteps] : baseSteps;

  return {
    findingId: finding.id,
    findingCode: finding.code,
    domain: finding.domain,
    summary: hasAuto
      ? `Automatic fix ready for "${finding.title}"`
      : `Manual intervention needed for "${finding.title}"`,
    whatIsWrong: finding.title,
    whyItIsHappening: buildWhyItIsHappening(finding),
    impactOnRobot:
      finding.consequence ??
      "Unresolved diagnostics may degrade physical stability, electrical reliability, or control accuracy.",
    recommendedCorrection,
    manualSteps,
    affectedTargets,
    recommendedWorkspace: workspace,
    automationStatus: hasAuto ? "automatic-available" : "manual-only",
    ...(hasAuto
      ? {}
      : {
          unavailabilityReason: explainUnavailability({
            finding,
            context,
            workspace,
            allowAutomaticActions,
          }),
        }),
    availableActions,
  };
}
