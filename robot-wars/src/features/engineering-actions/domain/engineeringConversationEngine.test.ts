import { beforeEach, describe, expect, it } from "vitest";
import { analyzeRobotEngineering } from "../../engineering-guide/engineeringGuideApi";
import type { RobotPart } from "../../robot-builder/mechanicalApi";
import { useRobotStore } from "../../../store/robotStore";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import {
  askEngineeringConversationAsync,
  buildFindingAlternatives,
  classifyEngineeringConversationIntent,
  createDefaultEngineeringActionRegistry,
  createEngineeringConversationEngine,
  createLlmConversationAdapter,
  createRobotStoreActionPort,
  defaultEngineeringConversationContextProvider,
  deterministicEngineeringConversationProvider,
  executeApprovedEngineeringAction,
  retrieveEngineeringConversationContext,
  type EngineeringActionContext,
  type EngineeringConversationResponseProvider,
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

describe("EA-UX-2: Conversational Engineering Assistant", () => {
  beforeEach(() => {
    assembleConfiguredRobotFixture({
      wireEscAndMotors: true,
      addUltrasonic: false,
    });
  });

  it("handles all supported conversation intents deterministically without mutating robot state", () => {
    addElevatedPayloadForHighCom(2.2);

    const beforeState = useRobotStore.getState();
    const partsSnapshot = JSON.stringify(beforeState.parts);
    const connSnapshot = JSON.stringify(beforeState.connections);
    const elecSnapshot = JSON.stringify(beforeState.electricalConnections);
    const preHistLen = beforeState.historyPast.length;

    const actionContext = getStoreContext();
    const report = analyzeRobotEngineering(actionContext);
    const comFinding = report.findings.find(
      (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
    );
    expect(comFinding).toBeDefined();

    const engine = createEngineeringConversationEngine();
    let conversation = engine.createConversation({
      finding: comFinding!,
      actionContext,
      report,
      allowAutomaticActions: true,
    });
    expect(conversation.findingId).toBe(comFinding!.id);
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.isStale).toBe(false);

    const whyTurn = engine.sendMessage({
      conversation,
      question: "Why did this issue happen?",
      finding: comFinding!,
      actionContext,
      report,
    });
    conversation = whyTurn.conversation;
    expect(whyTurn.assistantMessage.intent).toBe("why-occurred");
    expect(whyTurn.assistantMessage.text).toMatch(/Root cause/i);
    expect(
      whyTurn.assistantMessage.sections?.verifiedData?.length ?? 0
    ).toBeGreaterThan(0);

    const impactTurn = engine.sendMessage({
      conversation,
      question: "What impact does this have on the robot?",
      finding: comFinding!,
      actionContext,
      report,
    });
    conversation = impactTurn.conversation;
    expect(impactTurn.assistantMessage.intent).toBe("robot-impact");
    expect(impactTurn.assistantMessage.text).toMatch(/Impact on robot/i);

    const altTurn = engine.sendMessage({
      conversation,
      question: "What are the alternatives and trade-offs?",
      finding: comFinding!,
      actionContext,
      report,
    });
    conversation = altTurn.conversation;
    expect(altTurn.assistantMessage.intent).toBe("alternatives");
    expect(altTurn.assistantMessage.alternatives?.length ?? 0).toBeGreaterThan(1);
    const autoAlt = altTurn.assistantMessage.alternatives!.find(
      (a) => a.kind === "automatic-action"
    );
    const manualAlt = altTurn.assistantMessage.alternatives!.find(
      (a) => a.kind === "manual"
    );
    expect(autoAlt).toBeDefined();
    expect(autoAlt?.actionId).toBeTruthy();
    expect(autoAlt?.advantages.length).toBeGreaterThan(0);
    expect(autoAlt?.tradeOffs.length).toBeGreaterThan(0);
    expect(manualAlt).toBeDefined();

    const manualTurn = engine.sendMessage({
      conversation,
      question: "How do I fix this manually step by step?",
      finding: comFinding!,
      actionContext,
      report,
    });
    conversation = manualTurn.conversation;
    expect(manualTurn.assistantMessage.intent).toBe("manual-fix");
    expect(manualTurn.assistantMessage.text).toMatch(/Manual correction/i);

    // Fix request generates proposal recommendation & preview trigger, never direct mutation
    const fixTurn = engine.sendMessage({
      conversation,
      question: "Fix this issue",
      finding: comFinding!,
      actionContext,
      report,
    });
    conversation = fixTurn.conversation;
    expect(fixTurn.assistantMessage.intent).toBe("request-fix");
    expect(fixTurn.openFixPreviewActionId).toBe(autoAlt!.actionId);
    expect(fixTurn.assistantMessage.text).toMatch(/Approve & Apply/i);

    // Reviewable conversation history preserves user and assistant turns
    expect(conversation.messages.length).toBe(1 + 5 * 2);

    const afterState = useRobotStore.getState();
    expect(JSON.stringify(afterState.parts)).toBe(partsSnapshot);
    expect(JSON.stringify(afterState.connections)).toBe(connSnapshot);
    expect(JSON.stringify(afterState.electricalConnections)).toBe(elecSnapshot);
    expect(afterState.historyPast.length).toBe(preHistLen);
  });

  it("wires fix requests cleanly into EA-1/EA-2 preview and explicit approval workflow", () => {
    addElevatedPayloadForHighCom(2.2);
    const registry = createDefaultEngineeringActionRegistry();
    const port = createRobotStoreActionPort();
    const actionContext = getStoreContext();
    const report = analyzeRobotEngineering(actionContext);
    const comFinding = report.findings.find(
      (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
    )!;

    const engine = createEngineeringConversationEngine();
    const conv = engine.createConversation({
      finding: comFinding,
      actionContext,
      report,
    });
    const fixTurn = engine.sendMessage({
      conversation: conv,
      question: "Please fix this",
      finding: comFinding,
      actionContext,
      report,
    });

    expect(fixTurn.openFixPreviewActionId).toBeTruthy();
    const proposal = registry.planProposalForFinding(
      comFinding,
      fixTurn.openFixPreviewActionId!,
      actionContext
    );
    expect(proposal).not.toBeNull();
    expect(proposal!.isApplicable).toBe(true);

    // Only explicit approval mutates robot state
    const applied = executeApprovedEngineeringAction({
      proposal: proposal!,
      approved: true,
      port,
      registry,
    });
    expect(applied.status).toBe("applied");
    expect(applied.findingResolved).toBe(true);
  });

  it("distinguishes automatic availability vs manual-only guidance and respects Simulation read-only mode", () => {
    addElevatedPayloadForHighCom(2.2);
    const actionContext = getStoreContext();
    const report = analyzeRobotEngineering(actionContext);
    const comFinding = report.findings.find(
      (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
    )!;

    // 1) Read-only Simulation forbids automatic execution triggers even on fixable findings
    const engine = createEngineeringConversationEngine();
    const simConv = engine.createConversation({
      finding: comFinding,
      actionContext,
      report,
      allowAutomaticActions: false,
    });
    const simFixTurn = engine.sendMessage({
      conversation: simConv,
      question: "Fix this issue",
      finding: comFinding,
      actionContext,
      report,
      allowAutomaticActions: false,
    });
    expect(simFixTurn.openFixPreviewActionId).toBeUndefined();
    expect(simFixTurn.assistantMessage.text).toMatch(/read-only|Simulation/i);
    expect(
      simFixTurn.assistantMessage.sections?.assumptions?.some((a) =>
        /read-only/i.test(a)
      )
    ).toBe(true);

    // 2) Manual-only finding (e.g. non-catalogue battery voltage mismatch) explains manual options without broken auto-fix
    const batteryPart = actionContext.parts.find((p) => p.type === "Battery")!;
    const manualFinding = {
      id: "elec:manual-battery-check",
      code: "voltage-mismatch",
      domain: "electrical" as const,
      kind: "error" as const,
      verificationStatus: "verified" as const,
      category: "Voltage Compatibility",
      title: "Battery voltage requires regulator",
      explanation: "Connected consumer operates below battery nominal voltage.",
      consequence: "Direct connection risks component overvoltage.",
      correctiveAction: "Wire load through a verified 5V regulator.",
      target: { partId: batteryPart.id },
    };

    const elecConv = engine.createConversation({
      finding: manualFinding,
      actionContext,
      report,
      allowAutomaticActions: true,
    });
    const elecAltTurn = engine.sendMessage({
      conversation: elecConv,
      question: "What are the alternatives?",
      finding: manualFinding,
      actionContext,
      report,
    });
    expect(
      elecAltTurn.assistantMessage.alternatives?.every(
        (a) => a.kind === "manual"
      )
    ).toBe(true);

    const elecFixTurn = engine.sendMessage({
      conversation: elecAltTurn.conversation,
      question: "Auto-fix this",
      finding: manualFinding,
      actionContext,
      report,
    });
    expect(elecFixTurn.openFixPreviewActionId).toBeUndefined();
    expect(elecFixTurn.assistantMessage.text).toMatch(
      /Automatic fix is unavailable/i
    );
  });

  it("honestly refuses unknown or arbitrary questions and asks for clarification without hallucinating", () => {
    addElevatedPayloadForHighCom(2.2);
    const actionContext = getStoreContext();
    const report = analyzeRobotEngineering(actionContext);
    const comFinding = report.findings.find(
      (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
    )!;

    expect(
      classifyEngineeringConversationIntent(
        "What will the arena temperature be next week?"
      )
    ).toBe("unsupported");

    const engine = createEngineeringConversationEngine();
    const conv = engine.createConversation({
      finding: comFinding,
      actionContext,
      report,
    });
    const turn = engine.sendMessage({
      conversation: conv,
      question: "What aluminum alloy fatigue curve does this custom plate use?",
      finding: comFinding,
      actionContext,
      report,
    });

    expect(turn.assistantMessage.intent).toBe("unsupported");
    expect(turn.openFixPreviewActionId).toBeUndefined();
    expect(turn.assistantMessage.text).toMatch(/cannot reliably answer/i);
    expect(turn.assistantMessage.clarificationPrompt).toMatch(/rephrase|supported/i);
  });

  it("handles missing engineering context and unverified provenance safely", () => {
    const missingSnapshot = retrieveEngineeringConversationContext({
      finding: null,
      actionContext: null,
      report: null,
    });
    expect(missingSnapshot.missingContextReasons.length).toBeGreaterThan(0);

    const missingResponse = deterministicEngineeringConversationProvider.respond({
      question: "Why did this happen?",
      finding: null,
      history: [],
      context: missingSnapshot,
    });
    expect(missingResponse.text).toMatch(/context is missing/i);
    expect(missingResponse.clarificationPrompt).toBeTruthy();

    // Finding pointing to a missing part + unverified status
    const actionContext = getStoreContext();
    const ghostSnapshot = retrieveEngineeringConversationContext({
      finding: {
        id: "mech:missing-part-finding",
        code: "missing-parent",
        domain: "mechanical",
        kind: "warning",
        verificationStatus: "unverified",
        title: "Missing part reference",
        explanation: "Part reference could not be matched.",
        provenance: "unknown",
        target: { partId: "non-existent-part-99" },
      },
      actionContext,
      report: null,
    });
    expect(
      ghostSnapshot.missingContextReasons.some((r) =>
        r.includes("non-existent-part-99")
      )
    ).toBe(true);
    expect(
      ghostSnapshot.unavailableDetails.some((u) => /UNVERIFIED/i.test(u))
    ).toBe(true);
    expect(
      buildFindingAlternatives(ghostSnapshot).every((a) => a.kind === "manual")
    ).toBe(true);
  });

  it("detects and invalidates stale conversation context when robot configuration changes", () => {
    const elevatedId = addElevatedPayloadForHighCom(2.2);
    const contextBefore = getStoreContext();
    const reportBefore = analyzeRobotEngineering(contextBefore);
    const comFinding = reportBefore.findings.find(
      (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
    )!;

    const engine = createEngineeringConversationEngine();
    const initialConv = engine.createConversation({
      finding: comFinding,
      actionContext: contextBefore,
      report: reportBefore,
    });
    const oldFingerprint = initialConv.contextFingerprint;

    // Modify robot configuration out-of-band
    useRobotStore.getState().updatePartPosition(elevatedId, [0, 0.3, 0]);
    const contextAfter = getStoreContext();
    const reportAfter = analyzeRobotEngineering(contextAfter);

    // Sending a follow-up detects stale context, logs invalidation, and updates fingerprint
    const turnAfterChange = engine.sendMessage({
      conversation: initialConv,
      question: "What impact does this have?",
      finding: comFinding,
      actionContext: contextAfter,
      report: reportAfter,
    });

    expect(turnAfterChange.wasStaleBeforeTurn).toBe(true);
    expect(turnAfterChange.conversation.contextFingerprint).not.toBe(
      oldFingerprint
    );
    expect(
      turnAfterChange.conversation.messages.some((m) =>
        /changed since earlier messages/i.test(m.text)
      )
    ).toBe(true);

    // Manual refreshContext also resynchronizes stale conversations cleanly
    useRobotStore.getState().updatePartMass(elevatedId, 1.5);
    const contextThird = getStoreContext();
    const staleMarked = { ...turnAfterChange.conversation, isStale: true };
    const refreshed = engine.refreshContext({
      conversation: staleMarked,
      finding: comFinding,
      actionContext: contextThird,
      report: analyzeRobotEngineering(contextThird),
    });
    expect(refreshed.isStale).toBe(false);
    expect(
      refreshed.messages[refreshed.messages.length - 1]?.text
    ).toMatch(/Context refreshed/i);
  });

  it("supports pluggable future LLM response provider contracts cleanly", () => {
    addElevatedPayloadForHighCom(2.2);
    const actionContext = getStoreContext();
    const report = analyzeRobotEngineering(actionContext);
    const comFinding = report.findings.find(
      (f) => f.domain === "mechanical" && f.code === "high-center-of-mass"
    )!;

    let capturedProviderContextFacts = 0;
    const mockLlmProvider: EngineeringConversationResponseProvider = {
      id: "future-llm-stub",
      kind: "llm",
      respond(request) {
        capturedProviderContextFacts = request.context.verifiedFacts.length;
        return {
          intent: "summary",
          text: `LLM summary for ${request.finding?.title} using ${request.context.availableActions.length} verified action(s).`,
        };
      },
    };

    const customEngine = createEngineeringConversationEngine({
      contextProvider: defaultEngineeringConversationContextProvider,
      responseProvider: mockLlmProvider,
    });

    const conv = customEngine.createConversation({
      finding: comFinding,
      actionContext,
      report,
    });

    expect(capturedProviderContextFacts).toBeGreaterThan(0);
    expect(conv.messages[0]?.text).toMatch(/LLM summary for/i);
  });

  it("Phase 4: answers grounded drone Q&A, runs non-mutating What-If diffs, and falls back gracefully from LLM errors", async () => {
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
    const parts: RobotPart[] = [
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
          wheelCatalogueId: s.spinDirection === "cw" ? "prop-1045-cw" : "prop-1045-ccw",
          position: [s.tipX, 0.104, s.tipZ] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          size: [0.254, 0.012, 0.254] as [number, number, number],
          color: "#1e293b",
          mass: 0.0115,
          parentAttachmentId: `m-${s.id}`,
        },
      ]),
      {
        id: "bat-main",
        name: "3S 2200mAh LiPo",
        type: "Battery" as const,
        batteryCatalogueId: "standard-lipo" as const,
        position: [0, 0.064, 0] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        size: [0.105, 0.024, 0.034] as [number, number, number],
        color: "#b45309",
        mass: 0.175,
        parentAttachmentId: "foundation-chassis",
      },
    ];
    const actionContext = {
      parts,
      connections: [...assembly.memberConnections],
      electricalConnections: [],
      foundation,
      drivetrain: null,
      visualProgram: null,
    };
    const report = analyzeRobotEngineering(actionContext);
    const finding = report.findings[0] ?? {
      id: "dummy-drone",
      code: "drone-low-twr",
      domain: "mechanical" as const,
      kind: "info" as const,
      verificationStatus: "verified" as const,
      title: "Drone check",
      explanation: "Drone telemetry check.",
    };
    const context = defaultEngineeringConversationContextProvider.retrieveContext({
      finding,
      actionContext,
      report,
    });

    const readiness = deterministicEngineeringConversationProvider.respond({
      question: "Is my drone safe to fly?",
      finding,
      history: [],
      context,
    });
    expect(readiness.intent).toBe("drone-readiness");
    expect(readiness.text).toContain("TWR");

    const flightTime = deterministicEngineeringConversationProvider.respond({
      question: "How long will it fly?",
      finding,
      history: [],
      context,
    });
    expect(flightTime.intent).toBe("drone-flight-time");
    expect(flightTime.text).toContain("min");

    // Non-mutating What-If comparison
    const beforeBatId = actionContext.parts.find((p) => p.id === "bat-main")!.batteryCatalogueId;
    const whatIf = deterministicEngineeringConversationProvider.respond({
      question: "What happens if I swap to heavy-duty-lipo?",
      finding,
      history: [],
      context,
    });
    expect(whatIf.intent).toBe("drone-what-if");
    expect(whatIf.text).toContain("->");
    expect(actionContext.parts.find((p) => p.id === "bat-main")!.batteryCatalogueId).toBe(beforeBatId);

    // LLM adapter returns valid parsed response on OK JSON
    const okAdapter = createLlmConversationAdapter({
      config: {
        enabled: true,
        endpointUrl: "https://example.invalid/chat",
        model: "test-model",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      intent: "drone-readiness",
                      text: "Grounded LLM readiness check passed.",
                    }),
                  },
                },
              ],
            }),
            { status: 200 }
          ),
      },
      fallbackProvider: deterministicEngineeringConversationProvider,
    });
    const okRes = await askEngineeringConversationAsync({
      request: { question: "Is my drone safe to fly?", finding, history: [], context },
      provider: okAdapter,
    });
    expect(okRes.response.text).toContain("Grounded LLM readiness check passed.");

    // Invalid JSON falls back cleanly to deterministic provider
    const badJsonAdapter = createLlmConversationAdapter({
      config: {
        enabled: true,
        endpointUrl: "https://example.invalid/chat",
        model: "test-model",
        fetchImpl: async () => new Response("not-json{{{", { status: 200 }),
      },
      fallbackProvider: deterministicEngineeringConversationProvider,
    });
    const fallbackRes = await askEngineeringConversationAsync({
      request: { question: "Is my drone safe to fly?", finding, history: [], context },
      provider: badJsonAdapter,
    });
    expect(fallbackRes.response.intent).toBe("drone-readiness");
    expect(fallbackRes.response.text).toContain("TWR");
  });
});
