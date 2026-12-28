import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolvePartElectricalSpec } from "../../electrical/electricalApi";
import {
  analyzeRobotEngineering,
  createEngineeringGuideScheduler,
} from "../../engineering-guide/engineeringGuideApi";
import { motorCatalogue } from "../../robot-builder/mechanicalApi";
import { useRobotStore } from "../../../store/robotStore";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import {
  computeAssemblyActionFingerprint,
  createDefaultEngineeringActionRegistry,
  createDroneComRecenterProposal,
  createDronePropParityProposal,
  createRobotStoreActionPort,
  executeApprovedEngineeringAction,
  suggestFindingSolution,
  type EngineeringActionContext,
  type EngineeringActionProposal,
} from "../engineeringActionsApi";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../robot-builder/logic/proceduralFoundation";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../robot-builder/logic/multirotorFrame";

function getStoreContext(): EngineeringActionContext {
  const s = useRobotStore.getState();
  return {
    parts: s.parts,
    connections: s.connections,
    electricalConnections: s.electricalConnections,
    foundation: s.foundation,
    drivetrain: s.drivetrain,
    visualProgram: s.visualProgram,
    selectedArenaId: s.selectedArenaId,
    stage: s.stage,
    projectRevision: s.projectRevision,
  };
}

function addElevatedPayloadForHighCom(heightY = 2.2): string {
  const store = useRobotStore.getState();
  const prevIds = new Set(store.parts.map((p) => p.id));
  store.addStructuralPart("flat-plate");
  const added = useRobotStore.getState().parts.find((p) => !prevIds.has(p.id))!;
  useRobotStore.getState().updatePartMass(added.id, 8.0);
  useRobotStore.getState().updatePartPosition(added.id, [0, heightY, 0]);
  return added.id;
}

function addCatalogueStructuralPart(
  structuralId: "box-beam" | "crossbar" | "structural-rail" | "mounting-bracket"
): string {
  const store = useRobotStore.getState();
  const previousIds = new Set(store.parts.map((part) => part.id));
  store.addStructuralPart(structuralId);
  const added = useRobotStore
    .getState()
    .parts.find((part) => !previousIds.has(part.id));
  if (!added) throw new Error(`${structuralId} fixture was not added.`);
  return added.id;
}

describe("EA-1: Engineering Actions Foundation", () => {
  beforeEach(() => {
    assembleConfiguredRobotFixture({
      wireEscAndMotors: true,
      addUltrasonic: false,
    });
  });

  it("registers mechanical and electrical handlers and exposes actions only on supported findings", () => {
    const registry = createDefaultEngineeringActionRegistry();
    expect(registry.getRegisteredKinds()).toEqual([
      "mechanical-adjust-position",
      "mechanical-repair-attachment",
      "mechanical-replace-component",
      "electrical-replace-component",
      "electrical-repair-wiring",
    ]);

    addElevatedPayloadForHighCom();

    const context = getStoreContext();
    const report = analyzeRobotEngineering(context);
    const actionsByFinding = registry.resolveActionsForReport(report, context);

    const highComFinding = report.findings.find(
      (f) => f.code === "high-center-of-mass"
    );
    expect(highComFinding).toBeDefined();
    expect(actionsByFinding[highComFinding!.id]?.length).toBe(1);
    expect(actionsByFinding[highComFinding!.id]?.[0]?.domain).toBe(
      "mechanical"
    );

    const passedFindings = report.findings.filter((f) => f.kind === "passed");
    for (const passed of passedFindings) {
      expect(actionsByFinding[passed.id]).toBeUndefined();
    }
  });

  it("generates accurate before/after preview, enforces explicit approval, supports cancel, applies atomically, verifies resolution, and integrates undo/redo", () => {
    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();

    const batteryId = addElevatedPayloadForHighCom(2.2);
    const elevatedY = 2.2;

    const preState = useRobotStore.getState();
    const preHistoryLen = preState.historyPast.length;
    const preProgram = preState.visualProgram;
    const preArena = preState.selectedArenaId;
    const preElecConns = preState.electricalConnections;

    const context = getStoreContext();
    const report = analyzeRobotEngineering(context);
    const highComFinding = report.findings.find(
      (f) => f.code === "high-center-of-mass"
    )!;
    const availableActions = registry.resolveActionsForFinding(
      highComFinding,
      context
    );
    expect(availableActions).toHaveLength(1);

    const proposal = registry.planProposalForFinding(
      highComFinding,
      availableActions[0]!.actionId,
      context
    )!;
    expect(proposal).not.toBeNull();
    expect(proposal.validation.valid).toBe(true);
    expect(
      proposal.preview.beforeSummary.some((r) => r.value.includes("2.200"))
    ).toBe(true);
    const proposedY =
      proposal.changes[0]!.kind === "part-position"
        ? proposal.changes[0]!.afterPosition[1]
        : 0;
    expect(proposedY).toBeLessThan(elevatedY);

    // Generating preview must NEVER mutate store state ("Cancel" leaves state untouched)
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batteryId)
        ?.position[1]
    ).toBeCloseTo(elevatedY, 4);

    // Explicit approval required guard
    const unapprovedResult = executeApprovedEngineeringAction({
      proposal,
      approved: false,
      port,
      registry,
    });
    expect(unapprovedResult.status).toBe("validation-failed");
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batteryId)
        ?.position[1]
    ).toBeCloseTo(elevatedY, 4);

    // Approved execution
    const result = executeApprovedEngineeringAction({
      proposal,
      approved: true,
      port,
      registry,
    });
    expect(result.status).toBe("applied");
    expect(result.postReport).toBeDefined();
    expect(result.findingResolved).toBe(true);

    const afterApply = useRobotStore.getState();
    expect(
      afterApply.parts.find((p) => p.id === batteryId)?.position[1]
    ).toBeCloseTo(proposedY, 4);
    expect(afterApply.visualProgram).toEqual(preProgram);
    expect(afterApply.selectedArenaId).toBe(preArena);
    expect(afterApply.electricalConnections).toEqual(preElecConns);
    // Exactly one coherent undo history entry created
    expect(afterApply.historyPast.length).toBe(preHistoryLen + 1);

    // Undo restores elevated position; redo restores proposed lowered position
    expect(afterApply.undo()).toBe(true);
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batteryId)
        ?.position[1]
    ).toBeCloseTo(elevatedY, 4);
    expect(useRobotStore.getState().redo()).toBe(true);
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batteryId)
        ?.position[1]
    ).toBeCloseTo(proposedY, 4);
  });

  it("rejects stale proposals when robot configuration changes after preview", () => {
    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();

    const batteryId = addElevatedPayloadForHighCom(2.2);

    const context = getStoreContext();
    const report = analyzeRobotEngineering(context);
    const highComFinding = report.findings.find(
      (f) => f.code === "high-center-of-mass"
    )!;
    const action = registry.resolveActionsForFinding(
      highComFinding,
      context
    )[0]!;
    const proposal = registry.planProposalForFinding(
      highComFinding,
      action.actionId,
      context
    )!;

    // Mutate another component after preview was created
    const controller = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Controller")!;
    useRobotStore
      .getState()
      .updatePartPosition(controller.id, [0.02, controller.position[1], 0.01]);

    const staleResult = executeApprovedEngineeringAction({
      proposal,
      approved: true,
      port,
      registry,
    });
    expect(staleResult.status).toBe("stale");
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batteryId)
        ?.position[1]
    ).toBeCloseTo(2.2, 4);
  });

  it("enforces component locks and mounting compatibility validation failures", () => {
    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();
    const context = getStoreContext();
    const motor = context.parts.find((p) => p.type === "Motor")!;

    // Drivetrain-locked motor/wheel must never expose move actions
    const lockedFinding = {
      id: "mech:test:locked",
      code: "high-center-of-mass",
      domain: "mechanical" as const,
      kind: "warning" as const,
      verificationStatus: "verified" as const,
      title: "High CoM",
      explanation: "Test",
      target: { partId: motor.id },
    };
    expect(registry.resolveActionsForFinding(lockedFinding, context)).toEqual(
      []
    );

    const batteryId = addElevatedPayloadForHighCom(2.2);
    const freshContext = getStoreContext();
    const battery = freshContext.parts.find((p) => p.id === batteryId)!;
    const report = analyzeRobotEngineering(freshContext);
    const realHighCom = report.findings.find(
      (f) => f.code === "high-center-of-mass"
    )!;
    const realProposal = registry.resolveProposalsForFinding(
      realHighCom,
      freshContext
    )[0]!;

    const badProposalWithFreshFingerprint: EngineeringActionProposal = {
      ...realProposal,
      changes: [
        {
          kind: "part-position",
          partId: battery.id,
          partName: battery.name,
          beforePosition: [...battery.position],
          afterPosition: [battery.position[0], -0.5, battery.position[2]],
        },
      ],
    };

    const failResult = executeApprovedEngineeringAction({
      proposal: badProposalWithFreshFingerprint,
      approved: true,
      port,
      registry,
    });
    expect(failResult.status).toBe("validation-failed");
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batteryId)
        ?.position[1]
    ).toBeCloseTo(2.2, 4);
  });

  it("does not falsely report findingResolved when an applied change fails to eliminate the underlying fault", () => {
    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();

    const mastId = addElevatedPayloadForHighCom(2.5);

    const context = getStoreContext();
    const report = analyzeRobotEngineering(context);
    const highCom = report.findings.find(
      (f) => f.code === "high-center-of-mass"
    )!;
    const realProposal = registry.resolveProposalsForFinding(highCom, context)[0]!;
    const mastPart = context.parts.find((p) => p.id === mastId)!;

    // Apply only a small partial lowering that leaves high CoM unresolved
    const partialProposal: EngineeringActionProposal = {
      ...realProposal,
      changes: [
        {
          kind: "part-position",
          partId: mastPart.id,
          partName: mastPart.name,
          beforePosition: [mastPart.position[0], 2.5, mastPart.position[2]],
          afterPosition: [mastPart.position[0], 2.2, mastPart.position[2]],
        },
      ],
    };

    const result = executeApprovedEngineeringAction({
      proposal: partialProposal,
      approved: true,
      port,
      registry,
    });
    expect(result.status).toBe("applied");
    expect(result.findingResolved).toBe(false);
    expect(result.verificationNote).toContain("still persists");
  });

  it("previews and applies a safer catalogue structural replacement with undo/redo", () => {
    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();
    addElevatedPayloadForHighCom(2.2);
    const beamId = addCatalogueStructuralPart("box-beam");
    const beamBefore = useRobotStore
      .getState()
      .parts.find((part) => part.id === beamId)!;

    const context = getStoreContext();
    const finding = {
      id: "mech:test:excessive-mass",
      code: "excessive-mass-for-drivetrain",
      domain: "mechanical" as const,
      kind: "warning" as const,
      verificationStatus: "verified" as const,
      title: "Assembly mass is excessive",
      explanation: "Test catalogue structural replacement.",
      metrics: { totalMassKg: 12, pushToWeightRatio: 0.12 },
      target: { partId: beamId, affectedPartIds: [beamId] },
    };

    const proposal = registry.resolveProposalsForFinding(
      finding,
      context
    )[0];
    expect(proposal).toBeDefined();
    expect(proposal!.kind).toBe("mechanical-replace-component");
    expect(proposal!.changes[0]).toMatchObject({
      kind: "mechanical-component-replacement",
      replacementKind: "structural",
      afterCatalogueId: "adjustable-bar",
    });
    expect(proposal!.preview.beforeSummary.map((row) => row.label)).toContain(
      "Total Mass (kg)"
    );
    expect(proposal!.preview.afterSummary.map((row) => row.label)).toContain(
      "Push-to-Weight"
    );

    const result = executeApprovedEngineeringAction({
      proposal: proposal!,
      approved: true,
      port,
      registry,
    });
    expect(result.status).toBe("applied");
    expect(
      useRobotStore.getState().parts.find((part) => part.id === beamId)
        ?.structuralCatalogueId
    ).toBe("adjustable-bar");
    expect(useRobotStore.getState().undo()).toBe(true);
    expect(
      useRobotStore
        .getState()
        .parts.find((part) => part.id === beamId)?.structuralCatalogueId
    ).toBe(beamBefore.structuralCatalogueId);
    expect(useRobotStore.getState().redo()).toBe(true);
  });

  it("proposes compatible electrical catalogue replacement preserving all wires, verifies resolution, and supports undo/redo", () => {
    // Isolate a clean electrical-catalogue test bed on top of foundation-chassis
    const s1 = useRobotStore.getState();
    const batId = s1.installElectricalCatalogueItem("elec-battery-pack-aa")!;
    const buckId = s1.installElectricalCatalogueItem("elec-buck-5v")!;
    expect(batId).toBeTruthy();
    expect(buckId).toBeTruthy();

    s1.addElectricalConnection({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      sourcePinId: "pin-bat-pos",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      targetPinId: "elec-buck-5v-vin-pin",
      connectionType: "power",
      provenance: { method: "user-supplied", source: "test" },
    });
    s1.addElectricalConnection({
      sourcePartId: batId,
      sourceInterfaceId: "bat-gnd",
      sourcePinId: "pin-bat-neg",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-gnd",
      targetPinId: "elec-buck-5v-gnd-pin",
      connectionType: "ground",
      provenance: { method: "user-supplied", source: "test" },
    });

    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();
    const context = getStoreContext();
    const report = analyzeRobotEngineering(context);

    const mismatchFinding = report.findings.find(
      (f) => f.domain === "electrical" && f.code === "voltage-mismatch"
    );
    expect(mismatchFinding).toBeDefined();

    const actions = registry.resolveActionsForFinding(mismatchFinding!, context);
    expect(actions).toHaveLength(1);
    expect(actions[0]?.domain).toBe("electrical");

    const proposal = registry.planProposalForFinding(
      mismatchFinding!,
      actions[0]!.actionId,
      context
    )!;
    expect(proposal.validation.valid).toBe(true);
    expect(proposal.preview.affectedConnections.length).toBe(2);
    expect(
      proposal.preview.affectedConnections.every((c) => c.outcome === "preserved")
    ).toBe(true);

    const preHistoryLen = useRobotStore.getState().historyPast.length;
    const preWireCount = useRobotStore.getState().electricalConnections.length;

    const result = executeApprovedEngineeringAction({
      proposal,
      approved: true,
      port,
      registry,
    });
    expect(result.status).toBe("applied");
    expect(result.findingResolved).toBe(true);

    const afterState = useRobotStore.getState();
    const replacedBat = afterState.parts.find((p) => p.id === batId)!;
    expect(replacedBat.electricalCatalogueId).not.toBe("elec-battery-pack-aa");
    expect(afterState.electricalConnections).toHaveLength(preWireCount);
    expect(afterState.historyPast.length).toBe(preHistoryLen + 1);

    // Undo restores the original 4.8V NiMH battery cleanly
    expect(afterState.undo()).toBe(true);
    expect(
      useRobotStore.getState().parts.find((p) => p.id === batId)
        ?.electricalCatalogueId
    ).toBe("elec-battery-pack-aa");
  });

  it("rejects electrical replacements that would disconnect or leave invalid wiring", () => {
    const s1 = useRobotStore.getState();
    const driverId = s1.installElectricalCatalogueItem("elec-l298n-hbridge")!;
    const batId = s1.installElectricalCatalogueItem("elec-lipo-3s")!;
    s1.addElectricalConnection({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      sourcePinId: "pin-bat-pos",
      targetPartId: driverId,
      targetInterfaceId: "l298n-vm-in",
      targetPinId: "l298n-vm",
      connectionType: "power",
      provenance: { method: "user-supplied", source: "test" },
    });

    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();
    const context = getStoreContext();

    // Propose replacing wired L298N with TB6612FNG (which uses "tb6612-vm-in" instead of "l298n-vm-in")
    const wireBreakingProposal: EngineeringActionProposal = {
      proposalId: "prop-wire-break",
      actionId: "act-wire-break",
      findingId: "elec:test-driver",
      findingCode: "driver-peak-current-exceeded",
      domain: "electrical",
      kind: "electrical-replace-component",
      title: "Unsafe wire-breaking driver swap",
      explanation: "Would orphan l298n-vm-in wire",
      stateFingerprint: computeAssemblyActionFingerprint(context),
      changes: [
        {
          kind: "electrical-component-replacement",
          partId: driverId,
          partName: "L298N",
          beforeCatalogueId: "elec-l298n-hbridge",
          beforeName: "L298N Dual H-Bridge Motor Driver",
          afterCatalogueId: "elec-tb6612-dual-dc",
          afterName: "TB6612FNG Dual DC Motor Driver",
          affectedConnections: [],
        },
      ],
      affectedPartIds: [driverId],
      affectedConnectionIds: [],
      validation: { valid: true, issues: [], warnings: [] },
      isApplicable: true,
      preview: {
        beforeSummary: [],
        afterSummary: [],
        warnings: [],
        affectedConnections: [],
      },
      createdAtIso: new Date().toISOString(),
    };

    const failResult = executeApprovedEngineeringAction({
      proposal: wireBreakingProposal,
      approved: true,
      port,
      registry,
    });
    expect(failResult.status).toBe("validation-failed");
    expect(
      failResult.validation.issues.some((m) => m.includes("disconnect"))
    ).toBe(true);

    // And planner refuses to expose wire-breaking replacements as applicable
    const driverPeakFinding = {
      id: "elec:advisor:driver-peak:fake",
      code: "driver-peak-current-exceeded",
      domain: "electrical" as const,
      kind: "warning" as const,
      verificationStatus: "verified" as const,
      title: "Driver peak current exceeded",
      explanation: "Test",
      target: { partId: driverId },
    };
    expect(registry.resolveActionsForFinding(driverPeakFinding, context)).toEqual(
      []
    );

    expect(
      port.getContext().parts.find((p) => p.id === driverId)
        ?.electricalCatalogueId
    ).toBe("elec-l298n-hbridge");
  });

  describe("EA-2: Mechanical & Electrical Action Expansion", () => {
    it("repairs below-ground and outside-foundation-bounds positions and preserves non-drivetrain parent-child assemblies", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      const store = useRobotStore.getState();
      // Ensure the default chassis deck can physically support a 0.60 × 0.45 m flat-plate.
      store.updateFoundationDimensions({ length: 1.0, width: 0.8, height: 0.06 });
      const chassis = useRobotStore
        .getState()
        .parts.find((p) => p.id === "foundation-chassis")!;
      const parentPlateId = store.addStructuralPart("flat-plate")!;
      const childBracketId = store.addStructuralPart("l-bracket", {
        parentId: parentPlateId,
      })!;
      expect(parentPlateId).toBeTruthy();
      expect(childBracketId).toBeTruthy();

      // Move parent plate below ground level (-0.40 m) while keeping child attached
      useRobotStore.getState().updatePartPosition(parentPlateId, [0, -0.4, 0]);
      const childBeforeY = useRobotStore
        .getState()
        .parts.find((p) => p.id === childBracketId)!.position[1];

      const ctx1 = getStoreContext();
      const rep1 = analyzeRobotEngineering(ctx1);
      const belowGround = rep1.findings.find(
        (f) => f.code === "below-ground" && f.target?.partId === parentPlateId
      );
      expect(belowGround).toBeDefined();

      const actions1 = registry.resolveActionsForFinding(belowGround!, ctx1);
      expect(actions1).toHaveLength(1);
      const prop1 = registry.planProposalForFinding(
        belowGround!,
        actions1[0]!.actionId,
        ctx1
      )!;
      expect(prop1.affectedPartIds).toContain(childBracketId);
      expect(
        prop1.preview.afterSummary.some((s) => s.label === "Mounted Children")
      ).toBe(true);

      const res1 = executeApprovedEngineeringAction({
        proposal: prop1,
        approved: true,
        port,
        registry,
      });
      expect(res1.status).toBe("applied");
      expect(res1.findingResolved).toBe(true);

      const parentAfterY = useRobotStore
        .getState()
        .parts.find((p) => p.id === parentPlateId)!.position[1];
      const childAfterY = useRobotStore
        .getState()
        .parts.find((p) => p.id === childBracketId)!.position[1];
      // Relative height between parent and child was preserved!
      expect(childAfterY - parentAfterY).toBeCloseTo(childBeforeY - -0.4, 3);

      // Now move plate outside foundation bounds horizontally
      useRobotStore
        .getState()
        .updatePartPosition(parentPlateId, [
          chassis.size[0] * 0.5 + 0.9,
          parentAfterY,
          0,
        ]);
      const ctx2 = getStoreContext();
      const rep2 = analyzeRobotEngineering(ctx2);
      const outBounds = rep2.findings.find(
        (f) =>
          f.code === "outside-foundation-bounds" &&
          f.target?.partId === parentPlateId
      );
      expect(outBounds).toBeDefined();
      const prop2 = registry.planProposalForFinding(
        outBounds!,
        registry.resolveActionsForFinding(outBounds!, ctx2)[0]!.actionId,
        ctx2
      )!;
      const res2 = executeApprovedEngineeringAction({
        proposal: prop2,
        approved: true,
        port,
        registry,
      });
      expect(res2.status).toBe("applied");
      expect(res2.findingResolved).toBe(true);
    });

    it("repairs unattached components by creating compatible Mechanical attachments with undo/redo", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      const store = useRobotStore.getState();
      const plateId = store.addStructuralPart("flat-plate")!;
      useRobotStore.getState().unmountPart(plateId);

      const ctx = getStoreContext();
      const rep = analyzeRobotEngineering(ctx);
      const unattached = rep.findings.find(
        (f) => f.code === "unattached-part" && f.target?.partId === plateId
      );
      expect(unattached).toBeDefined();

      const actions = registry.resolveActionsForFinding(unattached!, ctx);
      expect(actions).toHaveLength(1);
      expect(actions[0]?.kind).toBe("mechanical-repair-attachment");

      const proposal = registry.planProposalForFinding(
        unattached!,
        actions[0]!.actionId,
        ctx
      )!;
      expect(proposal.preview.affectedConnections[0]?.outcome).toBe("added");

      const preHistLen = useRobotStore.getState().historyPast.length;
      const res = executeApprovedEngineeringAction({
        proposal,
        approved: true,
        port,
        registry,
      });
      expect(res.status).toBe("applied");
      expect(res.findingResolved).toBe(true);
      expect(
        useRobotStore
          .getState()
          .connections.some((c) => (c.childId ?? c.targetId) === plateId)
      ).toBe(true);
      expect(useRobotStore.getState().historyPast.length).toBe(preHistLen + 1);

      expect(useRobotStore.getState().undo()).toBe(true);
      expect(
        useRobotStore
          .getState()
          .connections.some((c) => (c.childId ?? c.targetId) === plateId)
      ).toBe(false);
    });

    it("applies verified 1-to-1 electrical terminal remapping (L7805 -> LM2596 Buck) atomically with undo/redo", async () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      const s = useRobotStore.getState();
      const batId = s.installElectricalCatalogueItem("elec-lipo-3s")!;
      const regId = s.installElectricalCatalogueItem("elec-reg-7805")!;
      const servo1Id = s.installElectricalCatalogueItem("elec-servo-actuator")!;

      // Wire 3S LiPo -> L7805 (max 1.0A) -> Standard Servo (2.0A peak > 1.0A triggers current-limit-exceeded)
      const wireInId = s.addElectricalConnection({
        sourcePartId: batId,
        sourceInterfaceId: "bat-power-out",
        sourcePinId: "pin-bat-pos",
        targetPartId: regId,
        targetInterfaceId: "elec-reg-7805-pwr-in",
        targetPinId: "elec-reg-7805-vin-pin",
        connectionType: "power",
        provenance: { method: "user-supplied", source: "test" },
      })!;
      const wireGndId = s.addElectricalConnection({
        sourcePartId: batId,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "pin-bat-neg",
        targetPartId: regId,
        targetInterfaceId: "elec-reg-7805-gnd",
        targetPinId: "elec-reg-7805-gnd-pin",
        connectionType: "ground",
        provenance: { method: "user-supplied", source: "test" },
      })!;
      const wireOut1Id = s.addElectricalConnection({
        sourcePartId: regId,
        sourceInterfaceId: "elec-reg-7805-pwr-out",
        sourcePinId: "elec-reg-7805-vout-pin",
        targetPartId: servo1Id,
        targetInterfaceId: "servo-pwr-in",
        targetPinId: "servo-vcc",
        connectionType: "power",
        provenance: { method: "user-supplied", source: "test" },
      })!;
      expect(wireInId && wireGndId && wireOut1Id).toBeTruthy();

      const ctx = getStoreContext();
      const rep = analyzeRobotEngineering(ctx);
      const railFinding = rep.findings.find(
        (f) =>
          f.domain === "electrical" &&
          (f.code === "rail-current-exceeded" ||
            f.code === "current-limit-exceeded") &&
          f.target?.partId === regId
      );
      expect(railFinding).toBeDefined();

      const actions = registry.resolveActionsForFinding(railFinding!, ctx);
      expect(actions).toHaveLength(1);
      const proposal = registry.planProposalForFinding(
        railFinding!,
        actions[0]!.actionId,
        ctx
      )!;
      expect(
        proposal.preview.affectedConnections.some((c) => c.outcome === "modified")
      ).toBe(true);

      const preHistoryLen = useRobotStore.getState().historyPast.length;
      const preWireCount = useRobotStore.getState().electricalConnections.length;

      const res = executeApprovedEngineeringAction({
        proposal,
        approved: true,
        port,
        registry,
      });
      expect(res.status).toBe("applied");
      expect(res.findingResolved).toBe(true);

      const afterState = useRobotStore.getState();
      expect(
        afterState.parts.find((p) => p.id === regId)?.electricalCatalogueId
      ).toBe("elec-buck-5v");
      expect(afterState.electricalConnections).toHaveLength(preWireCount);
      expect(
        afterState.electricalConnections.find((c) => c.id === wireInId)
          ?.targetInterfaceId
      ).toBe("elec-buck-5v-pwr-in");
      expect(
        afterState.electricalConnections.find((c) => c.id === wireOut1Id)
          ?.sourceInterfaceId
      ).toBe("elec-buck-5v-pwr-out");
      expect(afterState.historyPast.length).toBe(preHistoryLen + 1);

      // Single undo restores both L7805 component and original L7805 interface/pin IDs
      expect(afterState.undo()).toBe(true);
      const undone = useRobotStore.getState();
      expect(
        undone.parts.find((p) => p.id === regId)?.electricalCatalogueId
      ).toBe("elec-reg-7805");
      expect(
        undone.electricalConnections.find((c) => c.id === wireInId)
          ?.targetInterfaceId
      ).toBe("elec-reg-7805-pwr-in");
    });

    it("repairs missing power and ground connections atomically and rejects ambiguous multi-supply topologies", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      useRobotStore.getState().removeController();
      const s = useRobotStore.getState();
      const batId = s.installElectricalCatalogueItem("elec-lipo-3s")!;
      const buckId = s.installElectricalCatalogueItem("elec-buck-5v")!;
      const sensorId = s.installElectricalCatalogueItem("elec-hcsr04-ultrasonic")!;

      // Wire 3S LiPo -> 5V Buck (power + ground), leave 5V ultrasonic sensor unwired
      s.addElectricalConnection({
        sourcePartId: batId,
        sourceInterfaceId: "bat-power-out",
        sourcePinId: "pin-bat-pos",
        targetPartId: buckId,
        targetInterfaceId: "elec-buck-5v-pwr-in",
        targetPinId: "elec-buck-5v-vin-pin",
        connectionType: "power",
        provenance: { method: "user-supplied", source: "test" },
      });
      s.addElectricalConnection({
        sourcePartId: batId,
        sourceInterfaceId: "bat-gnd",
        sourcePinId: "pin-bat-neg",
        targetPartId: buckId,
        targetInterfaceId: "elec-buck-5v-gnd",
        targetPinId: "elec-buck-5v-gnd-pin",
        connectionType: "ground",
        provenance: { method: "user-supplied", source: "test" },
      });

      const ctx1 = getStoreContext();
      const rep1 = analyzeRobotEngineering(ctx1);
      const missingPower = rep1.findings.find(
        (f) =>
          f.domain === "electrical" &&
          f.code === "missing-power-connection" &&
          f.target?.partId === sensorId
      );
      expect(missingPower).toBeDefined();

      const actions1 = registry.resolveActionsForFinding(missingPower!, ctx1);
      expect(actions1).toHaveLength(1);
      expect(actions1[0]?.kind).toBe("electrical-repair-wiring");

      const proposal = registry.planProposalForFinding(
        missingPower!,
        actions1[0]!.actionId,
        ctx1
      )!;
      // Pairs power + ground return atomically
      expect(proposal.preview.affectedConnections).toHaveLength(2);
      expect(
        proposal.preview.affectedConnections.every((c) => c.outcome === "added")
      ).toBe(true);

      const preHistoryLen = useRobotStore.getState().historyPast.length;
      const preWireCount = useRobotStore.getState().electricalConnections.length;
      const res = executeApprovedEngineeringAction({
        proposal,
        approved: true,
        port,
        registry,
      });
      expect(res.status).toBe("applied");
      expect(res.findingResolved).toBe(true);
      expect(useRobotStore.getState().electricalConnections).toHaveLength(
        preWireCount + 2
      );
      expect(useRobotStore.getState().historyPast.length).toBe(preHistoryLen + 1);

      // Single undo removes both added power + ground wires cleanly
      expect(useRobotStore.getState().undo()).toBe(true);
      expect(useRobotStore.getState().electricalConnections).toHaveLength(
        preWireCount
      );

      // Ambiguity rejection: install a second compatible 5V supply -> cannot safely guess which supply to wire
      useRobotStore.getState().installElectricalCatalogueItem("elec-reg-7805");
      const ambiguousCtx = getStoreContext();
      expect(
        registry.resolveActionsForFinding(missingPower!, ambiguousCtx)
      ).toEqual([]);
    });

    it("repairs standalone missing-ground-reference without duplicating power connections", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      const s = useRobotStore.getState();
      const batId = s.installElectricalCatalogueItem("elec-lipo-3s")!;
      const buckId = s.installElectricalCatalogueItem("elec-buck-5v")!;
      s.addElectricalConnection({
        sourcePartId: batId,
        sourceInterfaceId: "bat-power-out",
        sourcePinId: "pin-bat-pos",
        targetPartId: buckId,
        targetInterfaceId: "elec-buck-5v-pwr-in",
        targetPinId: "elec-buck-5v-vin-pin",
        connectionType: "power",
        provenance: { method: "user-supplied", source: "test" },
      });

      const ctx = getStoreContext();
      const rep = analyzeRobotEngineering(ctx);
      const missingGnd = rep.findings.find(
        (f) =>
          f.domain === "electrical" &&
          f.code === "missing-ground-reference" &&
          f.target?.partId === buckId
      );
      expect(missingGnd).toBeDefined();

      const proposal = registry.planProposalForFinding(
        missingGnd!,
        registry.resolveActionsForFinding(missingGnd!, ctx)[0]!.actionId,
        ctx
      )!;
      const res = executeApprovedEngineeringAction({
        proposal,
        approved: true,
        port,
        registry,
      });
      expect(res.status).toBe("applied");
      expect(res.findingResolved).toBe(true);
      expect(
        useRobotStore
          .getState()
          .electricalConnections.some(
            (c) => c.connectionType === "ground" && c.sourcePartId === buckId
          )
      ).toBe(true);
    });
  });

  describe("EA-UX-1: Quick Fix Experience (suggestFindingSolution)", () => {
    it("generates an actionable solution with auto-fix and zero store mutation for supported findings", () => {
      const elevatedId = addElevatedPayloadForHighCom(2.2);
      const beforeState = useRobotStore.getState();
      const elevatedPart = beforeState.parts.find((p) => p.id === elevatedId)!;
      const beforePartsSnapshot = JSON.stringify(beforeState.parts);
      const beforeConnSnapshot = JSON.stringify(beforeState.connections);
      const beforeElecSnapshot = JSON.stringify(beforeState.electricalConnections);
      const beforeHistoryLen = beforeState.historyPast.length;

      const context = getStoreContext();
      const report = analyzeRobotEngineering(context);
      const comFinding = report.findings.find(
        (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
      );
      expect(comFinding).toBeDefined();

      const solution = suggestFindingSolution({
        finding: comFinding!,
        context,
      });

      expect(solution.findingId).toBe(comFinding!.id);
      expect(solution.findingCode).toBe(comFinding!.code);
      expect(solution.automationStatus).toBe("automatic-available");
      expect(solution.availableActions.length).toBeGreaterThan(0);
      expect(solution.unavailabilityReason).toBeUndefined();
      expect(solution.whatIsWrong.length).toBeGreaterThan(10);
      expect(solution.whyItIsHappening.length).toBeGreaterThan(10);
      expect(solution.impactOnRobot.length).toBeGreaterThan(10);
      expect(solution.recommendedCorrection.length).toBeGreaterThan(10);
      expect(solution.manualSteps.length).toBeGreaterThan(0);
      expect(solution.recommendedWorkspace).toBe("Workshop");
      expect(
        solution.affectedTargets.some((t) => t.includes(elevatedPart.name)) ||
          solution.affectedTargets.length > 0
      ).toBe(true);

      // Pure diagnostic inspection: never mutates robot store or undo history
      const afterState = useRobotStore.getState();
      expect(JSON.stringify(afterState.parts)).toBe(beforePartsSnapshot);
      expect(JSON.stringify(afterState.connections)).toBe(beforeConnSnapshot);
      expect(JSON.stringify(afterState.electricalConnections)).toBe(
        beforeElecSnapshot
      );
      expect(afterState.historyPast.length).toBe(beforeHistoryLen);
    });

    it("provides concrete explanations and explicit unavailabilityReason when automatic fix is unsupported", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const ctx = getStoreContext();

      // 1) Electrical finding on a non-catalogue part lacks verified drop-in catalogue replacement
      const batteryPart = ctx.parts.find((p) => p.type === "Battery");
      expect(batteryPart).toBeDefined();
      expect(batteryPart!.electricalCatalogueId).toBeUndefined();
      const unsupportedElecFinding = {
        id: "elec:test-unsupported-battery",
        code: "voltage-mismatch",
        domain: "electrical" as const,
        kind: "error" as const,
        verificationStatus: "verified" as const,
        category: "Voltage Compatibility",
        title: "Battery rail voltage mismatch",
        explanation: "Connected consumer expects 5V rather than 11.1V pack output.",
        consequence: "Overvoltage may damage downstream logic electronics.",
        correctiveAction: "Insert a 5V buck regulator between battery and logic loads.",
        target: { partId: batteryPart!.id },
      };

      const elecSolution = suggestFindingSolution({
        finding: unsupportedElecFinding,
        context: ctx,
        registry,
      });
      expect(elecSolution.automationStatus).toBe("manual-only");
      expect(elecSolution.availableActions).toHaveLength(0);
      expect(elecSolution.recommendedWorkspace).toBe("Electrical");
      expect(elecSolution.unavailabilityReason).toMatch(/catalogue|electrical|replace/i);
      expect(elecSolution.manualSteps.length).toBeGreaterThan(0);

      // 2) Locked drivetrain / missing wheel finding cannot auto-fix foundation/drivetrain parts
      const motorPart = ctx.parts.find((p) => p.type === "Motor");
      expect(motorPart).toBeDefined();
      const drivetrainFinding = {
        id: "mech:motor-missing-wheel:test",
        code: "motor-missing-wheel",
        domain: "mechanical" as const,
        kind: "error" as const,
        verificationStatus: "verified" as const,
        category: "Drivetrain",
        title: "Drive motor missing wheel",
        explanation: "Drive motor has no attached wheel.",
        consequence: "Motor torque cannot propel the chassis.",
        correctiveAction: "Attach a compatible wheel in Drivetrain setup.",
        target: { partId: motorPart!.id },
      };
      const mechSolution = suggestFindingSolution({
        finding: drivetrainFinding,
        context: ctx,
        registry,
      });
      expect(mechSolution.automationStatus).toBe("manual-only");
      expect(mechSolution.availableActions).toHaveLength(0);
      expect(mechSolution.recommendedWorkspace).toBe("Workshop");
      expect(mechSolution.unavailabilityReason).toBeTruthy();

      // 3) Simulation & Programming domains expose manual diagnostics + read-only simulation guard
      const progFinding = {
        id: "prog:unreachable:test",
        code: "unreachable-robotics-branch",
        domain: "programming" as const,
        kind: "warning" as const,
        verificationStatus: "verified" as const,
        category: "Control Flow",
        title: "Unreachable robotics branch",
        explanation: "Instruction cannot run without a preceding obstacle event.",
        target: { instructionId: "instr-1" },
      };
      const progSolution = suggestFindingSolution({
        finding: progFinding,
        context: ctx,
        registry,
      });
      expect(progSolution.automationStatus).toBe("manual-only");
      expect(progSolution.availableActions).toHaveLength(0);
      expect(progSolution.recommendedWorkspace).toBe("Program Builder");
      expect(progSolution.unavailabilityReason).toMatch(/Program Builder/i);

      // 4) Auto-fixable finding explicitly blocked when allowAutomaticActions === false (Simulation workspace)
      const elevatedId = addElevatedPayloadForHighCom(2.2);
      const ctxWithElevated = getStoreContext();
      const reportWithElevated = analyzeRobotEngineering(ctxWithElevated);
      const comFinding = reportWithElevated.findings.find(
        (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
      )!;
      expect(elevatedId).toBeTruthy();

      const simReadOnlySolution = suggestFindingSolution({
        finding: comFinding,
        context: ctxWithElevated,
        registry,
        allowAutomaticActions: false,
      });
      expect(simReadOnlySolution.automationStatus).toBe("manual-only");
      expect(simReadOnlySolution.availableActions).toHaveLength(0);
      expect(simReadOnlySolution.unavailabilityReason).toMatch(/Simulation/i);

      // 5) Passed findings report informational-passed status with no Fix action
      const passedFinding = reportWithElevated.findings.find(
        (f) => f.kind === "passed"
      );
      if (passedFinding) {
        const passedSolution = suggestFindingSolution({
          finding: passedFinding,
          context: ctxWithElevated,
          registry,
        });
        expect(passedSolution.automationStatus).toBe("informational-passed");
        expect(passedSolution.availableActions).toHaveLength(0);
      }
    });
  });

  describe("EA-3: Structural, Drivetrain & Integrity Acceptance Checks", () => {
    it("enforces structural category/role compatibility, preserves parent & child attachment transforms and UI selection state, and rejects unsafe replacements", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      // 1. Crossbar must NEVER be replaced with spacer, hex-standoff, or l-bracket
      const crossbarId = addCatalogueStructuralPart("crossbar");
      const customBallastId = addElevatedPayloadForHighCom(0.22);
      useRobotStore.getState().updatePartMass(customBallastId, 11.5);
      // Set small-omni wheels so motor upgrade cannot mask structural rejection
      const preMotors = useRobotStore
        .getState()
        .parts.filter((p) => p.type === "Motor");
      useRobotStore.getState().selectWheelCatalogueItem("small-omni");
      for (const m of preMotors) {
        useRobotStore.getState().assignWheel(m.id);
      }
      const crossbarFinding = {
        id: "mech:test:crossbar-mass",
        code: "excessive-mass-for-drivetrain",
        domain: "mechanical" as const,
        kind: "warning" as const,
        verificationStatus: "verified" as const,
        title: "Assembly mass is excessive",
        explanation: "Crossbar should not become a spacer.",
        target: { partId: crossbarId, affectedPartIds: [crossbarId] },
      };
      expect(
        registry.resolveActionsForFinding(crossbarFinding, getStoreContext())
      ).toEqual([]);

      // 2. Box-beam with parent offset and child l-bracket preserves transforms and UI selection state
      assembleConfiguredRobotFixture({ wireEscAndMotors: false });
      const ballastId = addElevatedPayloadForHighCom(0.22);
      useRobotStore.getState().updatePartMass(ballastId, 6.0);
      const store = useRobotStore.getState();
      const beamId = store.addStructuralPart("box-beam")!;
      const beamInitial = useRobotStore
        .getState()
        .parts.find((p) => p.id === beamId)!;
      // Offset beam horizontally on parent foundation deck
      useRobotStore
        .getState()
        .updatePartPosition(beamId, [
          beamInitial.position[0] + 0.12,
          beamInitial.position[1],
          beamInitial.position[2],
        ]);
      const childBracketId = useRobotStore
        .getState()
        .addStructuralPart("l-bracket", {
          parentId: beamId,
          parentInterfaceId: "rail-top",
          childInterfaceId: "bracket-base",
        })!;
      const childInitial = useRobotStore
        .getState()
        .parts.find((p) => p.id === childBracketId)!;
      useRobotStore
        .getState()
        .updatePartPosition(childBracketId, [
          childInitial.position[0] + 0.05,
          childInitial.position[1],
          childInitial.position[2],
        ]);

      // Set UI selection to a distinct part & catalogue palette entry
      useRobotStore.getState().selectStructuralCatalogueItem("l-bracket");
      useRobotStore.setState({ selectedId: childBracketId });

      const beamBefore = useRobotStore
        .getState()
        .parts.find((p) => p.id === beamId)!;
      const childBefore = useRobotStore
        .getState()
        .parts.find((p) => p.id === childBracketId)!;
      const beamBeforeBottomY =
        beamBefore.position[1] - beamBefore.size[1] * 0.5;

      const massFinding = {
        id: "mech:test:beam-mass",
        code: "excessive-mass-for-drivetrain",
        domain: "mechanical" as const,
        kind: "warning" as const,
        verificationStatus: "verified" as const,
        title: "Assembly mass is excessive",
        explanation: "Replace heavy beam.",
        target: { partId: beamId, affectedPartIds: [beamId] },
      };

      const ctx = getStoreContext();
      const proposal = registry.resolveProposalsForFinding(massFinding, ctx)[0]!;
      expect(proposal).toBeDefined();
      expect(proposal.changes[0]).toMatchObject({
        kind: "mechanical-component-replacement",
        replacementKind: "structural",
        afterCatalogueId: "adjustable-bar",
      });

      // Forged replacement with spacer must fail validateProposal without mutation
      const forgedSpacerProposal: EngineeringActionProposal = {
        ...proposal,
        changes: [
          {
            ...(proposal.changes[0] as Extract<
              (typeof proposal.changes)[number],
              { kind: "mechanical-component-replacement" }
            >),
            afterCatalogueId: "spacer",
          },
        ],
      };
      const forgedRes = executeApprovedEngineeringAction({
        proposal: forgedSpacerProposal,
        approved: true,
        port,
        registry,
      });
      expect(forgedRes.status).toBe("validation-failed");
      expect(
        useRobotStore.getState().parts.find((p) => p.id === beamId)
          ?.structuralCatalogueId
      ).toBe("box-beam");

      // Port returns accurate failure outcome for invalid/locked structural replacement
      expect(port.replaceStructuralPart("foundation-chassis", "adjustable-bar").success).toBe(false);
      expect(port.replaceStructuralPart(beamId, "non-existent-id").success).toBe(false);

      // Apply valid box-beam -> adjustable-bar replacement
      const res = executeApprovedEngineeringAction({
        proposal,
        approved: true,
        port,
        registry,
      });
      expect(res.status).toBe("applied");

      const afterState = useRobotStore.getState();
      const beamAfter = afterState.parts.find((p) => p.id === beamId)!;
      const childAfter = afterState.parts.find((p) => p.id === childBracketId)!;

      // Category/role compatible replacement applied
      expect(beamAfter.structuralCatalogueId).toBe("adjustable-bar");
      // Parent flush contact preserved (beam bottom sits on exact deck surface) AND horizontal offset preserved
      expect(beamAfter.position[1] - beamAfter.size[1] * 0.5).toBeCloseTo(
        beamBeforeBottomY,
        4
      );
      expect(beamAfter.position[0]).toBeCloseTo(beamBefore.position[0], 4);
      // Child flush contact preserved (child bottom sits on beam top) AND horizontal offset preserved
      expect(childAfter.position[1] - childAfter.size[1] * 0.5).toBeCloseTo(
        beamAfter.position[1] + beamAfter.size[1] * 0.5,
        4
      );
      expect(childAfter.position[0]).toBeCloseTo(childBefore.position[0], 4);
      // UI selection state preserved
      expect(afterState.selectedId).toBe(childBracketId);
      expect(afterState.selectedStructuralCatalogueId).toBe("l-bracket");
    });

    it("blocks wired motor upgrades when replacement lacks verified electrical specs, never reuses old ratings, and validates against verified specs when provided", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();
      const fixture = assembleConfiguredRobotFixture({
        wireEscAndMotors: true,
        addUltrasonic: false,
      });

      // Assign verified motor electrical specs ONLY to the existing standard-dc motors
      for (const motorId of [fixture.leftMotorId, fixture.rightMotorId]) {
        const motor = useRobotStore
          .getState()
          .parts.find((p) => p.id === motorId)!;
        useRobotStore.getState().assignPartElectricalSpec(motorId, {
          specId: `elec-${motorId}`,
          partId: motorId,
          componentType: "motor",
          model: motor.name,
          interfaces: [
            {
              interfaceId: "motor-drive-input",
              name: "DC Drive Power Input (M+/M-)",
              role: "power-input",
              voltageSpec: { nominalV: 11.1, minV: 6, maxV: 14 },
              currentSpec: { nominalA: 2, maxContinuousA: 3, peakOrStallA: 8 },
              pinIds: ["pin-motor-a", "pin-motor-b"],
              provenance: { method: "user-supplied" },
            },
          ],
          pins: [
            {
              pinId: "pin-motor-a",
              pinName: "M+",
              pinType: "power",
              role: "power-input",
              direction: "input",
              signalTypes: ["pwm"],
              isPower: true,
              provenance: { method: "user-supplied" },
            },
            {
              pinId: "pin-motor-b",
              pinName: "M-",
              pinType: "mixed",
              role: "power-bidirectional",
              direction: "bidirectional",
              signalTypes: ["pwm"],
              isPower: true,
              provenance: { method: "user-supplied" },
            },
          ],
          connectors: [],
          motorSpec: {
            nominalVoltageV: 11.1,
            minVoltageV: 6,
            maxVoltageV: 14,
            ratedCurrentA: 3,
            stallCurrentA: 8,
            reversiblePolarity: true,
          },
          assumptions: [],
          unknownFields: [],
          provenance: { method: "user-supplied" },
        });
      }

      // Add heavy non-replaceable custom ballast so motor-torque limit triggers excessive-mass
      const ballastId = addElevatedPayloadForHighCom(0.22);
      useRobotStore.getState().updatePartMass(ballastId, 19.0);

      const unverifiedCtx = getStoreContext();
      const unverifiedReport = analyzeRobotEngineering(unverifiedCtx);
      const massFinding = unverifiedReport.findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      expect(massFinding).toBeDefined();

      // 1) Simulate higher-torque replacement motors lacking verified electrical curves -> MUST block wired replacement (never reuse old 8A rating)
      const highTorqueDef = motorCatalogue.find((m) => m.id === "high-torque-dc")!;
      const rs550Def = motorCatalogue.find((m) => m.id === "rs-550-gearmotor")!;
      const originalHighTorqueEngSpec = highTorqueDef.engineeringSpec;
      const originalRs550EngSpec = rs550Def.engineeringSpec;
      try {
        if (originalHighTorqueEngSpec?.category === "motor") {
          highTorqueDef.engineeringSpec = {
            ...structuredClone(originalHighTorqueEngSpec),
            electrical: undefined,
          };
        }
        if (originalRs550EngSpec?.category === "motor") {
          rs550Def.engineeringSpec = {
            ...structuredClone(originalRs550EngSpec),
            electrical: undefined,
          };
        }

        const strippedCtx = getStoreContext();
        expect(registry.resolveActionsForFinding(massFinding, strippedCtx)).toEqual(
          []
        );
        expect(
          useRobotStore
            .getState()
            .replaceDrivetrainMotors(
              [fixture.leftMotorId, fixture.rightMotorId],
              "high-torque-dc"
            )
        ).toBe(false);
        expect(
          useRobotStore.getState().parts.find((p) => p.id === fixture.leftMotorId)
            ?.motorCatalogueId
        ).toBe("standard-dc");

        // Forged proposal targeting unverified wired high-torque-dc must fail validateProposal
        const forgedUnverifiedProposal: EngineeringActionProposal = {
          proposalId: "forged-unverified-motor",
          actionId: "mechanical-mass-action-drivetrain-motor",
          findingId: massFinding.id,
          findingCode: massFinding.code,
          domain: "mechanical",
          kind: "mechanical-replace-component",
          title: "Upgrade to High-Torque DC Gear Motor",
          explanation: "Should block missing electrical specs.",
          stateFingerprint: computeAssemblyActionFingerprint(strippedCtx),
          changes: [
            {
              kind: "mechanical-component-replacement",
              replacementKind: "drivetrain-motor",
              targetPartIds: [fixture.leftMotorId, fixture.rightMotorId],
              targetNames: ["Left", "Right"],
              beforeCatalogueId: "standard-dc,standard-dc",
              afterCatalogueId: "high-torque-dc",
              beforeTotalMassKg: 21,
              afterTotalMassKg: 21.2,
              beforePushToWeight: 0.12,
              afterPushToWeight: 0.24,
            },
          ],
          affectedPartIds: [fixture.leftMotorId, fixture.rightMotorId],
          affectedConnectionIds: [],
          validation: { valid: true, issues: [], warnings: [] },
          isApplicable: true,
          preview: {
            beforeSummary: [],
            afterSummary: [],
            warnings: [],
            affectedConnections: [],
          },
          createdAtIso: new Date().toISOString(),
        };
        const forgedUnverifiedRes = executeApprovedEngineeringAction({
          proposal: forgedUnverifiedProposal,
          approved: true,
          port,
          registry,
        });
        expect(forgedUnverifiedRes.status).toBe("validation-failed");

        // Manual explanation explicitly identifies missing verified electrical specs on wired replacement motors
        const unverifiedSolution = suggestFindingSolution({
          finding: massFinding,
          context: strippedCtx,
          registry,
        });
        expect(unverifiedSolution.automationStatus).toBe("manual-only");
        expect(unverifiedSolution.unavailabilityReason).toMatch(
          /lack verified electrical/i
        );

        // 2) When replacement motor HAS verified electrical specifications, validate strictly against its own ratings
        highTorqueDef.engineeringSpec = {
          ...structuredClone(originalHighTorqueEngSpec!),
          electrical: {
            nominalVoltageV: 11.1,
            minVoltageV: 6,
            maxVoltageV: 14,
            noLoadCurrentA: 0.5,
            ratedCurrentA: 4,
            stallCurrentA: 14,
            provenance: {
              method: "datasheet",
              verified: true,
              source: "test:verified-high-torque-dc",
            },
          },
        };

        const preState = useRobotStore.getState();
        const preElecConnCount = preState.electricalConnections.length;
        const preHistoryLen = preState.historyPast.length;
        const verifiedCtx = getStoreContext();

        const proposal = registry.resolveProposalsForFinding(
          massFinding,
          verifiedCtx
        )[0]!;
        expect(proposal).toBeDefined();
        expect(proposal.changes[0]).toMatchObject({
          kind: "mechanical-component-replacement",
          replacementKind: "drivetrain-motor",
          afterCatalogueId: "high-torque-dc",
        });

        const res = executeApprovedEngineeringAction({
          proposal,
          approved: true,
          port,
          registry,
        });
        expect(res.status).toBe("applied");
        expect(res.findingResolved).toBe(true);

        const postState = useRobotStore.getState();
        const leftAfter = postState.parts.find(
          (p) => p.id === fixture.leftMotorId
        )!;
        const rightAfter = postState.parts.find(
          (p) => p.id === fixture.rightMotorId
        )!;
        expect(leftAfter.motorCatalogueId).toBe("high-torque-dc");
        expect(rightAfter.motorCatalogueId).toBe("high-torque-dc");
        // Uses the replacement motor's own verified 14A stall spec, never the old motor's 8A spec
        expect(leftAfter.electricalSpec).toBeUndefined();
        expect(resolvePartElectricalSpec(leftAfter)?.motorSpec?.stallCurrentA).toBe(
          14
        );
        expect(postState.electricalConnections).toHaveLength(preElecConnCount);
        expect(postState.parts.some((p) => p.id === fixture.leftWheelId)).toBe(
          true
        );
        expect(postState.parts.some((p) => p.id === fixture.rightWheelId)).toBe(
          true
        );
        expect(postState.historyPast.length).toBe(preHistoryLen + 1);

        expect(postState.undo()).toBe(true);
        expect(
          useRobotStore.getState().parts.find((p) => p.id === fixture.leftMotorId)
            ?.motorCatalogueId
        ).toBe("standard-dc");

        // Driver limit rejection against replacement's verified 14A stall: L298N (3A peak) rejects
        const escIds = useRobotStore
          .getState()
          .parts.filter((p) => p.electricalCatalogueId === "elec-esc-brushed-30a")
          .map((p) => p.id);
        for (const escId of escIds) {
          useRobotStore.getState().deletePartById(escId);
        }
        const l298nId = useRobotStore
          .getState()
          .installElectricalCatalogueItem("elec-l298n-hbridge")!;
        useRobotStore.getState().addElectricalConnection({
          sourcePartId: l298nId,
          sourceInterfaceId: "l298n-motor-out",
          targetPartId: fixture.leftMotorId,
          targetInterfaceId: "motor-drive-input",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        });
        const rejected = useRobotStore
          .getState()
          .replaceDrivetrainMotors(
            [fixture.leftMotorId, fixture.rightMotorId],
            "high-torque-dc"
          );
        expect(rejected).toBe(false);
        expect(
          useRobotStore.getState().parts.find((p) => p.id === fixture.leftMotorId)
            ?.motorCatalogueId
        ).toBe("standard-dc");
      } finally {
        highTorqueDef.engineeringSpec = originalHighTorqueEngSpec;
        rs550Def.engineeringSpec = originalRs550EngSpec;
      }

      // 3) Unwired replacement never silently retains old motor electrical ratings
      const unwiredFixture = assembleConfiguredRobotFixture({
        wireEscAndMotors: false,
      });
      useRobotStore.getState().assignPartElectricalSpec(unwiredFixture.leftMotorId, {
        specId: `elec-${unwiredFixture.leftMotorId}`,
        partId: unwiredFixture.leftMotorId,
        componentType: "motor",
        model: "Old Motor",
        interfaces: [
          {
            interfaceId: "motor-drive-input",
            name: "DC Drive Power Input (M+/M-)",
            role: "power-input",
            voltageSpec: { nominalV: 11.1 },
            currentSpec: { nominalA: 3, maxContinuousA: 3, peakOrStallA: 8 },
            pinIds: ["pin-motor-a", "pin-motor-b"],
            provenance: { method: "user-supplied" },
          },
        ],
        pins: [],
        connectors: [],
        motorSpec: {
          nominalVoltageV: 11.1,
          ratedCurrentA: 3,
          stallCurrentA: 8,
        },
        assumptions: [],
        unknownFields: [],
        provenance: { method: "user-supplied" },
      });
      expect(
        useRobotStore
          .getState()
          .replaceDrivetrainMotors(
            [unwiredFixture.leftMotorId, unwiredFixture.rightMotorId],
            "high-torque-dc"
          )
      ).toBe(true);
      const unwiredAfter = useRobotStore
        .getState()
        .parts.find((p) => p.id === unwiredFixture.leftMotorId)!;
      expect(unwiredAfter.electricalSpec).toBeUndefined();
      // Replaces old 8A rating strictly with high-torque-dc's own 5.2A datasheet stall rating
      expect(
        resolvePartElectricalSpec(unwiredAfter)?.motorSpec?.stallCurrentA
      ).toBe(5.2);
      // An unverified custom motor with omitted electrical ratings exposes unknownFields rather than old 8A rating
      expect(
        resolvePartElectricalSpec({
          ...unwiredAfter,
          motorCatalogueId: undefined,
          engineeringSpec: undefined,
        })?.unknownFields
      ).toContain("stallCurrentA");
    });

    it("rejects incompatible wheel motor upgrades without mutating parts, wheels, wiring, or history", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();
      const fixture = assembleConfiguredRobotFixture({
        wireEscAndMotors: false,
      });

      // Small Omni Wheel is incompatible with high-torque-dc
      useRobotStore.getState().selectWheelCatalogueItem("small-omni");
      useRobotStore.getState().assignWheel(fixture.leftMotorId);
      useRobotStore.getState().assignWheel(fixture.rightMotorId);

      const ballastId = addElevatedPayloadForHighCom(0.22);
      useRobotStore.getState().updatePartMass(ballastId, 35.0);

      const beforeState = useRobotStore.getState();
      const beforeParts = JSON.stringify(beforeState.parts);
      const beforeConns = JSON.stringify(beforeState.connections);
      const beforeHistoryLen = beforeState.historyPast.length;

      const ctx = getStoreContext();
      const report = analyzeRobotEngineering(ctx);
      const massFinding = report.findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      expect(massFinding).toBeDefined();
      expect(registry.resolveActionsForFinding(massFinding, ctx)).toEqual([]);

      // Direct store mutation guard
      expect(
        useRobotStore
          .getState()
          .replaceDrivetrainMotors(
            [fixture.leftMotorId, fixture.rightMotorId],
            "high-torque-dc"
          )
      ).toBe(false);

      // Forged EA proposal must fail validateProposal without mutating store
      const forgedMotorProposal: EngineeringActionProposal = {
        proposalId: "forged-motor-upgrade",
        actionId: "mechanical-mass-action-drivetrain-motor",
        findingId: massFinding.id,
        findingCode: massFinding.code,
        domain: "mechanical",
        kind: "mechanical-replace-component",
        title: "Upgrade to High-Torque DC Gear Motor",
        explanation: "Should reject incompatible wheel.",
        stateFingerprint: computeAssemblyActionFingerprint(ctx),
        changes: [
          {
            kind: "mechanical-component-replacement",
            replacementKind: "drivetrain-motor",
            targetPartIds: [fixture.leftMotorId, fixture.rightMotorId],
            targetNames: ["Left", "Right"],
            beforeCatalogueId: "standard-dc,standard-dc",
            afterCatalogueId: "high-torque-dc",
            beforeTotalMassKg: 12,
            afterTotalMassKg: 12.68,
            beforePushToWeight: 0.1,
            afterPushToWeight: 0.2,
          },
        ],
        affectedPartIds: [fixture.leftMotorId, fixture.rightMotorId],
        affectedConnectionIds: [],
        validation: { valid: true, issues: [], warnings: [] },
        isApplicable: true,
        preview: {
          beforeSummary: [],
          afterSummary: [],
          warnings: [],
          affectedConnections: [],
        },
        createdAtIso: new Date().toISOString(),
      };
      const execRes = executeApprovedEngineeringAction({
        proposal: forgedMotorProposal,
        approved: true,
        port,
        registry,
      });
      expect(execRes.status).toBe("validation-failed");
      expect(execRes.validation.issues.join(" ")).toMatch(/incompatible/i);

      const afterState = useRobotStore.getState();
      expect(JSON.stringify(afterState.parts)).toBe(beforeParts);
      expect(JSON.stringify(afterState.connections)).toBe(beforeConns);
      expect(afterState.historyPast.length).toBe(beforeHistoryLen);
    });

    it("diagnoses traction-limited, wheel-incompatible, custom-part, and unverified manual fallbacks accurately without generic blocker lists", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const fixture = assembleConfiguredRobotFixture({
        wireEscAndMotors: false,
      });

      // 1. Custom part + incompatible wheel (Small Omni Wheel blocks high-torque-dc)
      useRobotStore.getState().selectWheelCatalogueItem("small-omni");
      useRobotStore.getState().assignWheel(fixture.leftMotorId);
      useRobotStore.getState().assignWheel(fixture.rightMotorId);
      const ballastId = addElevatedPayloadForHighCom(0.22);
      useRobotStore.getState().updatePartMass(ballastId, 35.0);

      const wheelCtx = getStoreContext();
      const wheelFinding = analyzeRobotEngineering(wheelCtx).findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      const wheelSolution = suggestFindingSolution({
        finding: wheelFinding,
        context: wheelCtx,
        registry,
      });
      expect(wheelSolution.automationStatus).toBe("manual-only");
      expect(wheelSolution.unavailabilityReason).toMatch(/Small Omni Wheel/i);
      expect(wheelSolution.unavailabilityReason).toMatch(/custom|non-catalogue/i);
      expect(wheelSolution.unavailabilityReason).not.toMatch(/traction limits/i);

      // 2. Traction-limited + custom heavy part (4WD with low-friction tires so traction caps P/W < 0.15)
      assembleConfiguredRobotFixture({
        drivetrainType: "differential-4",
        wireEscAndMotors: false,
      });
      const tractionBallastId = addElevatedPayloadForHighCom(0.2);
      useRobotStore.getState().updatePartMass(tractionBallastId, 6.0);
      useRobotStore.setState((s) => ({
        parts: s.parts.map((p) =>
          p.type === "Wheel"
            ? {
                ...p,
                engineeringSpec: {
                  category: "wheel" as const,
                  treadType: "hard-plastic" as const,
                  traction: { staticFrictionCoeff: 0.12 },
                },
              }
            : p
        ),
      }));

      const tractionCtx = getStoreContext();
      const tractionFinding = analyzeRobotEngineering(tractionCtx).findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      expect(tractionFinding).toBeDefined();
      const tractionSolution = suggestFindingSolution({
        finding: tractionFinding,
        context: tractionCtx,
        registry,
      });
      expect(tractionSolution.automationStatus).toBe("manual-only");
      expect(tractionSolution.unavailabilityReason).toMatch(/tire traction/i);
      expect(tractionSolution.unavailabilityReason).not.toMatch(/incompatible wheels/i);

      // 3. Unverified assumption fallback
      const unverifiedFinding = {
        ...tractionFinding,
        verificationStatus: "unverified" as const,
      };
      const unverifiedSolution = suggestFindingSolution({
        finding: unverifiedFinding,
        context: tractionCtx,
        registry,
      });
      expect(unverifiedSolution.automationStatus).toBe("manual-only");
      expect(unverifiedSolution.unavailabilityReason).toMatch(/unverified/i);
    });

    it("reports findingResolved: false on partial structural improvement and findingResolved: true when threshold is cleared", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();

      // Part A: Partial improvement -> findingResolved: false
      assembleConfiguredRobotFixture({ wireEscAndMotors: false });
      const beam1 = addCatalogueStructuralPart("box-beam");
      const custom1 = addElevatedPayloadForHighCom(0.22);
      const partialCtxTotal = 20.0;
      useRobotStore.getState().updatePartMass(custom1, partialCtxTotal);

      const partialCtx = getStoreContext();
      const partialReport = analyzeRobotEngineering(partialCtx);
      const partialFinding = partialReport.findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      expect(partialFinding).toBeDefined();
      // Ensures all relevant contributors (not just top 2) are included so box-beam is discovered
      expect(partialFinding.target?.affectedPartIds).toContain(beam1);

      const partialProposal = registry.resolveProposalsForFinding(
        partialFinding,
        partialCtx
      )[0]!;
      expect(partialProposal).toBeDefined();
      expect(partialProposal.validation.warnings.join(" ")).toMatch(/partial/i);

      const partialResult = executeApprovedEngineeringAction({
        proposal: partialProposal,
        approved: true,
        port,
        registry,
      });
      expect(partialResult.status).toBe("applied");
      expect(partialResult.findingResolved).toBe(false);

      // Part B: Threshold-clearing structural replacement -> findingResolved: true
      assembleConfiguredRobotFixture({ wireEscAndMotors: false });
      const beam2 = addCatalogueStructuralPart("box-beam");
      const custom2 = addElevatedPayloadForHighCom(0.22);
      // Set custom2 mass so total mass is ~ 18.95 kg (P/W ~ 0.1489 < 0.15);
      // dropping 0.28 kg brings total mass to ~ 18.67 kg (P/W ~ 0.1512 >= 0.15).
      const currentPartsTotalExceptCustom2 = useRobotStore
        .getState()
        .parts.filter((p) => p.id !== custom2)
        .reduce((sum, p) => sum + (p.massKg ?? p.mass ?? 0), 0);
      useRobotStore
        .getState()
        .updatePartMass(custom2, Number((18.95 - currentPartsTotalExceptCustom2).toFixed(3)));

      const resolveCtx = getStoreContext();
      const resolveFinding = analyzeRobotEngineering(resolveCtx).findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      expect(resolveFinding).toBeDefined();
      expect(resolveFinding.target?.affectedPartIds).toContain(beam2);

      const resolveProposal = registry.resolveProposalsForFinding(
        resolveFinding,
        resolveCtx
      )[0]!;
      expect(resolveProposal).toBeDefined();

      const resolveResult = executeApprovedEngineeringAction({
        proposal: resolveProposal,
        approved: true,
        port,
        registry,
      });
      expect(resolveResult.status).toBe("applied");
      expect(resolveResult.findingResolved).toBe(true);
    });

    it("invalidates state fingerprint and marks proposal stale when structuralCatalogueId changes", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();
      assembleConfiguredRobotFixture({ wireEscAndMotors: false });
      const beamId = addCatalogueStructuralPart("box-beam");
      const customId = addElevatedPayloadForHighCom(0.22);
      useRobotStore.getState().updatePartMass(customId, 19.0);

      const ctxBefore = getStoreContext();
      const fpBefore = computeAssemblyActionFingerprint(ctxBefore);
      const finding = analyzeRobotEngineering(ctxBefore).findings.find(
        (f) => f.code === "excessive-mass-for-drivetrain"
      )!;
      const proposal = registry.resolveProposalsForFinding(finding, ctxBefore)[0]!;

      // Mutate only structuralCatalogueId on a part (keeping mass/size/position identical)
      useRobotStore.setState((s) => ({
        parts: s.parts.map((p) =>
          p.id === beamId
            ? { ...p, structuralCatalogueId: "structural-rail" }
            : p
        ),
      }));

      const ctxAfter = getStoreContext();
      const fpAfter = computeAssemblyActionFingerprint(ctxAfter);
      expect(fpAfter).not.toBe(fpBefore);

      const staleResult = executeApprovedEngineeringAction({
        proposal,
        approved: true,
        port,
        registry,
      });
      expect(staleResult.status).toBe("stale");
      expect(
        useRobotStore.getState().parts.find((p) => p.id === beamId)
          ?.structuralCatalogueId
      ).toBe("structural-rail");
    });

    it("invalidates fingerprint on electricalSpec, wireGaugeAwg, visualProgram, and arena changes and cancels guide scheduler cleanly", () => {
      vi.useFakeTimers();
      try {
        const base = getStoreContext();
        const fpBase = computeAssemblyActionFingerprint(base);
        const fpArena = computeAssemblyActionFingerprint({
          ...base,
          selectedArenaId: "combat-box-1v1",
        });
        expect(fpArena).not.toBe(fpBase);

        const fpProgram = computeAssemblyActionFingerprint({
          ...base,
          visualProgram: {
            version: 1,
            id: "changed-prog",
            name: "Changed",
            updatedAtIso: "2026-12-17T00:00:00.000Z",
            instructions: [],
          },
        });
        expect(fpProgram).not.toBe(fpBase);

        const analyzeSpy = vi.fn(() =>
          analyzeRobotEngineering({
            parts: base.parts,
            connections: base.connections,
            electricalConnections: base.electricalConnections,
            foundation: base.foundation,
            drivetrain: base.drivetrain,
            visualProgram: null,
          })
        );
        const scheduler = createEngineeringGuideScheduler({
          debounceMs: 180,
          analyze: analyzeSpy,
          onStateChange: () => {},
        });
        scheduler.schedule({
          parts: base.parts,
          connections: base.connections,
          electricalConnections: base.electricalConnections,
          foundation: base.foundation,
          drivetrain: base.drivetrain,
          visualProgram: null,
        });
        expect(scheduler.getState().isAnalyzing).toBe(true);
        scheduler.cancel();
        expect(scheduler.getState().isAnalyzing).toBe(false);
        vi.advanceTimersByTime(250);
        expect(analyzeSpy).not.toHaveBeenCalled();
        scheduler.dispose();
      } finally {
        vi.useRealTimers();
      }
    });

    it("supports cross-partType drop-in replacement of overloaded elec-breadboard-400 with elec-pdb-xt60 or elec-terminal-block preserving attached wires", () => {
      const registry = createDefaultEngineeringActionRegistry();
      const port = createRobotStoreActionPort();
      const store = useRobotStore.getState();
      store.startNewBuild();
      store.confirmFoundation();
      store.installBattery("compact-lipo");
      const bbId = store.installHardwareComponent("elec-breadboard-400")!;
      const servoA = store.installHardwareComponent("elec-servo-actuator")!;
      const servoB = store.installHardwareComponent("elec-servo-actuator")!;
      const servoC = store.installHardwareComponent("elec-servo-actuator")!;
      const batId = useRobotStore
        .getState()
        .parts.find((p) => p.type === "Battery")!.id;

      store.addElectricalConnection({
        sourcePartId: batId,
        sourceInterfaceId: "bat-power-out",
        targetPartId: bbId,
        targetInterfaceId: "bb400-pwr-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
      for (const servoId of [servoA, servoB, servoC]) {
        store.addElectricalConnection({
          sourcePartId: bbId,
          sourceInterfaceId: "bb400-pwr-out",
          targetPartId: servoId,
          targetInterfaceId: "servo-pwr-in",
          connectionType: "power",
          provenance: { method: "user-supplied" },
        });
      }

      const ctx = getStoreContext();
      const report = analyzeRobotEngineering(ctx);
      const overloadFinding = report.findings.find(
        (f) =>
          (f.code === "breadboard-high-current-load" ||
            f.code === "rail-current-exceeded") &&
          f.target?.partId === bbId
      );
      expect(overloadFinding).toBeDefined();

      const actions = registry.resolveActionsForFinding(overloadFinding!, ctx);
      expect(actions.length).toBeGreaterThan(0);

      const proposal = registry.planProposalForFinding(
        overloadFinding!,
        actions[0]!.actionId,
        ctx
      );
      expect(proposal).not.toBeNull();
      const replacement = proposal!.changes.find(
        (c) => c.kind === "electrical-component-replacement"
      );
      expect(replacement?.kind).toBe("electrical-component-replacement");
      if (replacement?.kind === "electrical-component-replacement") {
        expect(["elec-pdb-xt60", "elec-terminal-block"]).toContain(
          replacement.afterCatalogueId
        );
        expect(
          replacement.affectedConnections.every((c) => c.outcome !== "disconnected")
        ).toBe(true);
      }

      const outcome = executeApprovedEngineeringAction({
        proposal: proposal!,
        approved: true,
        port,
        registry,
      });
      expect(outcome.status).toBe("applied");
      expect(useRobotStore.getState().electricalConnections).toHaveLength(4);
    });

    it("Phase 4: builds previewable drone prop-parity swap and battery recenter proposals with Before/After diffs", () => {
      const proc = createDefaultProceduralFoundationConfig("quad-x");
      const foundation = {
        modelId: "standard-rectangular" as const,
        archetype: "multirotor" as const,
        length: proc.length,
        width: proc.width,
        height: proc.height,
        includeTopPlate: false,
        includeFrontCover: false,
        confirmed: true,
        mode: "procedural" as const,
        procedural: proc,
      };
      const assembly = generateProceduralFoundationAssembly(foundation);
      const slots = computeQuadXMotorLayout(resolveMultirotorFrameConfig(foundation));
      const parts = [
        assembly.rootPart,
        ...assembly.memberParts,
        ...slots.flatMap((s) => [
          {
            id: `m-${s.id}`,
            name: `2212 ${s.id}`,
            type: "Motor" as const,
            motorCatalogueId: "brushless-2212-outrunner",
            position: [s.tipX, 0.08, s.tipZ] as [number, number, number],
            rotation: [0, 0, Math.PI / 2] as [number, number, number],
            size: [0.03, 0.028, 0.028] as [number, number, number],
            color: "#d97706",
            mass: 0.055,
            parentAttachmentId: "foundation-chassis",
          },
          {
            id: `p-${s.id}`,
            name: `1045 ${s.id}`,
            type: "Wheel" as const,
            wheelCatalogueId: s.id === "m1" ? "prop-1045-cw" : s.spinDirection === "cw" ? "prop-1045-cw" : "prop-1045-ccw",
            position: [s.tipX, 0.104, s.tipZ] as [number, number, number],
            rotation: [0, 0, 0] as [number, number, number],
            size: [0.254, 0.012, 0.254] as [number, number, number],
            color: "#1e293b",
            mass: 0.0115,
            parentAttachmentId: `m-${s.id}`,
          },
        ]),
        {
          id: "bat-off",
          name: "3S 2200mAh LiPo",
          type: "Battery" as const,
          batteryCatalogueId: "standard-lipo" as const,
          position: [0.14, 0.064, 0] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          size: [0.105, 0.024, 0.034] as [number, number, number],
          color: "#b45309",
          mass: 0.175,
          parentAttachmentId: "foundation-chassis",
        },
      ];
      const ctx = {
        parts,
        connections: [...assembly.memberConnections],
        electricalConnections: [],
        foundation,
        drivetrain: null,
        visualProgram: null,
      };
      const report = analyzeRobotEngineering(ctx);
      const parityFinding = report.findings.find((f) => f.code === "drone-prop-parity-mismatch")!;
      const comFinding = report.findings.find((f) => f.code === "drone-com-cot-offset")!;
      expect(parityFinding).toBeDefined();
      expect(comFinding).toBeDefined();

      const propProposal = createDronePropParityProposal(parityFinding, ctx);
      expect(propProposal).not.toBeNull();
      expect(propProposal!.title).toContain("M1");
      expect(propProposal!.preview.afterSummary.some((m) => m.label === "Prop Parity" && m.value.startsWith("ok"))).toBe(true);

      const recenterProposal = createDroneComRecenterProposal(comFinding, ctx);
      expect(recenterProposal).not.toBeNull();
      expect(recenterProposal!.kind).toBe("mechanical-adjust-position");
      const beforeOffset = recenterProposal!.preview.beforeSummary.find((m) => m.label === "CoM–CoT Offset")!;
      const afterOffset = recenterProposal!.preview.afterSummary.find((m) => m.label === "CoM–CoT Offset")!;
      expect(parseFloat(afterOffset.value)).toBeLessThan(parseFloat(beforeOffset.value));
    });
  });
});
