import { useEffect, useRef, useState } from "react";
import {
  HARDWARE_CATEGORIES,
  HARDWARE_CATEGORY_LABELS,
  type HardwareCategory,
} from "./contracts";
import { createArduinoMega2560Project } from "./domain/pilots";
import {
  createDefaultDraftStorage,
  restoreLastActiveDraft,
  startDraftAutosave,
  type AutosaveHandle,
  type DraftStorageAdapter,
} from "./persistence";
import { WORKSPACE_SECTIONS, useBuilderStore } from "./state";
import { StagePreview3D } from "./ui/viewport/StagePreview3D";
import { ActiveSectionWorkbench } from "./ui/workspace/ActiveSectionWorkbench";
import "./index.css";

export function App() {
  const project = useBuilderStore((s) => s.project);
  const validationReport = useBuilderStore((s) => s.validationReport);
  const activeSection = useBuilderStore((s) => s.activeSection);
  const isDirty = useBuilderStore((s) => s.isDirty);
  const persistenceStatus = useBuilderStore((s) => s.persistenceStatus);
  const connectionStatus = useBuilderStore((s) => s.connectionStatus);
  const draftSummaries = useBuilderStore((s) => s.draftSummaries);
  const canUndo = useBuilderStore((s) => s.past.length > 0);
  const canRedo = useBuilderStore((s) => s.future.length > 0);

  const setActiveSection = useBuilderStore((s) => s.setActiveSection);
  const loadCategoryTemplate = useBuilderStore((s) => s.loadCategoryTemplate);
  const loadProjectDocument = useBuilderStore((s) => s.loadProjectDocument);
  const setDraftSummaries = useBuilderStore((s) => s.setDraftSummaries);
  const setPersistenceStatus = useBuilderStore((s) => s.setPersistenceStatus);
  const markSaved = useBuilderStore((s) => s.markSaved);
  const undo = useBuilderStore((s) => s.undo);
  const redo = useBuilderStore((s) => s.redo);

  const [showDrafts, setShowDrafts] = useState(false);
  const storageRef = useRef<DraftStorageAdapter | null>(null);
  const autosaveRef = useRef<AutosaveHandle | null>(null);

  useEffect(() => {
    const storage = createDefaultDraftStorage();
    storageRef.current = storage;
    void restoreLastActiveDraft(useBuilderStore, storage);
    const autosave = startDraftAutosave(useBuilderStore, storage);
    autosaveRef.current = autosave;
    return () => {
      autosave.stop();
      autosaveRef.current = null;
    };
  }, []);

  const handleSaveNow = async () => {
    const storage = storageRef.current;
    if (!storage) return;
    setPersistenceStatus("saving");
    const summary = await storage.saveDraft(useBuilderStore.getState().project);
    markSaved(summary.savedAt);
    setDraftSummaries(await storage.listDrafts());
    setPersistenceStatus("saved");
  };

  const handleLoadDraft = async (projectId: string) => {
    const storage = storageRef.current;
    if (!storage) return;
    const loaded = await storage.loadDraft(projectId);
    if (!loaded) return;
    loadProjectDocument(loaded);
    await storage.setLastActiveProjectId(loaded.projectId);
    setShowDrafts(false);
  };

  const handleDeleteDraft = async (projectId: string) => {
    const storage = storageRef.current;
    if (!storage) return;
    await storage.deleteDraft(projectId);
    setDraftSummaries(await storage.listDrafts());
  };

  const handleLoadMegaPilot = () => {
    loadProjectDocument(createArduinoMega2560Project());
    void handleSaveNow();
  };

  const persistenceLabel =
    persistenceStatus === "saving"
      ? "Saving..."
      : persistenceStatus === "error"
        ? "Save Error"
        : isDirty
          ? "Unsaved Draft"
          : persistenceStatus === "saved"
            ? "Autosaved"
            : "Clean";

  const persistenceBadgeClass =
    persistenceStatus === "error"
      ? "badge-error"
      : isDirty || persistenceStatus === "saving"
        ? "badge-warn"
        : "badge-ok";

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-group">
          <span className="brand-title">Robot Wars • Component Builder</span>
          <span className="badge">{project.identity.id || "unnamed"}</span>
          <span className={`badge ${persistenceBadgeClass}`}>
            {persistenceLabel}
          </span>
          <button
            type="button"
            className={`badge-button ${
              validationReport.valid ? "badge-ok" : "badge-error"
            }`}
            onClick={() => setActiveSection("validation")}
          >
            {validationReport.errorCount}E / {validationReport.warningCount}W
          </button>
          <button
            type="button"
            className={`badge-button ${
              connectionStatus === "connected"
                ? "badge-ok"
                : connectionStatus === "error"
                  ? "badge-error"
                  : "badge-muted"
            }`}
            onClick={() => setActiveSection("library")}
          >
            {connectionStatus === "connected"
              ? "Library Online"
              : connectionStatus === "error"
                ? "Library Offline"
                : "Library"}
          </button>
        </div>

        <div className="toolbar-actions">
          <label className="template-picker">
            <span>New From</span>
            <select
              aria-label="Category starter template"
              value={project.templateCategory}
              onChange={(e) =>
                loadCategoryTemplate(e.target.value as HardwareCategory)
              }
            >
              {HARDWARE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {HARDWARE_CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </label>

          <button type="button" onClick={handleLoadMegaPilot}>
            Load Mega 2560 Pilot
          </button>
          <button type="button" onClick={() => setShowDrafts((v) => !v)}>
            Drafts ({draftSummaries.length})
          </button>
          <button type="button" onClick={undo} disabled={!canUndo}>
            Undo
          </button>
          <button type="button" onClick={redo} disabled={!canRedo}>
            Redo
          </button>
          <button type="button" onClick={() => void handleSaveNow()}>
            Save Draft
          </button>
        </div>
      </header>

      {showDrafts && (
        <section className="drafts-drawer" aria-label="Saved component drafts">
          <div className="drafts-drawer-header">
            <strong>Saved IndexedDB Drafts</strong>
            <button type="button" onClick={() => setShowDrafts(false)}>
              Close
            </button>
          </div>
          {draftSummaries.length === 0 ? (
            <p className="workbench-subtitle" style={{ marginBottom: 0 }}>
              No drafts saved yet. Edit any field or click Save Draft to store
              locally in IndexedDB.
            </p>
          ) : (
            <div className="drafts-grid">
              {draftSummaries.map((draft) => (
                <div key={draft.projectId} className="draft-card">
                  <div>
                    <strong>{draft.name}</strong>
                    <div className="draft-meta">
                      <code>{draft.id}</code> • {draft.category}
                    </div>
                  </div>
                  <div className="draft-actions">
                    <button
                      type="button"
                      onClick={() => void handleLoadDraft(draft.projectId)}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(draft.projectId)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="workspace-body">
        <nav className="section-rail" aria-label="Builder sections">
          {WORKSPACE_SECTIONS.map((section) => {
            const active = activeSection === section.id;
            const sectionErrors = validationReport.issues.filter(
              (issue) =>
                issue.section === section.id && issue.severity === "error"
            ).length;

            return (
              <button
                key={section.id}
                type="button"
                className={`rail-button ${active ? "active" : ""}`}
                onClick={() => setActiveSection(section.id)}
              >
                <span className="rail-row">
                  <span className="rail-label">{section.label}</span>
                  {section.id === "validation" && (
                    <span className="badge badge-muted">
                      {validationReport.issues.length}
                    </span>
                  )}
                  {sectionErrors > 0 && section.id !== "validation" && (
                    <span className="badge badge-error">{sectionErrors}</span>
                  )}
                </span>
                <span className="rail-subtitle">{section.subtitle}</span>
              </button>
            );
          })}
        </nav>

        <main className="editor-pane">
          <ActiveSectionWorkbench />
        </main>

        <aside className="preview-pane">
          <StagePreview3D />
        </aside>
      </div>
    </div>
  );
}

export default App;
