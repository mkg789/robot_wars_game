import {
  resolveDirectedPowerEndpoints,
  resolvePartElectricalSpec,
  type ElectricalComponentSpec,
  type ElectricalConnection,
  type ElectricalDiagnostic,
  type ElectricalValidationReport,
} from "../../electrical/electricalApi";
import type { RobotPart } from "../../robot-builder/mechanicalApi";
import type { EngineeringFinding } from "../types/engineeringGuide.types";

export const ELECTRICAL_ADVISOR_THRESHOLDS = {
  railCurrentHeadroomSuggestionRatio: 0.8,
  railCurrentHeadroomWarningRatio: 0.95,
  unregulatedVoltageHeadroomV: 0.2,
  regulatorDropoutHeadroomV: 0.3,
} as const;

interface ElectricalAdviceMetadata {
  readonly category: string;
  readonly consequence: string;
}

const ELECTRICAL_ADVICE_BY_CODE: Readonly<
  Record<string, ElectricalAdviceMetadata>
> = {
  "voltage-mismatch": {
    category: "Electrical Compatibility",
    consequence:
      "Voltage outside a component's rated window can permanently damage electronics (overvoltage) or prevent startup and brown out under load (undervoltage).",
  },
  "pass-through-overvoltage": {
    category: "Power Distribution",
    consequence:
      "Unregulated pass-through hardware forwards full battery peak voltage to downstream logic/actuators, risking thermal breakdown.",
  },
  "regulator-input-out-of-range": {
    category: "Power Distribution",
    consequence:
      "Operating outside a regulator's input/dropout envelope causes output voltage droop or device thermal/overvoltage damage.",
  },
  "buck-boost-polarity-fault": {
    category: "Power Distribution",
    consequence:
      "A step-up boost stage cannot regulate an input higher than its target output, forwarding excessive voltage downstream.",
  },
  "rail-current-exceeded": {
    category: "Power Distribution",
    consequence:
      "Combined load draw exceeds rail capacity, risking fuse trips, wire overheating, voltage collapse, or brownouts.",
  },
  "regulator-overload": {
    category: "Power Distribution",
    consequence:
      "Overloaded voltage regulators enter thermal limiting or shutdown, dropping power to controllers and sensors mid-run.",
  },
  "current-limit-exceeded": {
    category: "Electrical Compatibility",
    consequence:
      "Consumer demand exceeds upstream output continuous rating, risking connector heating, voltage sag, or driver fault.",
  },
  "missing-ground-reference": {
    category: "Wiring & Grounding",
    consequence:
      "Without a closed common ground return path, current cannot circulate and logic/power signals float unpredictably.",
  },
  "missing-power-connection": {
    category: "Wiring & Grounding",
    consequence:
      "Unpowered active components remain inert during simulation and control execution.",
  },
  "pin-conflict": {
    category: "Wiring & Grounding",
    consequence:
      "Sharing a dedicated non-bus pin across multiple wires causes electrical contention and corrupted signals.",
  },
  "multi-driver-conflict": {
    category: "Electrical Compatibility",
    consequence:
      "Multiple active outputs driving one node create short-circuit contention across driver stages.",
  },
  "invalid-signal-direction": {
    category: "Electrical Compatibility",
    consequence:
      "Mismatched signal or power directions prevent valid data flow or create output-to-output contention.",
  },
  "signal-protocol-mismatch": {
    category: "Electrical Compatibility",
    consequence:
      "Incompatible logic or bus protocols prevent controllers, drivers, and sensors from communicating.",
  },
  "connector-mismatch": {
    category: "Wiring & Grounding",
    consequence:
      "Mismatched physical connectors require adapters or re-termination before physical assembly.",
  },
  "missing-electrical-spec": {
    category: "Electrical Compatibility",
    consequence:
      "Missing electrical ratings prevent verifying safe voltage, current, and pin compatibility margins.",
  },
  "switch-open": {
    category: "Power Distribution",
    consequence:
      "An open inline switch isolates downstream branches from battery power.",
  },
  "fuse-tripped": {
    category: "Power Distribution",
    consequence:
      "A tripped overcurrent fuse cuts off power to all downstream consumers on that branch.",
  },
  "missing-upstream-source": {
    category: "Power Distribution",
    consequence:
      "Passive buses and regulators without an upstream power source deliver zero voltage.",
  },
  "missing-component": {
    category: "Wiring & Grounding",
    consequence:
      "Dangling connection endpoints reference removed hardware and break circuit topology checks.",
  },
  "missing-interface": {
    category: "Wiring & Grounding",
    consequence:
      "Missing interface definitions prevent verifying electrical pin and voltage compatibility.",
  },
  "missing-pin": {
    category: "Wiring & Grounding",
    consequence:
      "Missing pin assignments prevent validating per-pin current and signal routing.",
  },
  "self-connection": {
    category: "Wiring & Grounding",
    consequence:
      "Wiring a component interface back onto itself can short rails or create invalid loops.",
  },
  "duplicate-connection": {
    category: "Wiring & Grounding",
    consequence:
      "Redundant parallel wire records clutter schematics and double-count pin usage.",
  },
  "incompatible-interfaces": {
    category: "Electrical Compatibility",
    consequence:
      "Incompatible interface roles or ratings prevent reliable power or signal transfer.",
  },
  "breadboard-high-current-load": {
    category: "Power Distribution",
    consequence:
      "Solderless breadboard spring clips overheat, drop voltage, or melt above ~1.0A continuous or under motor stall currents.",
  },
  "breadboard-vibration-retention": {
    category: "Wiring & Grounding",
    consequence:
      "Mobile/combat robot vibration can dislodge friction-fit breadboard jumpers, causing intermittent shorts or resets.",
  },
  "jumper-wire-current-exceeded": {
    category: "Wiring & Grounding",
    consequence:
      "26–28 AWG Dupont jumper leads heat up and drop excessive voltage above ~2.0A continuous.",
  },
};

export interface ConnectivityGuidanceEntry {
  readonly id: string;
  readonly category: "component" | "connector";
  readonly summary: string;
  readonly safeLimitNote: string;
  readonly bestPractice: string;
}

export const CONNECTIVITY_AND_CONNECTOR_GUIDANCE: Readonly<
  Record<string, ConnectivityGuidanceEntry>
> = {
  "elec-xt60-adapter": {
    id: "elec-xt60-adapter",
    category: "component",
    summary: "Passive XT60-to-screw-terminal transition adapter.",
    safeLimitNote: "Rated up to 30A / 60V DC continuous.",
    bestPractice:
      "Verify positive/negative polarity before tightening terminals; never bypass fuse/switch protection on LiPo packs.",
  },
  "elec-passive-pullup": {
    id: "elec-passive-pullup",
    category: "component",
    summary: "Passive 4.7kΩ I2C pull-up and signal conditioning network.",
    safeLimitNote: "Signal bus only (1.8–5.5V logic); not for power distribution.",
    bestPractice:
      "Match pull-up voltage strictly to the lowest logic rail on the shared I2C bus (3.3V vs 5V) to avoid damaging 3.3V MCUs.",
  },
  "elec-terminal-block": {
    id: "elec-terminal-block",
    category: "component",
    summary: "4-position barrier-strip screw terminal for common GND or +V bus.",
    safeLimitNote: "Rated up to 20A / 48V DC continuous.",
    bestPractice:
      "Terminate stranded wires with insulated ferrules or fork lugs, torque clamp screws firmly, and shield exposed +V bars with an insulating cover.",
  },
  "elec-jumper-wires": {
    id: "elec-jumper-wires",
    category: "component",
    summary: "2.54mm Dupont jumper ribbon harness for low-current logic/signal.",
    safeLimitNote: "Typical safe limit ~1–2A depending on gauge (26–28 AWG) and plating.",
    bestPractice:
      "Use standard color coding (red +V, black GND, yellow/orange PWM, blue/green I2C/data), bundle parallel leads, and add strain relief.",
  },
  "elec-breadboard-170": {
    id: "elec-breadboard-170",
    category: "component",
    summary: "Mini 17-row solderless breadboard (a–e / f–j) with NO side power rails.",
    safeLimitNote: "Typical spring-clip safe guideline ~1.0A continuous.",
    bestPractice:
      "Use for compact sensor/logic breakouts only; choose elec-breadboard-400 if dual red/blue + / - edge power rails are needed.",
  },
  "elec-breadboard-400": {
    id: "elec-breadboard-400",
    category: "component",
    summary: "Half-size 30-row solderless breadboard with dual red (+) / blue (-) power rails.",
    safeLimitNote: "Typical rail guideline ~1.0A continuous; no motor/stall loads.",
    bestPractice:
      "Migrate power distribution to elec-pdb-xt60 or elec-terminal-block for >1.0A, motors, or high-vibration mobile robots.",
  },
  xt60: {
    id: "xt60",
    category: "connector",
    summary: "Polarized high-current yellow nylon battery/PDB connector.",
    safeLimitNote: "Typically 30–60A continuous depending on wire gauge and solder joint.",
    bestPractice: "Use heat-shrink over solder cups and inspect pin tension regularly.",
  },
  "jst-xh": {
    id: "jst-xh",
    category: "connector",
    summary: "2.5mm pitch polarized balance/signal connector (2S–6S LiPo taps).",
    safeLimitNote: "Low-current (~3A max per contact); balance/sensing only.",
    bestPractice: "Never draw main drivetrain current through a JST-XH balance plug.",
  },
  "dupont-header": {
    id: "dupont-header",
    category: "connector",
    summary: "0.1 in (2.54mm) unlatched friction-fit pin header.",
    safeLimitNote: "Typically ~1–2A per pin; low mechanical retention.",
    bestPractice: "Secure with hot-glue/tape or upgrade to latching JST/screw terminals for mobile builds.",
  },
  "jr-3pin": {
    id: "jr-3pin",
    category: "connector",
    summary: "Standard 3-pin servo plug (GND / +5–6V / PWM signal).",
    safeLimitNote: "Low-to-moderate current; check polarity stripe (brown/black = GND).",
    bestPractice: "Route servo power from a dedicated 5–6V BEC/buck rail rather than MCU 5V pins.",
  },
  ferrule: {
    id: "ferrule",
    category: "connector",
    summary: "Crimped bootlace sleeve for stranded wire inside screw terminals.",
    safeLimitNote: "Matches wire AWG and terminal strip ampacity.",
    bestPractice: "Prevents stray whisker shorts and cold-flow loosening under screw cages.",
  },
  "solder-pad": {
    id: "solder-pad",
    category: "connector",
    summary: "Direct copper-clad PCB landing pad (PDB, ESC, or motor leads).",
    safeLimitNote: "Highest current & vibration reliability when properly wetted.",
    bestPractice: "Pre-tin pads, use strain relief, and insulate exposed high-current joints.",
  },
};

export function isSolderlessBreadboardPart(part: RobotPart): boolean {
  return (
    part.electricalCatalogueId === "elec-breadboard-170" ||
    part.electricalCatalogueId === "elec-breadboard-400" ||
    part.id === "elec-breadboard-170" ||
    part.id === "elec-breadboard-400"
  );
}

export function isJumperHarnessPart(part: RobotPart): boolean {
  return (
    part.electricalCatalogueId === "elec-jumper-wires" ||
    part.id === "elec-jumper-wires"
  );
}

export function resolveElectricalDiagnosticMetadata(
  diag: ElectricalDiagnostic
): ElectricalAdviceMetadata {
  return (
    ELECTRICAL_ADVICE_BY_CODE[diag.code] ?? {
      category: "Electrical Compatibility",
      consequence:
        "Electrical diagnostic indicates an issue that affects power safety, compatibility, or reliability.",
    }
  );
}

function buildSpecLookup(parts: readonly RobotPart[]) {
  const partsById = new Map<string, RobotPart>();
  const specsByPartId = new Map<string, ElectricalComponentSpec>();

  for (const part of parts) {
    partsById.set(part.id, part);
    const spec = resolvePartElectricalSpec(part);
    if (spec) {
      specsByPartId.set(part.id, spec);
    }
  }

  return { partsById, specsByPartId };
}

function resolveConsumerNominalDrawA(spec: ElectricalComponentSpec): number | undefined {
  const inIf = spec.interfaces.find((i) => i.role === "power-input");
  return (
    inIf?.currentSpec?.nominalA ??
    inIf?.currentSpec?.maxContinuousA ??
    spec.motorSpec?.ratedCurrentA ??
    spec.controllerSpec?.idleCurrentA
  );
}

function resolveConsumerPeakDrawA(spec: ElectricalComponentSpec): number | undefined {
  const inIf = spec.interfaces.find((i) => i.role === "power-input");
  return (
    inIf?.currentSpec?.peakOrStallA ??
    spec.motorSpec?.stallCurrentA ??
    inIf?.currentSpec?.maxContinuousA ??
    inIf?.currentSpec?.nominalA ??
    spec.controllerSpec?.idleCurrentA
  );
}

function formatConsumerContributors(
  consumerPartIds: readonly string[],
  partsById: ReadonlyMap<string, RobotPart>,
  specsByPartId: ReadonlyMap<string, ElectricalComponentSpec>,
  mode: "nominal" | "peak"
): {
  readonly summary: string;
  readonly primaryConsumerId?: string;
} {
  const weighted = consumerPartIds
    .map((id) => {
      const part = partsById.get(id);
      const spec = specsByPartId.get(id);
      if (!part || !spec) return null;
      const drawA =
        mode === "peak"
          ? resolveConsumerPeakDrawA(spec)
          : resolveConsumerNominalDrawA(spec);
      return {
        id,
        name: part.name,
        drawA: drawA ?? 0,
        hasDraw: drawA !== undefined,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.drawA - a.drawA || a.id.localeCompare(b.id));

  if (weighted.length === 0) {
    return { summary: "" };
  }

  const summary = weighted
    .slice(0, 3)
    .map((item) =>
      item.hasDraw ? `${item.name} (${item.drawA.toFixed(2)}A)` : item.name
    )
    .join(", ");

  return {
    summary,
    primaryConsumerId: weighted[0]?.id,
  };
}

export function evaluatePowerDistributionAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly report: ElectricalValidationReport;
}): readonly EngineeringFinding[] {
  const { parts, electricalConnections, report } = params;
  const powerAnalysis = report.powerAnalysis;
  if (!powerAnalysis || electricalConnections.length === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const { partsById, specsByPartId } = buildSpecLookup(parts);

  const hasOverloadDiagForRail = new Set(
    report.diagnostics
      .filter(
        (d) =>
          d.code === "rail-current-exceeded" ||
          d.code === "regulator-overload" ||
          d.code === "current-limit-exceeded"
      )
      .map((d) => `${d.partId ?? ""}:${d.interfaceId ?? ""}`)
  );
  const hasCurrentExceededOnSource = new Set(
    report.diagnostics
      .filter((d) => d.code === "current-limit-exceeded" && d.partId)
      .map((d) => d.partId!)
  );

  for (const rail of powerAnalysis.rails) {
    const sourcePart = partsById.get(rail.sourcePartId);
    const sourceSpec = specsByPartId.get(rail.sourcePartId);
    if (!sourcePart || !sourceSpec) continue;

    const category =
      rail.kind === "source-bus" ? "Battery & Supply" : "Power Distribution";

    // 3b. Solderless breadboard motor / high-current load & vibration retention guidance
    if (isSolderlessBreadboardPart(sourcePart)) {
      const feedsMotorOrDriver = rail.consumerPartIds.some((cid) => {
        const cSpec = specsByPartId.get(cid);
        return (
          cSpec?.componentType === "motor" ||
          cSpec?.componentType === "motor-driver"
        );
      });
      if (feedsMotorOrDriver || rail.totalKnownLoadA > 1.0) {
        const reasonParts: string[] = [];
        if (feedsMotorOrDriver) {
          reasonParts.push("feeds a motor or motor driver path");
        }
        if (rail.totalKnownLoadA > 1.0) {
          reasonParts.push(
            `carries ${rail.totalKnownLoadA.toFixed(2)}A continuous (above ~1.0A breadboard guideline)`
          );
        }
        findings.push({
          id: `elec:advisor:breadboard-load:${rail.railId}`,
          code: "breadboard-high-current-load",
          domain: "electrical",
          kind: "warning",
          verificationStatus: rail.hasUnknownLoadCurrent
            ? "unverified"
            : "verified",
          category: "Power Distribution",
          title: `High-current / motor load on solderless breadboard (${sourcePart.name})`,
          explanation: `${sourcePart.name} ${reasonParts.join(" and ")}. Solderless spring clips are intended for <=1.0A prototyping, not motor drive or main power distribution.`,
          consequence:
            ELECTRICAL_ADVICE_BY_CODE["breadboard-high-current-load"].consequence,
          correctiveAction:
            "Replace the solderless breadboard with elec-pdb-xt60 (up to 40A) or elec-terminal-block (up to 20A) for power distribution.",
          target: {
            partId: sourcePart.id,
            interfaceId: rail.sourceInterfaceId,
          },
        });
      }

      findings.push({
        id: `elec:advisor:breadboard-retention:${sourcePart.id}`,
        code: "breadboard-vibration-retention",
        domain: "electrical",
        kind: "suggestion",
        verificationStatus: "verified",
        category: "Wiring & Grounding",
        title: `Prototype retention advisory (${sourcePart.name})`,
        explanation:
          "Solderless breadboards use friction-fit spring clips that can loosen under mobile or combat robot vibration.",
        consequence:
          ELECTRICAL_ADVICE_BY_CODE["breadboard-vibration-retention"].consequence,
        correctiveAction:
          "Use the breadboard for benchtop testing, then migrate final wiring to soldered perfboard, PCB, locking connectors, or elec-terminal-block / elec-pdb-xt60.",
        target: {
          partId: sourcePart.id,
        },
      });
    }

    // 1. Tight continuous current headroom (80%+ without duplicating overload diagnostics)
    if (
      rail.maxContinuousCurrentA !== undefined &&
      rail.maxContinuousCurrentA > 0 &&
      rail.totalKnownLoadA > 0 &&
      rail.totalKnownLoadA <= rail.maxContinuousCurrentA &&
      !hasOverloadDiagForRail.has(rail.railId)
    ) {
      const ratio = rail.totalKnownLoadA / rail.maxContinuousCurrentA;
      if (
        ratio >= ELECTRICAL_ADVISOR_THRESHOLDS.railCurrentHeadroomSuggestionRatio
      ) {
        const isWarning =
          ratio >= ELECTRICAL_ADVISOR_THRESHOLDS.railCurrentHeadroomWarningRatio;
        const contributors = formatConsumerContributors(
          rail.consumerPartIds,
          partsById,
          specsByPartId,
          "nominal"
        );
        findings.push({
          id: `elec:advisor:rail-headroom:${rail.railId}`,
          code: "rail-current-headroom-tight",
          domain: "electrical",
          kind: isWarning ? "warning" : "suggestion",
          verificationStatus: rail.hasUnknownLoadCurrent
            ? "unverified"
            : "verified",
          category,
          title: `Tight current headroom on ${rail.label}`,
          explanation: `Known continuous draw is ${rail.totalKnownLoadA.toFixed(2)}A of ${rail.maxContinuousCurrentA.toFixed(2)}A (${(ratio * 100).toFixed(0)}% utilization)${rail.hasUnknownLoadCurrent ? " plus unverified consumer loads" : ""}.${contributors.summary ? ` Contributors: ${contributors.summary}.` : ""}`,
          consequence:
            "Operating near continuous current limits leaves little margin for motor stalls, startup inrush, or thermal derating.",
          correctiveAction:
            "Distribute heavy loads onto a higher-rated supply rail or separate PDB/regulator channel.",
          metrics: {
            totalKnownLoadA: rail.totalKnownLoadA,
            maxContinuousCurrentA: rail.maxContinuousCurrentA,
            utilizationPct: Number((ratio * 100).toFixed(1)),
          },
          target: {
            partId: rail.sourcePartId,
            interfaceId: rail.sourceInterfaceId,
            relatedPartId: contributors.primaryConsumerId,
          },
        });
      }
    }

    // 2. Combined consumer peak/stall current exceeds rail capacity
    if (
      rail.consumerPartIds.length >= 2 &&
      !rail.hasUnknownLoadCurrent &&
      !hasOverloadDiagForRail.has(rail.railId) &&
      !hasCurrentExceededOnSource.has(rail.sourcePartId)
    ) {
      const sourceIface = sourceSpec.interfaces.find(
        (i) => i.interfaceId === rail.sourceInterfaceId
      );
      const supplyPeakOrContA =
        sourceIface?.currentSpec?.peakOrStallA ??
        sourceSpec.batterySpec?.peakDischargeA ??
        sourceSpec.driverOrRegulatorSpec?.peakCurrentA ??
        rail.maxContinuousCurrentA;

      if (supplyPeakOrContA !== undefined && supplyPeakOrContA > 0) {
        let totalPeakA = 0;
        let allHavePeak = true;
        for (const consumerId of rail.consumerPartIds) {
          const cSpec = specsByPartId.get(consumerId);
          const peakA = cSpec ? resolveConsumerPeakDrawA(cSpec) : undefined;
          if (peakA === undefined) {
            allHavePeak = false;
            break;
          }
          totalPeakA += peakA;
        }

        if (allHavePeak && totalPeakA > supplyPeakOrContA) {
          const contributors = formatConsumerContributors(
            rail.consumerPartIds,
            partsById,
            specsByPartId,
            "peak"
          );
          findings.push({
            id: `elec:advisor:rail-peak:${rail.railId}`,
            code: "rail-peak-current-demand",
            domain: "electrical",
            kind: "warning",
            verificationStatus: "verified",
            category,
            title: `Combined peak/stall draw exceeds ${rail.label} capacity`,
            explanation: `Combined peak consumer demand (${totalPeakA.toFixed(2)}A) exceeds ${sourcePart.name}'s ${supplyPeakOrContA.toFixed(2)}A limit.${contributors.summary ? ` Contributors: ${contributors.summary}.` : ""}`,
            consequence:
              "Simultaneous stall or startup surge across consumers can depress rail voltage, trip fuses, or trigger regulator overcurrent foldback.",
            correctiveAction:
              "Upgrade supply peak/continuous current capacity or split motors/actuators across independent rails.",
            metrics: {
              combinedPeakA: Number(totalPeakA.toFixed(2)),
              supplyLimitA: supplyPeakOrContA,
            },
            target: {
              partId: rail.sourcePartId,
              interfaceId: rail.sourceInterfaceId,
              relatedPartId: contributors.primaryConsumerId,
            },
          });
        }
      }
    }
  }

  // 3. Unregulated low-voltage sag headroom (< 0.2V above minimum consumer rating)
  const partsWithVoltageFault = new Set(
    report.diagnostics
      .filter(
        (d) =>
          (d.code === "voltage-mismatch" ||
            d.code === "pass-through-overvoltage" ||
            d.code === "regulator-input-out-of-range") &&
          d.partId
      )
      .map((d) => d.partId!)
  );

  for (const [partId, cState] of Object.entries(powerAnalysis.consumerStates)) {
    if (partsWithVoltageFault.has(partId) || cState.hasPathFault) continue;
    const delivered = cState.deliveredVoltageV;
    if (
      !delivered ||
      delivered.minV === undefined ||
      delivered.maxV === undefined ||
      delivered.minV >= delivered.maxV - 0.01
    ) {
      // Skip tightly regulated flat rails (e.g. 5.0V == 5.0V).
      continue;
    }

    const part = partsById.get(partId);
    const spec = specsByPartId.get(partId);
    if (!part || !spec) continue;
    const inIface = spec.interfaces.find((i) => i.role === "power-input");
    const minRatingV =
      inIface?.voltageSpec?.minV ??
      spec.motorSpec?.minVoltageV ??
      spec.controllerSpec?.inputVoltageRangeV?.minV ??
      spec.driverOrRegulatorSpec?.inputVoltageRangeV?.minV;
    if (minRatingV === undefined) continue;

    const marginV = delivered.minV - minRatingV;
    if (
      marginV >= -0.05 &&
      marginV < ELECTRICAL_ADVISOR_THRESHOLDS.unregulatedVoltageHeadroomV
    ) {
      findings.push({
        id: `elec:advisor:sag-headroom:${partId}`,
        code: "voltage-sag-headroom-tight",
        domain: "electrical",
        kind: "suggestion",
        verificationStatus:
          spec.provenance.method === "unknown" ? "unverified" : "verified",
        category: "Power Distribution",
        title: `Tight low-voltage headroom on ${part.name}`,
        explanation: `Unregulated minimum bus voltage (${delivered.minV.toFixed(2)}V) sits only ${Math.max(0, marginV).toFixed(2)}V above ${part.name}'s minimum input (${minRatingV.toFixed(2)}V).`,
        consequence:
          "Battery internal-resistance voltage drop during peak drive bursts may dip below minimum threshold and cause brownouts.",
        correctiveAction:
          "Add voltage regulation or choose a higher minimum-voltage battery pack.",
        metrics: {
          deliveredMinV: delivered.minV,
          consumerMinV: minRatingV,
        },
        target: {
          partId,
          interfaceId: inIface?.interfaceId,
        },
      });
    }
  }

  // 3c. Jumper-wire harness current check (>2.0A continuous on any upstream/downstream rail)
  for (const part of parts) {
    if (!isJumperHarnessPart(part)) continue;
    const touchesHighCurrentRail = powerAnalysis.rails.some((rail) => {
      if (rail.totalKnownLoadA <= 2.0) return false;
      if (rail.sourcePartId === part.id) return true;
      if (rail.consumerPartIds.includes(part.id)) return true;
      return electricalConnections.some(
        (c) =>
          (c.sourcePartId === part.id &&
            (c.targetPartId === rail.sourcePartId ||
              rail.consumerPartIds.includes(c.targetPartId))) ||
          (c.targetPartId === part.id &&
            (c.sourcePartId === rail.sourcePartId ||
              rail.consumerPartIds.includes(c.sourcePartId)))
      );
    });
    if (touchesHighCurrentRail) {
      findings.push({
        id: `elec:advisor:jumper-current:${part.id}`,
        code: "jumper-wire-current-exceeded",
        domain: "electrical",
        kind: "warning",
        verificationStatus: "verified",
        category: "Wiring & Grounding",
        title: `Jumper harness ${part.name} in high-current path (>2.0A)`,
        explanation:
          "A connected power rail carries more than 2.0A continuous. Standard 26–28 AWG Dupont jumper wires are intended for low-current signal or <=2A logic paths.",
        consequence:
          ELECTRICAL_ADVICE_BY_CODE["jumper-wire-current-exceeded"].consequence,
        correctiveAction:
          "Replace jumper leads on power paths with thicker silicone wire (e.g. 16–18 AWG), elec-xt60-adapter, elec-terminal-block, or elec-pdb-xt60.",
        target: {
          partId: part.id,
        },
      });
    }
  }

  return findings;
}

export function evaluateBatterySupplyAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly report: ElectricalValidationReport;
}): readonly EngineeringFinding[] {
  const { parts, electricalConnections, report } = params;
  if (parts.length === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const { partsById, specsByPartId } = buildSpecLookup(parts);
  const batteries = [...specsByPartId.entries()].filter(
    ([, spec]) => spec.componentType === "battery"
  );

  // 1. Missing battery source when electrical hardware/wiring is present
  if (
    batteries.length === 0 &&
    (electricalConnections.length > 0 || specsByPartId.size > 0)
  ) {
    findings.push({
      id: "elec:advisor:missing-battery",
      code: "missing-battery-source",
      domain: "electrical",
      kind: "warning",
      verificationStatus: "verified",
      category: "Battery & Supply",
      title: "No battery power source installed",
      explanation:
        "Electrical components are present, but no battery source is installed to energize the power architecture.",
      consequence:
        "Power rails cannot be energized and system voltage/discharge capacity cannot be established.",
      correctiveAction:
        "Install a compatible battery in the Battery stage or Electrical catalogue.",
    });
    return findings;
  }

  // 2. Surface missing battery continuous/burst discharge specification on active batteries
  const activeSourceIds = new Set(
    report.powerAnalysis?.rails.map((r) => r.sourcePartId) ?? []
  );

  for (const [batId, batSpec] of batteries) {
    const batPart = partsById.get(batId);
    if (!batPart) continue;

    const alreadyFlaggedSpec = report.diagnostics.some(
      (d) => d.partId === batId && d.code === "missing-electrical-spec"
    );

    const batOutIface = batSpec.interfaces.find(
      (i) => i.role === "power-output" || i.role === "power-bidirectional"
    );
    const hasContinuousDischarge =
      !batSpec.unknownFields.includes("maxContinuousDischargeA") &&
      (batSpec.batterySpec?.maxContinuousDischargeA !== undefined ||
        batOutIface?.currentSpec?.maxContinuousA !== undefined);

    if (
      !hasContinuousDischarge &&
      !alreadyFlaggedSpec &&
      (activeSourceIds.has(batId) || electricalConnections.length > 0)
    ) {
      findings.push({
        id: `elec:advisor:battery-discharge-unverified:${batId}`,
        code: "battery-discharge-unverified",
        domain: "electrical",
        kind: "info",
        verificationStatus: "unverified",
        category: "Battery & Supply",
        title: `Discharge current rating unverified on ${batPart.name}`,
        explanation: `${batPart.name} lacks a verified continuous/peak C-rating discharge specification, so total supply current margin cannot be certified.`,
        consequence:
          "High motor/actuator loads could exceed the pack's real continuous discharge limit and overheat cells or collapse terminal voltage.",
        correctiveAction:
          "Specify verified continuous and peak discharge current ratings (or C-rating) for this battery.",
        target: { partId: batId },
      });
    }
  }

  return findings;
}

export function evaluateMotorAndDriverCompatibilityAdvice(params: {
  readonly parts: readonly RobotPart[];
  readonly electricalConnections: readonly ElectricalConnection[];
  readonly report: ElectricalValidationReport;
}): readonly EngineeringFinding[] {
  const { parts, electricalConnections, report } = params;
  if (parts.length === 0) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const { partsById, specsByPartId } = buildSpecLookup(parts);

  const connectionsWithMissingSpec = new Set(
    report.diagnostics
      .filter((d) => d.code === "missing-electrical-spec" && d.connectionId)
      .map((d) => d.connectionId!)
  );

  const driversWithSignalInput = new Set<string>();
  const driversWithPowerOutput = new Set<string>();

  for (const conn of electricalConnections) {
    const srcPart = partsById.get(conn.sourcePartId);
    const dstPart = partsById.get(conn.targetPartId);
    const srcSpec = srcPart ? specsByPartId.get(srcPart.id) : undefined;
    const dstSpec = dstPart ? specsByPartId.get(dstPart.id) : undefined;
    if (!srcPart || !dstPart || !srcSpec || !dstSpec) continue;

    const srcIface = srcSpec.interfaces.find(
      (i) => i.interfaceId === conn.sourceInterfaceId
    );
    const dstIface = dstSpec.interfaces.find(
      (i) => i.interfaceId === conn.targetInterfaceId
    );
    if (!srcIface || !dstIface) continue;

    if (
      conn.connectionType === "signal" ||
      srcIface.role.startsWith("signal") ||
      dstIface.role.startsWith("signal")
    ) {
      if (srcSpec.componentType === "motor-driver") {
        driversWithSignalInput.add(srcPart.id);
      }
      if (dstSpec.componentType === "motor-driver") {
        driversWithSignalInput.add(dstPart.id);
      }
    }

    const directed = resolveDirectedPowerEndpoints({
      connection: conn,
      sourceComponent: srcSpec,
      sourceInterface: srcIface,
      targetComponent: dstSpec,
      targetInterface: dstIface,
    });
    if (!directed) continue;

    const supplyPart = directed.wasReversed ? dstPart : srcPart;
    const supplySpec = directed.wasReversed ? dstSpec : srcSpec;
    const supplyIface = directed.wasReversed ? dstIface : srcIface;
    const loadPart = directed.wasReversed ? srcPart : dstPart;
    const loadSpec = directed.wasReversed ? srcSpec : dstSpec;
    const loadIface = directed.wasReversed ? srcIface : dstIface;

    if (supplySpec.componentType === "motor-driver") {
      driversWithPowerOutput.add(supplyPart.id);
    }

    // 1. Direct supply-to-motor wiring bypassing an ESC / motor driver
    if (
      loadSpec.componentType === "motor" &&
      (supplySpec.componentType === "battery" ||
        supplySpec.componentType === "pdb" ||
        supplySpec.componentType === "switch" ||
        supplySpec.componentType === "passive")
    ) {
      findings.push({
        id: `elec:advisor:motor-no-driver:${conn.id}`,
        code: "motor-wired-without-driver",
        domain: "electrical",
        kind: "warning",
        verificationStatus: "verified",
        category: "Electrical Compatibility",
        title: `${loadPart.name} wired directly to ${supplyPart.name} without motor driver`,
        explanation: `${loadPart.name} receives power directly from ${supplyPart.name} without an intervening ESC or H-bridge motor driver.`,
        consequence:
          "Motor cannot be throttled, reversed, or stopped independently by the controller whenever the power bus is energized.",
        correctiveAction:
          "Route motor power through a compatible brushed/brushless motor driver or ESC controlled by the robot controller.",
        target: {
          partId: loadPart.id,
          relatedPartId: supplyPart.id,
          connectionId: conn.id,
        },
      });
    }

    // 2. Driver -> Motor stall current vs peak capacity & missing motor/driver current specs
    if (
      supplySpec.componentType === "motor-driver" &&
      loadSpec.componentType === "motor"
    ) {
      const driverPeakA =
        supplyIface.currentSpec?.peakOrStallA ??
        supplySpec.driverOrRegulatorSpec?.peakCurrentA;
      const motorStallA =
        loadIface.currentSpec?.peakOrStallA ??
        loadSpec.motorSpec?.stallCurrentA;

      if (
        driverPeakA !== undefined &&
        motorStallA !== undefined &&
        motorStallA > driverPeakA
      ) {
        findings.push({
          id: `elec:advisor:driver-peak:${conn.id}`,
          code: "driver-peak-current-exceeded",
          domain: "electrical",
          kind: "warning",
          verificationStatus: "verified",
          category: "Electrical Compatibility",
          title: `${loadPart.name} stall current exceeds ${supplyPart.name} peak rating`,
          explanation: `${loadPart.name} peak stall current (${motorStallA.toFixed(1)}A) exceeds ${supplyPart.name}'s peak output rating (${driverPeakA.toFixed(1)}A).`,
          consequence:
            "Blocked-wheel or high-torque reversals can trip driver overcurrent protection or damage output MOSFETs.",
          correctiveAction:
            "Select a higher-peak-current motor driver or add current-limiting firmware/gear reduction.",
          metrics: {
            motorStallA,
            driverPeakA,
          },
          target: {
            partId: supplyPart.id,
            relatedPartId: loadPart.id,
            connectionId: conn.id,
          },
        });
      } else if (
        (driverPeakA === undefined || motorStallA === undefined) &&
        !connectionsWithMissingSpec.has(conn.id)
      ) {
        findings.push({
          id: `elec:advisor:driver-current-unverified:${conn.id}`,
          code: "motor-driver-current-unverified",
          domain: "electrical",
          kind: "info",
          verificationStatus: "unverified",
          category: "Electrical Compatibility",
          title: `Stall current margin unverified (${supplyPart.name} → ${loadPart.name})`,
          explanation:
            "Driver peak rating or motor stall current specification is missing, so peak stall current compatibility could not be certified.",
          consequence:
            "Unverified motor stall draw may exceed driver current limits under jammed or high-push conditions.",
          correctiveAction:
            "Verify motor stall current and driver continuous/peak ratings match.",
          target: {
            partId: loadPart.id,
            relatedPartId: supplyPart.id,
            connectionId: conn.id,
          },
        });
      }
    }
  }

  // 3. Motor driver wired for power without a controller signal link
  const hasController = [...specsByPartId.values()].some(
    (s) => s.componentType === "controller"
  );
  if (hasController) {
    for (const driverId of driversWithPowerOutput) {
      if (driversWithSignalInput.has(driverId)) continue;
      const driverPart = partsById.get(driverId);
      const driverSpec = specsByPartId.get(driverId);
      if (!driverPart || !driverSpec) continue;
      const sigIf = driverSpec.interfaces.find(
        (i) => i.role === "signal-input" || i.role === "signal-bidirectional"
      );
      if (!sigIf) continue;

      findings.push({
        id: `elec:advisor:driver-no-signal:${driverId}`,
        code: "driver-missing-control-signal",
        domain: "electrical",
        kind: "suggestion",
        verificationStatus: "verified",
        category: "Electrical Compatibility",
        title: `${driverPart.name} has no controller signal connection`,
        explanation: `${driverPart.name} powers a motor channel without a PWM/control signal link from a controller.`,
        consequence:
          "The motor driver lacks a throttle command path from autonomous or manual control logic.",
        correctiveAction: `Wire a PWM or compatible control signal from your controller to ${driverPart.name} (${sigIf.name}).`,
        target: {
          partId: driverId,
          interfaceId: sigIf.interfaceId,
        },
      });
    }
  }

  return findings;
}
