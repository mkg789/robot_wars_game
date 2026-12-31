import { describe, expect, it } from "vitest";
import { baroBmp280Logic } from "../../../hardware/components/sensors/environmental/baro-bmp280/Component.logic";
import { gpsM8nMastLogic } from "../../../hardware/components/sensors/navigation/gps-m8n-mast/Component.logic";
import {
  formatBomAsCsv,
  formatBomAsJson,
  generateRobotBom,
} from "../../bom/bomGenerator";
import { buildPhaseConnections } from "../../electrical/logic/droneWiringBench";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import { analyzeRobotEngineering } from "../../engineering-guide/engineeringGuideApi";
import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import {
  parseAndValidateRobotProject,
  serializeRobotProject,
} from "../../persistence/logic/projectSerialization";
import { createStarterPresets } from "../../programming/logic/programPersistence";
import { classifyPartSensorKind } from "../../programming/logic/sensorResolver";
import { sanitizeAssemblyGraph } from "../../robot-builder/logic/assemblyGraphSanitizer";
import { evaluateMultirotorPhysics } from "../../robot-builder/logic/dronePhysics";
import {
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
} from "../../robot-builder/logic/multirotorStarterPresets";
import type {
  FoundationConfig,
  RobotPart,
} from "../../robot-builder/types/robot.types";
import { runMultirotorHoverTest } from "../../simulation/logic/multirotorFlightDiagnosis";
import type {
  EngineeringActionContext,
  EngineeringActionMutationPort,
} from "../types/engineeringActions.types";
import { executeApprovedEngineeringAction } from "./actionExecutor";
import { defaultEngineeringActionRegistry } from "./actionRegistry";
import {
  createDroneAutoWireProposal,
  createDroneBecCutProposal,
  createDroneGpsRaiseProposal,
  createDronePdbUpgradeRecommendation,
  createDronePhaseRestoreProposal,
} from "./droneQuickFixActions";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

function createInMemoryPort(initial: EngineeringActionContext): {
  port: EngineeringActionMutationPort;
  getState: () => EngineeringActionContext;
} {
  let state: EngineeringActionContext = {
    ...initial,
    parts: structuredClone([...initial.parts]),
    connections: structuredClone([...initial.connections]),
    electricalConnections: structuredClone([...initial.electricalConnections]),
  };

  const port: EngineeringActionMutationPort = {
    getContext: () => state,
    updatePartTransform: (partId, position, rotation, size) => {
      state = {
        ...state,
        parts: state.parts.map((p) =>
          p.id === partId
            ? {
                ...p,
                position: [...position],
                rotation: [...rotation],
                ...(size ? { size: [...size] } : {}),
              }
            : p
        ),
      };
      return { success: true };
    },
    attachPart: () => ({ success: false, error: "not implemented" }),
    replaceElectricalComponent: () => ({ success: false, error: "not implemented" }),
    replaceStructuralPart: () => ({ success: false, error: "not implemented" }),
    replaceDrivetrainMotors: () => ({ success: false, error: "not implemented" }),
    applyElectricalTransaction: (tx) => {
      const removed = new Set(tx.removedConnectionIds ?? []);
      const updatedMap = new Map(
        (tx.updatedConnections ?? []).map((c) => [c.id, c])
      );
      const nextConns: ElectricalConnection[] = state.electricalConnections
        .filter((c) => !removed.has(c.id))
        .map((c) => updatedMap.get(c.id) ?? c);
      for (const added of tx.addedConnections ?? []) {
        nextConns.push({
          ...structuredClone(added),
          id: added.id ?? `added-${nextConns.length}`,
        });
      }
      const sanitized = sanitizeAssemblyGraph({
        parts: [...state.parts],
        connections: [...state.connections],
        electricalConnections: nextConns,
        foundation: state.foundation,
        foundationId: state.foundation?.modelId ?? null,
        drivetrain: state.drivetrain ?? {
          type: "differential-2",
          left: [null],
          right: [null],
          mappingCustomized: false,
        },
        hiddenPartIds: [],
        selectedId: null,
        selectedWheelMotorId: null,
        selectedElectricalConnectionId: null,
        selectedElectricalPinId: null,
        stage: "completed",
      });
      state = {
        ...state,
        electricalConnections: sanitized.electricalConnections,
      };
      return { success: true };
    },
  };

  return { port, getState: () => state };
}

function makeFinding(overrides: Partial<EngineeringFinding> & Pick<EngineeringFinding, "id" | "code">): EngineeringFinding {
  return {
    domain: "mechanical",
    kind: "warning",
    verificationStatus: "verified",
    category: "Multirotor",
    title: overrides.code,
    explanation: overrides.code,
    ...overrides,
  };
}

describe("Batch 3: Executable Drone Quick Fixes, Sensor Kinds, BOM & Flight-Test Persistence", () => {
  it("previews and applies BEC-cut quick fix to clear drone-multi-bec-contention", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const allUncut = preset.electricalConnections.map((c) =>
      c.sourceInterfaceId === "bl-esc-bec-out" ? { ...c, becCut: false } : c
    );
    const ctx: EngineeringActionContext = {
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: allUncut,
      foundation: preset.foundation,
      drivetrain: preset.drivetrain,
      visualProgram: null,
    };

    const beforePhys = evaluateMultirotorPhysics(ctx)!;
    expect(beforePhys.electrical.becContentionDetected).toBe(true);
    const finding = makeFinding({
      id: "mech:drone-multi-bec-contention",
      code: "drone-multi-bec-contention",
      target: { partId: beforePhys.electrical.becSourcePartIds[0] },
    });

    const proposal = createDroneBecCutProposal(finding, ctx);
    expect(proposal).not.toBeNull();
    expect(proposal!.preview.beforeSummary.some((m) => m.label === "Active 5 V BECs" && m.value === "4")).toBe(true);
    expect(proposal!.preview.afterSummary.some((m) => m.label === "Active 5 V BECs" && m.value === "1")).toBe(true);

    // Registry discovers it from a mechanical-domain finding
    expect(defaultEngineeringActionRegistry.resolveProposalsForFinding(finding, ctx).length).toBeGreaterThan(0);

    // Context was not mutated during preview
    expect(allUncut.filter((c) => c.becCut === true)).toHaveLength(0);

    const { port, getState } = createInMemoryPort(ctx);
    const result = executeApprovedEngineeringAction({
      proposal: proposal!,
      approved: true,
      port,
    });
    expect(result.status).toBe("applied");
    expect(result.findingResolved).toBe(true);
    const afterPhys = evaluateMultirotorPhysics(getState())!;
    expect(afterPhys.electrical.becContentionDetected).toBe(false);
    expect(getState().electricalConnections.filter((c) => c.becCut === true)).toHaveLength(3);
  });

  it("previews and applies phase-restore quick fix (ACB -> ABC) to restore spin parity", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const motorM1 = preset.parts.find((p) => p.id === "motor-m1")!;
    const escM1 = preset.parts.find((p) => p.id === "esc-m1")!;
    const withoutM1Phases = preset.electricalConnections.filter(
      (c) => !(c.sourcePartId === escM1.id && c.targetPartId === motorM1.id)
    );
    const swappedM1 = buildPhaseConnections({
      escPart: escM1,
      motorPart: motorM1,
      slotId: "m1",
      terminationType: "solder",
      motorPhaseOrder: "acb",
    }).map((c, i) => ({ ...c, id: `rev-m1-${i}` }));
    const ctx: EngineeringActionContext = {
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: [...withoutM1Phases, ...swappedM1],
      foundation: preset.foundation,
      drivetrain: preset.drivetrain,
      visualProgram: null,
    };

    const beforePhys = evaluateMultirotorPhysics(ctx)!;
    expect(beforePhys.parity.status).toBe("mismatch");
    expect(beforePhys.diagnostics.some((d) => d.code === "drone-phase-reversed")).toBe(true);

    const finding = makeFinding({
      id: "mech:drone-phase-reversed",
      code: "drone-phase-reversed",
      target: { partId: motorM1.id, affectedPartIds: [motorM1.id] },
    });
    const proposal = createDronePhaseRestoreProposal(finding, ctx);
    expect(proposal).not.toBeNull();
    expect(proposal!.preview.beforeSummary.some((m) => m.value.includes("ACB"))).toBe(true);
    expect(proposal!.preview.afterSummary.some((m) => m.value.includes("ABC"))).toBe(true);

    const { port, getState } = createInMemoryPort(ctx);
    const result = executeApprovedEngineeringAction({
      proposal: proposal!,
      approved: true,
      port,
    });
    expect(result.status).toBe("applied");
    expect(result.findingResolved).toBe(true);
    const afterPhys = evaluateMultirotorPhysics(getState())!;
    expect(afterPhys.parity.status).toBe("ok");
    expect(afterPhys.diagnostics.some((d) => d.code === "drone-phase-reversed")).toBe(false);
    expect(getState().electricalConnections.some((c) => c.motorPhaseOrder === "acb")).toBe(false);
  });

  it("previews and applies auto-wire quick fix for unwired corner and missing XT60", () => {
    const preset = buildF450TrainerQuadPreset();
    const motorM2 = preset.parts.find((p) => p.id === "motor-m2")!;
    const unwiredConns = preset.electricalConnections.filter(
      (c) => c.sourcePartId !== motorM2.id && c.targetPartId !== motorM2.id
    );
    const ctx: EngineeringActionContext = {
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: unwiredConns,
      foundation: preset.foundation,
      drivetrain: preset.drivetrain,
      visualProgram: null,
    };

    const finding = makeFinding({
      id: "mech:drone-motor-unwired",
      code: "drone-motor-unwired",
      target: { partId: motorM2.id, affectedPartIds: [motorM2.id] },
    });
    const proposal = createDroneAutoWireProposal(finding, ctx);
    expect(proposal).not.toBeNull();
    expect(proposal!.preview.afterSummary.some((m) => m.label === "Terminations Added" && m.value.includes("solder"))).toBe(true);

    const { port, getState } = createInMemoryPort(ctx);
    const result = executeApprovedEngineeringAction({
      proposal: proposal!,
      approved: true,
      port,
    });
    expect(result.status).toBe("applied");
    expect(result.findingResolved).toBe(true);
    const afterPhys = evaluateMultirotorPhysics(getState())!;
    expect(afterPhys.diagnostics.some((d) => d.code === "drone-motor-unwired")).toBe(false);

    // Missing XT60 feed proposal
    const noXt60 = preset.electricalConnections.filter(
      (c) => c.terminationType !== "xt60"
    );
    const powerCtx: EngineeringActionContext = { ...ctx, electricalConnections: noXt60 };
    const powerProposal = createDroneAutoWireProposal(
      makeFinding({ id: "sim:flight:flight-no-power", code: "flight-no-power", domain: "simulation" }),
      powerCtx
    );
    expect(powerProposal).not.toBeNull();
    expect(powerProposal!.preview.afterSummary.some((m) => m.value.includes("xt60"))).toBe(true);

    // PDB upgrade recommendation stays guided/non-mutating
    const pdbParts: RobotPart[] = preset.parts.map((p) =>
      p.id === "esc-4in1"
        ? {
            ...p,
            id: "pdb-main",
            name: "Power Distribution Board (XT60)",
            type: "Power Module",
            electricalCatalogueId: "elec-pdb-xt60",
            motorDriverCatalogueId: undefined,
          }
        : p
    );
    const pdbRec = createDronePdbUpgradeRecommendation({
      parts: pdbParts,
      connections: preset.connections,
      electricalConnections: [],
      foundation: preset.foundation,
      drivetrain: preset.drivetrain,
      visualProgram: null,
    });
    expect(pdbRec?.recommendedCatalogueId).toBe("esc-4in1-35a");
  });

  it("previews and applies GPS mast raise quick fix to clear drone-emi-proximity", () => {
    const preset = buildF450TrainerQuadPreset();
    const gps = preset.parts.find((p) => p.id === "gps-mast")!;
    const lowParts = preset.parts.map((p) =>
      p.id === gps.id
        ? {
            ...p,
            position: [p.position[0], 0.115, p.position[2]] as [number, number, number],
            size: [0.05, 0.02, 0.05] as [number, number, number],
          }
        : p
    );
    const ctx: EngineeringActionContext = {
      parts: lowParts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      foundation: preset.foundation,
      drivetrain: preset.drivetrain,
      visualProgram: null,
    };

    const beforePhys = evaluateMultirotorPhysics(ctx)!;
    const emiDiag = beforePhys.diagnostics.find(
      (d) => d.code === "drone-emi-proximity" && d.partId === gps.id
    );
    expect(emiDiag).toBeDefined();

    const finding = makeFinding({
      id: `mech:${emiDiag!.id}`,
      code: "drone-emi-proximity",
      target: { partId: gps.id },
    });
    const proposal = createDroneGpsRaiseProposal(finding, ctx);
    expect(proposal).not.toBeNull();
    expect(proposal!.kind).toBe("mechanical-adjust-position");
    expect(proposal!.preview.beforeSummary.some((m) => m.label === "EMI Clearance" && m.value.endsWith("mm"))).toBe(true);
    expect(proposal!.preview.afterSummary.some((m) => m.label === "EMI Clearance" && m.value.endsWith("mm"))).toBe(true);

    const { port, getState } = createInMemoryPort(ctx);
    const result = executeApprovedEngineeringAction({
      proposal: proposal!,
      approved: true,
      port,
    });
    expect(result.status).toBe("applied");
    expect(result.findingResolved).toBe(true);
    const afterPhys = evaluateMultirotorPhysics(getState())!;
    expect(
      afterPhys.diagnostics.some(
        (d) => d.code === "drone-emi-proximity" && d.partId === gps.id
      )
    ).toBe(false);
  });

  it("reports real barometer and gps sensorKind values", () => {
    expect(baroBmp280Logic.sensorBehavior?.sensorKind).toBe("barometer");
    expect(gpsM8nMastLogic.sensorBehavior?.sensorKind).toBe("gps");

    const f450 = buildF450TrainerQuadPreset();
    const gps = f450.parts.find((p) => p.id === "gps-mast")!;
    expect(classifyPartSensorKind(gps)).toBe("gps");

    const esp32 = buildDiyEsp32LearningQuadPreset();
    const baro = esp32.parts.find((p) => p.sensorCatalogueId === "baro-bmp280")!;
    expect(classifyPartSensorKind(baro)).toBe("barometer");
  });

  it("includes connector & termination counts on pre-wired drones while leaving rover BOM unchanged", () => {
    const f450 = buildF450TrainerQuadPreset();
    const f450Bom = generateRobotBom({
      projectName: f450.projectName,
      foundation: f450.foundation,
      parts: f450.parts,
      electricalConnections: f450.electricalConnections,
    });
    expect(f450Bom.connectorSummary).toBeDefined();
    expect(f450Bom.connectorSummary!.xt60MatedPairs).toBeGreaterThanOrEqual(1);
    expect(f450Bom.connectorSummary!.solderJoints).toBeGreaterThan(0);
    expect(f450Bom.connectorSummary!.solderPads).toBe(
      f450Bom.connectorSummary!.solderJoints * 2
    );
    expect(formatBomAsCsv(f450Bom)).toContain("Connectors & Terminations");
    expect(JSON.parse(formatBomAsJson(f450Bom)).connectorSummary).toBeDefined();

    const esp32 = buildDiyEsp32LearningQuadPreset();
    const esp32Bom = generateRobotBom({
      projectName: esp32.projectName,
      foundation: esp32.foundation,
      parts: esp32.parts,
      electricalConnections: esp32.electricalConnections,
    });
    expect(esp32Bom.connectorSummary).toBeDefined();
    expect(esp32Bom.connectorSummary!.becCutCount).toBe(3);
    expect(
      esp32Bom.connectorSummary!.heatShrinkNotes.some((n) => n.includes("BEC"))
    ).toBe(true);

    // Rover BOM without termination metadata stays completely unchanged
    const roverFoundation: FoundationConfig = {
      modelId: "4wd-rover-chassis",
      length: 0.36,
      width: 0.24,
      height: 0.06,
      confirmed: true,
      includeTopPlate: true,
      includeFrontCover: false,
    };
    const roverParts: RobotPart[] = [
      {
        id: "foundation-chassis",
        name: "4WD Rover",
        type: "Structural Block",
        foundationModelId: "4wd-rover-chassis",
        position: [0, 0.05, 0],
        rotation: [0, 0, 0],
        size: [0.36, 0.06, 0.24],
        color: "#334155",
        mass: 0.5,
        massKg: 0.5,
      },
    ];
    const roverConns: ElectricalConnection[] = [
      {
        id: "w-1",
        sourcePartId: "bat",
        sourceInterfaceId: "out",
        targetPartId: "drv",
        targetInterfaceId: "in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      },
    ];
    const roverBom = generateRobotBom({
      projectName: "Test Rover",
      foundation: roverFoundation,
      parts: roverParts,
      electricalConnections: roverConns,
    });
    expect(roverBom.connectorSummary).toBeUndefined();
    expect(formatBomAsCsv(roverBom)).not.toContain("Connectors & Terminations");
  });

  it("persists valid latestFlightTest and drops malformed or missing values cleanly", () => {
    const f450 = buildF450TrainerQuadPreset();
    const hover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      targetAltitudeM: 1.5,
      durationS: 2,
    })!;
    expect(hover.outcome).toBe("stable-hover");

    const serialized = serializeRobotProject({
      projectName: f450.projectName,
      stage: "completed",
      foundationId: f450.foundation.modelId,
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      selectedArenaId: "default",
      latestFlightTest: hover,
      visualProgram: createStarterPresets()[0],
    });
    const roundTrip = parseAndValidateRobotProject(JSON.stringify(serialized));
    expect(roundTrip.success).toBe(true);
    expect(roundTrip.project?.simulation.latestFlightTest?.outcome).toBe("stable-hover");
    expect(roundTrip.project?.simulation.latestFlightTest?.samples.length).toBe(
      hover.samples.length
    );

    // Older project without latestFlightTest loads unchanged with no warnings about flight test
    const legacyObj = structuredClone(serialized) as unknown as Record<string, unknown>;
    delete (legacyObj.simulation as Record<string, unknown>).latestFlightTest;
    const legacyParsed = parseAndValidateRobotProject(legacyObj);
    expect(legacyParsed.success).toBe(true);
    expect(legacyParsed.project?.simulation.latestFlightTest).toBeUndefined();
    expect(legacyParsed.warnings.some((w) => w.includes("latestFlightTest"))).toBe(false);

    // Malformed latestFlightTest is dropped cleanly with a warning
    const malformedObj = structuredClone(serialized) as unknown as Record<string, unknown>;
    (malformedObj.simulation as Record<string, unknown>).latestFlightTest = {
      outcome: "not-a-real-outcome",
      samples: "oops",
    };
    const malformedParsed = parseAndValidateRobotProject(malformedObj);
    expect(malformedParsed.success).toBe(true);
    expect(malformedParsed.project?.simulation.latestFlightTest).toBeUndefined();
    expect(malformedParsed.warnings.some((w) => w.includes("latestFlightTest"))).toBe(true);
  });

  it("updates action fingerprint and live Engineering Guide report on becCut and motorPhaseOrder changes", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const baseCtx: EngineeringActionContext = {
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      foundation: preset.foundation,
      drivetrain: preset.drivetrain,
      visualProgram: null,
    };
    const baseFp = computeAssemblyActionFingerprint(baseCtx);

    const uncutConns = preset.electricalConnections.map((c) =>
      c.sourceInterfaceId === "bl-esc-bec-out" ? { ...c, becCut: false } : c
    );
    const uncutCtx: EngineeringActionContext = { ...baseCtx, electricalConnections: uncutConns };
    expect(computeAssemblyActionFingerprint(uncutCtx)).not.toBe(baseFp);

    const baseGuide = analyzeRobotEngineering(baseCtx);
    const uncutGuide = analyzeRobotEngineering(uncutCtx);
    expect(baseGuide.findings.some((f) => f.code === "drone-multi-bec-contention")).toBe(false);
    expect(uncutGuide.findings.some((f) => f.code === "drone-multi-bec-contention")).toBe(true);

    const reversedConns = preset.electricalConnections.map((c, idx) =>
      c.targetPartId === "motor-m1" && idx >= 0 ? { ...c, motorPhaseOrder: "acb" as const } : c
    );
    const revCtx: EngineeringActionContext = { ...baseCtx, electricalConnections: reversedConns };
    expect(computeAssemblyActionFingerprint(revCtx)).not.toBe(baseFp);
    const revGuide = analyzeRobotEngineering(revCtx);
    expect(revGuide.findings.some((f) => f.code === "drone-phase-reversed")).toBe(true);
  });
});
