import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WorkshopValidationPanel } from "../../../components/workshop/WorkshopValidationPanel";
import type { ElectricalConnection } from "../../electrical/types/electrical.types";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../types/robot.types";
import { validateRobotAssembly } from "./assemblyValidation";
import { evaluateMultirotorPhysics } from "./dronePhysics";
import { computeQuadXMotorLayout, resolveMultirotorFrameConfig } from "./multirotorFrame";
import {
  createDefaultProceduralFoundationConfig,
  generateProceduralFoundationAssembly,
} from "./proceduralFoundation";

const EMPTY_DRIVETRAIN: DrivetrainConfiguration = {
  type: "differential-4",
  left: [null, null],
  right: [null, null],
  mappingCustomized: false,
};

function buildBalanced450Quad(): {
  foundation: FoundationConfig;
  parts: RobotPart[];
  connections: RobotConnection[];
  electricalConnections: ElectricalConnection[];
} {
  const proc = createDefaultProceduralFoundationConfig("quad-x");
  const foundation: FoundationConfig = {
    modelId: "standard-rectangular",
    archetype: "multirotor",
    length: proc.length,
    width: proc.width,
    height: proc.height,
    includeTopPlate: false,
    includeFrontCover: false,
    confirmed: true,
    mode: "procedural",
    procedural: proc,
  };
  const assembly = generateProceduralFoundationAssembly(foundation);
  const cfg = resolveMultirotorFrameConfig(foundation);
  const slots = computeQuadXMotorLayout(cfg);

  const armPadTopY =
    assembly.memberParts.find((p) => p.id === "foundation-member-motor-pad-m1")!.position[1] +
    assembly.memberParts.find((p) => p.id === "foundation-member-motor-pad-m1")!.size[1] * 0.5;
  const motorCenterY = armPadTopY + 0.014;
  const propCenterY = motorCenterY + 0.024;

  const extraParts: RobotPart[] = [];
  const extraConns: RobotConnection[] = [];

  for (const slot of slots) {
    const motorId = `motor-${slot.id}`;
    const propId = `prop-${slot.id}`;
    const propCat = slot.spinDirection === "cw" ? "prop-1045-cw" : "prop-1045-ccw";

    extraParts.push({
      id: motorId,
      name: `2212 Outrunner (${slot.id.toUpperCase()})`,
      type: "Motor",
      motorCatalogueId: "brushless-2212-outrunner",
      position: [slot.tipX, motorCenterY, slot.tipZ],
      rotation: [0, 0, Math.PI / 2],
      size: [0.03, 0.028, 0.028],
      color: "#d97706",
      mass: 0.055,
      massKg: 0.055,
      parentAttachmentId: "foundation-chassis",
    });
    extraParts.push({
      id: propId,
      name: `1045 Prop (${slot.spinDirection.toUpperCase()})`,
      type: "Wheel",
      wheelCatalogueId: propCat,
      position: [slot.tipX, propCenterY, slot.tipZ],
      rotation: [0, 0, 0],
      size: [0.254, 0.012, 0.254],
      color: "#1e293b",
      mass: 0.0115,
      massKg: 0.0115,
      parentAttachmentId: motorId,
    });
    extraConns.push({
      id: `conn-${propId}`,
      sourceId: motorId,
      targetId: propId,
      parentId: motorId,
      childId: propId,
      type: "Mechanical",
      parentMountPointId: "prop-shaft",
      childMountPointId: "part-center",
      relativePosition: [0, 0.024, 0],
      relativeRotation: [0, 0, 0],
    });
  }

  // Central stack: 3S 2200mAh 70C LiPo, 4-in-1 35A ESC, F405 FC
  extraParts.push(
    {
      id: "bat-main",
      name: "3S 2200mAh LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
      position: [0, 0.064, 0],
      rotation: [0, 0, 0],
      size: [0.105, 0.024, 0.034],
      color: "#b45309",
      mass: 0.175,
      massKg: 0.175,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "esc-4in1",
      name: "35A 4-in-1 Brushless ESC",
      type: "Motor Driver",
      motorDriverCatalogueId: "esc-4in1-35a",
      position: [0, 0.082, 0],
      rotation: [0, 0, 0],
      size: [0.044, 0.008, 0.042],
      color: "#1f2937",
      mass: 0.015,
      massKg: 0.015,
      parentAttachmentId: "foundation-chassis",
    },
    {
      id: "fc-main",
      name: "F405 Flight Controller",
      type: "Controller",
      controllerCatalogueId: "fc-f405-stack",
      position: [0, 0.095, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.008, 0.036],
      color: "#111827",
      mass: 0.009,
      massKg: 0.009,
      parentAttachmentId: "foundation-chassis",
    }
  );

  const electricalConnections: ElectricalConnection[] = [
    {
      id: "wire-bat-esc",
      sourcePartId: "bat-main",
      sourceInterfaceId: "bat-power-out",
      targetPartId: "esc-4in1",
      targetInterfaceId: "esc4-bat-in",
      connectionType: "power",
      wireMetadata: { wireGaugeAwg: 14 },
      provenance: { method: "user-supplied" },
    },
  ];

  return {
    foundation,
    parts: [assembly.rootPart, ...assembly.memberParts, ...extraParts],
    connections: [...assembly.memberConnections, ...extraConns],
    electricalConnections,
  };
}

describe("Phase 3: Coupled Drone Physics & Real-World Multirotor Validation", () => {
  it("evaluates a balanced 450 mm Quad-X with healthy parity, realistic AUW/TWR/hover/flight-time, and zero rover errors", () => {
    const quad = buildBalanced450Quad();
    const report = validateRobotAssembly({
      ...quad,
      drivetrain: EMPTY_DRIVETRAIN,
    });
    const dp = report.droneProfile;
    expect(dp).toBeDefined();
    expect(dp!.parity.status).toBe("ok");
    expect(dp!.parity.cwCount).toBe(2);
    expect(dp!.parity.ccwCount).toBe(2);
    expect(dp!.mass.totalAuwKg).toBeGreaterThan(0.5);
    expect(dp!.mass.totalAuwKg).toBeLessThan(1.4);
    expect(dp!.propulsion.thrustToWeightRatio).toBeGreaterThan(2.5);
    expect(dp!.propulsion.estimatedHoverThrottlePct).toBeGreaterThan(25);
    expect(dp!.propulsion.estimatedHoverThrottlePct).toBeLessThan(70);
    expect(dp!.flightTime).not.toBeNull();
    expect(dp!.flightTime!.minMinutes).toBeGreaterThan(3);
    expect(dp!.flightTime!.maxMinutes).toBeGreaterThan(dp!.flightTime!.minMinutes);
    expect(dp!.comCotOffset.pctOfWheelbase).toBeLessThan(5);
    expect(dp!.electrical.becContentionDetected).toBe(false);
    expect(dp!.vibrationEmi.fcSoftMounted).toBe(true);

    // No rover wheel errors
    expect(report.diagnostics.some((d) => d.code === "motor-missing-wheel")).toBe(false);
    expect(report.diagnostics.some((d) => d.code === "wheel-unattached")).toBe(false);
    expect(
      report.diagnostics.some(
        (d) =>
          d.code === "drone-prop-parity-mismatch" ||
          d.code === "drone-current-headroom-exceeded" ||
          d.code === "drone-multi-bec-contention"
      )
    ).toBe(false);
  });

  it("flags elec-pdb-xt60 (40A/60A) overload under 4x A2212 load (48A cont / 72A burst)", () => {
    const quad = buildBalanced450Quad();
    quad.parts.push({
      id: "pdb-1",
      name: "XT60 Power Distribution Board",
      type: "Power Module",
      powerModuleCatalogueId: "elec-pdb-xt60",
      position: [0, 0.072, 0],
      rotation: [0, 0, 0],
      size: [0.036, 0.01, 0.036],
      color: "#15803d",
      mass: 0.008,
      massKg: 0.008,
      parentAttachmentId: "foundation-chassis",
    });
    const report = validateRobotAssembly({ ...quad, drivetrain: EMPTY_DRIVETRAIN });
    expect(report.droneProfile!.electrical.motorTotalContA).toBe(48);
    expect(report.droneProfile!.electrical.motorTotalBurstA).toBe(72);
    expect(
      report.diagnostics.some(
        (d) => d.code === "drone-current-headroom-exceeded" && d.partId === "pdb-1"
      )
    ).toBe(true);
  });

  it("detects wrong CW/CCW prop spin parity and mismatched prop diameter", () => {
    const wrongParity = buildBalanced450Quad();
    const m1Prop = wrongParity.parts.find((p) => p.id === "prop-m1")!;
    // M1 expects CCW; swap to CW
    m1Prop.wheelCatalogueId = "prop-1045-cw";
    const parityReport = validateRobotAssembly({ ...wrongParity, drivetrain: EMPTY_DRIVETRAIN });
    expect(parityReport.droneProfile!.parity.status).toBe("mismatch");
    expect(
      parityReport.diagnostics.some(
        (d) => d.code === "drone-prop-parity-mismatch" && d.severity === "error"
      )
    ).toBe(true);

    const wrongSize = buildBalanced450Quad();
    const m2Prop = wrongSize.parts.find((p) => p.id === "prop-m2")!;
    m2Prop.wheelCatalogueId = "prop-5045-cw";
    const sizeReport = validateRobotAssembly({ ...wrongSize, drivetrain: EMPTY_DRIVETRAIN });
    expect(
      sizeReport.diagnostics.some(
        (d) => d.code === "drone-prop-size-mismatch" && d.severity === "error"
      )
    ).toBe(true);
  });

  it("detects off-center battery CoM-to-CoT offset", () => {
    const quad = buildBalanced450Quad();
    const bat = quad.parts.find((p) => p.id === "bat-main")!;
    bat.position = [0.16, bat.position[1], 0];
    const report = validateRobotAssembly({ ...quad, drivetrain: EMPTY_DRIVETRAIN });
    expect(report.droneProfile!.comCotOffset.pctOfWheelbase).toBeGreaterThan(5);
    expect(report.diagnostics.some((d) => d.code === "drone-com-cot-offset")).toBe(true);
  });

  it("detects multi-BEC contention when 2+ brushless ESC 5V BEC outputs share a bus", () => {
    const quad = buildBalanced450Quad();
    quad.parts.push(
      {
        id: "esc-ind-1",
        name: "30A ESC 1",
        type: "Motor Driver",
        motorDriverCatalogueId: "elec-esc-brushless-30a",
        position: [0.06, 0.068, 0.06],
        rotation: [0, 0, 0],
        size: [0.045, 0.01, 0.024],
        color: "#0f172a",
        mass: 0.028,
        massKg: 0.028,
        parentAttachmentId: "foundation-chassis",
      },
      {
        id: "esc-ind-2",
        name: "30A ESC 2",
        type: "Motor Driver",
        motorDriverCatalogueId: "elec-esc-brushless-30a",
        position: [-0.06, 0.068, -0.06],
        rotation: [0, 0, 0],
        size: [0.045, 0.01, 0.024],
        color: "#0f172a",
        mass: 0.028,
        massKg: 0.028,
        parentAttachmentId: "foundation-chassis",
      }
    );
    quad.electricalConnections.push(
      {
        id: "bec-1",
        sourcePartId: "esc-ind-1",
        sourceInterfaceId: "bl-esc-bec-out",
        targetPartId: "fc-main",
        targetInterfaceId: "fc-vbat-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      },
      {
        id: "bec-2",
        sourcePartId: "esc-ind-2",
        sourceInterfaceId: "bl-esc-bec-out",
        targetPartId: "fc-main",
        targetInterfaceId: "fc-vbat-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      }
    );
    const report = validateRobotAssembly({ ...quad, drivetrain: EMPTY_DRIVETRAIN });
    expect(report.droneProfile!.electrical.becContentionDetected).toBe(true);
    expect(
      report.diagnostics.some(
        (d) => d.code === "drone-multi-bec-contention" && d.severity === "warning"
      )
    ).toBe(true);
  });

  it("detects wire control points intersecting a mounted propeller sweep cylinder", () => {
    const quad = buildBalanced450Quad();
    const m1 = quad.parts.find((p) => p.id === "motor-m1")!;
    const prop1 = quad.parts.find((p) => p.id === "prop-m1")!;
    // Place two custom nodes straddling M1's swept blade plane
    quad.parts.push(
      {
        id: "wire-node-a",
        name: "Beacon A",
        type: "Sensor",
        position: [m1.position[0] - 0.14, prop1.position[1] - 0.002, m1.position[2] + 0.01],
        rotation: [0, 0, 0],
        size: [0.015, 0.015, 0.015],
        color: "#64748b",
        mass: 0.005,
        massKg: 0.005,
        parentAttachmentId: "foundation-chassis",
      },
      {
        id: "wire-node-b",
        name: "Beacon B",
        type: "Sensor",
        position: [m1.position[0] + 0.14, prop1.position[1] - 0.002, m1.position[2] + 0.01],
        rotation: [0, 0, 0],
        size: [0.015, 0.015, 0.015],
        color: "#64748b",
        mass: 0.005,
        massKg: 0.005,
        parentAttachmentId: "foundation-chassis",
      }
    );
    quad.electricalConnections.push({
      id: "wire-prop-intruder",
      sourcePartId: "wire-node-a",
      sourceInterfaceId: "sig-out",
      targetPartId: "wire-node-b",
      targetInterfaceId: "sig-in",
      connectionType: "signal",
      provenance: { method: "user-supplied" },
    });
    const report = validateRobotAssembly({ ...quad, drivetrain: EMPTY_DRIVETRAIN });
    expect(report.droneProfile!.clearance.wireInPropSweepIds).toContain("wire-prop-intruder");
    expect(
      report.diagnostics.some(
        (d) => d.code === "drone-wire-in-prop-sweep" && d.severity === "error"
      )
    ).toBe(true);
  });

  it("flags 4S pack on 2S-3S A2212 motors as drone-voltage-kv-mismatch", () => {
    const quad = buildBalanced450Quad();
    const bat = quad.parts.find((p) => p.id === "bat-main")!;
    bat.batteryCatalogueId = "heavy-duty-lipo";
    bat.name = "4S 5000mAh LiPo";
    bat.mass = 0.52;
    bat.massKg = 0.52;
    const report = validateRobotAssembly({ ...quad, drivetrain: EMPTY_DRIVETRAIN });
    expect(
      report.diagnostics.some(
        (d) => d.code === "drone-voltage-kv-mismatch" && d.severity === "error"
      )
    ).toBe(true);
  });

  it("flags GPS/compass puck mounted too close to high-current PDB zone as drone-emi-proximity", () => {
    const quad = buildBalanced450Quad();
    quad.parts.push({
      id: "gps-low",
      name: "M8N GPS + Compass Mast",
      type: "Sensor",
      sensorCatalogueId: "gps-m8n-mast",
      // Lowered so top sits only ~20 mm above battery/ESC high-current top
      position: [0.02, 0.04, 0],
      rotation: [0, 0, 0],
      size: [0.05, 0.11, 0.05],
      color: "#111827",
      mass: 0.032,
      massKg: 0.032,
      parentAttachmentId: "foundation-chassis",
    });
    const report = validateRobotAssembly({ ...quad, drivetrain: EMPTY_DRIVETRAIN });
    expect(
      report.diagnostics.some(
        (d) => d.code === "drone-emi-proximity" && d.partId === "gps-low"
      )
    ).toBe(true);
  });

  it("keeps rover builds untouched (droneProfile undefined) and hides drone-readiness-summary", () => {
    const roverFoundation: FoundationConfig = {
      modelId: "standard-rectangular",
      length: 0.25,
      width: 0.2,
      height: 0.08,
      includeTopPlate: true,
      includeFrontCover: false,
      confirmed: true,
    };
    const roverParts: RobotPart[] = [
      {
        id: "foundation-chassis",
        name: "Chassis",
        type: "Structural Block",
        position: [0, 0.04, 0],
        rotation: [0, 0, 0],
        size: [0.25, 0.08, 0.2],
        color: "#334155",
        mass: 0.5,
      },
    ];
    expect(evaluateMultirotorPhysics({ foundation: roverFoundation, parts: roverParts })).toBeNull();
    const roverReport = validateRobotAssembly({
      foundation: roverFoundation,
      parts: roverParts,
      connections: [],
      drivetrain: { type: "differential-2", left: [null], right: [null], mappingCustomized: false },
    });
    expect(roverReport.droneProfile).toBeUndefined();

    const roverHtml = renderToStaticMarkup(
      createElement(WorkshopValidationPanel, {
        validationReport: roverReport,
        electricalConnectionCount: 0,
        lastReplacementWarning: null,
        onClearReplacementWarning: () => {},
        onInspectPart: () => {},
        onFocusElectricalDiagnostic: () => {},
        onOpenElectricalWorkspace: () => {},
        onOpenPartInspector: () => {},
      })
    );
    expect(roverHtml).not.toContain('data-testid="drone-readiness-summary"');
  });
});
