import { describe, expect, it, vi } from "vitest";
import { createRobotWarsApplication } from "./application";
import { createRobotRuntimeValidationCapabilities } from "./robotRuntimeDomainCapabilities";
import { RobotRuntime } from "./robotRuntime";
import type { RuntimeRobotAssemblySnapshot } from "./robotRuntimeDomainCapabilities";

const emptyAssembly: RuntimeRobotAssemblySnapshot = {
  parts: [],
  connections: [],
  electricalConnections: [],
  foundation: null,
  drivetrain: {
    type: "differential-2",
    left: [null],
    right: [null],
    mappingCustomized: false,
  },
};

function createRuntimeDependencies(
  validation: ReturnType<typeof createRobotRuntimeValidationCapabilities>
) {
  return {
    ...validation,
    simulation: {
      compile: async () => "simulation",
      initialize: () => undefined,
      start: () => undefined,
      stop: () => undefined,
      dispose: () => undefined,
    },
    programming: {
      compile: async () => "program",
      initialize: () => undefined,
      execute: () => undefined,
      stop: () => undefined,
      dispose: () => undefined,
    },
  };
}

describe("Robot Runtime domain validation capabilities", () => {
  it("reports actual mechanical and electrical API results from one prepared snapshot", async () => {
    const getSnapshot = vi.fn(() => emptyAssembly);
    const application = createRobotWarsApplication({
      applicationName: "Robot Wars",
    });
    const runtime = application.createRuntime(
      "domain-runtime",
      createRuntimeDependencies(
        createRobotRuntimeValidationCapabilities(getSnapshot)
      )
    );

    await application.initialize();
    expect((await runtime.prepare()).ok).toBe(true);
    const result = await runtime.validate();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("validation-failed");
      const report = result.error.details as {
        valid: boolean;
        diagnostics: readonly { code: string; domain?: string }[];
        details: {
          mechanical: { isValid: boolean };
          electrical: { isValid: boolean };
        };
      };
      expect(report.valid).toBe(false);
      expect(
        report.diagnostics.some(
          (diagnostic) =>
            diagnostic.code === "missing-foundation" &&
            diagnostic.domain === "mechanical"
        )
      ).toBe(true);
      expect(report.details.mechanical.isValid).toBe(false);
      expect(report.details.electrical.isValid).toBe(true);
    }
    expect(getSnapshot).toHaveBeenCalledOnce();
    expect(runtime.state).toBe("failed");
    await application.dispose();
    expect(runtime.state).toBe("disposed");
  });

  it("fails explicitly when a validation capability is unavailable", async () => {
    const dependencies = createRuntimeDependencies(
      createRobotRuntimeValidationCapabilities(() => emptyAssembly)
    );
    const runtime = new RobotRuntime("incomplete-runtime", {
      ...dependencies,
      mechanical: undefined,
    });

    const result = await runtime.prepare();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("capability-unavailable");
      expect(result.error.details).toEqual({
        missingCapabilities: ["mechanical"],
      });
    }
    expect(runtime.state).toBe("failed");
  });
});
