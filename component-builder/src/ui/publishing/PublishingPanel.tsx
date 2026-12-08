import { useMemo, useState, type ChangeEvent } from "react";
import { toComponentPackageBundle } from "../../contracts";
import {
  bumpPatchSemver,
  fromRwcompBundleJson,
} from "../../domain/serialization";
import { useBuilderStore } from "../../state";

export function PublishingPanel() {
  const project = useBuilderStore((s) => s.project);
  const validationReport = useBuilderStore((s) => s.validationReport);
  const libraryBaseUrl = useBuilderStore((s) => s.libraryBaseUrl);
  const connectionStatus = useBuilderStore((s) => s.connectionStatus);
  const savingLibraryDraft = useBuilderStore((s) => s.savingLibraryDraft);
  const publishBusy = useBuilderStore((s) => s.publishBusy);
  const publishError = useBuilderStore((s) => s.publishError);
  const publishFieldErrors = useBuilderStore((s) => s.publishFieldErrors);
  const lastPublishedSnapshot = useBuilderStore((s) => s.lastPublishedSnapshot);

  const updateIdentity = useBuilderStore((s) => s.updateIdentity);
  const setActiveSection = useBuilderStore((s) => s.setActiveSection);
  const checkLibraryConnection = useBuilderStore(
    (s) => s.checkLibraryConnection
  );
  const saveDraftToLibrary = useBuilderStore((s) => s.saveDraftToLibrary);
  const publishCurrentComponent = useBuilderStore(
    (s) => s.publishCurrentComponent
  );
  const clearPublishFeedback = useBuilderStore((s) => s.clearPublishFeedback);
  const loadProjectDocument = useBuilderStore((s) => s.loadProjectDocument);

  const [releaseNotes, setReleaseNotes] = useState("");
  const [showRwcompTools, setShowRwcompTools] = useState(false);
  const [rwcompImportError, setRwcompImportError] = useState<string | null>(
    null
  );

  const validForPublish = validationReport.valid;
  const binding = project.libraryBinding;
  const versionAlreadyPublished =
    binding?.lastPublishedVersion === project.identity.version.trim();

  const packagePreviewJson = useMemo(
    () =>
      showRwcompTools
        ? JSON.stringify(toComponentPackageBundle(project), null, 2)
        : "",
    [project, showRwcompTools]
  );

  const handleExportRwcompJson = () => {
    const json = JSON.stringify(toComponentPackageBundle(project), null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.identity.id || "component"}.rwcomp.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImportRwcompFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRwcompImportError(null);
    try {
      const text = await file.text();
      const importedDoc = fromRwcompBundleJson(text);
      loadProjectDocument(importedDoc);
      setActiveSection("identity");
    } catch (error) {
      setRwcompImportError(
        error instanceof Error
          ? error.message
          : "Failed to import .rwcomp package."
      );
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="workbench-card">
      <div className="subpanel-header">
        <div>
          <h2>Publish to Hardware Library</h2>
          <p className="workbench-subtitle">
            Primary publishing workflow targeting Hardware Library at{" "}
            <code>{libraryBaseUrl}</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkLibraryConnection()}
        >
          {connectionStatus === "connected"
            ? "Connected"
            : connectionStatus === "checking"
              ? "Checking..."
              : "Check Connection"}
        </button>
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>1. Pre-Publish Validation Gate</h3>
          <span
            className={`badge ${validForPublish ? "badge-ok" : "badge-error"}`}
          >
            {validForPublish
              ? `Ready (${validationReport.warningCount} warnings)`
              : `${validationReport.errorCount} blocking errors`}
          </span>
        </div>
        {!validForPublish && (
          <div className="inline-issue-banner" style={{ marginBottom: 0 }}>
            <div className="issue-pill issue-error">
              Publishing requires zero validation errors.{" "}
              <button
                type="button"
                onClick={() => setActiveSection("validation")}
              >
                Review Errors
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>2. Library Tracking & Versioning</h3>
          {binding && (
            <span className="badge badge-ok">
              Linked: {binding.remoteComponentId} (
              {binding.lastPublishedVersion
                ? `v${binding.lastPublishedVersion} rev ${binding.lastPublishedRevision}`
                : binding.lastSyncedStatus}
              )
            </span>
          )}
        </div>

        <div className="form-grid">
          <label>
            <span>Publish Version (SemVer)</span>
            <div className="inline-add-row" style={{ marginTop: 0 }}>
              <input
                type="text"
                value={project.identity.version}
                onChange={(e) => {
                  clearPublishFeedback();
                  updateIdentity({ version: e.target.value });
                }}
              />
              <button
                type="button"
                onClick={() => {
                  clearPublishFeedback();
                  updateIdentity({
                    version: bumpPatchSemver(project.identity.version),
                  });
                }}
              >
                Bump Patch
              </button>
            </div>
          </label>

          <label>
            <span>Release Notes (optional)</span>
            <input
              type="text"
              placeholder="Summary of changes in this version"
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
            />
          </label>
        </div>

        {versionAlreadyPublished && (
          <div className="placeholder-callout">
            Version <code>{project.identity.version}</code> is already published
            and immutable in Hardware Library. Click <strong>Bump Patch</strong>{" "}
            before publishing an updated version.
          </div>
        )}

        <div className="inline-add-row">
          <button
            type="button"
            disabled={savingLibraryDraft || publishBusy}
            onClick={() => void saveDraftToLibrary()}
          >
            {savingLibraryDraft
              ? "Saving Draft..."
              : binding
                ? "Update Library Draft"
                : "Save New Library Draft"}
          </button>

          <button
            type="button"
            className="primary-action-btn"
            disabled={!validForPublish || publishBusy || savingLibraryDraft}
            onClick={() =>
              void publishCurrentComponent({ releaseNotes })
            }
          >
            {publishBusy ? "Publishing..." : "Publish Component"}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection("library")}
          >
            Browse Library
          </button>
        </div>

        {publishError && (
          <div className="inline-issue-banner" style={{ marginTop: "0.75rem" }}>
            <div className="issue-pill issue-error">
              <strong>Publish Error:</strong> {publishError}
              {publishFieldErrors.length > 0 && (
                <ul style={{ margin: "0.35rem 0 0 1.1rem", padding: 0 }}>
                  {publishFieldErrors.map((err, idx) => (
                    <li key={`${idx}-${err}`}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {lastPublishedSnapshot && !publishError && (
          <div className="placeholder-callout">
            Published <strong>{lastPublishedSnapshot.componentId}</strong>{" "}
            <code>v{lastPublishedSnapshot.version}</code> (rev{" "}
            {lastPublishedSnapshot.revision}) • Checksum{" "}
            <code>{lastPublishedSnapshot.checksumSha256.slice(0, 12)}</code>
          </div>
        )}
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <div>
            <h3>Portable .rwcomp Package Tools (Import / Export)</h3>
            <span className="draft-meta">
              Offline portable archive format — secondary to Hardware Library
              publishing.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowRwcompTools((v) => !v)}
          >
            {showRwcompTools ? "Hide .rwcomp Tools" : "Show .rwcomp Tools"}
          </button>
        </div>

        {showRwcompTools && (
          <div>
            <div className="inline-add-row">
              <button type="button" onClick={handleExportRwcompJson}>
                Export .rwcomp.json
              </button>
              <label className="file-import-btn">
                <span>Import .rwcomp.json</span>
                <input
                  type="file"
                  accept=".json,.rwcomp.json"
                  style={{ display: "none" }}
                  onChange={(e) => void handleImportRwcompFile(e)}
                />
              </label>
            </div>
            {rwcompImportError && (
              <div className="issue-pill issue-error" style={{ marginTop: "0.6rem" }}>
                {rwcompImportError}
              </div>
            )}
            <pre className="json-preview" style={{ marginTop: "0.75rem" }}>
              {packagePreviewJson}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
