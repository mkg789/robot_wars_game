import { useEffect, useState } from "react";
import {
  HARDWARE_CATEGORIES,
  HARDWARE_CATEGORY_LABELS,
  type HardwareCategory,
  type LibraryLifecycleStatus,
} from "../../contracts";
import { useBuilderStore } from "../../state";

export function ComponentLibraryPanel() {
  const libraryBaseUrl = useBuilderStore((s) => s.libraryBaseUrl);
  const connectionStatus = useBuilderStore((s) => s.connectionStatus);
  const connectionError = useBuilderStore((s) => s.connectionError);
  const libraryFilter = useBuilderStore((s) => s.libraryFilter);
  const libraryItems = useBuilderStore((s) => s.libraryItems);
  const libraryTotal = useBuilderStore((s) => s.libraryTotal);
  const libraryPage = useBuilderStore((s) => s.libraryPage);
  const libraryTotalPages = useBuilderStore((s) => s.libraryTotalPages);
  const libraryLoading = useBuilderStore((s) => s.libraryLoading);
  const libraryError = useBuilderStore((s) => s.libraryError);
  const selectedDetail = useBuilderStore((s) => s.selectedLibraryDetail);
  const selectedVersions = useBuilderStore((s) => s.selectedLibraryVersions);
  const detailLoading = useBuilderStore((s) => s.libraryDetailLoading);

  const setLibraryBaseUrl = useBuilderStore((s) => s.setLibraryBaseUrl);
  const setLibraryFilter = useBuilderStore((s) => s.setLibraryFilter);
  const checkLibraryConnection = useBuilderStore(
    (s) => s.checkLibraryConnection
  );
  const fetchLibraryComponents = useBuilderStore(
    (s) => s.fetchLibraryComponents
  );
  const inspectLibraryComponent = useBuilderStore(
    (s) => s.inspectLibraryComponent
  );
  const openLibraryComponentInEditor = useBuilderStore(
    (s) => s.openLibraryComponentInEditor
  );

  const [inspectedVersion, setInspectedVersion] = useState<string | undefined>(
    undefined
  );

  useEffect(() => {
    void fetchLibraryComponents();
  }, [fetchLibraryComponents]);

  const statusBadgeClass =
    connectionStatus === "connected"
      ? "badge-ok"
      : connectionStatus === "error"
        ? "badge-error"
        : "badge-muted";

  return (
    <div className="workbench-card">
      <div className="subpanel-header">
        <div>
          <h2>Hardware Library Browser</h2>
          <p className="workbench-subtitle">
            Browse, filter, inspect immutable versions, and load components from{" "}
            <code>{libraryBaseUrl}</code>.
          </p>
        </div>
        <span className={`badge ${statusBadgeClass}`}>
          {connectionStatus === "connected"
            ? "Library Connected"
            : connectionStatus === "checking"
              ? "Connecting..."
              : connectionStatus === "error"
                ? "Disconnected"
                : "Not Checked"}
        </span>
      </div>

      <div className="inline-add-row" style={{ marginTop: 0 }}>
        <input
          type="url"
          aria-label="Hardware Library URL"
          value={libraryBaseUrl}
          onChange={(e) => setLibraryBaseUrl(e.target.value)}
        />
        <button type="button" onClick={() => void checkLibraryConnection()}>
          Test Connection
        </button>
        <button
          type="button"
          onClick={() => void fetchLibraryComponents()}
          disabled={libraryLoading}
        >
          {libraryLoading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {(connectionError || libraryError) && (
        <div className="inline-issue-banner" style={{ marginTop: "0.75rem" }}>
          <div className="issue-pill issue-error">
            <strong>Library Error:</strong> {libraryError ?? connectionError}
          </div>
        </div>
      )}

      <div className="library-filter-bar">
        <select
          aria-label="Filter library category"
          value={libraryFilter.category}
          onChange={(e) =>
            void fetchLibraryComponents({
              category: e.target.value as HardwareCategory | "all",
              page: 1,
            })
          }
        >
          <option value="all">All Categories</option>
          {HARDWARE_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {HARDWARE_CATEGORY_LABELS[category]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter library lifecycle status"
          value={libraryFilter.status}
          onChange={(e) =>
            void fetchLibraryComponents({
              status: e.target.value as LibraryLifecycleStatus | "all",
              page: 1,
            })
          }
        >
          <option value="published">Published Only</option>
          <option value="all">All Statuses</option>
          <option value="draft">Drafts Only</option>
          <option value="archived">Archived Only</option>
        </select>

        <input
          type="text"
          placeholder="Search ID or name..."
          value={libraryFilter.q}
          onChange={(e) => setLibraryFilter({ q: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              void fetchLibraryComponents({ page: 1 });
            }
          }}
        />
        <button
          type="button"
          onClick={() => void fetchLibraryComponents({ page: 1 })}
        >
          Search
        </button>
      </div>

      <div className="library-split">
        <div className="subpanel">
          <div className="subpanel-header">
            <h3>Components ({libraryTotal})</h3>
            <div className="segmented-toggle">
              <button
                type="button"
                disabled={libraryPage <= 1 || libraryLoading}
                onClick={() =>
                  void fetchLibraryComponents({ page: libraryPage - 1 })
                }
              >
                Prev
              </button>
              <span className="badge badge-muted">
                {libraryPage}/{libraryTotalPages}
              </span>
              <button
                type="button"
                disabled={libraryPage >= libraryTotalPages || libraryLoading}
                onClick={() =>
                  void fetchLibraryComponents({ page: libraryPage + 1 })
                }
              >
                Next
              </button>
            </div>
          </div>

          {libraryItems.length === 0 ? (
            <div className="placeholder-callout">
              {libraryLoading
                ? "Fetching Hardware Library catalog..."
                : "No components match the active filters."}
            </div>
          ) : (
            <ul className="line-item-list">
              {libraryItems.map((item) => {
                const isSelected = selectedDetail?.id === item.id;
                return (
                  <li
                    key={item.id}
                    className={isSelected ? "selected-library-item" : ""}
                  >
                    <div>
                      <strong>{item.name}</strong>
                      <div className="draft-meta">
                        <code>{item.id}</code> • {item.category} •{" "}
                        {item.latestPublishedVersion
                          ? `v${item.latestPublishedVersion} (rev ${item.latestPublishedRevision})`
                          : `draft v${item.latestDraftVersion}`}
                      </div>
                    </div>
                    <div className="draft-actions">
                      <span className="badge badge-muted">{item.status}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedVersion(undefined);
                          void inspectLibraryComponent(item.id);
                        }}
                      >
                        Inspect
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="subpanel">
          <div className="subpanel-header">
            <h3>Component Details & Versions</h3>
            {selectedDetail && (
              <button
                type="button"
                disabled={detailLoading}
                onClick={() =>
                  void openLibraryComponentInEditor(
                    selectedDetail.id,
                    inspectedVersion
                  )
                }
              >
                Load into Builder
              </button>
            )}
          </div>

          {!selectedDetail ? (
            <div className="placeholder-callout">
              Select a component on the left to inspect its published metadata,
              immutable versions, and pins.
            </div>
          ) : (
            <div>
              <div className="detail-summary-grid">
                <div>
                  <span className="draft-meta">Component ID</span>
                  <div>
                    <code>{selectedDetail.id}</code>
                  </div>
                </div>
                <div>
                  <span className="draft-meta">Status</span>
                  <div>{selectedDetail.status}</div>
                </div>
                <div>
                  <span className="draft-meta">Displayed Snapshot</span>
                  <div>
                    {selectedDetail.published
                      ? `Published v${selectedDetail.published.version} (rev ${selectedDetail.published.revision})`
                      : `Draft v${selectedDetail.draft.version}`}
                  </div>
                </div>
                <div>
                  <span className="draft-meta">Pins / Connectors</span>
                  <div>
                    {(
                      selectedDetail.published?.component ?? selectedDetail.draft
                    ).electrical.pins.length}{" "}
                    pins /{" "}
                    {(
                      selectedDetail.published?.component ?? selectedDetail.draft
                    ).electrical.connectors.length}{" "}
                    connectors
                  </div>
                </div>
              </div>

              <h4 style={{ margin: "0.85rem 0 0.4rem", fontSize: "0.82rem" }}>
                Published Versions ({selectedVersions.length})
              </h4>

              {selectedVersions.length === 0 ? (
                <p className="workbench-subtitle">No published versions yet.</p>
              ) : (
                <ul className="line-item-list">
                  {selectedVersions.map((ver) => (
                    <li key={ver.version}>
                      <div>
                        <strong>
                          v{ver.version} (rev {ver.revision})
                        </strong>
                        <div className="draft-meta">
                          {ver.publishedAt} • SHA{" "}
                          <code>{ver.checksumSha256.slice(0, 10)}</code>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedVersion(ver.version);
                          void inspectLibraryComponent(
                            selectedDetail.id,
                            ver.version
                          );
                        }}
                      >
                        {selectedDetail.published?.version === ver.version
                          ? "Active"
                          : "Inspect"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
