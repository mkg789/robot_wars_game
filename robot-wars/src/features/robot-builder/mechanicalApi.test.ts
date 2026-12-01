import { describe, expect, it } from "vitest";
import { validateRobotAssembly } from "./mechanicalApi";

describe("Mechanical public API", () => {
  it("exposes the existing assembly readiness validation", () => {
    const report = validateRobotAssembly({
      parts: [],
      connections: [],
      foundation: null,
    });

    expect(report.isValid).toBe(false);
    expect(report.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing-foundation",
          subsystem: "foundation",
        }),
      ])
    );
  });
});
