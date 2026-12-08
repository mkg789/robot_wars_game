import { useMemo, useState } from "react";
import { HARDWARE_CATEGORY_LABELS } from "../../contracts";
import { useBuilderStore } from "../../state";
import { CategoryProfileEditor } from "./CategoryProfileEditor";
import { ElectricalSpecsEditor } from "./ElectricalSpecsEditor";
import { MechanicalSpecsEditor } from "./MechanicalSpecsEditor";

type SpecsSubTab = "mechanical" | "category" | "electrical";

export function SpecificationsEditor() {
  const [subTab, setSubTab] = useState<SpecsSubTab>("mechanical");
  const category = useBuilderStore((s) => s.project.identity.category);
  const allIssues = useBuilderStore((s) => s.validationReport.issues);
  const specIssues = useMemo(
    () => allIssues.filter((issue) => issue.section === "specifications"),
    [allIssues]
  );

  return (
    <div className="workbench-card">
      <div className="subpanel-header">
        <div>
          <h2>Mechanical & Electrical Specifications</h2>
          <p className="workbench-subtitle">
            Category: <strong>{HARDWARE_CATEGORY_LABELS[category]}</strong> • All
            physical dimensions stored in canonical meters.
          </p>
        </div>
        <span className="badge badge-muted">
          {specIssues.length} notice{specIssues.length === 1 ? "" : "s"}
        </span>
      </div>

      {specIssues.length > 0 && (
        <div className="inline-issue-banner" role="status">
          {specIssues.slice(0, 4).map((issue) => (
            <div
              key={`${issue.code}-${issue.fieldPath}`}
              className={`issue-pill issue-${issue.severity}`}
            >
              <strong>{issue.severity.toUpperCase()}:</strong> {issue.message}
            </div>
          ))}
        </div>
      )}

      <div className="subtab-strip" role="tablist" aria-label="Specification tabs">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "mechanical"}
          className={subTab === "mechanical" ? "active" : ""}
          onClick={() => setSubTab("mechanical")}
        >
          Mechanical & Holes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "category"}
          className={subTab === "category" ? "active" : ""}
          onClick={() => setSubTab("category")}
        >
          {HARDWARE_CATEGORY_LABELS[category]} Profile
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "electrical"}
          className={subTab === "electrical" ? "active" : ""}
          onClick={() => setSubTab("electrical")}
        >
          Electrical, Connectors & Pins
        </button>
      </div>

      {subTab === "mechanical" && <MechanicalSpecsEditor />}
      {subTab === "category" && <CategoryProfileEditor />}
      {subTab === "electrical" && <ElectricalSpecsEditor />}
    </div>
  );
}
