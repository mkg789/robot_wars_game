import { useBuilderStore } from "../../state";

export function ValidationPanel() {
  const report = useBuilderStore((s) => s.validationReport);
  const setActiveSection = useBuilderStore((s) => s.setActiveSection);

  return (
    <div className="workbench-card">
      <div className="subpanel-header">
        <div>
          <h2>Component Validation</h2>
          <p className="workbench-subtitle">
            Live validation of identity, mechanical envelope, mounting holes,
            electrical ratings, connectors, pins, and category profiles.
          </p>
        </div>
        <span
          className={`badge ${report.valid ? "badge-ok" : "badge-error"}`}
        >
          {report.valid
            ? `Valid (${report.warningCount} warnings)`
            : `${report.errorCount} errors, ${report.warningCount} warnings`}
        </span>
      </div>

      {report.issues.length === 0 ? (
        <div className="placeholder-callout">
          All Phase 2 identity, mechanical, electrical, and category-profile checks
          passed with zero warnings.
        </div>
      ) : (
        <ul className="validation-list">
          {report.issues.map((issue, idx) => (
            <li
              key={`${issue.code}-${issue.fieldPath}-${idx}`}
              className={`validation-item validation-${issue.severity}`}
            >
              <div className="validation-item-main">
                <div className="validation-item-head">
                  <span className={`badge badge-${issue.severity === "error" ? "error" : "warn"}`}>
                    {issue.severity.toUpperCase()}
                  </span>
                  <code>{issue.code}</code>
                  <span className="validation-path">{issue.fieldPath}</span>
                </div>
                <p>{issue.message}</p>
                {issue.hint && <small>{issue.hint}</small>}
              </div>
              <button
                type="button"
                onClick={() => setActiveSection(issue.section)}
              >
                Inspect {issue.section}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
