import { useState } from "react";
import type { MountingHoleSpec } from "../../contracts";
import { useBuilderStore } from "../../state";

export function MechanicalSpecsEditor() {
  const specs = useBuilderStore((s) => s.project.specifications);
  const updateDimensions = useBuilderStore((s) => s.updateDimensions);
  const updateMassKg = useBuilderStore((s) => s.updateMassKg);
  const updateGeometry = useBuilderStore((s) => s.updateGeometry);
  const addMountingHole = useBuilderStore((s) => s.addMountingHole);
  const updateMountingHole = useBuilderStore((s) => s.updateMountingHole);
  const removeMountingHole = useBuilderStore((s) => s.removeMountingHole);

  const [displayUnit, setDisplayUnit] = useState<"mm" | "m">("mm");
  const factor = displayUnit === "mm" ? 1000 : 1;

  const [newHoleLabel, setNewHoleLabel] = useState("Corner M3");
  const [newHoleDiameterMm, setNewHoleDiameterMm] = useState(3.2);
  const [newHoleXMm, setNewHoleXMm] = useState(0);
  const [newHoleZMm, setNewHoleZMm] = useState(0);

  const toMeters = (val: number) => Number((val / factor).toFixed(6));
  const fromMeters = (val: number) => Number((val * factor).toFixed(2));

  const handleAddHole = () => {
    const holeIndex = specs.mountingHoles.length + 1;
    const hole: MountingHoleSpec = {
      holeId: `mh-${Date.now()}-${holeIndex}`,
      label: newHoleLabel.trim() || `Hole ${holeIndex}`,
      diameterM: Number((newHoleDiameterMm / 1000).toFixed(5)),
      positionM: [
        Number((newHoleXMm / 1000).toFixed(5)),
        Number((newHoleZMm / 1000).toFixed(5)),
      ],
    };
    addMountingHole(hole);
  };

  return (
    <div className="specs-section-stack">
      <div className="subpanel">
        <div className="subpanel-header">
          <h3>Dimensions & Mass</h3>
          <div className="segmented-toggle" role="group" aria-label="Display unit">
            <button
              type="button"
              className={displayUnit === "mm" ? "active" : ""}
              onClick={() => setDisplayUnit("mm")}
            >
              mm
            </button>
            <button
              type="button"
              className={displayUnit === "m" ? "active" : ""}
              onClick={() => setDisplayUnit("m")}
            >
              m
            </button>
          </div>
        </div>

        <div className="form-grid">
          <label>
            <span>Length ({displayUnit})</span>
            <input
              type="number"
              step={displayUnit === "mm" ? "0.1" : "0.001"}
              min="0"
              value={fromMeters(specs.dimensions.length)}
              onChange={(e) =>
                updateDimensions({
                  ...specs.dimensions,
                  length: Math.max(0, toMeters(Number(e.target.value) || 0)),
                })
              }
            />
          </label>
          <label>
            <span>Width ({displayUnit})</span>
            <input
              type="number"
              step={displayUnit === "mm" ? "0.1" : "0.001"}
              min="0"
              value={fromMeters(specs.dimensions.width)}
              onChange={(e) =>
                updateDimensions({
                  ...specs.dimensions,
                  width: Math.max(0, toMeters(Number(e.target.value) || 0)),
                })
              }
            />
          </label>
          <label>
            <span>Height ({displayUnit})</span>
            <input
              type="number"
              step={displayUnit === "mm" ? "0.1" : "0.001"}
              min="0"
              value={fromMeters(specs.dimensions.height)}
              onChange={(e) =>
                updateDimensions({
                  ...specs.dimensions,
                  height: Math.max(0, toMeters(Number(e.target.value) || 0)),
                })
              }
            />
          </label>
          <label>
            <span>Mass (kg)</span>
            <input
              type="number"
              step="0.001"
              min="0"
              value={specs.massKg}
              onChange={(e) => updateMassKg(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
        </div>
      </div>

      <div className="subpanel">
        <h3>Bounding Envelope Geometry</h3>
        <div className="form-grid">
          <label>
            <span>Envelope Shape</span>
            <select
              value={specs.geometry.shape}
              onChange={(e) => {
                const nextShape = e.target.value as "box" | "cylinder";
                if (nextShape === "box") {
                  updateGeometry({
                    shape: "box",
                    length: specs.dimensions.length,
                    width: specs.dimensions.width,
                    height: specs.dimensions.height,
                  });
                } else {
                  updateGeometry({
                    shape: "cylinder",
                    radius: Math.max(0.005, specs.dimensions.width / 2),
                    length: Math.max(0.005, specs.dimensions.length),
                    axis: "z",
                  });
                }
              }}
            >
              <option value="box">Box Envelope</option>
              <option value="cylinder">Cylinder Envelope</option>
            </select>
          </label>

          {specs.geometry.shape === "cylinder" && (
            <>
              <label>
                <span>Cylinder Axis</span>
                <select
                  value={specs.geometry.axis}
                  onChange={(e) => {
                    if (specs.geometry.shape !== "cylinder") return;
                    updateGeometry({
                      ...specs.geometry,
                      axis: e.target.value as "x" | "y" | "z",
                    });
                  }}
                >
                  <option value="x">X Axis</option>
                  <option value="y">Y Axis</option>
                  <option value="z">Z Axis</option>
                </select>
              </label>
              <label>
                <span>Cylinder Radius (m)</span>
                <input
                  type="number"
                  step="0.001"
                  value={specs.geometry.radius}
                  onChange={(e) => {
                    if (specs.geometry.shape !== "cylinder") return;
                    updateGeometry({
                      ...specs.geometry,
                      radius: Math.max(0, Number(e.target.value) || 0),
                    });
                  }}
                />
              </label>
              <label>
                <span>Cylinder Length (m)</span>
                <input
                  type="number"
                  step="0.001"
                  value={specs.geometry.length}
                  onChange={(e) => {
                    if (specs.geometry.shape !== "cylinder") return;
                    updateGeometry({
                      ...specs.geometry,
                      length: Math.max(0, Number(e.target.value) || 0),
                    });
                  }}
                />
              </label>
            </>
          )}
        </div>
      </div>

      <div className="subpanel">
        <div className="subpanel-header">
          <h3>Mounting Holes</h3>
          <span className="badge badge-muted">{specs.mountingHoles.length}</span>
        </div>

        <div className="form-grid">
          <label>
            <span>Hole Label</span>
            <input
              type="text"
              value={newHoleLabel}
              onChange={(e) => setNewHoleLabel(e.target.value)}
            />
          </label>
          <label>
            <span>Diameter (mm)</span>
            <input
              type="number"
              step="0.1"
              value={newHoleDiameterMm}
              onChange={(e) => setNewHoleDiameterMm(Number(e.target.value) || 3)}
            />
          </label>
          <label>
            <span>Center Offset X (mm)</span>
            <input
              type="number"
              step="0.5"
              value={newHoleXMm}
              onChange={(e) => setNewHoleXMm(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            <span>Center Offset Z (mm)</span>
            <input
              type="number"
              step="0.5"
              value={newHoleZMm}
              onChange={(e) => setNewHoleZMm(Number(e.target.value) || 0)}
            />
          </label>
        </div>

        <div style={{ marginTop: "0.65rem" }}>
          <button type="button" onClick={handleAddHole}>
            Add Mounting Hole
          </button>
        </div>

        {specs.mountingHoles.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Label</th>
                <th>Dia (mm)</th>
                <th>X (mm)</th>
                <th>Z (mm)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {specs.mountingHoles.map((hole) => (
                <tr key={hole.holeId}>
                  <td>
                    <input
                      type="text"
                      value={hole.label}
                      onChange={(e) =>
                        updateMountingHole(hole.holeId, {
                          label: e.target.value,
                        })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      value={Number((hole.diameterM * 1000).toFixed(2))}
                      onChange={(e) =>
                        updateMountingHole(hole.holeId, {
                          diameterM: Number(e.target.value) / 1000,
                        })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.5"
                      value={Number((hole.positionM[0] * 1000).toFixed(2))}
                      onChange={(e) =>
                        updateMountingHole(hole.holeId, {
                          positionM: [
                            Number(e.target.value) / 1000,
                            hole.positionM[1],
                          ],
                        })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.5"
                      value={Number((hole.positionM[1] * 1000).toFixed(2))}
                      onChange={(e) =>
                        updateMountingHole(hole.holeId, {
                          positionM: [
                            hole.positionM[0],
                            Number(e.target.value) / 1000,
                          ],
                        })
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => removeMountingHole(hole.holeId)}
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
    </div>
  );
}
