import { describe, expect, it } from "vitest";
import {
  analyzeRobotEngineering,
  normalizeEngineeringFinding,
  type EngineeringDomainAnalyzerPort,
  type EngineeringFinding,
  type EngineeringGuideInput,
} from "../engineeringGuideApi";

function createEmptyGuideInput(): EngineeringGuideInput {
  return {
    parts: [],
    connections: [],
    electricalConnections: [],
    foundation: null,
    drivetrain: null,
    visualProgram: null,
    projectRevision: 7,
  };
}

function makeFinding(
  overrides: Partial<EngineeringFinding> &
    Pick<EngineeringFinding, "id" | "domain" | "kind">
): EngineeringFinding {
  return {
    code: overrides.code ?? `${overrides.domain}-code`,
    verificationStatus: overrides.verificationStatus ?? "verified",
    title: overrides.title ?? `Title for ${overrides.id}`,
    explanation: overrides.explanation ?? `Explanation for ${overrides.id}`,
    ...overrides,
  };
}

describe("Engineering Guide finding contracts & orchestrator", () => {
  it("normalizes unverified passed checks down to info and trims fields", () => {
    const normalized = normalizeEngineeringFinding({
      id: "  f-1  ",
      code: "  check-x ",
      domain: "mechanical",
      kind: "passed",
      verificationStatus: "unverified",
      title: "  Suspicious Passed  ",
      explanation: "  Missing empirical data  ",
      correctiveAction: "   ",
      target: {
        partId: " part-1 ",
        affectedPartIds: [" part-1 ", "part-1", "  ", "part-2"],
      },
    });

    expect(normalized.id).toBe("f-1");
    expect(normalized.code).toBe("check-x");
    expect(normalized.kind).toBe("info");
    expect(normalized.verificationStatus).toBe("unverified");
    expect(normalized.title).toBe("Suspicious Passed");
    expect(normalized.explanation).toBe("Missing empirical data");
    expect(normalized.correctiveAction).toBeUndefined();
    expect(normalized.target).toEqual({
      partId: "part-1",
      affectedPartIds: ["part-1", "part-2"],
    });
  });

  it("aggregates, deduplicates deterministically, orders by severity, and computes accurate counts", () => {
    const adapters: readonly EngineeringDomainAnalyzerPort[] = [
      {
        id: "adapter-a",
        domain: "simulation",
        analyze: () => [
          makeFinding({
            id: "sim-passed",
            domain: "simulation",
            kind: "passed",
            title: "Compiled",
          }),
          makeFinding({
            id: "sim-warn-1",
            domain: "simulation",
            kind: "warning",
            code: "dup-warn",
            title: "Shared Warning",
            explanation: "Duplicate text",
            target: { partId: "motor-1" },
          }),
          makeFinding({
            id: "sim-suggestion",
            domain: "simulation",
            kind: "suggestion",
            title: "Suggestion item",
          }),
        ],
      },
      {
        id: "adapter-b",
        domain: "simulation",
        analyze: () => [
          makeFinding({
            id: "sim-warn-2",
            domain: "simulation",
            kind: "warning",
            code: "dup-warn",
            title: "  shared warning ",
            explanation: "duplicate text",
            target: { partId: "motor-1" },
          }),
        ],
      },
      {
        id: "adapter-c",
        domain: "mechanical",
        analyze: () => [
          makeFinding({
            id: "mech-error",
            domain: "mechanical",
            kind: "error",
            title: "Critical Error",
          }),
          makeFinding({
            id: "mech-unverified",
            domain: "mechanical",
            kind: "info",
            verificationStatus: "unverified",
            title: "Unverified spec",
          }),
        ],
      },
    ];

    const report = analyzeRobotEngineering(createEmptyGuideInput(), {
      adapters,
      now: () => "2026-12-02T00:00:00.000Z",
    });

    expect(report.generatedAtIso).toBe("2026-12-02T00:00:00.000Z");
    expect(report.revision).toBe(7);
    expect(report.isIncomplete).toBe(false);
    expect(report.incompleteDomains).toEqual([]);
    expect(report.adapterErrors).toEqual([]);
    expect(report.overallStatus).toBe("errors");

    expect(report.findings.map((f) => f.id)).toEqual([
      "mech-error",
      "sim-warn-1",
      "sim-suggestion",
      "mech-unverified",
      "sim-passed",
    ]);

    expect(report.counts).toEqual({
      total: 5,
      error: 1,
      warning: 1,
      suggestion: 1,
      info: 1,
      passed: 1,
      unverified: 1,
    });
    expect(report.countsByDomain).toEqual({
      mechanical: 2,
      electrical: 0,
      programming: 0,
      simulation: 3,
    });
  });

  it("isolates throwing adapters and marks the report incomplete without dropping healthy domains", () => {
    const adapters: readonly EngineeringDomainAnalyzerPort[] = [
      {
        id: "broken-electrical",
        domain: "electrical",
        analyze: () => {
          throw new Error("Simulated electrical failure");
        },
      },
      {
        id: "healthy-mechanical",
        domain: "mechanical",
        analyze: () => [
          makeFinding({
            id: "mech-pass",
            domain: "mechanical",
            kind: "passed",
            title: "Mechanical valid",
          }),
        ],
      },
    ];

    const report = analyzeRobotEngineering(createEmptyGuideInput(), {
      adapters,
      now: () => "2026-12-02T00:00:00.000Z",
    });

    expect(report.isIncomplete).toBe(true);
    expect(report.overallStatus).toBe("incomplete");
    expect(report.incompleteDomains).toEqual(["electrical"]);
    expect(report.analyzedDomains).toEqual(["mechanical"]);
    expect(report.adapterErrors).toEqual([
      {
        adapterId: "broken-electrical",
        domain: "electrical",
        message: "Simulated electrical failure",
      },
    ]);
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]?.id).toBe("mech-pass");
  });
});
