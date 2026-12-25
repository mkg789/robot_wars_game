import { beforeEach, describe, expect, it } from "vitest";
import { useRobotStore } from "../../../store/robotStore";
import { analyzePowerDistribution, estimateRuntimeMinutes } from "./powerDistributionAnalysis";
import { validateElectricalAssembly } from "./electricalValidation";
import { computeElectricalSchematicLayout } from "./electricalSchematicLayout";

describe("Phase 5.3: Power Distribution & Voltage Regulation", () => {
  beforeEach(() => {
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().confirmFoundation();
  });

  it("propagates battery voltage through switch -> fuse -> PDB -> buck converter cleanly with efficiency-scaled upstream load", () => {
    const store = useRobotStore.getState();
    const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!; // 11.1V (9.0-12.6V)
    const swId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-power-switch")!; // 30A SPST pass-through
    const fuseId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-inline-fuse-20a")!; // 20A pass-through
    const pdbId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-pdb-xt60")!; // PDB pass-through
    const buckId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-buck-5v")!; // 7-35V -> 5.0V 3A, eff 0.85, dropout 2.0V
    const servoId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-servo-actuator")!; // 4.8-6.0V, 0.35A nom

    const addConn = useRobotStore.getState().addElectricalConnection;
    // Power path: Battery -> Switch -> Fuse -> PDB -> Buck -> Servo
    addConn({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: swId,
      targetInterfaceId: "sw-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: swId,
      sourceInterfaceId: "sw-out",
      targetPartId: fuseId,
      targetInterfaceId: "fuse-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: fuseId,
      sourceInterfaceId: "fuse-out",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-pwr-out",
      targetPartId: servoId,
      targetInterfaceId: "servo-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    // Common Ground chain: Battery <-> PDB <-> Buck <-> Servo
    addConn({
      sourcePartId: batId,
      sourceInterfaceId: "bat-gnd",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-gnd",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-gnd",
      targetPartId: servoId,
      targetInterfaceId: "servo-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });

    const state = useRobotStore.getState();
    const report = validateElectricalAssembly({
      parts: state.parts,
      electricalConnections: state.electricalConnections,
    });

    expect(report.isValid).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.powerAnalysis).toBeDefined();
    expect(report.powerAnalysis!.ungroundedConsumerCount).toBe(0);

    // Verify regulated 5V rail summary on Buck converter
    const buckRail = report.powerAnalysis!.rails.find(
      (r) => r.sourcePartId === buckId
    )!;
    expect(buckRail.kind).toBe("regulated-rail");
    expect(buckRail.voltageV?.nominalV).toBe(5);
    expect(buckRail.totalKnownLoadA).toBeCloseTo(0.35, 2);
    expect(buckRail.groundVerified).toBe(true);
    expect(buckRail.status).toBe("healthy");

    // Verify battery upstream current reflects buck step-down ratio & efficiency: (5 * 0.35) / (11.1 * 0.85) ≈ 0.185A
    const batRail = report.powerAnalysis!.rails.find(
      (r) => r.sourcePartId === batId
    )!;
    expect(batRail.totalKnownLoadA).toBeGreaterThan(0.15);
    expect(batRail.totalKnownLoadA).toBeLessThan(0.25);

    // Schematic annotates power wire label & node rail badge cleanly
    const layout = computeElectricalSchematicLayout({
      parts: state.parts,
      electricalConnections: state.electricalConnections,
      connectionResults: report.connectionResults,
      diagnostics: report.diagnostics,
      powerAnalysis: report.powerAnalysis,
    });
    const buckNode = layout.nodes.find((n) => n.part.id === buckId)!;
    expect(buckNode.powerBadge).toContain("5V");
    expect(
      layout.wires.some(
        (w) => w.connection.sourcePartId === buckId && w.label.includes("5V REG")
      )
    ).toBe(true);
  });

  it("catches propagated overvoltage through PDB/switch and regulator dropout/polarity violations", () => {
    const store = useRobotStore.getState();
    const bat3sId = store.installElectricalCatalogueItem("elec-lipo-3s")!; // 9.0-12.6V
    const batAAId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-battery-pack-aa")!; // 4.0-5.6V
    const pdbId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-pdb-xt60")!; // Pass-through 3-28V
    const sonarId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-hcsr04-ultrasonic")!; // 4.5-5.5V!
    const reg7805Id = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-reg-7805")!; // Needs 5+2 = 7V!
    const boost12vId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-boost-12v")!; // Boost target 12V -> invalid if fed 12.6V!

    const addConn = useRobotStore.getState().addElectricalConnection;

    // Case 1: 3S Battery (12.6V) -> PDB (28V) -> 5V Sonar => propagated overvoltage!
    addConn({
      sourcePartId: bat3sId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: sonarId,
      targetInterfaceId: "elec-hcsr04-ultrasonic-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    // Case 2: 4.8V AA pack (max 5.6V) -> 7805 Linear Regulator (dropout 2.0V -> needs >=7V)
    addConn({
      sourcePartId: batAAId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: reg7805Id,
      targetInterfaceId: "elec-reg-7805-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    // Case 3: 3S LiPo (12.6V max) -> 12V Boost converter -> input > boost output!
    addConn({
      sourcePartId: bat3sId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: boost12vId,
      targetInterfaceId: "elec-boost-12v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const state = useRobotStore.getState();
    const report = validateElectricalAssembly({
      parts: state.parts,
      electricalConnections: state.electricalConnections,
    });

    expect(report.isValid).toBe(false);
    expect(
      report.diagnostics.some(
        (d) => d.code === "pass-through-overvoltage" && d.partId === sonarId
      )
    ).toBe(true);
    expect(
      report.diagnostics.some(
        (d) => d.code === "regulator-input-out-of-range" && d.partId === reg7805Id
      )
    ).toBe(true);
    expect(
      report.diagnostics.some(
        (d) => d.code === "buck-boost-polarity-fault" && d.partId === boost12vId
      )
    ).toBe(true);
  });

  it("detects regulator overload, missing upstream power source, missing ground, and unknown load currents without fabricating specs", () => {
    const store = useRobotStore.getState();
    const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!;
    const reg7805Id = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-reg-7805")!; // 1.0A cont max!
    const servo1 = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-servo-actuator")!; // 0.35A nom
    const servo2 = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-servo-actuator")!; // +0.35A
    const servo3 = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-servo-actuator")!; // +0.35A = 1.05A > 1.0A!

    // Separate unfed PDB -> IR obstacle sensor (sensor has unknown nominalCurrentA!)
    const unfedPdbId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-pdb-xt60")!;
    const irSensorId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-ir-obstacle")!;

    const addConn = useRobotStore.getState().addElectricalConnection;

    // Battery -> 7805 -> 3 Servos (WITHOUT ground return!)
    addConn({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: reg7805Id,
      targetInterfaceId: "elec-reg-7805-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    for (const sId of [servo1, servo2, servo3]) {
      addConn({
        sourcePartId: reg7805Id,
        sourceInterfaceId: "elec-reg-7805-pwr-out",
        targetPartId: sId,
        targetInterfaceId: "servo-pwr-in",
        connectionType: "power",
        provenance: { method: "user-supplied" },
      });
    }

    // Unfed PDB -> IR Sensor
    addConn({
      sourcePartId: unfedPdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: irSensorId,
      targetInterfaceId: "elec-ir-obstacle-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const state = useRobotStore.getState();
    const { analysis, diagnostics } = analyzePowerDistribution({
      parts: state.parts,
      electricalConnections: state.electricalConnections,
    });

    // Regulator overloaded (1.05A > 1.0A)
    expect(
      diagnostics.some(
        (d) => d.code === "regulator-overload" && d.partId === reg7805Id
      )
    ).toBe(true);

    // Unfed downstream branch flagged cleanly
    expect(
      diagnostics.some(
        (d) => d.code === "missing-upstream-source" && d.partId === unfedPdbId
      )
    ).toBe(true);
    expect(analysis.consumerStates[irSensorId].energized).toBe(false);

    // IR Sensor current was missing in catalogue -> marked explicitly as hasUnknownLoadCurrent without guessing!
    const pdbRail = analysis.rails.find((r) => r.sourcePartId === unfedPdbId)!;
    expect(pdbRail.hasUnknownLoadCurrent).toBe(true);
    expect(pdbRail.totalKnownLoadA).toBe(0);

    // Missing ground references detected across consumers
    expect(analysis.ungroundedConsumerCount).toBeGreaterThanOrEqual(4);
    expect(analysis.consumerStates[servo1].hasMissingGround).toBe(true);
  });

  it("detects pass-through undervoltage sag/errors, propagates upstream regulator faults, and aggregates motor-driver loads recursively", () => {
    const store = useRobotStore.getState();
    const bat2sId = store.installElectricalCatalogueItem("elec-lipo-2s")!; // 6.0-8.4V
    const pdbId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-pdb-xt60")!;
    const ctrlId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-arduino-uno")!; // VIN min 7V max 12V -> 2S min 6V causes partial sag warning!
    const driverId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-l298n-hbridge")!;
    const motorId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-dc-motor-actuator")!; // 1.4A nominal

    const addConn = useRobotStore.getState().addElectricalConnection;
    addConn({
      sourcePartId: bat2sId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: ctrlId,
      targetInterfaceId: "ctrl-power-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: driverId,
      targetInterfaceId: "l298n-vm-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: driverId,
      sourceInterfaceId: "l298n-motor-out",
      targetPartId: motorId,
      targetInterfaceId: "motor-drive-input",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const st = useRobotStore.getState();
    const report = validateElectricalAssembly({
      parts: st.parts,
      electricalConnections: st.electricalConnections,
    });

    // Pass-through partial undervoltage sag warning fires for Arduino Uno fed by 2S LiPo via PDB
    expect(
      report.diagnostics.some(
        (d) =>
          d.code === "voltage-mismatch" &&
          d.severity === "warning" &&
          d.partId === ctrlId &&
          d.id === `pwr-pt-uv-sag-${ctrlId}`
      )
    ).toBe(true);

    // Battery and PDB aggregate motor load (1.4A) recursively through the L298N motor-driver
    const batRail = report.powerAnalysis!.rails.find((r) => r.sourcePartId === bat2sId)!;
    expect(batRail.totalKnownLoadA).toBeGreaterThanOrEqual(1.4);
    expect(batRail.consumerPartIds).toContain(motorId);

    // Separate upstream regulator fault (AA 4.8V -> 7805 dropout) propagates `hasPathFault` to downstream sonar
    useRobotStore.getState().startNewBuild();
    useRobotStore.getState().confirmFoundation();
    const batAAId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-battery-pack-aa")!;
    const reg7805Id = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-reg-7805")!;
    const sonarId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-hcsr04-ultrasonic")!;
    const addConn2 = useRobotStore.getState().addElectricalConnection;
    addConn2({
      sourcePartId: batAAId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: reg7805Id,
      targetInterfaceId: "elec-reg-7805-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn2({
      sourcePartId: reg7805Id,
      sourceInterfaceId: "elec-reg-7805-pwr-out",
      targetPartId: sonarId,
      targetInterfaceId: "elec-hcsr04-ultrasonic-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const st2 = useRobotStore.getState();
    const faultReport = validateElectricalAssembly({
      parts: st2.parts,
      electricalConnections: st2.electricalConnections,
    });
    expect(faultReport.powerAnalysis!.consumerStates[sonarId].hasPathFault).toBe(true);
    expect(faultReport.powerAnalysis!.consumerStates[sonarId].pathFaultReason).toContain(
      "dropout"
    );
  });

  it("F3: normalizes reversed (input -> output) power wires consistently across compatibility, validation, and power propagation", () => {
    const store = useRobotStore.getState();
    const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!; // 9.0-12.6V
    const swId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-power-switch")!;
    const buckId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-buck-5v")!; // 7-35V -> 5.0V
    const servoId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-servo-actuator")!; // 4.8-6.0V, 0.35A
    const sonarId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-hcsr04-ultrasonic")!; // 4.5-5.5V

    const addConn = useRobotStore.getState().addElectricalConnection;
    // Wire valid Servo chain strictly in REVERSED endpoint order: Servo -> Buck -> Switch -> Battery
    addConn({
      sourcePartId: servoId,
      sourceInterfaceId: "servo-pwr-in",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-pwr-out",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-pwr-in",
      targetPartId: swId,
      targetInterfaceId: "sw-out",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: swId,
      sourceInterfaceId: "sw-in",
      targetPartId: batId,
      targetInterfaceId: "bat-power-out",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: batId,
      sourceInterfaceId: "bat-gnd",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-gnd",
      targetPartId: servoId,
      targetInterfaceId: "servo-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });

    const okState = useRobotStore.getState();
    const okReport = validateElectricalAssembly({
      parts: okState.parts,
      electricalConnections: okState.electricalConnections,
    });
    expect(okReport.isValid).toBe(true);
    expect(okReport.powerAnalysis?.consumerStates[servoId]?.energized).toBe(true);
    expect(okReport.powerAnalysis?.consumerStates[servoId]?.deliveredVoltageV?.nominalV).toBe(5);
    const batRail = okReport.powerAnalysis?.rails.find((r) => r.sourcePartId === batId);
    expect(batRail?.totalKnownLoadA).toBeGreaterThan(0.1);

    // Separate reversed incompatible wire: 5V Sonar input -> 12.6V Battery output must report OVERVOLTAGE on Sonar (not Battery!)
    const badWireId = useRobotStore.getState().addElectricalConnection({
      sourcePartId: sonarId,
      sourceInterfaceId: "elec-hcsr04-ultrasonic-pwr-in",
      targetPartId: batId,
      targetInterfaceId: "bat-power-out",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    })!;

    const mixedState = useRobotStore.getState();
    const mixedReport = validateElectricalAssembly({
      parts: mixedState.parts,
      electricalConnections: mixedState.electricalConnections,
    });
    expect(mixedReport.isValid).toBe(false);
    expect(mixedReport.connectionResults[badWireId].reason).toContain("Overvoltage hazard");
    const incompatDiag = mixedReport.diagnostics.find((d) => d.connectionId === badWireId)!;
    expect(incompatDiag.partId).toBe(sonarId);
    expect(incompatDiag.relatedPartId).toBe(batId);
    // Fault on Sonar branch does NOT poison healthy Switch -> Buck -> Servo branch off the same Battery
    expect(mixedReport.powerAnalysis?.consumerStates[sonarId]?.hasPathFault).toBe(true);
    expect(mixedReport.powerAnalysis?.consumerStates[servoId]?.hasPathFault).toBe(false);
    expect(mixedReport.powerAnalysis?.consumerStates[servoId]?.energized).toBe(true);
  });

  it("F3: detects regulator Vin_max overvoltage via pass-throughs and propagates regulator input faults without killing healthy siblings", () => {
    const store = useRobotStore.getState();
    const bat6sId = store.installElectricalCatalogueItem("elec-lipo-3s")!;
    // Configure battery as high-voltage 24V source (> 15V regulator inputMaxV)
    useRobotStore.getState().updatePartElectricalProperties(bat6sId, {
      interfaces: [
        {
          interfaceId: "bat-power-out",
          name: "24V Out",
          role: "power-output",
          voltageSpec: { nominalV: 22.2, minV: 19.0, maxV: 25.2 },
          currentSpec: { maxContinuousA: 40 },
          pinIds: ["pin-bat-pos"],
          provenance: { method: "user-supplied" },
        },
        {
          interfaceId: "bat-gnd",
          name: "GND",
          role: "ground",
          pinIds: ["pin-bat-neg"],
          provenance: { method: "user-supplied" },
        },
      ],
    });
    const pdbId = useRobotStore.getState().installElectricalCatalogueItem("elec-pdb-xt60")!;
    const reg7805Id = useRobotStore.getState().installElectricalCatalogueItem("elec-reg-7805")!; // 7-35V default -> clamp to maxV 15V
    useRobotStore.getState().updatePartElectricalProperties(reg7805Id, {
      driverOrRegulatorSpec: {
        powerRole: "linear",
        inputVoltageRangeV: { minV: 7, maxV: 15 },
        outputVoltageRangeV: { minV: 4.8, maxV: 5.2 },
        continuousCurrentPerChannelA: 1.0,
        dropoutVoltageV: 2.0,
      },
    });
    const badRegSonarId = useRobotStore.getState().installElectricalCatalogueItem("elec-hcsr04-ultrasonic")!;
    // Buck 5V supports 7-35V input cleanly, so it stays healthy at 25.2V while 7805 (max 15V) faults!
    const healthyBuckId = useRobotStore.getState().installElectricalCatalogueItem("elec-buck-5v")!;

    const addConn = useRobotStore.getState().addElectricalConnection;
    addConn({
      sourcePartId: bat6sId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: reg7805Id,
      targetInterfaceId: "elec-reg-7805-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: reg7805Id,
      sourceInterfaceId: "elec-reg-7805-pwr-out",
      targetPartId: badRegSonarId,
      targetInterfaceId: "elec-hcsr04-ultrasonic-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-bus-out",
      targetPartId: healthyBuckId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const st = useRobotStore.getState();
    const report = validateElectricalAssembly({
      parts: st.parts,
      electricalConnections: st.electricalConnections,
    });
    expect(
      report.diagnostics.some(
        (d) =>
          d.severity === "error" &&
          d.code === "regulator-input-out-of-range" &&
          d.partId === reg7805Id
      )
    ).toBe(true);
    expect(report.powerAnalysis?.consumerStates[badRegSonarId]?.hasPathFault).toBe(true);
    expect(report.powerAnalysis?.consumerStates[healthyBuckId]?.hasPathFault).toBe(false);
    expect(report.powerAnalysis?.consumerStates[healthyBuckId]?.energized).toBe(true);
  });

  it("evaluates regulator inputVoltageRangeV.minV independently of Vout + dropout", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();

    const batId = store.installElectricalCatalogueItem("elec-battery-pack-aa")!;
    store.updatePartElectricalProperties(batId, {
      batterySpec: {
        nominalVoltageV: 6.5,
        minOperatingVoltageV: 6.2,
        maxVoltageV: 6.6,
        capacityMah: 2000,
      },
    });
    const regId = store.installElectricalCatalogueItem("elec-buck-5v")!;
    store.updatePartElectricalProperties(regId, {
      driverOrRegulatorSpec: {
        powerRole: "buck",
        inputVoltageRangeV: { minV: 7.5, maxV: 35 },
        outputVoltageRangeV: { minV: 4.8, maxV: 5.2 },
        continuousCurrentPerChannelA: 2.0,
        dropoutVoltageV: 1.0, // Vout + dropout = 6.0V <= 6.6V, yet < regInMinV (7.5V)!
      },
    });
    store.addElectricalConnection({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: regId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const st = useRobotStore.getState();
    const report = validateElectricalAssembly({
      parts: st.parts,
      electricalConnections: st.electricalConnections,
    });
    expect(
      report.diagnostics.some(
        (d) =>
          d.id === `pwr-reg-undervin-${regId}` &&
          d.severity === "error" &&
          d.code === "regulator-input-out-of-range"
      )
    ).toBe(true);
  });

  it("evaluates 60-minute usable runtime budget and validates Battery > ESC > Motor sizing chain", () => {
    expect(estimateRuntimeMinutes({ capacityMah: 3000 }, 2.4, 0.8)).toBeCloseTo(60, 5);
    expect(estimateRuntimeMinutes(undefined, 2.4)).toBeNull();

    const store = useRobotStore.getState();
    const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!;
    const escId = store.installElectricalCatalogueItem("elec-tb6612-dual-dc")!;
    const motorId = store.installElectricalCatalogueItem("elec-dc-motor-actuator")!;

    store.updatePartElectricalProperties(batId, {
      batterySpec: {
        nominalVoltageV: 11.1,
        maxVoltageV: 12.6,
        minOperatingVoltageV: 9.0,
        capacityMah: 1000,
        maxContinuousDischargeA: 2.0,
      },
    });
    store.updatePartElectricalProperties(motorId, {
      motorSpec: {
        nominalVoltageV: 12,
        minVoltageV: 6,
        maxVoltageV: 14,
        ratedCurrentA: 1.5,
        stallCurrentA: 4.8,
        reversiblePolarity: true,
      },
    });

    const addConn = useRobotStore.getState().addElectricalConnection;
    addConn({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: escId,
      targetInterfaceId: "tb6612-vm-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    addConn({
      sourcePartId: escId,
      sourceInterfaceId: "tb6612-motor-out",
      targetPartId: motorId,
      targetInterfaceId: "motor-drive-input",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const st = useRobotStore.getState();
    const result = analyzePowerDistribution({
      parts: st.parts,
      electricalConnections: st.electricalConnections,
    });
    expect(
      result.diagnostics.some((d) => d.id.startsWith("pwr-chain-esc-stall-"))
    ).toBe(true);
    expect(
      result.diagnostics.some((d) => d.id.startsWith("pwr-chain-batt-sizing-"))
    ).toBe(true);
  });

  it("validates multi-input power components per interface, deduplicates ESC-motor overcurrent warnings, and detects disjoint ground islands", () => {
    const store = useRobotStore.getState();
    const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!; // 9-12.6V
    const pdbId = store.installElectricalCatalogueItem("elec-pdb-xt60")!;
    const buckId = store.installElectricalCatalogueItem("elec-buck-5v")!; // 5V
    const motorId = store.installElectricalCatalogueItem("elec-dc-motor-actuator")!; // 6-12V

    // Create a dual-input motor driver (5V logic VCC + 6-15V motor VMOT)
    const dualDriverId = "dual-input-drv";
    useRobotStore.setState((s) => ({
      parts: [
        ...s.parts,
        {
          id: dualDriverId,
          name: "Dual Supply Driver",
          type: "Motor Driver",
          position: [0, 0.08, 0],
          rotation: [0, 0, 0],
          size: [0.05, 0.02, 0.05],
          color: "#0ea5e9",
          mass: 0.04,
          massKg: 0.04,
          electricalSpec: {
            specId: `elec-${dualDriverId}`,
            partId: dualDriverId,
            componentType: "motor-driver",
            model: "Dual-Supply H-Bridge",
            interfaces: [
              {
                interfaceId: "drv-vcc-in",
                name: "Logic VCC (5V)",
                role: "power-input",
                voltageSpec: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
                currentSpec: { nominalA: 0.05, maxContinuousA: 0.1 },
                pinIds: ["drv-vcc-pin"],
                provenance: { method: "user-supplied" },
              },
              {
                interfaceId: "drv-vmot-in",
                name: "Motor VMOT (6-15V)",
                role: "power-input",
                voltageSpec: { minV: 6.0, nominalV: 11.1, maxV: 15.0 },
                currentSpec: { maxContinuousA: 2.0, peakOrStallA: 3.0 },
                pinIds: ["drv-vmot-pin"],
                provenance: { method: "user-supplied" },
              },
              {
                interfaceId: "drv-motor-out",
                name: "Motor Out",
                role: "power-output",
                voltageSpec: { minV: 6.0, nominalV: 11.1, maxV: 15.0 },
                currentSpec: { maxContinuousA: 1.5, peakOrStallA: 2.5 },
                pinIds: ["drv-out-pin"],
                provenance: { method: "user-supplied" },
              },
              {
                interfaceId: "drv-gnd",
                name: "GND",
                role: "ground",
                pinIds: ["drv-gnd-pin"],
                provenance: { method: "user-supplied" },
              },
            ],
            pins: [
              {
                pinId: "drv-vcc-pin",
                pinName: "VCC",
                pinType: "power",
                role: "power-input",
                direction: "input",
                supportedVoltage: { minV: 4.5, nominalV: 5.0, maxV: 5.5 },
                signalTypes: [],
                isPower: true,
                provenance: { method: "user-supplied" },
              },
              {
                pinId: "drv-vmot-pin",
                pinName: "VMOT",
                pinType: "power",
                role: "power-input",
                direction: "input",
                supportedVoltage: { minV: 6.0, nominalV: 11.1, maxV: 15.0 },
                signalTypes: [],
                isPower: true,
                provenance: { method: "user-supplied" },
              },
              {
                pinId: "drv-out-pin",
                pinName: "OUT+",
                pinType: "power",
                role: "power-output",
                direction: "output",
                supportedVoltage: { minV: 6.0, nominalV: 11.1, maxV: 15.0 },
                currentLimits: { maxContinuousA: 1.5, peakOrStallA: 2.5 },
                signalTypes: [],
                isPower: true,
                provenance: { method: "user-supplied" },
              },
              {
                pinId: "drv-gnd-pin",
                pinName: "GND",
                pinType: "ground",
                role: "ground",
                direction: "bidirectional",
                signalTypes: [],
                isGround: true,
                provenance: { method: "user-supplied" },
              },
            ],
            connectors: [],
            assumptions: [],
            unknownFields: [],
            provenance: { method: "user-supplied" },
          },
        },
      ],
    }));

    // Wire Battery -> PDB -> Buck (5V) -> drv-vcc-in AND PDB (11.1V) -> drv-vmot-in -> motor
    // Leave drv <-> motor ground isolated from Battery <-> PDB ground (disjoint ground island)
    const add = (c: Parameters<typeof store.addElectricalConnection>[0]) =>
      useRobotStore.getState().addElectricalConnection(c)!;
    add({
      sourcePartId: batId,
      sourceInterfaceId: "elec-lipo-3s-pwr-out",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    add({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-branch-1",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-pwr-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    add({
      sourcePartId: buckId,
      sourceInterfaceId: "elec-buck-5v-pwr-out",
      targetPartId: dualDriverId,
      targetInterfaceId: "drv-vcc-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    add({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-branch-2",
      targetPartId: dualDriverId,
      targetInterfaceId: "drv-vmot-in",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    const drvMotorConnId = add({
      sourcePartId: dualDriverId,
      sourceInterfaceId: "drv-motor-out",
      targetPartId: motorId,
      targetInterfaceId: "motor-drive-input",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    // Island 1: Battery <-> PDB <-> Buck
    add({
      sourcePartId: batId,
      sourceInterfaceId: "elec-lipo-3s-gnd",
      targetPartId: pdbId,
      targetInterfaceId: "pdb-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    add({
      sourcePartId: pdbId,
      sourceInterfaceId: "pdb-gnd",
      targetPartId: buckId,
      targetInterfaceId: "elec-buck-5v-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    // Disjoint Island 2: Driver <-> Motor (not tied back to Battery/PDB ground)
    add({
      sourcePartId: dualDriverId,
      sourceInterfaceId: "drv-gnd",
      targetPartId: motorId,
      targetInterfaceId: "motor-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });

    const st = useRobotStore.getState();
    const report = validateElectricalAssembly({
      parts: st.parts,
      electricalConnections: st.electricalConnections,
    });

    // No false pass-through overvoltage on 5V VCC from 11.1V VMOT
    expect(
      report.diagnostics.some((d) => d.code === "pass-through-overvoltage")
    ).toBe(false);
    // Disjoint ground island on Driver/Motor is detected
    expect(
      report.diagnostics.some(
        (d) =>
          d.code === "missing-ground-reference" &&
          (d.partId === dualDriverId || d.partId === motorId)
      )
    ).toBe(true);
    // Current-limit-exceeded on drv->motor is emitted at most once per connection
    const currentWarnsOnConn = report.diagnostics.filter(
      (d) =>
        d.code === "current-limit-exceeded" && d.connectionId === drvMotorConnId
    );
    expect(currentWarnsOnConn).toHaveLength(1);

    // Schematic layout only highlights the targeted part's pin when two identical parts exist
    const ctrlA = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-arduino-uno")!;
    const ctrlB = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-arduino-uno")!;
    const layout = computeElectricalSchematicLayout({
      parts: useRobotStore.getState().parts,
      electricalConnections: [],
      connectionResults: {},
      diagnostics: [
        {
          id: "test-pin-err",
          severity: "error",
          code: "pin-conflict",
          title: "Test pin err",
          reason: "Test",
          partId: ctrlA,
          interfaceId: "ctrl-gpio-signals",
          pinId: "pin-pwm-0",
          conditionEvaluated: "test",
          provenance: { method: "user-supplied" },
        },
      ],
    });
    const nodeA = layout.nodes.find((n) => n.part.id === ctrlA)!;
    const nodeB = layout.nodes.find((n) => n.part.id === ctrlB)!;
    expect(
      nodeA.ports.find((p) => p.pinId === "pin-pwm-0")?.hasError
    ).toBe(true);
    expect(
      nodeB.ports.find((p) => p.pinId === "pin-pwm-0")?.hasError
    ).toBe(false);
  });

  it("validates 3-phase U/V/W brushless ESC -> 2212 wiring without triple-counting load and rejects brushed driver topologies", () => {
    const store = useRobotStore.getState();
    const batId = store.installElectricalCatalogueItem("elec-lipo-3s")!;
    const escId = store.installElectricalCatalogueItem("elec-esc-brushless-30a")!;
    const blMotorId = store.installElectricalCatalogueItem("elec-brushless-2212")!;

    const add = (c: Parameters<typeof store.addElectricalConnection>[0]) =>
      useRobotStore.getState().addElectricalConnection(c)!;

    // Power & ground Battery -> 30A Brushless ESC
    add({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: escId,
      targetInterfaceId: "bl-esc-bat-in",
      targetPinId: "bl-esc-bat-pos",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    add({
      sourcePartId: batId,
      sourceInterfaceId: "bat-gnd",
      targetPartId: escId,
      targetInterfaceId: "bl-esc-gnd",
      targetPinId: "bl-esc-gnd-pin",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });

    // Connect all 3 phases: U -> U, V -> V, W -> W
    const uConnId = add({
      sourcePartId: escId,
      sourceInterfaceId: "bl-esc-motor-out",
      sourcePinId: "bl-esc-out-u",
      targetPartId: blMotorId,
      targetInterfaceId: "bl-motor-drive-input",
      targetPinId: "pin-bl-phase-u",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    const vConnId = add({
      sourcePartId: escId,
      sourceInterfaceId: "bl-esc-motor-out",
      sourcePinId: "bl-esc-out-v",
      targetPartId: blMotorId,
      targetInterfaceId: "bl-motor-drive-input",
      targetPinId: "pin-bl-phase-v",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    const wConnId = add({
      sourcePartId: escId,
      sourceInterfaceId: "bl-esc-motor-out",
      sourcePinId: "bl-esc-out-w",
      targetPartId: blMotorId,
      targetInterfaceId: "bl-motor-drive-input",
      targetPinId: "pin-bl-phase-w",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });

    const stValid = useRobotStore.getState();
    const validReport = validateElectricalAssembly({
      parts: stValid.parts,
      electricalConnections: stValid.electricalConnections,
    });
    expect(validReport.connectionResults[uConnId]?.status).toBe("compatible");
    expect(validReport.connectionResults[vConnId]?.status).toBe("compatible");
    expect(validReport.connectionResults[wConnId]?.status).toBe("compatible");
    expect(
      validReport.diagnostics.some(
        (d) => d.severity === "error" || d.code === "multi-driver-conflict"
      )
    ).toBe(false);

    // Total load on ESC motor output must be 12.0A (NOT triple-counted 36.0A)
    const powerRes = analyzePowerDistribution({
      parts: stValid.parts,
      electricalConnections: stValid.electricalConnections,
    });
    const escOutRail = powerRes.analysis.rails.find(
      (r) => r.railId === `${escId}:bl-esc-motor-out`
    )!;
    const batOutRail = powerRes.analysis.rails.find(
      (r) => r.railId === `${batId}:bat-power-out`
    )!;
    expect(escOutRail).toBeDefined();
    expect(escOutRail.totalKnownLoadA).toBeCloseTo(12.0, 2);
    expect(batOutRail.totalKnownLoadA).toBeCloseTo(12.0, 2);
    expect(
      powerRes.diagnostics.some((d) => d.code === "rail-current-exceeded")
    ).toBe(false);
    expect(
      validReport.diagnostics.some((d) => d.code === "rail-current-exceeded")
    ).toBe(false);

    // Reject wiring a brushed DC driver (BTS7960 / L298N) directly to a 3-phase brushless motor
    const btsId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-bts7960-driver")!;
    const brushedToBlId = useRobotStore.getState().addElectricalConnection({
      sourcePartId: btsId,
      sourceInterfaceId: "bts7960-motor-out",
      targetPartId: blMotorId,
      targetInterfaceId: "bl-motor-drive-input",
      targetPinId: "pin-bl-phase-u",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    })!;

    // Also reject wiring 3-phase brushless ESC output directly to a brushed DC motor
    const dcMotorId = useRobotStore
      .getState()
      .installElectricalCatalogueItem("elec-dc-motor-actuator")!;
    const blEscToDcId = useRobotStore.getState().addElectricalConnection({
      sourcePartId: escId,
      sourceInterfaceId: "bl-esc-motor-out",
      sourcePinId: "bl-esc-out-u",
      targetPartId: dcMotorId,
      targetInterfaceId: "motor-drive-input",
      targetPinId: "pin-motor-a",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    })!;

    const badReport = validateElectricalAssembly({
      parts: useRobotStore.getState().parts,
      electricalConnections: useRobotStore.getState().electricalConnections,
    });
    expect(badReport.connectionResults[brushedToBlId]?.status).toBe("incompatible");
    expect(badReport.connectionResults[brushedToBlId]?.reason).toContain(
      "3-phase brushless"
    );
    expect(badReport.connectionResults[brushedToBlId]?.correctiveAction).toContain(
      "3-phase brushless ESC"
    );
    expect(badReport.connectionResults[blEscToDcId]?.status).toBe("incompatible");
    expect(blEscToDcId?.length).toBeGreaterThan(0);
    expect(badReport.connectionResults[blEscToDcId]?.reason).toContain(
      "brushed DC motor"
    );
  });

  it("aggregates multi-consumer fan-out through elec-breadboard-400 and warns above 1.0A", () => {
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();
    store.installBattery("compact-lipo");
    const bbId = store.installHardwareComponent("elec-breadboard-400")!;
    const servoA = store.installHardwareComponent("elec-servo-actuator")!;
    const servoB = store.installHardwareComponent("elec-servo-actuator")!;
    const servoC = store.installHardwareComponent("elec-servo-actuator")!;
    const batId = useRobotStore
      .getState()
      .parts.find((p) => p.type === "Battery")!.id;
    const prov = { method: "user-supplied" as const };

    store.addElectricalConnection({
      sourcePartId: batId,
      sourceInterfaceId: "bat-power-out",
      targetPartId: bbId,
      targetInterfaceId: "bb400-pwr-in",
      connectionType: "power",
      provenance: prov,
    });
    for (const sId of [servoA, servoB, servoC]) {
      store.addElectricalConnection({
        sourcePartId: bbId,
        sourceInterfaceId: "bb400-pwr-out",
        targetPartId: sId,
        targetInterfaceId: "servo-pwr-in",
        connectionType: "power",
        provenance: prov,
      });
    }

    const report = validateElectricalAssembly({
      parts: useRobotStore.getState().parts,
      electricalConnections: useRobotStore.getState().electricalConnections,
    });
    const bbRail = report.powerAnalysis?.rails.find(
      (r) => r.sourcePartId === bbId && r.sourceInterfaceId === "bb400-pwr-out"
    );
    expect(bbRail).toBeDefined();
    expect(bbRail?.consumerPartIds).toHaveLength(3);
    expect(bbRail?.totalKnownLoadA ?? 0).toBeGreaterThan(1.0);
    expect(
      report.diagnostics.some(
        (d) =>
          d.code === "rail-current-exceeded" &&
          d.severity === "warning" &&
          d.partId === bbId
      )
    ).toBe(true);
  });
});
