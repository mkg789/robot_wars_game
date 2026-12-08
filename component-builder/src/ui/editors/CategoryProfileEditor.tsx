import { useState } from "react";
import type { SupportedSensorKind } from "../../contracts";
import { useBuilderStore } from "../../state";

const SENSOR_SIM_KINDS: readonly SupportedSensorKind[] = [
  "ultrasonic",
  "tof-distance",
  "lidar",
  "ir-proximity",
  "line-array",
  "imu",
  "encoder",
  "custom",
];

function parsePositiveFloat(raw: string, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function CategoryProfileEditor() {
  const category = useBuilderStore((s) => s.project.identity.category);
  const specs = useBuilderStore((s) => s.project.specifications);
  const updateControllerProfile = useBuilderStore(
    (s) => s.updateControllerProfile
  );
  const updateSensorProfile = useBuilderStore((s) => s.updateSensorProfile);
  const updateMotorProfile = useBuilderStore((s) => s.updateMotorProfile);
  const updateWheelProfile = useBuilderStore((s) => s.updateWheelProfile);
  const updateBatteryProfile = useBuilderStore((s) => s.updateBatteryProfile);
  const updateMotorDriverProfile = useBuilderStore(
    (s) => s.updateMotorDriverProfile
  );
  const updateCommunicationProfile = useBuilderStore(
    (s) => s.updateCommunicationProfile
  );
  const updateStructuralProfile = useBuilderStore(
    (s) => s.updateStructuralProfile
  );

  const [compatMotorDraft, setCompatMotorDraft] = useState("");

  switch (category) {
    case "controllers": {
      const profile = specs.controllerProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Controller Profile</h3>
          <div className="form-grid">
            <label>
              <span>Architecture / Family</span>
              <input
                type="text"
                value={profile.controllerType}
                onChange={(e) =>
                  updateControllerProfile({ controllerType: e.target.value })
                }
              />
            </label>
            <label>
              <span>Processor</span>
              <input
                type="text"
                value={profile.processor}
                onChange={(e) =>
                  updateControllerProfile({ processor: e.target.value })
                }
              />
            </label>
            <label>
              <span>Clock Frequency (MHz)</span>
              <input
                type="number"
                step="1"
                min="1"
                value={profile.clockMHz}
                onChange={(e) =>
                  updateControllerProfile({
                    clockMHz: parsePositiveFloat(e.target.value, 1),
                  })
                }
              />
            </label>
            <label>
              <span>Operating Voltage Label</span>
              <input
                type="text"
                value={profile.operatingVoltage}
                onChange={(e) =>
                  updateControllerProfile({ operatingVoltage: e.target.value })
                }
              />
            </label>
            <label>
              <span>Digital I/O Pins</span>
              <input
                type="number"
                min="0"
                value={profile.digitalPins}
                onChange={(e) =>
                  updateControllerProfile({
                    digitalPins: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  })
                }
              />
            </label>
            <label>
              <span>PWM Channels</span>
              <input
                type="number"
                min="0"
                value={profile.pwmChannels}
                onChange={(e) =>
                  updateControllerProfile({
                    pwmChannels: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  })
                }
              />
            </label>
            <label>
              <span>Analog Inputs (ADC)</span>
              <input
                type="number"
                min="0"
                value={profile.analogInputs}
                onChange={(e) =>
                  updateControllerProfile({
                    analogInputs: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  })
                }
              />
            </label>
            <label>
              <span>Board Visual Variant ID</span>
              <input
                type="text"
                value={profile.boardVariant}
                onChange={(e) =>
                  updateControllerProfile({ boardVariant: e.target.value })
                }
              />
            </label>
          </div>
        </div>
      );
    }

    case "sensors": {
      const profile = specs.sensorProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Sensor Profile</h3>
          <div className="form-grid">
            <label>
              <span>Sensor Type</span>
              <input
                type="text"
                value={profile.sensorType}
                onChange={(e) =>
                  updateSensorProfile({ sensorType: e.target.value })
                }
              />
            </label>
            <label>
              <span>Interface Protocol</span>
              <input
                type="text"
                value={profile.interfaceProtocol}
                onChange={(e) =>
                  updateSensorProfile({ interfaceProtocol: e.target.value })
                }
              />
            </label>
            <label>
              <span>Simulation Kind</span>
              <select
                value={profile.simulationKind}
                onChange={(e) =>
                  updateSensorProfile({
                    simulationKind: e.target.value as SupportedSensorKind,
                  })
                }
              >
                {SENSOR_SIM_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Range / Spec Summary</span>
              <input
                type="text"
                value={profile.rangeOrSpec}
                onChange={(e) =>
                  updateSensorProfile({ rangeOrSpec: e.target.value })
                }
              />
            </label>
            <label>
              <span>Min Range (m)</span>
              <input
                type="number"
                step="0.01"
                value={profile.minRangeMeters ?? 0}
                onChange={(e) =>
                  updateSensorProfile({
                    minRangeMeters: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Max Range (m)</span>
              <input
                type="number"
                step="0.01"
                value={profile.maxRangeMeters ?? 0}
                onChange={(e) =>
                  updateSensorProfile({
                    maxRangeMeters: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>IR Threshold (m, optional)</span>
              <input
                type="number"
                step="0.01"
                value={profile.thresholdMeters ?? ""}
                onChange={(e) =>
                  updateSensorProfile({
                    thresholdMeters:
                      e.target.value === "" ? undefined : Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              <span>Encoder Ticks/Rev (optional)</span>
              <input
                type="number"
                step="1"
                value={profile.ticksPerRevolution ?? ""}
                onChange={(e) =>
                  updateSensorProfile({
                    ticksPerRevolution:
                      e.target.value === "" ? undefined : Number(e.target.value),
                  })
                }
              />
            </label>
          </div>
        </div>
      );
    }

    case "motors": {
      const profile = specs.motorProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Motor Performance Profile</h3>
          <div className="form-grid">
            <label>
              <span>No-Load Speed (RPM)</span>
              <input
                type="number"
                value={profile.rpm}
                onChange={(e) =>
                  updateMotorProfile({ rpm: parsePositiveFloat(e.target.value, 0) })
                }
              />
            </label>
            <label>
              <span>Stall Torque (N·m)</span>
              <input
                type="number"
                step="0.05"
                value={profile.stallTorqueNm}
                onChange={(e) =>
                  updateMotorProfile({
                    stallTorqueNm: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>No-Load Current (A)</span>
              <input
                type="number"
                step="0.05"
                value={profile.noLoadCurrentA}
                onChange={(e) =>
                  updateMotorProfile({
                    noLoadCurrentA: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Stall Current (A)</span>
              <input
                type="number"
                step="0.1"
                value={profile.stallCurrentA}
                onChange={(e) =>
                  updateMotorProfile({
                    stallCurrentA: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Operating Voltage Label</span>
              <input
                type="text"
                value={profile.operatingVoltage}
                onChange={(e) =>
                  updateMotorProfile({ operatingVoltage: e.target.value })
                }
              />
            </label>
            <label className="checkbox-label align-end">
              <input
                type="checkbox"
                checked={profile.isDrivetrainMotor}
                onChange={(e) =>
                  updateMotorProfile({ isDrivetrainMotor: e.target.checked })
                }
              />
              <span>Drivetrain Drive Motor</span>
            </label>
          </div>
        </div>
      );
    }

    case "wheels": {
      const profile = specs.wheelProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Wheel Profile</h3>
          <div className="form-grid">
            <label>
              <span>Diameter (m)</span>
              <input
                type="number"
                step="0.005"
                value={profile.diameter}
                onChange={(e) =>
                  updateWheelProfile({
                    diameter: parsePositiveFloat(e.target.value, 0.05),
                  })
                }
              />
            </label>
            <label>
              <span>Tread Width (m)</span>
              <input
                type="number"
                step="0.005"
                value={profile.width}
                onChange={(e) =>
                  updateWheelProfile({
                    width: parsePositiveFloat(e.target.value, 0.02),
                  })
                }
              />
            </label>
            <label>
              <span>Wheel Category</span>
              <select
                value={profile.wheelCategory}
                onChange={(e) =>
                  updateWheelProfile({ wheelCategory: e.target.value })
                }
              >
                <option value="traction">traction</option>
                <option value="omni">omni</option>
                <option value="mecanum">mecanum</option>
              </select>
            </label>
          </div>

          <div className="inline-add-row" style={{ marginTop: "0.75rem" }}>
            <input
              type="text"
              placeholder="Compatible motor ID (e.g. standard-dc)"
              value={compatMotorDraft}
              onChange={(e) => setCompatMotorDraft(e.target.value)}
            />
            <button
              type="button"
              disabled={!compatMotorDraft.trim()}
              onClick={() => {
                const clean = compatMotorDraft.trim();
                if (!clean || profile.compatibleMotorIds.includes(clean)) return;
                updateWheelProfile({
                  compatibleMotorIds: [...profile.compatibleMotorIds, clean],
                });
                setCompatMotorDraft("");
              }}
            >
              Add Motor ID
            </button>
          </div>
          {profile.compatibleMotorIds.length > 0 && (
            <div className="chip-list">
              {profile.compatibleMotorIds.map((motorId) => (
                <span key={motorId} className="chip">
                  <span>{motorId}</span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={() =>
                      updateWheelProfile({
                        compatibleMotorIds: profile.compatibleMotorIds.filter(
                          (id) => id !== motorId
                        ),
                      })
                    }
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

    case "batteries": {
      const profile = specs.batteryProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Battery Pack Profile</h3>
          <div className="form-grid">
            <label>
              <span>Chemistry</span>
              <select
                value={profile.chemistry}
                onChange={(e) =>
                  updateBatteryProfile({ chemistry: e.target.value })
                }
              >
                <option value="LiPo">LiPo</option>
                <option value="LiFePO4">LiFePO4</option>
                <option value="NiMH">NiMH</option>
                <option value="Li-Ion">Li-Ion</option>
              </select>
            </label>
            <label>
              <span>Nominal Pack Voltage (V)</span>
              <input
                type="number"
                step="0.1"
                value={profile.voltage}
                onChange={(e) =>
                  updateBatteryProfile({
                    voltage: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Capacity (mAh)</span>
              <input
                type="number"
                step="50"
                value={profile.capacityMah}
                onChange={(e) =>
                  updateBatteryProfile({
                    capacityMah: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Series Cell Count (S)</span>
              <input
                type="number"
                min="1"
                value={profile.cellCount}
                onChange={(e) =>
                  updateBatteryProfile({
                    cellCount: Math.max(1, Math.round(Number(e.target.value) || 1)),
                  })
                }
              />
            </label>
            <label>
              <span>Max Continuous Discharge (C)</span>
              <input
                type="number"
                step="1"
                value={profile.maxDischargeC}
                onChange={(e) =>
                  updateBatteryProfile({
                    maxDischargeC: parsePositiveFloat(e.target.value, 1),
                  })
                }
              />
            </label>
            <label>
              <span>Internal Resistance (Ω)</span>
              <input
                type="number"
                step="0.005"
                value={profile.internalResistanceOhm}
                onChange={(e) =>
                  updateBatteryProfile({
                    internalResistanceOhm: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
          </div>
        </div>
      );
    }

    case "motor-drivers": {
      const profile = specs.motorDriverProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Motor Driver Profile</h3>
          <div className="form-grid">
            <label>
              <span>Channel Count</span>
              <input
                type="number"
                min="1"
                value={profile.channelCount}
                onChange={(e) =>
                  updateMotorDriverProfile({
                    channelCount: Math.max(1, Math.round(Number(e.target.value) || 1)),
                  })
                }
              />
            </label>
            <label>
              <span>Topology</span>
              <select
                value={profile.driverTopology}
                onChange={(e) =>
                  updateMotorDriverProfile({ driverTopology: e.target.value })
                }
              >
                <option value="h-bridge">h-bridge</option>
                <option value="half-bridge">half-bridge</option>
                <option value="esc">esc</option>
                <option value="servo-pwm">servo-pwm</option>
              </select>
            </label>
            <label>
              <span>Continuous Current / Ch (A)</span>
              <input
                type="number"
                step="0.1"
                value={profile.continuousCurrentPerChannelA}
                onChange={(e) =>
                  updateMotorDriverProfile({
                    continuousCurrentPerChannelA: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Peak Current / Ch (A)</span>
              <input
                type="number"
                step="0.1"
                value={profile.peakCurrentPerChannelA}
                onChange={(e) =>
                  updateMotorDriverProfile({
                    peakCurrentPerChannelA: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
            <label>
              <span>Max Supply Voltage (V)</span>
              <input
                type="number"
                step="0.5"
                value={profile.maxSupplyVoltageV}
                onChange={(e) =>
                  updateMotorDriverProfile({
                    maxSupplyVoltageV: parsePositiveFloat(e.target.value, 0),
                  })
                }
              />
            </label>
          </div>
        </div>
      );
    }

    case "communication-modules": {
      const profile = specs.communicationProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Communication Module Profile</h3>
          <div className="form-grid">
            <label>
              <span>Protocol</span>
              <input
                type="text"
                value={profile.protocol}
                onChange={(e) =>
                  updateCommunicationProfile({ protocol: e.target.value })
                }
              />
            </label>
            <label>
              <span>Data Rate (kbps)</span>
              <input
                type="number"
                step="0.1"
                value={profile.dataRateKbps ?? ""}
                onChange={(e) =>
                  updateCommunicationProfile({
                    dataRateKbps:
                      e.target.value === "" ? undefined : Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              <span>Frequency Band</span>
              <input
                type="text"
                value={profile.frequencyBand ?? ""}
                onChange={(e) =>
                  updateCommunicationProfile({ frequencyBand: e.target.value })
                }
              />
            </label>
            <label>
              <span>Logic Voltage (V)</span>
              <input
                type="number"
                step="0.1"
                value={profile.logicVoltageV}
                onChange={(e) =>
                  updateCommunicationProfile({
                    logicVoltageV: parsePositiveFloat(e.target.value, 3.3),
                  })
                }
              />
            </label>
          </div>
        </div>
      );
    }

    case "structural-components": {
      const profile = specs.structuralProfile;
      if (!profile) return null;
      return (
        <div className="subpanel">
          <h3>Structural Component Profile</h3>
          <div className="form-grid">
            <label>
              <span>Structural Category</span>
              <input
                type="text"
                value={profile.structuralCategory}
                onChange={(e) =>
                  updateStructuralProfile({ structuralCategory: e.target.value })
                }
              />
            </label>
            <label>
              <span>Material</span>
              <input
                type="text"
                value={profile.material}
                onChange={(e) =>
                  updateStructuralProfile({ material: e.target.value })
                }
              />
            </label>
            <label>
              <span>Visual Shape</span>
              <select
                value={profile.visualShape}
                onChange={(e) =>
                  updateStructuralProfile({ visualShape: e.target.value })
                }
              >
                <option value="plate">plate</option>
                <option value="beam">beam</option>
                <option value="bracket">bracket</option>
                <option value="bumper">bumper</option>
                <option value="chassis">chassis</option>
                <option value="spacer">spacer</option>
              </select>
            </label>
            <label>
              <span>Min Length (m)</span>
              <input
                type="number"
                step="0.005"
                value={profile.minDimensions.length}
                onChange={(e) =>
                  updateStructuralProfile({
                    minDimensions: {
                      ...profile.minDimensions,
                      length: parsePositiveFloat(e.target.value, 0.01),
                    },
                  })
                }
              />
            </label>
            <label>
              <span>Max Length (m)</span>
              <input
                type="number"
                step="0.01"
                value={profile.maxDimensions.length}
                onChange={(e) =>
                  updateStructuralProfile({
                    maxDimensions: {
                      ...profile.maxDimensions,
                      length: parsePositiveFloat(e.target.value, 0.5),
                    },
                  })
                }
              />
            </label>
          </div>
        </div>
      );
    }
  }
}
