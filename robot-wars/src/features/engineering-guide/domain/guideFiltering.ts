import type {
  EngineeringFinding,
  EngineeringFindingKind,
  EngineeringGuideReport,
} from "../types/engineeringGuide.types";

export type EngineeringGuideFilter =
  | "all"
  | "errors"
  | "warnings"
  | "suggestions"
  | "passed";

export const ENGINEERING_GUIDE_FILTERS: readonly {
  readonly key: EngineeringGuideFilter;
  readonly label: string;
}[] = [
  { key: "all", label: "All" },
  { key: "errors", label: "Errors" },
  { key: "warnings", label: "Warnings" },
  { key: "suggestions", label: "Suggestions" },
  { key: "passed", label: "Passed" },
];

const FILTER_KIND_MAP: Readonly<
  Record<Exclude<EngineeringGuideFilter, "all">, EngineeringFindingKind>
> = {
  errors: "error",
  warnings: "warning",
  suggestions: "suggestion",
  passed: "passed",
};

export function filterEngineeringFindings(
  findings: readonly EngineeringFinding[],
  filter: EngineeringGuideFilter
): readonly EngineeringFinding[] {
  if (filter === "all") {
    return findings;
  }
  const targetKind = FILTER_KIND_MAP[filter];
  return findings.filter((finding) => finding.kind === targetKind);
}

export function getEngineeringGuideFilterCount(
  report: EngineeringGuideReport | null,
  filter: EngineeringGuideFilter
): number {
  if (!report) {
    return 0;
  }
  switch (filter) {
    case "all":
      return report.counts.total;
    case "errors":
      return report.counts.error;
    case "warnings":
      return report.counts.warning;
    case "suggestions":
      return report.counts.suggestion;
    case "passed":
      return report.counts.passed;
  }
}
