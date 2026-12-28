import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  analyzeRobotEngineering,
  filterEngineeringFindings,
  getEngineeringGuideFilterCount,
  type EngineeringFinding,
  type EngineeringGuideReport,
} from "../../features/engineering-guide/engineeringGuideApi";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "../../features/robot-builder/logic/proceduralFoundation";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../features/robot-builder/logic/multirotorFrame";
import { EngineeringConversationPanel } from "./EngineeringConversationPanel";
import { EngineeringGuideFindingCard } from "./EngineeringGuideFindingCard";
import { EngineeringGuidePanel } from "./EngineeringGuidePanel";

function createSampleFindings(): readonly EngineeringFinding[] {
  return [
    {
      id: "err-1",
      code: "missing-parent",
      domain: "mechanical",
      kind: "error",
      verificationStatus: "verified",
      category: "Mounting",
      title: "Unmounted motor",
      explanation: "Left drive motor is detached from chassis.",
      consequence: "Detached motor cannot react drive torque into the frame.",
      correctiveAction: "Attach motor to a chassis mount point.",
      target: { partId: "motor-l" },
    },
    {
      id: "warn-1",
      code: "tight-clearance",
      domain: "simulation",
      kind: "warning",
      verificationStatus: "verified",
      title: "Marginal stability",
      explanation: "CoM sits close to front tipping boundary.",
    },
    {
      id: "sug-1",
      code: "drivetrain-tune",
      domain: "programming",
      kind: "suggestion",
      verificationStatus: "verified",
      title: "Add sensor guard",
      explanation: "Consider checking ultrasonic availability before driving.",
    },
    {
      id: "info-unverified",
      code: "missing-electrical-spec",
      domain: "electrical",
      kind: "info",
      verificationStatus: "unverified",
      title: "Custom controller specs unverified",
      explanation: "Current limit was not supplied in electrical datasheet.",
    },
    {
      id: "pass-1",
      code: "power-distribution-verified",
      domain: "electrical",
      kind: "passed",
      verificationStatus: "verified",
      title: "Power rails verified",
      explanation: "Battery and ESC rails operate within nominal bounds.",
    },
  ];
}

function createSampleReport(overrides?: Partial<EngineeringGuideReport>): EngineeringGuideReport {
  const findings = createSampleFindings();
  return {
    findings,
    counts: {
      total: findings.length,
      error: 1,
      warning: 1,
      suggestion: 1,
      info: 1,
      passed: 1,
      unverified: 1,
    },
    countsByDomain: {
      mechanical: 1,
      electrical: 2,
      programming: 1,
      simulation: 1,
    },
    overallStatus: "errors",
    isIncomplete: false,
    incompleteDomains: [],
    adapterErrors: [],
    analyzedDomains: ["mechanical", "electrical", "programming", "simulation"],
    generatedAtIso: "2026-12-02T00:00:00.000Z",
    ...overrides,
  };
}

describe("EngineeringGuidePanel & EngineeringGuideFindingCard", () => {
  it("filters findings accurately across All, Errors, Warnings, Suggestions, and Passed", () => {
    const report = createSampleReport();

    expect(filterEngineeringFindings(report.findings, "all")).toHaveLength(5);
    expect(filterEngineeringFindings(report.findings, "errors").map((f) => f.id)).toEqual([
      "err-1",
    ]);
    expect(filterEngineeringFindings(report.findings, "warnings").map((f) => f.id)).toEqual([
      "warn-1",
    ]);
    expect(filterEngineeringFindings(report.findings, "suggestions").map((f) => f.id)).toEqual([
      "sug-1",
    ]);
    expect(filterEngineeringFindings(report.findings, "passed").map((f) => f.id)).toEqual([
      "pass-1",
    ]);

    expect(getEngineeringGuideFilterCount(report, "all")).toBe(5);
    expect(getEngineeringGuideFilterCount(report, "errors")).toBe(1);
    expect(getEngineeringGuideFilterCount(report, "warnings")).toBe(1);
    expect(getEngineeringGuideFilterCount(report, "suggestions")).toBe(1);
    expect(getEngineeringGuideFilterCount(report, "passed")).toBe(1);
  });

  it("renders panel filters, card details, corrective actions, and unverified/incomplete states", () => {
    const report = createSampleReport({
      isIncomplete: true,
      incompleteDomains: ["simulation"],
    });

    const html = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        initialFilter: "all",
        onInspectTarget: () => {},
      })
    );

    expect(html).toContain("All (5)");
    expect(html).toContain("Errors (1)");
    expect(html).toContain("Warnings (1)");
    expect(html).toContain("Suggestions (1)");
    expect(html).toContain("Passed (1)");
    expect(html).toContain("Incomplete Analysis");
    expect(html).toContain("simulation");
    expect(html).toContain("Unmounted motor");
    expect(html).toContain("Mounting");
    expect(html).toContain("Impact: Detached motor cannot react drive torque into the frame.");
    expect(html).toContain("Fix: Attach motor to a chassis mount point.");
    expect(html).toContain("Mechanical");
    expect(html).toContain("Unverified");
    expect(html).toContain("Inspect target");

    const passedHtml = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        initialFilter: "passed",
      })
    );
    expect(passedHtml).toContain("Power rails verified");
    expect(passedHtml).not.toContain("Unmounted motor");

    const cardHtml = renderToStaticMarkup(
      createElement(EngineeringGuideFindingCard, {
        finding: report.findings[0]!,
      })
    );
    expect(cardHtml).toContain("Unmounted motor");
    expect(cardHtml).not.toContain("Inspect target");

    const progCardHtml = renderToStaticMarkup(
      createElement(EngineeringGuideFindingCard, {
        finding: {
          id: "prog-card-1",
          code: "unreachable-robotics-branch",
          domain: "programming",
          kind: "warning",
          verificationStatus: "verified",
          category: "Control Flow",
          title: "Unreachable navigation branch",
          explanation: "No preceding waypoint navigation exists.",
          consequence: "Branch instructions will not execute.",
          correctiveAction: "Add Navigate Waypoint before branch.",
          target: { instructionId: "instr-dead-1" },
        },
        onInspectTarget: () => {},
      })
    );
    expect(progCardHtml).toContain("Control Flow");
    expect(progCardHtml).toContain("instr-dead-1");
    expect(progCardHtml).toContain("Open Program Builder");

    const runtimeSimCardHtml = renderToStaticMarkup(
      createElement(EngineeringGuideFindingCard, {
        finding: {
          id: "sim-runtime-card-1",
          code: "runtime-battery-cutoff",
          domain: "simulation",
          kind: "error",
          verificationStatus: "verified",
          origin: "runtime",
          category: "Power & Battery",
          title: "Low-voltage battery cutoff triggered",
          explanation: "Terminal voltage dropped to 7.80 V during run.",
        },
      })
    );
    expect(runtimeSimCardHtml).toContain("Runtime Observed");
    expect(runtimeSimCardHtml).toContain('data-origin="runtime"');

    const configSimCardHtml = renderToStaticMarkup(
      createElement(EngineeringGuideFindingCard, {
        finding: {
          id: "sim-config-card-1",
          code: "simulation-config-compiled",
          domain: "simulation",
          kind: "passed",
          verificationStatus: "verified",
          origin: "configuration",
          category: "Simulation Configuration",
          title: "Simulation physics model compiled",
          explanation: "Deterministic world ready.",
        },
      })
    );
    expect(configSimCardHtml).toContain("Config Check");
    expect(configSimCardHtml).toContain('data-origin="configuration"');
  });

  it("renders available action buttons, preview/approval states, and verified action results", () => {
    const report = createSampleReport();
    const errFinding = report.findings[0]!;
    const availableAction = {
      actionId: "action:mech-move:motor-l",
      findingId: errFinding.id,
      findingCode: errFinding.code,
      domain: "mechanical" as const,
      kind: "mechanical-adjust-position" as const,
      title: "Lower left motor mount",
      explanation: "Lowers CoM by 0.250 m",
      isApplicable: true,
      affectedPartIds: ["motor-l"],
      affectedConnectionIds: [],
      validationStatus: "valid" as const,
    };

    const previewProposal = {
      proposalId: "prop-1",
      actionId: availableAction.actionId,
      findingId: errFinding.id,
      findingCode: errFinding.code,
      domain: "mechanical" as const,
      kind: "mechanical-adjust-position" as const,
      title: availableAction.title,
      explanation: availableAction.explanation,
      stateFingerprint: "fp-1",
      changes: [],
      affectedPartIds: ["motor-l"],
      affectedConnectionIds: [],
      validation: { valid: true, issues: [], warnings: [] },
      isApplicable: true,
      preview: {
        beforeSummary: [{ label: "Height (Y)", value: "0.550 m" }],
        afterSummary: [{ label: "Height (Y)", value: "0.140 m" }],
        warnings: [],
        affectedConnections: [
          {
            connectionId: "conn-1",
            peerPartId: "reg-1",
            peerName: "DC-DC Buck Converter (5V 3A)",
            outcome: "modified" as const,
            detail: "Remapped elec-reg-7805-pwr-out -> elec-buck-5v-pwr-out",
          },
          {
            connectionId: "conn-2",
            peerPartId: "bat-1",
            peerName: "3S LiPo Battery",
            outcome: "added" as const,
            detail: "Adds paired ground return wire",
          },
        ],
      },
      createdAtIso: "2026-12-02T00:00:00.000Z",
    };

    const panelHtml = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        initialFilter: "all",
        actionsByFindingId: { [errFinding.id]: [availableAction] },
        activeProposal: previewProposal,
        lastActionResult: {
          status: "applied",
          actionId: availableAction.actionId,
          findingId: errFinding.id,
          proposalId: "prop-1",
          message: "Lowered component",
          validation: { valid: true, issues: [], warnings: [] },
          findingResolved: true,
          verificationNote: "Reanalysis confirmed resolved.",
        },
        onRequestActionPreview: () => {},
        onApproveAction: () => {},
        onCancelAction: () => {},
      })
    );

    expect(panelHtml).toContain("Auto-Fix Available");
    expect(panelHtml).toContain("Fix This Issue: Lower left motor mount");
    expect(panelHtml).toContain("Preview");
    expect(panelHtml).toContain("Approval Required");
    expect(panelHtml).toContain("0.550 m");
    expect(panelHtml).toContain("0.140 m");
    expect(panelHtml).toContain("Approve &amp; Apply");
    expect(panelHtml).toContain("Cancel");
    expect(panelHtml).toContain("Applied Successfully");
    expect(panelHtml).toContain('data-testid="engineering-finding-action-status"');
    expect(panelHtml).toContain("Verified Resolved");
    expect(panelHtml).toContain("Affected Connections");
    expect(panelHtml).toContain("modified");
    expect(panelHtml).toContain("added");
    expect(panelHtml).toContain("Adds paired ground return wire");
  });

  it("renders Suggest Solution across all findings and restricts Fix This Issue to supported actions", () => {
    const report = createSampleReport();
    const errFinding = report.findings[0]!;
    const warnFinding = report.findings[1]!;

    const supportedAction = {
      actionId: "action:mech-move:motor-l",
      findingId: errFinding.id,
      findingCode: errFinding.code,
      domain: "mechanical" as const,
      kind: "mechanical-adjust-position" as const,
      title: "Lower left motor mount",
      explanation: "Lowers CoM by 0.250 m",
      isApplicable: true,
      affectedPartIds: ["motor-l"],
      affectedConnectionIds: [],
      validationStatus: "valid" as const,
    };

    const autoSolution = {
      findingId: errFinding.id,
      findingCode: errFinding.code,
      domain: "mechanical" as const,
      summary: "Lower mounted component height in Workshop.",
      automationStatus: "automatic-available" as const,
      whatIsWrong: errFinding.explanation,
      whyItIsHappening: "Mounted component sits above safe stability height.",
      impactOnRobot: errFinding.consequence!,
      recommendedCorrection: errFinding.correctiveAction!,
      manualSteps: ["Open Workshop and lower the mount height."],
      recommendedWorkspace: "Workshop" as const,
      affectedTargets: ["Left Motor (Motor)"],
      availableActions: [supportedAction],
    };

    // Only errFinding has an auto-fix; warnFinding does NOT
    const panelWithAutoSolution = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        initialFilter: "all",
        actionsByFindingId: { [errFinding.id]: [supportedAction] },
        activeSolution: autoSolution,
        onRequestSolution: () => {},
        onDismissSolution: () => {},
        onRequestActionPreview: () => {},
      })
    );

    expect(panelWithAutoSolution).toContain('data-testid="engineering-quickfix-panel"');
    expect(panelWithAutoSolution).toContain('data-automation-status="automatic-available"');
    expect(panelWithAutoSolution).toContain("Hide Solution");
    expect(panelWithAutoSolution).toContain("Suggest Solution");
    expect(panelWithAutoSolution).toContain("What is wrong");
    expect(panelWithAutoSolution).toContain("Why it is happening");
    expect(panelWithAutoSolution).toContain("Robot impact");
    expect(panelWithAutoSolution).toContain("Recommended correction");
    expect(panelWithAutoSolution).toContain("Fix This Issue: Lower left motor mount");

    // Unsupported finding renders Manual Fix Required + unavailability reason and NO Fix This Issue button
    const manualSolution = {
      findingId: warnFinding.id,
      findingCode: warnFinding.code,
      domain: "simulation" as const,
      summary: "Shift elevated payload mass rearward in Workshop.",
      automationStatus: "manual-only" as const,
      unavailabilityReason:
        "Simulation workspace findings are diagnostic and read-only.",
      whatIsWrong: warnFinding.explanation,
      whyItIsHappening: "Front CoM margin is narrow relative to wheel contact patch.",
      impactOnRobot: "Higher rollover risk under braking.",
      recommendedCorrection: "Reposition heavy battery/payload parts aft in Workshop.",
      manualSteps: [
        "Switch to Workshop and shift elevated payload rearward.",
        "Re-run Simulation to verify tipping stability improves.",
      ],
      recommendedWorkspace: "Workshop" as const,
      affectedTargets: [],
      availableActions: [],
    };

    const panelWithManualSolution = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        initialFilter: "all",
        actionsByFindingId: {},
        activeSolution: manualSolution,
        onRequestSolution: () => {},
        onDismissSolution: () => {},
      })
    );

    expect(panelWithManualSolution).toContain('data-automation-status="manual-only"');
    expect(panelWithManualSolution).toContain('data-testid="engineering-quickfix-unavailable"');
    expect(panelWithManualSolution).toContain("Manual Fix Required");
    expect(panelWithManualSolution).toContain("Why automatic fix is unavailable:");
    expect(panelWithManualSolution).toContain(
      "Simulation workspace findings are diagnostic and read-only."
    );
    expect(panelWithManualSolution).not.toContain("Fix This Issue");
  });

  it("renders inline finding conversation, epistemic tags, alternatives preview triggers, and stale-context banner", () => {
    const report = createSampleReport();
    const errFinding = report.findings[0]!;

    const supportedAction = {
      actionId: "action:mech-move:motor-l",
      findingId: errFinding.id,
      findingCode: errFinding.code,
      domain: "mechanical" as const,
      kind: "mechanical-adjust-position" as const,
      title: "Lower left motor mount",
      explanation: "Lowers CoM by 0.250 m",
      isApplicable: true,
      affectedPartIds: ["motor-l"],
      affectedConnectionIds: [],
      validationStatus: "valid" as const,
    };

    const conversation = {
      conversationId: "conv-err-1",
      findingId: errFinding.id,
      findingCode: errFinding.code,
      findingTitle: errFinding.title,
      contextFingerprint: "fp-old",
      openedAtIso: "2026-12-03T00:00:00.000Z",
      isStale: true,
      messages: [
        {
          id: "m-user-1",
          role: "user" as const,
          intent: "alternatives" as const,
          text: "What are the alternatives?",
          createdAtIso: "2026-12-03T00:00:01.000Z",
          contextFingerprint: "fp-old",
        },
        {
          id: "m-asst-1",
          role: "assistant" as const,
          intent: "alternatives" as const,
          text: "Found 1 automatic Quick Fix option and 1 manual alternative.",
          createdAtIso: "2026-12-03T00:00:02.000Z",
          contextFingerprint: "fp-old",
          sections: {
            verifiedData: ["Unmounted motor diagnostic verified."],
            assumptions: ["Clearance checked against frame bounds."],
            unavailableInfo: ["Custom alloy yield limit not specified."],
          },
          alternatives: [
            {
              id: "alt-auto-1",
              title: "Lower left motor mount",
              kind: "automatic-action" as const,
              description: "Lowers CoM via EA preview.",
              advantages: ["Atomic Undo/Redo."],
              tradeOffs: ["Requires approval."],
              affectedTargets: ["Left Motor"],
              actionId: supportedAction.actionId,
              epistemicBasis: "verified-data" as const,
            },
            {
              id: "alt-manual-1",
              title: "Reposition mount manually",
              kind: "manual" as const,
              description: "Edit coordinates in Workshop Inspector.",
              advantages: ["Full coordinate freedom."],
              tradeOffs: ["Manual verification needed."],
              affectedTargets: ["Left Motor"],
              epistemicBasis: "assumption" as const,
            },
          ],
          clarificationPrompt: "Ask for Preview Fix or manual steps.",
        },
      ],
    };

    const html = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        initialFilter: "all",
        actionsByFindingId: { [errFinding.id]: [supportedAction] },
        activeConversation: conversation,
        onOpenConversation: () => {},
        onCloseConversation: () => {},
        onSendConversationMessage: () => {},
        onRefreshConversationContext: () => {},
        onRequestActionPreview: () => {},
      })
    );

    expect(html).toContain('data-testid="engineering-conversation-panel"');
    expect(html).toContain('data-testid="engineering-conversation-stale"');
    expect(html).toContain("Refresh Context");
    expect(html).toContain("Hide Assistant");
    expect(html).toContain("Discuss");
    expect(html).toContain("Verified Data");
    expect(html).toContain("Assumptions");
    expect(html).toContain("Unavailable / Missing");
    expect(html).toContain("Auto-Fix");
    expect(html).toContain("Manual");
    expect(html).toContain("Preview Fix");
    expect(html).toContain("Ask for Preview Fix or manual steps.");
  });

  it("renders collapsible Wiring, Prototyping & Connector Reference with all 12 entries", () => {
    const report = createSampleReport();
    const collapsedHtml = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, { report })
    );
    expect(collapsedHtml).toContain('data-testid="wiring-connector-reference"');
    expect(collapsedHtml).toContain("Wiring, Prototyping &amp; Connector Reference (12)");
    expect(collapsedHtml).not.toContain('data-guidance-id="elec-breadboard-400"');

    const expandedHtml = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        defaultWiringRefExpanded: true,
      })
    );
    for (const id of [
      "elec-breadboard-170",
      "elec-breadboard-400",
      "elec-terminal-block",
      "elec-jumper-wires",
      "elec-xt60-adapter",
      "elec-passive-pullup",
      "xt60",
      "jst-xh",
      "dupont-header",
      "jr-3pin",
      "ferrule",
      "solder-pad",
    ]) {
      expect(expandedHtml).toContain(`data-guidance-id="${id}"`);
    }
    expect(expandedHtml).toContain("NO side power rails");
    expect(expandedHtml).toContain("dual red (+) / blue (-) power rails");
  });

  it("Phase 4: renders Drone Build Coach, causal group cards, Drone Reference (8), and conversation drone chips", () => {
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
    const report = analyzeRobotEngineering({
      foundation,
      parts: [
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
      ],
      connections: [...assembly.memberConnections],
      electricalConnections: [],
      drivetrain: null,
      visualProgram: null,
    });

    const html = renderToStaticMarkup(
      createElement(EngineeringGuidePanel, {
        report,
        defaultDroneRefExpanded: true,
      })
    );
    expect(html).toContain('data-testid="drone-build-coach"');
    expect(html).toContain("DRONE BUILD COACH");
    expect(html).toContain('data-testid="drone-causal-groups"');
    expect(html).toContain('data-causal-group-id="prop-arm-geometry"');
    expect(html).toContain('data-testid="drone-engineering-reference"');
    expect(html).toContain("Drone Engineering Reference (8)");
    expect(html).toContain('data-drone-knowledge-id="quad-x-numbering"');

    const chatHtml = renderToStaticMarkup(
      createElement(EngineeringConversationPanel, {
        finding: report.findings[0]!,
        isMultirotor: true,
        conversation: {
          conversationId: "c1",
          findingId: report.findings[0]!.id,
          findingCode: report.findings[0]!.code,
          findingTitle: report.findings[0]!.title,
          contextFingerprint: "fp",
          openedAtIso: new Date().toISOString(),
          messages: [],
          isStale: false,
        },
        onSendMessage: () => {},
        onClose: () => {},
      })
    );
    expect(chatHtml).toContain("Pre-flight check");
    expect(chatHtml).toContain("What-if: heavy-duty-lipo");
    expect(chatHtml).toContain("AI Backend (Optional)");
  });
});
