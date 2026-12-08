import type { ComponentProjectDocument, ValidationReport } from "../../contracts";
import { runCategoryProfileValidationRules } from "./categoryProfileRules";
import { runElectricalValidationRules } from "./electricalRules";
import { runIdentityValidationRules } from "./identityRules";
import { runMechanicalValidationRules } from "./mechanicalRules";

export function validateComponentDocument(
  doc: ComponentProjectDocument,
  nowIso?: string
): ValidationReport {
  const issues = [
    ...runIdentityValidationRules(doc),
    ...runMechanicalValidationRules(doc),
    ...runElectricalValidationRules(doc),
    ...runCategoryProfileValidationRules(doc),
  ];

  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const warningCount = issues.filter(
    (issue) => issue.severity === "warning"
  ).length;

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    issues,
    validatedAt: nowIso ?? new Date().toISOString(),
  };
}
