import {
  getPoweredWheelAssemblies,
  resolveComponentMass,
  resolveWheelDimensions,
  type AssemblyDiagnostic,
  type AssemblyDiagnosticCode,
  type AssemblyMassResolution,
  type DrivetrainConfiguration,
  type FoundationConfig,
  type PoweredWheelAssembly,
  type RobotConnection,
  type RobotInertiaProfile,
  type RobotPart,
  type RobotPerformanceProfile,
  type RobotStabilityProfile,
} from "../../robot-builder/mechanicalApi";
import type { EngineeringFinding } from "../types/engineeringGuide.types";

/**
 * Engineering Guide mechanical advisor thresholds.
 * Chosen so balanced catalogue configurations stay clean while genuine geometric,
 * inertial, mass-distribution, and drivetrain bottlenecks are surfaced.
 */
export const MECHANICAL_ADVISOR_THRESHOLDS = {
  minTipAngleDegSuggestion: 25,
  minDrivenLoadFraction: 0.45,
  maxLateralLoadImbalance: 0.2,
  maxCgHeightToSupportSpanRatio: 0.65,
  maxComCentroidOffsetFraction: 0.3,
  minPushToWeightWarning: 0.15,
  minPushToWeightSuggestion: 0.22,
  minTractionExcessMultiplier: 1.25,
  minTopSpeedMpsSuggestion: 0.6,
  maxYawRateDegPerSecSuggestion: 450,
  maxYawGyrationToTrackRatio: 0.85,
  maxWheelDiameterAsymmetryFraction: 0.05,
} as const;

interface DiagnosticAdviceMetadata {
  readonly category: string;
  readonly consequence: string;
}

const DIAGNOSTIC_ADVICE_BY_CODE: Readonly<
  Partial<Record<AssemblyDiagnosticCode, DiagnosticAdviceMetadata>>
> = {
  "missing-foundation": {
    category: "Mounting",
    consequence:
      "Without a structural foundation, mounted components lack a valid ground frame and kinematic support chain.",
  },
  "foundation-unconfirmed": {
    category: "Mounting",
    consequence:
      "Unconfirmed foundation dimensions can invalidate downstream motor mount zones and wheel clearances.",
  },
  "invalid-dimension": {
    category: "Assembly Validation",
    consequence:
      "Invalid component dimensions distort collision boundaries, inertia, and physical clearance checks.",
  },
  "outside-foundation-bounds": {
    category: "Mounting",
    consequence:
      "Components overhanging or extending outside the foundation deck may lack structural support or collide in tight spaces.",
  },
  "below-ground": {
    category: "Stability",
    consequence:
      "Chassis or structural hardware sitting below ground contact datum drags against the floor and lifts drive wheels.",
  },
  "missing-parent": {
    category: "Mounting",
    consequence:
      "Broken parent attachment references leave components mechanically floating and out of sync during transforms.",
  },
  "circular-attachment": {
    category: "Mounting",
    consequence:
      "Cyclic attachment hierarchies prevent deterministic world transform resolution.",
  },
  "incompatible-interface": {
    category: "Mounting",
    consequence:
      "Incompatible mechanical interfaces or shaft/hub fits risk detachment, slip, or load-bearing failure.",
  },
  "unknown-compatibility": {
    category: "Mounting",
    consequence:
      "Unverified mounting metadata means physical fastener, bore, or bracket fit could not be confirmed.",
  },
  "unattached-part": {
    category: "Mounting",
    consequence:
      "Unattached hardware can shift or detach under impact and does not transfer loads to the foundation.",
  },
  "motor-missing-wheel": {
    category: "Mounting",
    consequence:
      "An uncoupled drive motor provides no tractive force to the ground.",
  },
  "motor-mount-issue": {
    category: "Mounting",
    consequence:
      "Inadequately anchored drive motors twist under reaction torque and misalign wheel shafts.",
  },
  "wheel-unattached": {
    category: "Mounting",
    consequence:
      "Wheels without motor shaft connections neither transmit drive torque nor join drivetrain control groups.",
  },
  "tight-clearance": {
    category: "Mounting",
    consequence:
      "Insufficient tire or sidewall clearance risks rubbing against adjacent tires or the chassis frame under deflection.",
  },
  "drivetrain-invalid": {
    category: "Performance",
    consequence:
      "Incomplete left/right drivetrain assignments prevent reliable differential steering and simulation compilation.",
  },
  "component-overlap": {
    category: "Mounting",
    consequence:
      "Overlapping solid envelopes indicate physical interference that prevents assembly without modification.",
  },
  "procedural-foundation-invalid": {
    category: "Mounting",
    consequence:
      "Invalid procedural frame geometry breaks motor mount placement and structural load paths.",
  },
  "mounting-pattern-invalid": {
    category: "Mounting",
    consequence:
      "Invalid bolt/slot mounting patterns prevent reliable fastener alignment.",
  },
  "imported-mesh-invalid": {
    category: "Assembly Validation",
    consequence:
      "Invalid imported STL geometry cannot produce trustworthy bounds, collision proxies, or inertia.",
  },
  "imported-mesh-open": {
    category: "Assembly Validation",
    consequence:
      "Non-watertight imported meshes rely on bounding approximations for volume and mass properties.",
  },
  "unit-ambiguity": {
    category: "Assembly Validation",
    consequence:
      "Unconfirmed STL import units can scale mass, inertia, and dimensions by 10x–1000x.",
  },
  "unknown-engineering-property": {
    category: "Mass & CoM",
    consequence:
      "Missing engineering specs force fallback estimates in stability, inertia, and performance models.",
  },
  "missing-collision-proxy": {
    category: "Assembly Validation",
    consequence:
      "Missing collision proxies degrade physics contact accuracy for custom structural meshes.",
  },
};

export function resolveDiagnosticAdviceMetadata(
  diag: AssemblyDiagnostic
): DiagnosticAdviceMetadata {
  const mapped = DIAGNOSTIC_ADVICE_BY_CODE[diag.code];
  if (mapped) {
    return mapped;
  }
  return {
    category:
      diag.subsystem === "wheelsAndDrivetrain"
        ? "Performance"
        : "Assembly Validation",
    consequence:
      "Assembly diagnostics indicate a mechanical condition that should be inspected before testing.",
  };
}

interface ResolvedWeightedPart {
  readonly part: RobotPart;
  readonly massKg: number;
}

function resolveWeightedParts(
  parts: readonly RobotPart[]
): readonly ResolvedWeightedPart[] {
  const weighted: ResolvedWeightedPart[] = [];
  for (const part of parts) {
    const res = resolveComponentMass(part);
    if (res.isValid && res.massKg > 0) {
      weighted.push({ part, massKg: res.massKg });
    }
  }
  return weighted;
}

function formatPartShareList(
  items: readonly { readonly name: string; readonly massKg: number }[],
  totalMassKg: number
): string {
  return items
    .map((item) => {
      const pct = totalMassKg > 0 ? (item.massKg / totalMassKg) * 100 : 0;
      return `${item.name} (${item.massKg.toFixed(2)} kg, ${pct.toFixed(0)}%)`;
    })
    .join(", ");
}

function findAllHeavyContributors(
  weightedParts: readonly ResolvedWeightedPart[],
  totalMassKg: number
): readonly ResolvedWeightedPart[] {
  if (totalMassKg <= 0) {
    return [];
  }
  // Prefer payload/structural/battery/controller contributors first, then all parts.
  const nonDrive = weightedParts.filter(
    (item) => item.part.type !== "Wheel" && item.part.type !== "Motor"
  );
  const pool = nonDrive.length > 0 ? nonDrive : weightedParts;
  return [...pool].sort(
    (a, b) => b.massKg - a.massKg || a.part.id.localeCompare(b.part.id)
  );
}

function findNarrowestTippingDirection(
  stabilityProfile: RobotStabilityProfile
): { readonly label: string; readonly angleDeg: number } | null {
  const candidates: { readonly label: string; readonly angle?: number }[] = [
    { label: "forward", angle: stabilityProfile.forwardTipAngleDeg },
    { label: "backward", angle: stabilityProfile.backwardTipAngleDeg },
    { label: "left", angle: stabilityProfile.leftTipAngleDeg },
    { label: "right", angle: stabilityProfile.rightTipAngleDeg },
  ];

  let best: { readonly label: string; readonly angleDeg: number } | null = null;
  for (const candidate of candidates) {
    if (
      candidate.angle !== undefined &&
      Number.isFinite(candidate.angle) &&
      (best === null || candidate.angle < best.angleDeg)
    ) {
      best = { label: candidate.label, angleDeg: candidate.angle };
    }
  }
  return best;
}

export function evaluateMechanicalStabilityAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly stabilityProfile: RobotStabilityProfile;
  readonly performanceProfile: RobotPerformanceProfile;
}): readonly EngineeringFinding[] {
  const { parts, stabilityProfile, performanceProfile } = params;
  if (parts.length === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const weightedParts = resolveWeightedParts(parts);

  // 1. Low static tipping angle suggestion on otherwise statically stable builds
  if (
    stabilityProfile.stabilityStatus === "stable" &&
    stabilityProfile.validity === "valid" &&
    stabilityProfile.minTipAngleDeg !== undefined &&
    Number.isFinite(stabilityProfile.minTipAngleDeg) &&
    stabilityProfile.minTipAngleDeg <
      MECHANICAL_ADVISOR_THRESHOLDS.minTipAngleDegSuggestion
  ) {
    const narrowest = findNarrowestTippingDirection(stabilityProfile);
    const directionHint = narrowest
      ? ` Weakest tipping edge: ${narrowest.label} (${narrowest.angleDeg.toFixed(1)} deg).`
      : "";
    findings.push({
      id: "mech:advisor:low-tipping-angle",
      code: "low-static-tipping-angle",
      domain: "mechanical",
      kind: "suggestion",
      verificationStatus: "verified",
      category: "Stability",
      title: "Low static tipping angle margin",
      explanation: `Minimum static tipping angle is ${stabilityProfile.minTipAngleDeg.toFixed(1)} deg (CoM height ${stabilityProfile.centerOfMass.heightAboveGroundM.toFixed(3)} m).${directionHint}`,
      consequence:
        "Hard acceleration, braking, tight cornering, or arena slopes can unload wheels and cause dynamic rollover.",
      correctiveAction:
        "Widen the wheel track or wheelbase, or mount heavy batteries and plates lower on the chassis.",
      metrics: {
        minTipAngleDeg: Number(stabilityProfile.minTipAngleDeg.toFixed(2)),
        heightAboveGroundM: Number(
          stabilityProfile.centerOfMass.heightAboveGroundM.toFixed(3)
        ),
      },
      target: { subsystem: "wheelsAndDrivetrain" },
    });
  }

  // 2. Driven-wheel normal load & lateral symmetry (requires valid wheel load distribution)
  const loads = stabilityProfile.wheelLoadDistribution;
  if (
    loads.validity === "valid" &&
    loads.perWheelLoads.length >= 2 &&
    performanceProfile.drivenWheelCount > 0
  ) {
    if (
      loads.drivenLoadFraction > 0 &&
      loads.drivenLoadFraction <
        MECHANICAL_ADVISOR_THRESHOLDS.minDrivenLoadFraction
    ) {
      findings.push({
        id: "mech:advisor:low-driven-load",
        code: "low-driven-wheel-load",
        domain: "mechanical",
        kind: "suggestion",
        verificationStatus: "verified",
        category: "Stability",
        title: "Driven wheels carry low share of robot weight",
        explanation: `Driven wheels support ${(loads.drivenLoadFraction * 100).toFixed(1)}% of total weight (${loads.drivenMassEquivalentKg.toFixed(2)} of ${loads.totalMassKg.toFixed(2)} kg), leaving the majority on passive support.`,
        consequence:
          "Available tire traction caps push force and acceleration below drivetrain potential.",
        correctiveAction:
          "Shift the battery or heavy structural payload longitudinally toward the driven axle.",
        metrics: {
          drivenLoadFraction: Number(loads.drivenLoadFraction.toFixed(3)),
        },
        target: { subsystem: "wheelsAndDrivetrain" },
      });
    }

    if (
      loads.leftLoadFraction !== undefined &&
      loads.rightLoadFraction !== undefined &&
      Math.abs(loads.leftLoadFraction - loads.rightLoadFraction) >
        MECHANICAL_ADVISOR_THRESHOLDS.maxLateralLoadImbalance
    ) {
      const centroidZ = stabilityProfile.supportPolygon.centroid.z;
      const offCenterPart = [...weightedParts]
        .filter((item) => item.part.type !== "Wheel")
        .sort(
          (a, b) =>
            Math.abs(b.part.position[2] - centroidZ) * b.massKg -
              Math.abs(a.part.position[2] - centroidZ) * a.massKg ||
            a.part.id.localeCompare(b.part.id)
        )[0];

      const imbalancePct =
        Math.abs(loads.leftLoadFraction - loads.rightLoadFraction) * 100;
      const heavierSide =
        loads.leftLoadFraction > loads.rightLoadFraction ? "left" : "right";
      findings.push({
        id: "mech:advisor:lateral-load-imbalance",
        code: "lateral-weight-imbalance",
        domain: "mechanical",
        kind: "suggestion",
        verificationStatus: "verified",
        category: "Stability",
        title: `Lateral weight imbalance favors ${heavierSide} side`,
        explanation: `Left/right static normal load split is ${(loads.leftLoadFraction * 100).toFixed(0)}% / ${(loads.rightLoadFraction * 100).toFixed(0)}% (${imbalancePct.toFixed(0)}% delta).`,
        consequence:
          "Uneven left/right traction induces steering drift under hard acceleration and lowers roll margin on the heavier side.",
        correctiveAction: offCenterPart
          ? `Recenter ${offCenterPart.part.name} closer to Z = 0 or counterbalance opposite mass.`
          : "Re-center off-axis components laterally across the chassis centerline.",
        metrics: {
          leftLoadFraction: Number(loads.leftLoadFraction.toFixed(3)),
          rightLoadFraction: Number(loads.rightLoadFraction.toFixed(3)),
        },
        target: offCenterPart
          ? { partId: offCenterPart.part.id, subsystem: "wheelsAndDrivetrain" }
          : { subsystem: "wheelsAndDrivetrain" },
      });
    }
  }

  return findings;
}

export function evaluateMechanicalMassAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly massResolution: AssemblyMassResolution;
  readonly stabilityProfile: RobotStabilityProfile;
  readonly performanceProfile: RobotPerformanceProfile;
}): readonly EngineeringFinding[] {
  const { parts, massResolution, stabilityProfile, performanceProfile } =
    params;
  if (parts.length === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const weightedParts = resolveWeightedParts(parts);

  // 1. Explicit unverified notice if any component mass is missing/invalid alongside valid parts
  if (
    massResolution.invalidComponents.length > 0 &&
    massResolution.validComponents.length > 0
  ) {
    findings.push({
      id: "mech:advisor:mass-partial-unverified",
      code: "com-and-mass-partial",
      domain: "mechanical",
      kind: "info",
      verificationStatus: "unverified",
      category: "Mass & CoM",
      title: "Mass distribution and CoM rely on partial component mass",
      explanation: `${massResolution.invalidComponents.length} component(s) lack valid positive mass, so total mass (${massResolution.totalMassKg.toFixed(2)} kg), CoM, and acceleration figures are incomplete.`,
      consequence:
        "Stability margins and drivetrain push-to-weight estimates may shift significantly once missing component masses are specified.",
      correctiveAction:
        "Assign valid positive massKg values to every flagged component in the assembly.",
      metrics: {
        invalidMassCount: massResolution.invalidComponents.length,
        resolvedMassKg: Number(massResolution.totalMassKg.toFixed(3)),
      },
    });
    return findings;
  }

  if (
    massResolution.invalidComponents.length > 0 ||
    massResolution.totalMassKg <= 0
  ) {
    return findings;
  }

  const totalMassKg = massResolution.totalMassKg;
  const com = stabilityProfile.centerOfMass;
  const polygon = stabilityProfile.supportPolygon;

  // 2. High center of mass relative to narrowest wheel support span
  if (
    polygon.validity === "valid" &&
    polygon.areaM2 > 0 &&
    com.validity !== "unsupported" &&
    com.heightAboveGroundM > 0
  ) {
    const spanX = polygon.boundingBox.maxX - polygon.boundingBox.minX;
    const spanZ = polygon.boundingBox.maxZ - polygon.boundingBox.minZ;
    const minSpan = Math.min(spanX, spanZ);

    if (minSpan > 0.02) {
      const ratio = com.heightAboveGroundM / minSpan;
      if (
        ratio > MECHANICAL_ADVISOR_THRESHOLDS.maxCgHeightToSupportSpanRatio
      ) {
        const topElevated = weightedParts
          .filter((item) => item.part.position[1] > com.y)
          .sort(
            (a, b) =>
              (b.part.position[1] - com.y) * b.massKg -
                (a.part.position[1] - com.y) * a.massKg ||
              a.part.id.localeCompare(b.part.id)
          )
          .slice(0, 2);

        const contributorList =
          topElevated.length > 0
            ? ` Primary upper-mass contributors: ${formatPartShareList(
                topElevated.map((item) => ({
                  name: item.part.name,
                  massKg: item.massKg,
                })),
                totalMassKg
              )}.`
            : "";

        findings.push({
          id: "mech:advisor:high-com",
          code: "high-center-of-mass",
          domain: "mechanical",
          kind: "warning",
          verificationStatus: "verified",
          category: "Mass & CoM",
          title: "High center of mass relative to wheel footprint",
          explanation: `CoM sits ${com.heightAboveGroundM.toFixed(3)} m above ground across a ${minSpan.toFixed(3)} m minimum support span (ratio ${ratio.toFixed(2)}).${contributorList}`,
          consequence:
            "High CoM increases longitudinal and lateral weight transfer under braking and cornering, raising rollover risk.",
          correctiveAction:
            topElevated.length > 0
              ? `Lower ${topElevated.map((i) => i.part.name).join(" and ")} closer to the foundation deck, or widen the wheel stance.`
              : "Lower upper-deck hardware closer to the foundation chassis or widen wheel spacing.",
          metrics: {
            comHeightM: Number(com.heightAboveGroundM.toFixed(3)),
            minSupportSpanM: Number(minSpan.toFixed(3)),
            heightToSpanRatio: Number(ratio.toFixed(2)),
          },
          target: topElevated[0]
            ? { partId: topElevated[0].part.id }
            : { subsystem: "wheelsAndDrivetrain" },
        });
      }
    }

    // 3. Off-center CoM bias within a statically stable support polygon
    if (stabilityProfile.stabilityStatus === "stable") {
      const halfX = (polygon.boundingBox.maxX - polygon.boundingBox.minX) * 0.5;
      const halfZ = (polygon.boundingBox.maxZ - polygon.boundingBox.minZ) * 0.5;
      const offsetX = com.x - polygon.centroid.x;
      const offsetZ = com.z - polygon.centroid.z;
      const normX = halfX > 0.01 ? Math.abs(offsetX) / halfX : 0;
      const normZ = halfZ > 0.01 ? Math.abs(offsetZ) / halfZ : 0;
      const maxNormOffset = Math.max(normX, normZ);

      if (
        maxNormOffset >
        MECHANICAL_ADVISOR_THRESHOLDS.maxComCentroidOffsetFraction
      ) {
        const dominantAxis = normX >= normZ ? "x" : "z";
        const centroidCoord =
          dominantAxis === "x" ? polygon.centroid.x : polygon.centroid.z;
        const axisIdx = dominantAxis === "x" ? 0 : 2;
        const directionText =
          dominantAxis === "x"
            ? offsetX >= 0
              ? "forward"
              : "rearward"
            : offsetZ >= 0
              ? "left"
              : "right";

        const offCenterContributor = [...weightedParts]
          .filter((item) => item.part.type !== "Wheel")
          .sort(
            (a, b) =>
              Math.abs(b.part.position[axisIdx] - centroidCoord) * b.massKg -
                Math.abs(a.part.position[axisIdx] - centroidCoord) * a.massKg ||
              a.part.id.localeCompare(b.part.id)
          )[0];

        findings.push({
          id: "mech:advisor:off-center-com",
          code: "off-center-com-bias",
          domain: "mechanical",
          kind: "suggestion",
          verificationStatus: "verified",
          category: "Mass & CoM",
          title: `Center of mass shifted ${directionText} of support centroid`,
          explanation: `CoM is displaced ${(maxNormOffset * 100).toFixed(0)}% of the half-span ${directionText} from the support polygon center.${offCenterContributor ? ` Primary mass contributor: ${offCenterContributor.part.name} (${offCenterContributor.massKg.toFixed(2)} kg).` : ""}`,
          consequence:
            "Asymmetric mass placement reduces tipping margin and traction symmetry on the lightly loaded side.",
          correctiveAction: offCenterContributor
            ? `Shift ${offCenterContributor.part.name} toward the support center to balance wheel reactions.`
            : "Reposition heavy battery or structural components closer to the support polygon centroid.",
          metrics: {
            normalizedComOffset: Number(maxNormOffset.toFixed(2)),
          },
          target: offCenterContributor
            ? { partId: offCenterContributor.part.id }
            : { subsystem: "wheelsAndDrivetrain" },
        });
      }
    }
  }

  // 4. Excessive total mass relative to available drivetrain push force
  if (
    performanceProfile.drivenWheelCount > 0 &&
    performanceProfile.pushToWeightRatio !== undefined &&
    Number.isFinite(performanceProfile.pushToWeightRatio)
  ) {
    const pwr = performanceProfile.pushToWeightRatio;
    const isWarning =
      pwr < MECHANICAL_ADVISOR_THRESHOLDS.minPushToWeightWarning;
    const isSuggestion =
      !isWarning &&
      pwr < MECHANICAL_ADVISOR_THRESHOLDS.minPushToWeightSuggestion;

    if (isWarning || isSuggestion) {
      const allContributors = findAllHeavyContributors(
        weightedParts,
        totalMassKg
      );
      const primaryContributors = allContributors.slice(0, 2);
      const contributorSummary =
        primaryContributors.length > 0
          ? ` Heaviest contributors: ${formatPartShareList(
              primaryContributors.map((item) => ({
                name: item.part.name,
                massKg: item.massKg,
              })),
              totalMassKg
            )}.`
          : "";

      const isTractionAssumptionUnverified =
        performanceProfile.pushForceLimiter === "tire-traction" &&
        stabilityProfile.wheelLoadDistribution.validity !== "valid";

      findings.push({
        id: "mech:advisor:excessive-mass-for-drivetrain",
        code: isWarning
          ? "excessive-mass-for-drivetrain"
          : "heavy-mass-to-thrust-ratio",
        domain: "mechanical",
        kind: isWarning ? "warning" : "suggestion",
        verificationStatus: isTractionAssumptionUnverified
          ? "unverified"
          : "verified",
        category: "Mass & CoM",
        title: isWarning
          ? "Assembly mass is excessive for installed drivetrain thrust"
          : "Heavy assembly reduces drivetrain acceleration reserve",
        explanation: `Total mass is ${totalMassKg.toFixed(2)} kg with a theoretical push-to-weight ratio of ${pwr.toFixed(2)}${performanceProfile.maxAccelerationMps2 !== undefined ? ` (${performanceProfile.maxAccelerationMps2.toFixed(2)} m/s² max acceleration)` : ""}.${contributorSummary}`,
        consequence:
          "Low push-to-weight ratio causes sluggish acceleration, weak pushing force, and stalled starts on ramps or high-friction floors.",
        correctiveAction:
          primaryContributors.length > 0
            ? `Trim weight from ${primaryContributors.map((c) => c.part.name).join(" / ")}, upgrade to higher-torque motors, or reduce wheel diameter.`
            : "Reduce structural mass or upgrade to higher-torque drive motors.",
        metrics: {
          totalMassKg: Number(totalMassKg.toFixed(3)),
          pushToWeightRatio: Number(pwr.toFixed(3)),
        },
        target: allContributors[0]
          ? {
              partId: allContributors[0].part.id,
              affectedPartIds: allContributors.map((c) => c.part.id),
            }
          : { subsystem: "wheelsAndDrivetrain" },
      });
    }
  }

  return findings;
}

export function evaluateMechanicalMountingAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly foundation: FoundationConfig | null;
  readonly drivetrain: DrivetrainConfiguration | null;
  readonly assemblyDiagnostics: readonly AssemblyDiagnostic[];
  readonly poweredAssemblies?: readonly PoweredWheelAssembly[];
}): readonly EngineeringFinding[] {
  const {
    parts,
    connections,
    foundation,
    drivetrain,
    assemblyDiagnostics,
    poweredAssemblies: precomputedPoweredAssemblies,
  } = params;
  if (parts.length === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const hasDrivetrainDiag = assemblyDiagnostics.some(
    (d) => d.code === "drivetrain-invalid"
  );
  const poweredAssemblies =
    precomputedPoweredAssemblies ??
    getPoweredWheelAssemblies(parts, connections, foundation);

  // 1. Powered wheel assemblies mounted on motors but left outside active drivetrain mapping
  if (drivetrain && !hasDrivetrainDiag && poweredAssemblies.length > 0) {
    const assignedWheelIds = new Set<string>();
    for (const side of ["left", "right"] as const) {
      for (const assignment of drivetrain[side]) {
        if (assignment?.wheelId) {
          assignedWheelIds.add(assignment.wheelId);
        }
      }
    }

    if (assignedWheelIds.size > 0) {
      const unassigned = poweredAssemblies.filter(
        (assembly) => !assignedWheelIds.has(assembly.wheel.id)
      );
      for (const assembly of unassigned) {
        findings.push({
          id: `mech:advisor:unassigned-powered-wheel:${assembly.wheel.id}`,
          code: "unassigned-powered-wheel",
          domain: "mechanical",
          kind: "suggestion",
          verificationStatus: "verified",
          category: "Mounting",
          title: `Mounted drive wheel "${assembly.wheel.name}" is excluded from drivetrain`,
          explanation: `${assembly.wheel.name} is coupled to ${assembly.motor.name}, but is not mapped to any left or right drivetrain slot.`,
          consequence:
            "This motor-wheel pair will receive no differential-drive commands and may drag or sit idle during simulation.",
          correctiveAction:
            "Assign this motor-wheel pair in Step 7 (Drivetrain) or switch between 2WD and 4WD mapping.",
          target: {
            partId: assembly.wheel.id,
            relatedPartId: assembly.motor.id,
            subsystem: "wheelsAndDrivetrain",
          },
        });
      }
    }
  }

  // 2. Driven wheel diameter asymmetry between active drivetrain channels
  if (drivetrain) {
    const partsById = new Map(parts.map((part) => [part.id, part]));
    const drivenWheels: { readonly part: RobotPart; readonly diameterM: number }[] =
      [];

    for (const side of ["left", "right"] as const) {
      for (const assignment of drivetrain[side]) {
        if (!assignment) continue;
        const wheel = partsById.get(assignment.wheelId);
        if (!wheel) continue;
        const dims = resolveWheelDimensions(wheel);
        if (dims.isValid && dims.diameterM > 0 && Number.isFinite(dims.diameterM)) {
          drivenWheels.push({ part: wheel, diameterM: dims.diameterM });
        }
      }
    }

    if (drivenWheels.length >= 2) {
      let minWheel = drivenWheels[0];
      let maxWheel = drivenWheels[0];
      for (const item of drivenWheels) {
        if (item.diameterM < minWheel.diameterM) minWheel = item;
        if (item.diameterM > maxWheel.diameterM) maxWheel = item;
      }

      if (
        maxWheel.diameterM > 0 &&
        maxWheel.diameterM - minWheel.diameterM >
          maxWheel.diameterM *
            MECHANICAL_ADVISOR_THRESHOLDS.maxWheelDiameterAsymmetryFraction
      ) {
        findings.push({
          id: "mech:advisor:wheel-diameter-asymmetry",
          code: "drivetrain-wheel-diameter-asymmetry",
          domain: "mechanical",
          kind: "warning",
          verificationStatus: "verified",
          category: "Mounting",
          title: "Mismatched driven wheel diameters",
          explanation: `Assigned drive wheels differ in diameter (${(minWheel.diameterM * 100).toFixed(1)} cm on ${minWheel.part.name} vs ${(maxWheel.diameterM * 100).toFixed(1)} cm on ${maxWheel.part.name}).`,
          consequence:
            "Matching motor RPMs will produce unequal surface speeds and chassis pitch/roll tilt, causing the robot to pull off course.",
          correctiveAction:
            "Use identical wheel diameters across all driven left and right drivetrain positions.",
          metrics: {
            minWheelDiameterCm: Number((minWheel.diameterM * 100).toFixed(2)),
            maxWheelDiameterCm: Number((maxWheel.diameterM * 100).toFixed(2)),
          },
          target: {
            partId: minWheel.part.id,
            relatedPartId: maxWheel.part.id,
            subsystem: "wheelsAndDrivetrain",
          },
        });
      }
    }
  }

  return findings;
}

export function evaluateMechanicalPerformanceAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly massResolution: AssemblyMassResolution;
  readonly stabilityProfile: RobotStabilityProfile;
  readonly performanceProfile: RobotPerformanceProfile;
  readonly inertiaProfile: RobotInertiaProfile;
}): readonly EngineeringFinding[] {
  const {
    parts,
    massResolution,
    stabilityProfile,
    performanceProfile,
    inertiaProfile,
  } = params;
  if (parts.length === 0 || performanceProfile.drivenWheelCount === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];

  // 1. Missing kinematic inputs (never fabricate speed or push capability)
  if (
    performanceProfile.topSpeedMps === undefined ||
    performanceProfile.motorLimitedPushForceN === undefined
  ) {
    findings.push({
      id: "mech:advisor:performance-incomplete",
      code: "performance-specs-incomplete",
      domain: "mechanical",
      kind: "info",
      verificationStatus: "unverified",
      category: "Performance",
      title: "Drivetrain performance metrics are incomplete",
      explanation:
        "Top speed or motor push force could not be verified because one or more driven motors lack RPM/stall torque or valid wheel dimensions.",
      consequence:
        "Acceleration, top speed, and torque-vs-traction bottleneck assessments remain unverified.",
      correctiveAction:
        "Verify no-load RPM, stall torque, and wheel diameters on all driven motor-wheel assemblies.",
      target: { subsystem: "wheelsAndDrivetrain" },
    });
  }

  // 2. Significant excess motor torque lost to tire slip
  if (
    performanceProfile.pushForceLimiter === "tire-traction" &&
    performanceProfile.motorLimitedPushForceN !== undefined &&
    performanceProfile.tractionLimitedPushForceN !== undefined &&
    performanceProfile.tractionLimitedPushForceN > 0 &&
    performanceProfile.motorLimitedPushForceN >
      performanceProfile.tractionLimitedPushForceN *
        MECHANICAL_ADVISOR_THRESHOLDS.minTractionExcessMultiplier
  ) {
    const tractionUnverified =
      stabilityProfile.wheelLoadDistribution.validity !== "valid";
    findings.push({
      id: "mech:advisor:traction-limited",
      code: "traction-limited-push-force",
      domain: "mechanical",
      kind: "suggestion",
      verificationStatus: tractionUnverified ? "unverified" : "verified",
      category: "Performance",
      title: "Drivetrain push force is limited by tire traction",
      explanation: `Motor stall force (${performanceProfile.motorLimitedPushForceN.toFixed(1)} N) exceeds estimated tire traction (${performanceProfile.tractionLimitedPushForceN.toFixed(1)} N), capping effective push at ${performanceProfile.theoreticalPushForceN?.toFixed(1) ?? performanceProfile.tractionLimitedPushForceN.toFixed(1)} N.`,
      consequence:
        "Peak motor torque will spin the tires rather than accelerating or pushing opponents harder.",
      correctiveAction:
        "Switch to higher-grip tires, place more weight over driven wheels (or use 4WD), or trade unused torque for higher wheel speed.",
      metrics: {
        motorLimitedPushForceN: Number(
          performanceProfile.motorLimitedPushForceN.toFixed(2)
        ),
        tractionLimitedPushForceN: Number(
          performanceProfile.tractionLimitedPushForceN.toFixed(2)
        ),
      },
      target: { subsystem: "wheelsAndDrivetrain" },
    });
  }

  // 3. Very low theoretical linear top speed
  if (
    performanceProfile.topSpeedMps !== undefined &&
    Number.isFinite(performanceProfile.topSpeedMps) &&
    performanceProfile.topSpeedMps <
      MECHANICAL_ADVISOR_THRESHOLDS.minTopSpeedMpsSuggestion
  ) {
    findings.push({
      id: "mech:advisor:low-top-speed",
      code: "low-drivetrain-top-speed",
      domain: "mechanical",
      kind: "suggestion",
      verificationStatus: "verified",
      category: "Performance",
      title: "Low theoretical drivetrain top speed",
      explanation: `Calculated zero-slip top speed is ${performanceProfile.topSpeedMps.toFixed(2)} m/s (${(performanceProfile.topSpeedKmh ?? performanceProfile.topSpeedMps * 3.6).toFixed(1)} km/h).`,
      consequence:
        "Slow arena travel reduces agility when closing distance or escaping attacks.",
      correctiveAction:
        "Select higher-RPM drive motors or larger-diameter wheels.",
      metrics: {
        topSpeedMps: Number(performanceProfile.topSpeedMps.toFixed(2)),
      },
      target: { subsystem: "wheelsAndDrivetrain" },
    });
  }

  // 4. Excessively high theoretical spin yaw rate
  if (
    performanceProfile.maxYawRateDegPerSec !== undefined &&
    Number.isFinite(performanceProfile.maxYawRateDegPerSec) &&
    performanceProfile.maxYawRateDegPerSec >
      MECHANICAL_ADVISOR_THRESHOLDS.maxYawRateDegPerSecSuggestion
  ) {
    findings.push({
      id: "mech:advisor:excessive-yaw-rate",
      code: "excessive-spin-yaw-rate",
      domain: "mechanical",
      kind: "suggestion",
      verificationStatus: "verified",
      category: "Performance",
      title: "High theoretical spin yaw rate",
      explanation: `Ideal spin-turn rate reaches ${performanceProfile.maxYawRateDegPerSec.toFixed(0)} deg/s across a ${performanceProfile.trackWidthM?.toFixed(2) ?? "?"} m wheel track.`,
      consequence:
        "Very high angular responsiveness can make manual steering twitchy and induce lateral weight shift in fast turns.",
      correctiveAction:
        "Widen the wheel track spacing or scale down angular turn authority in control routines.",
      metrics: {
        maxYawRateDegPerSec: Number(
          performanceProfile.maxYawRateDegPerSec.toFixed(1)
        ),
      },
      target: { subsystem: "wheelsAndDrivetrain" },
    });
  }

  // 5. High yaw rotational inertia relative to wheel track lever arm
  if (
    massResolution.invalidComponents.length === 0 &&
    inertiaProfile.validity !== "unsupported" &&
    inertiaProfile.validity !== "invalid" &&
    inertiaProfile.totalMassKg > 0 &&
    performanceProfile.trackWidthM !== undefined &&
    performanceProfile.trackWidthM > 0.02
  ) {
    const ky = inertiaProfile.radiiOfGyration.ky;
    const ratio = ky / performanceProfile.trackWidthM;
    if (ratio > MECHANICAL_ADVISOR_THRESHOLDS.maxYawGyrationToTrackRatio) {
      const hasApprox = inertiaProfile.componentInertias.some(
        (c) => c.isApproximated
      );
      const com = inertiaProfile.centerOfMass;
      const weightedParts = resolveWeightedParts(parts);
      const outboardPart = [...weightedParts]
        .filter((item) => item.part.type !== "Wheel")
        .sort((a, b) => {
          const distSqB =
            (b.part.position[0] - com.x) ** 2 + (b.part.position[2] - com.z) ** 2;
          const distSqA =
            (a.part.position[0] - com.x) ** 2 + (a.part.position[2] - com.z) ** 2;
          return (
            distSqB * b.massKg - distSqA * a.massKg ||
            a.part.id.localeCompare(b.part.id)
          );
        })[0];

      findings.push({
        id: "mech:advisor:high-yaw-inertia",
        code: "high-yaw-rotational-inertia",
        domain: "mechanical",
        kind: "suggestion",
        verificationStatus: hasApprox ? "unverified" : "verified",
        category: "Performance",
        title: "High yaw rotational inertia relative to track width",
        explanation: `Yaw radius of gyration (${ky.toFixed(2)} m) is high relative to track width (${performanceProfile.trackWidthM.toFixed(2)} m; Iyy = ${inertiaProfile.bodyMomentsOfInertia.iyy.toFixed(3)} kg*m^2).`,
        consequence:
          "Mass spread far from the turning center resists yaw acceleration and causes sluggish turn entry and overshoot.",
        correctiveAction: outboardPart
          ? `Move ${outboardPart.part.name} closer to the assembly center of mass or widen wheel track.`
          : "Pack heavy components closer to the robot center of mass or widen the wheel track.",
        metrics: {
          yawRadiusOfGyrationM: Number(ky.toFixed(3)),
          trackWidthM: Number(performanceProfile.trackWidthM.toFixed(3)),
        },
        target: outboardPart
          ? { partId: outboardPart.part.id, subsystem: "wheelsAndDrivetrain" }
          : { subsystem: "wheelsAndDrivetrain" },
      });
    }
  }

  return findings;
}
