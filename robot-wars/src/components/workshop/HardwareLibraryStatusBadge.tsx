import {
  refreshHardwareLibrary,
  useHardwareLibraryStatus,
  type HardwareLibraryConnectionStatus,
} from "../../hardware";

const STATUS_LABELS: Readonly<Record<HardwareLibraryConnectionStatus, string>> = {
  idle: "Idle",
  connecting: "Connecting",
  connected: "Connected",
  reconnecting: "Reconnecting",
  offline: "Offline",
  error: "Error",
};

interface HardwareLibraryStatusBadgeProps {
  readonly compact?: boolean;
}

export function HardwareLibraryStatusBadge({
  compact = false,
}: HardwareLibraryStatusBadgeProps) {
  const snapshot = useHardwareLibraryStatus();
  const statusLabel = STATUS_LABELS[snapshot.status];
  const countSuffix =
    snapshot.remoteCount > 0 ? ` (${snapshot.remoteCount})` : "";

  const tooltipLines = [
    `Hardware Library: ${statusLabel}`,
    `Endpoint: ${snapshot.baseUrl}`,
    snapshot.lastSyncedAt
      ? `Last sync: ${new Date(snapshot.lastSyncedAt).toLocaleTimeString()}`
      : "Not synced yet (built-in catalogue active)",
    snapshot.lastError ? `Note: ${snapshot.lastError}` : null,
    snapshot.warnings.length > 0
      ? `Warnings: ${snapshot.warnings.length}`
      : null,
  ].filter((line): line is string => Boolean(line));

  return (
    <div
      className={`hwlib-status-bar ${compact ? "compact" : ""}`}
      title={tooltipLines.join("\n")}
      data-testid="hardware-library-status"
      data-status={snapshot.status}
    >
      <span className="hwlib-status-indicator">
        <span
          className={`hwlib-status-dot status-${snapshot.status}`}
          aria-hidden="true"
        />
        <span className="hwlib-status-text">
          Library: {statusLabel}
          {countSuffix}
        </span>
      </span>
      <button
        type="button"
        className="hwlib-refresh-btn"
        onClick={() => {
          void refreshHardwareLibrary();
        }}
        disabled={snapshot.isRefreshing}
        aria-label="Refresh Hardware Library"
        title="Refresh published components from Hardware Library"
      >
        {snapshot.isRefreshing ? "Syncing..." : "↻ Refresh"}
      </button>
    </div>
  );
}
