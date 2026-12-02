import { beforeEach, describe, expect, it } from "vitest";
import { analyzeRobotEngineering } from "../../engineering-guide/engineeringGuideApi";
import { useRobotStore } from "../../../store/robotStore";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import {
  computeAssemblyActionFingerprint,
  createDefaultEngineeringActionRegistry,
  createRobotStoreActionPort,
  executeApprovedEngineeringAction,
  suggestFindingSolution,
  type EngineeringActionContext,
  type EngineeringActionProposal,
} from "../engineeringActionsApi";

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
      const chassis = store.parts.find((p) => p.id === "foundation-chassis")!;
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
});
