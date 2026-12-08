import { useMemo, useState } from "react";
import {
  HARDWARE_CATEGORIES,
  HARDWARE_CATEGORY_LABELS,
  HARDWARE_CATEGORY_SUBCATEGORIES,
  type HardwareCategory,
  type ProvenanceMethod,
} from "../../contracts";
import { useBuilderStore } from "../../state";

const PROVENANCE_METHODS: readonly ProvenanceMethod[] = [
  "user-authored",
  "datasheet",
  "measured",
  "estimated",
];

function StringChipListEditor({
  title,
  placeholder,
  items,
  onAdd,
  onRemove,
}: {
  readonly title: string;
  readonly placeholder: string;
  readonly items: readonly string[];
  readonly onAdd: (value: string) => void;
  readonly onRemove: (value: string) => void;
}) {
  const [draft, setDraft] = useState("");

  const handleCommit = () => {
    const clean = draft.trim();
    if (!clean) return;
    onAdd(clean);
    setDraft("");
  };

  return (
    <div className="subpanel">
      <div className="subpanel-header">
        <h3>{title}</h3>
        <span className="badge badge-muted">{items.length}</span>
      </div>
      <div className="inline-add-row">
        <input
          type="text"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleCommit();
            }
          }}
        />
        <button type="button" onClick={handleCommit} disabled={!draft.trim()}>
          Add
        </button>
      </div>
      {items.length > 0 && (
        <div className="chip-list">
          {items.map((item) => (
            <span key={item} className="chip">
              <span>{item}</span>
              <button
                type="button"
                className="chip-remove"
                aria-label={`Remove ${item}`}
                onClick={() => onRemove(item)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function IdentityEditor() {
  const identity = useBuilderStore((s) => s.project.identity);
  const allIssues = useBuilderStore((s) => s.validationReport.issues);
  const issues = useMemo(
    () => allIssues.filter((issue) => issue.section === "identity"),
    [allIssues]
  );
  const updateIdentity = useBuilderStore((s) => s.updateIdentity);
  const addLegacyId = useBuilderStore((s) => s.addLegacyId);
  const removeLegacyId = useBuilderStore((s) => s.removeLegacyId);

  const [assumptionDraft, setAssumptionDraft] = useState("");
  const subcategoryOptions =
    HARDWARE_CATEGORY_SUBCATEGORIES[identity.category] ?? [];

  const handleAddAssumption = () => {
    const clean = assumptionDraft.trim();
    if (!clean) return;
    updateIdentity({ assumptions: [...identity.assumptions, clean] });
    setAssumptionDraft("");
  };

  return (
    <div className="workbench-card">
      <h2>Component Identity & Metadata</h2>
      <p className="workbench-subtitle">
        Define portable identifiers, hardware taxonomy, datasheet reference, and
        provenance metadata.
      </p>

      {issues.length > 0 && (
        <div className="inline-issue-banner" role="status">
          {issues.map((issue) => (
            <div
              key={`${issue.code}-${issue.fieldPath}`}
              className={`issue-pill issue-${issue.severity}`}
            >
              <strong>{issue.severity.toUpperCase()}:</strong> {issue.message}
            </div>
          ))}
        </div>
      )}

      <div className="form-grid">
        <label>
          <span>Component ID (kebab-case)</span>
          <input
            type="text"
            value={identity.id}
            onChange={(e) => updateIdentity({ id: e.target.value })}
          />
        </label>

        <label>
          <span>Package Version (SemVer)</span>
          <input
            type="text"
            value={identity.version}
            onChange={(e) => updateIdentity({ version: e.target.value })}
          />
        </label>

        <label className="full-width">
          <span>Display Name</span>
          <input
            type="text"
            value={identity.name}
            onChange={(e) => updateIdentity({ name: e.target.value })}
          />
        </label>

        <label>
          <span>Hardware Category</span>
          <select
            value={identity.category}
            onChange={(e) =>
              updateIdentity({
                category: e.target.value as HardwareCategory,
              })
            }
          >
            {HARDWARE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {HARDWARE_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Subcategory</span>
          <input
            type="text"
            list="cb-subcategory-options"
            value={identity.subcategory}
            onChange={(e) => updateIdentity({ subcategory: e.target.value })}
          />
          <datalist id="cb-subcategory-options">
            {subcategoryOptions.map((sub) => (
              <option key={sub} value={sub} />
            ))}
          </datalist>
        </label>

        <label className="full-width">
          <span>Description</span>
          <textarea
            rows={3}
            value={identity.description}
            onChange={(e) => updateIdentity({ description: e.target.value })}
          />
        </label>

        <label className="full-width">
          <span>Datasheet / Reference URL</span>
          <input
            type="url"
            placeholder="https://..."
            value={identity.datasheetUrl}
            onChange={(e) => updateIdentity({ datasheetUrl: e.target.value })}
          />
        </label>
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>Provenance & Verification</h3>
        </div>
        <div className="form-grid">
          <label>
            <span>Source Method</span>
            <select
              value={identity.provenance.method}
              onChange={(e) =>
                updateIdentity({
                  provenance: {
                    ...identity.provenance,
                    method: e.target.value as ProvenanceMethod,
                  },
                })
              }
            >
              {PROVENANCE_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </label>

          <label className="checkbox-label align-end">
            <input
              type="checkbox"
              checked={identity.provenance.verified}
              onChange={(e) =>
                updateIdentity({
                  provenance: {
                    ...identity.provenance,
                    verified: e.target.checked,
                  },
                })
              }
            />
            <span>Verified Against Hardware / Datasheet</span>
          </label>

          <label className="full-width">
            <span>Provenance Source Citation</span>
            <input
              type="text"
              placeholder="Datasheet document or bench test log"
              value={identity.provenance.source ?? ""}
              onChange={(e) =>
                updateIdentity({
                  provenance: {
                    ...identity.provenance,
                    source: e.target.value,
                  },
                })
              }
            />
          </label>

          <label className="full-width">
            <span>Provenance Notes</span>
            <textarea
              rows={2}
              value={identity.provenance.notes ?? ""}
              onChange={(e) =>
                updateIdentity({
                  provenance: {
                    ...identity.provenance,
                    notes: e.target.value,
                  },
                })
              }
            />
          </label>
        </div>
      </div>

      <StringChipListEditor
        title="Legacy IDs / Registry Aliases"
        placeholder="e.g. elec-my-component"
        items={identity.legacyIds}
        onAdd={addLegacyId}
        onRemove={removeLegacyId}
      />

      <StringChipListEditor
        title="Search Tags"
        placeholder="e.g. 5v, avr, i2c"
        items={identity.tags}
        onAdd={(tag) => {
          if (identity.tags.includes(tag)) return;
          updateIdentity({ tags: [...identity.tags, tag] });
        }}
        onRemove={(tag) =>
          updateIdentity({
            tags: identity.tags.filter((item) => item !== tag),
          })
        }
      />

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>Engineering Assumptions</h3>
          <span className="badge badge-muted">
            {identity.assumptions.length}
          </span>
        </div>
        <div className="inline-add-row">
          <input
            type="text"
            value={assumptionDraft}
            placeholder="Document electrical/thermal derating or measurement assumption"
            onChange={(e) => setAssumptionDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddAssumption();
              }
            }}
          />
          <button
            type="button"
            onClick={handleAddAssumption}
            disabled={!assumptionDraft.trim()}
          >
            Add
          </button>
        </div>
        {identity.assumptions.length > 0 && (
          <ul className="line-item-list">
            {identity.assumptions.map((entry, idx) => (
              <li key={`${idx}-${entry}`}>
                <span>{entry}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateIdentity({
                      assumptions: identity.assumptions.filter(
                        (_, i) => i !== idx
                      ),
                    })
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
