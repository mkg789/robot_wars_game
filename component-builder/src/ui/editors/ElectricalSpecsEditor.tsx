import { useMemo, useState } from "react";
import type {
  ElectricalConnectorSpec,
  ElectricalPinDirection,
  ElectricalPinRole,
  ElectricalPinSpec,
  ElectricalPinType,
  ElectricalSignalType,
} from "../../contracts";
import { useBuilderStore } from "../../state";

const PIN_TYPES: readonly ElectricalPinType[] = [
  "power",
  "ground",
  "signal",
  "motor",
];

const PIN_ROLES: readonly ElectricalPinRole[] = [
  "power-input",
  "power-output",
  "ground",
  "signal-input",
  "signal-output",
  "signal-bidirectional",
  "motor-output",
];

const PIN_DIRECTIONS: readonly ElectricalPinDirection[] = [
  "input",
  "output",
  "bidirectional",
];

const SIGNAL_OPTIONS: readonly ElectricalSignalType[] = [
  "digital",
  "pwm",
  "analog",
  "i2c",
  "uart",
  "spi",
  "can",
  "usb",
  "motor-drive",
];

function parseOptionalNumber(raw: string): number | undefined {
  if (raw.trim() === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function ElectricalSpecsEditor() {
  const specs = useBuilderStore((s) => s.project.specifications);
  const updateElectricalRatings = useBuilderStore(
    (s) => s.updateElectricalRatings
  );
  const addConnector = useBuilderStore((s) => s.addConnector);
  const updateConnector = useBuilderStore((s) => s.updateConnector);
  const removeConnector = useBuilderStore((s) => s.removeConnector);
  const addElectricalPin = useBuilderStore((s) => s.addElectricalPin);
  const updateElectricalPin = useBuilderStore((s) => s.updateElectricalPin);
  const removeElectricalPin = useBuilderStore((s) => s.removeElectricalPin);

  const [connIdDraft, setConnIdDraft] = useState("");
  const [connLabelDraft, setConnLabelDraft] = useState("");
  const [connTypeDraft, setConnTypeDraft] = useState("pin-header");
  const [connPinsDraft, setConnPinsDraft] = useState(4);

  const [pinFilter, setPinFilter] = useState("all");
  const [pinSearch, setPinSearch] = useState("");
  const [newPinId, setNewPinId] = useState("");
  const [newPinName, setNewPinName] = useState("");
  const [newPinType, setNewPinType] = useState<ElectricalPinType>("signal");
  const [newPinConnector, setNewPinConnector] = useState("");

  const filteredPins = useMemo(() => {
    const q = pinSearch.trim().toLowerCase();
    return specs.pins.filter((pin) => {
      if (pinFilter !== "all" && pin.pinType !== pinFilter && pin.connectorId !== pinFilter) {
        return false;
      }
      if (!q) return true;
      return (
        pin.pinName.toLowerCase().includes(q) ||
        pin.pinId.toLowerCase().includes(q) ||
        pin.signalTypes.some((sig) => sig.includes(q))
      );
    });
  }, [pinFilter, pinSearch, specs.pins]);

  const handleAddConnector = () => {
    const cleanId = connIdDraft.trim();
    if (!cleanId) return;
    const next: ElectricalConnectorSpec = {
      connectorId: cleanId,
      label: connLabelDraft.trim() || cleanId,
      connectorType: connTypeDraft,
      pitchMm: connTypeDraft === "pin-header" ? 2.54 : undefined,
      pinCount: Math.max(1, Math.round(connPinsDraft)),
    };
    addConnector(next);
    setConnIdDraft("");
    setConnLabelDraft("");
  };

  const handleAddPin = () => {
    const nextPinNumber =
      specs.pins.reduce((max, item) => Math.max(max, item.pinNumber), 0) + 1;
    const cleanName = newPinName.trim() || `PIN${nextPinNumber}`;
    const cleanId =
      newPinId.trim() ||
      `${newPinType}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const role: ElectricalPinRole =
      newPinType === "power"
        ? "power-input"
        : newPinType === "ground"
          ? "ground"
          : newPinType === "motor"
            ? "motor-output"
            : "signal-bidirectional";

    const nextPin: ElectricalPinSpec = {
      pinId: cleanId,
      pinName: cleanName,
      pinNumber: nextPinNumber,
      pinType: newPinType,
      role,
      direction: newPinType === "power" ? "input" : "bidirectional",
      supportedVoltage:
        specs.nominalVoltageV !== undefined
          ? { nominalV: specs.nominalVoltageV }
          : undefined,
      signalTypes:
        newPinType === "signal"
          ? ["digital"]
          : newPinType === "motor"
            ? ["motor-drive"]
            : [],
      digitalCapable: newPinType === "signal",
      isPower: newPinType === "power" || undefined,
      isGround: newPinType === "ground" || undefined,
      connectorId: newPinConnector || specs.connectors[0]?.connectorId,
    };
    addElectricalPin(nextPin);
    setNewPinId("");
    setNewPinName("");
  };

  return (
    <div className="specs-section-stack">
      <div className="subpanel">
        <h3>Electrical Supply & Current Ratings</h3>
        <div className="form-grid">
          <label>
            <span>Nominal Voltage (V)</span>
            <input
              type="number"
              step="0.1"
              value={specs.nominalVoltageV ?? ""}
              onChange={(e) =>
                updateElectricalRatings({
                  nominalVoltageV: parseOptionalNumber(e.target.value),
                })
              }
            />
          </label>
          <label>
            <span>Min Voltage (V)</span>
            <input
              type="number"
              step="0.1"
              value={specs.minVoltageV ?? ""}
              onChange={(e) =>
                updateElectricalRatings({
                  minVoltageV: parseOptionalNumber(e.target.value),
                })
              }
            />
          </label>
          <label>
            <span>Max Voltage (V)</span>
            <input
              type="number"
              step="0.1"
              value={specs.maxVoltageV ?? ""}
              onChange={(e) =>
                updateElectricalRatings({
                  maxVoltageV: parseOptionalNumber(e.target.value),
                })
              }
            />
          </label>
          <label>
            <span>Max Continuous Current (A)</span>
            <input
              type="number"
              step="0.05"
              value={specs.maxContinuousCurrentA ?? ""}
              onChange={(e) =>
                updateElectricalRatings({
                  maxContinuousCurrentA: parseOptionalNumber(e.target.value),
                })
              }
            />
          </label>
          <label>
            <span>Peak / Stall Current (A)</span>
            <input
              type="number"
              step="0.05"
              value={specs.peakCurrentA ?? ""}
              onChange={(e) =>
                updateElectricalRatings({
                  peakCurrentA: parseOptionalNumber(e.target.value),
                })
              }
            />
          </label>
        </div>
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>Physical Connectors</h3>
          <span className="badge badge-muted">{specs.connectors.length}</span>
        </div>

        <div className="form-grid">
          <label>
            <span>Connector ID</span>
            <input
              type="text"
              placeholder="e.g. power-header"
              value={connIdDraft}
              onChange={(e) => setConnIdDraft(e.target.value)}
            />
          </label>
          <label>
            <span>Label</span>
            <input
              type="text"
              placeholder="e.g. Main Power Header"
              value={connLabelDraft}
              onChange={(e) => setConnLabelDraft(e.target.value)}
            />
          </label>
          <label>
            <span>Connector Type</span>
            <select
              value={connTypeDraft}
              onChange={(e) => setConnTypeDraft(e.target.value)}
            >
              <option value="pin-header">pin-header</option>
              <option value="jst">jst</option>
              <option value="screw-terminal">screw-terminal</option>
              <option value="usb">usb</option>
              <option value="barrel-jack">barrel-jack</option>
              <option value="xt60">xt60</option>
              <option value="solder-pad">solder-pad</option>
            </select>
          </label>
          <label>
            <span>Pin Count</span>
            <input
              type="number"
              min="1"
              value={connPinsDraft}
              onChange={(e) => setConnPinsDraft(Number(e.target.value) || 1)}
            />
          </label>
        </div>

        <div style={{ marginTop: "0.65rem" }}>
          <button
            type="button"
            disabled={!connIdDraft.trim()}
            onClick={handleAddConnector}
          >
            Add Connector
          </button>
        </div>

        {specs.connectors.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Label</th>
                <th>Type</th>
                <th>Pins</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {specs.connectors.map((connector) => (
                <tr key={connector.connectorId}>
                  <td>
                    <code>{connector.connectorId}</code>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={connector.label}
                      onChange={(e) =>
                        updateConnector(connector.connectorId, {
                          label: e.target.value,
                        })
                      }
                    />
                  </td>
                  <td>{connector.connectorType}</td>
                  <td>
                    <input
                      type="number"
                      min="1"
                      value={connector.pinCount}
                      onChange={(e) =>
                        updateConnector(connector.connectorId, {
                          pinCount: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => removeConnector(connector.connectorId)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>Electrical Pinout Definitions</h3>
          <span className="badge badge-muted">
            {filteredPins.length} / {specs.pins.length}
          </span>
        </div>

        <div className="form-grid">
          <label>
            <span>New Pin Name</span>
            <input
              type="text"
              placeholder="e.g. D13, VCC, SDA"
              value={newPinName}
              onChange={(e) => setNewPinName(e.target.value)}
            />
          </label>
          <label>
            <span>New Pin ID</span>
            <input
              type="text"
              placeholder="auto-generated if empty"
              value={newPinId}
              onChange={(e) => setNewPinId(e.target.value)}
            />
          </label>
          <label>
            <span>Pin Type</span>
            <select
              value={newPinType}
              onChange={(e) =>
                setNewPinType(e.target.value as ElectricalPinType)
              }
            >
              {PIN_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Connector</span>
            <select
              value={newPinConnector}
              onChange={(e) => setNewPinConnector(e.target.value)}
            >
              <option value="">(Unassigned)</option>
              {specs.connectors.map((c) => (
                <option key={c.connectorId} value={c.connectorId}>
                  {c.connectorId}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="pin-toolbar">
          <button type="button" onClick={handleAddPin}>
            Add Pin
          </button>
          <input
            type="text"
            placeholder="Filter pins by name, ID, or signal..."
            value={pinSearch}
            onChange={(e) => setPinSearch(e.target.value)}
          />
          <select
            aria-label="Filter pins"
            value={pinFilter}
            onChange={(e) => setPinFilter(e.target.value)}
          >
            <option value="all">All Pins</option>
            {PIN_TYPES.map((t) => (
              <option key={t} value={t}>
                Type: {t}
              </option>
            ))}
            {specs.connectors.map((c) => (
              <option key={c.connectorId} value={c.connectorId}>
                Conn: {c.connectorId}
              </option>
            ))}
          </select>
        </div>

        {filteredPins.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Role</th>
                  <th>Dir</th>
                  <th>Connector</th>
                  <th>Signals</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredPins.map((pin) => (
                  <tr key={pin.pinId}>
                    <td>
                      <input
                        type="number"
                        className="narrow-input"
                        value={pin.pinNumber}
                        onChange={(e) =>
                          updateElectricalPin(pin.pinId, {
                            pinNumber: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={pin.pinName}
                        onChange={(e) =>
                          updateElectricalPin(pin.pinId, {
                            pinName: e.target.value,
                          })
                        }
                      />
                    </td>
                    <td>
                      <select
                        value={pin.pinType}
                        onChange={(e) =>
                          updateElectricalPin(pin.pinId, {
                            pinType: e.target.value as ElectricalPinType,
                          })
                        }
                      >
                        {PIN_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={pin.role}
                        onChange={(e) =>
                          updateElectricalPin(pin.pinId, {
                            role: e.target.value as ElectricalPinRole,
                          })
                        }
                      >
                        {PIN_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={pin.direction}
                        onChange={(e) =>
                          updateElectricalPin(pin.pinId, {
                            direction: e.target.value as ElectricalPinDirection,
                          })
                        }
                      >
                        {PIN_DIRECTIONS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={pin.connectorId ?? ""}
                        onChange={(e) =>
                          updateElectricalPin(pin.pinId, {
                            connectorId: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">(None)</option>
                        {specs.connectors.map((c) => (
                          <option key={c.connectorId} value={c.connectorId}>
                            {c.connectorId}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="signal-pills">
                        {SIGNAL_OPTIONS.slice(0, 6).map((sig) => {
                          const enabled = pin.signalTypes.includes(sig);
                          return (
                            <button
                              key={sig}
                              type="button"
                              className={`signal-pill ${enabled ? "active" : ""}`}
                              onClick={() => {
                                const nextSignals = enabled
                                  ? pin.signalTypes.filter((s) => s !== sig)
                                  : [...pin.signalTypes, sig];
                                updateElectricalPin(pin.pinId, {
                                  signalTypes: nextSignals,
                                  digitalCapable: nextSignals.includes("digital"),
                                  pwmCapable: nextSignals.includes("pwm"),
                                  analogCapable: nextSignals.includes("analog"),
                                });
                              }}
                            >
                              {sig}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => removeElectricalPin(pin.pinId)}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
