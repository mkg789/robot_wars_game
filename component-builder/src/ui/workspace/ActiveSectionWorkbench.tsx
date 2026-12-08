import { useBuilderStore } from "../../state";
import { IdentityEditor } from "../editors/IdentityEditor";
import { SpecificationsEditor } from "../editors/SpecificationsEditor";
import { ValidationPanel } from "../editors/ValidationPanel";
import { ComponentLibraryPanel } from "../library/ComponentLibraryPanel";
import { PublishingPanel } from "../publishing/PublishingPanel";

export function ActiveSectionWorkbench() {
  const activeSection = useBuilderStore((s) => s.activeSection);
  const project = useBuilderStore((s) => s.project);
  const updatePrimaryColor = useBuilderStore((s) => s.updatePrimaryColor);
  const setSimulationSupported = useBuilderStore(
    (s) => s.setSimulationSupported
  );
  const setElectricalSupported = useBuilderStore(
    (s) => s.setElectricalSupported
  );
  const setLogicNotes = useBuilderStore((s) => s.setLogicNotes);

  switch (activeSection) {
    case "identity":
      return <IdentityEditor />;

    case "specifications":
      return <SpecificationsEditor />;

    case "designer3d":
      return (
        <div className="workbench-card">
          <h2>3D Designer</h2>
          <p className="workbench-subtitle">
            Envelope & mounting holes preview is live on the stage. Full procedural
            composer and STL/GLTF importer arrive in the next 3D Designer phase.
          </p>

          <div className="form-grid">
            <label>
              <span>Model Kind</span>
              <input type="text" readOnly value={project.model.modelKind} />
            </label>

            <label>
              <span>Primary Surface Color</span>
              <input
                type="color"
                value={project.model.primaryColor}
                onChange={(e) => updatePrimaryColor(e.target.value)}
              />
            </label>
          </div>

          <div className="placeholder-callout">
            Starter primitive nodes in draft: {project.model.primitives.length}.
            Mounting holes rendered on envelope:{" "}
            {project.specifications.mountingHoles.length}.
          </div>
        </div>
      );

    case "logic":
      return (
        <div className="workbench-card">
          <h2>Logic & Simulation</h2>
          <p className="workbench-subtitle">
            Declarative behavior kind: <code>{project.logic.config.kind}</code>
          </p>

          <div className="checkbox-row">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={project.logic.simulationSupported}
                onChange={(e) => setSimulationSupported(e.target.checked)}
              />
              <span>Simulation Supported</span>
            </label>

            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={project.logic.electricalSupported}
                onChange={(e) => setElectricalSupported(e.target.checked)}
              />
              <span>Electrical Graph Supported</span>
            </label>
          </div>

          <label className="full-width">
            <span>Simulation / Logic Notes</span>
            <textarea
              rows={3}
              value={project.logic.notes}
              onChange={(e) => setLogicNotes(e.target.value)}
            />
          </label>
        </div>
      );

    case "validation":
      return <ValidationPanel />;

    case "publishing":
      return <PublishingPanel />;

    case "library":
      return <ComponentLibraryPanel />;
  }
}
