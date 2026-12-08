import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBuilderStore } from "../../state";
import { IdentityEditor } from "../../ui/editors/IdentityEditor";
import { SpecificationsEditor } from "../../ui/editors/SpecificationsEditor";

describe("Editor Zustand Snapshot Stability", () => {
  beforeEach(() => {
    useBuilderStore.getState().loadCategoryTemplate("controllers");
  });

  it("maintains stable store snapshots for IdentityEditor and SpecificationsEditor without infinite render warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      // Trigger both identity and specification validation issues in the live store
      useBuilderStore.getState().updateIdentity({ id: "Bad ID" });
      useBuilderStore.getState().updateMassKg(0);

      const stateA = useBuilderStore.getState();
      const stateB = useBuilderStore.getState();

      // Store selectors used in IdentityEditor / SpecificationsEditor must stay referentially equal
      expect(Object.is(stateA.project.identity, stateB.project.identity)).toBe(
        true
      );
      expect(
        Object.is(
          stateA.validationReport.issues,
          stateB.validationReport.issues
        )
      ).toBe(true);
      expect(
        stateA.validationReport.issues.some(
          (i) => i.section === "identity" && i.code === "IDENTITY_ID_FORMAT"
        )
      ).toBe(true);
      expect(
        stateA.validationReport.issues.some(
          (i) =>
            i.section === "specifications" &&
            i.code === "MECHANICAL_MASS_POSITIVE"
        )
      ).toBe(true);

      const identityMarkup = renderToStaticMarkup(createElement(IdentityEditor));
      expect(identityMarkup).toContain("Component Identity &amp; Metadata");

      const specsMarkup = renderToStaticMarkup(
        createElement(SpecificationsEditor)
      );
      expect(specsMarkup).toContain("Mechanical &amp; Electrical Specifications");

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});
