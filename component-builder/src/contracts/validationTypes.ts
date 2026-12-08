export type ValidationSeverity = "error" | "warning";

export type ValidationRuleDomain =
  | "identity"
  | "mechanical"
  | "electrical"
  | "category-profile"
  | "metadata";

export interface ValidationIssue {
  readonly code: string;
  readonly severity: ValidationSeverity;
  readonly domain: ValidationRuleDomain;
  readonly section: "identity" | "specifications" | "designer3d" | "logic";
  readonly fieldPath: string;
  readonly message: string;
  readonly hint?: string;
}

export interface ValidationReport {
  readonly valid: boolean;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly issues: readonly ValidationIssue[];
  readonly validatedAt: string;
}
