import { describe, expect, it } from "vitest";
import { validateElectricalAssembly } from "./electricalApi";

describe("Electrical public API", () => {
  it("exposes existing wiring validation and power readiness results", () => {
    const report = validateElectricalAssembly({
      parts: [],
      electricalConnections: [
        {
          id: "dangling-wire",
          sourcePartId: "missing-source",
          sourceInterfaceId: "source",
          targetPartId: "missing-target",
          targetInterfaceId: "target",
          connectionType: "power",
          provenance: { method: "unknown" },
        },
      ],
    });

    expect(report.isValid).toBe(false);
    expect(report.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing-component",
          connectionId: "dangling-wire",
        }),
      ])
    );
    expect(report.powerAnalysis).toBeDefined();
  });
});
