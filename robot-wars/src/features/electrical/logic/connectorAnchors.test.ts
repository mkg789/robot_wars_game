import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ElectricalWiringPanel from "../../../components/electrical/ElectricalWiringPanel";
import type { RobotPart } from "../../robot-builder/types/robot.types";
import type { ElectricalConnection } from "../types/electrical.types";
import { resolveWorldConnectorAnchor } from "./connectorAnchors";
import {
  buildWireControlPoints,
  computeUnconnectedPinMarkers,
  resolveSelectedPinWorldPosition,
  resolveWireColor,
  resolveWireRadiusM,
} from "./wireRouting";

function makePart(overrides: Partial<RobotPart> & Pick<RobotPart, "id" | "name" | "type">): RobotPart {
  return {
    position: [0, 0.1, 0],
    rotation: [0, 0, 0],
    size: [0.06, 0.02, 0.04],
    color: "#334155",
    mass: 0.05,
    ...overrides,
  };
}

describe("Phase 1 & 2: 3D Connector Anchors, Wire Routing & Color UI", () => {
  it("resolves accurate anchors for core modules, legacyIds, and Phase 3 breadboards/terminal-block/jumpers", () => {
    const lipo = makePart({
      id: "bat-1",
      name: "3S LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
    });
    const lipoAnchor = resolveWorldConnectorAnchor(lipo, "bat-power-out");
    expect(lipoAnchor.usedFallback).toBe(false);
    expect(lipoAnchor.matchedModuleId).toBe("standard-lipo");
    expect(lipoAnchor.plugKind).toBe("xt60");
    expect(lipoAnchor.exitNormal[0]).toBeCloseTo(-1, 4);

    // Legacy ID resolution for PDB
    const pdb = makePart({
      id: "pdb-1",
      name: "PDB",
      type: "Power Module",
      electricalCatalogueId: "pdb-xt60",
    });
    const pdbAnchor = resolveWorldConnectorAnchor(pdb, "pdb-bus-out", "pdb-vout-1");
    expect(pdbAnchor.usedFallback).toBe(false);
    expect(pdbAnchor.matchedModuleId).toBe("elec-pdb-xt60");
    expect(pdbAnchor.plugKind).toBe("solder-pad");

    // Breadboard 400 dual edge power rails exiting +Y
    const bb400 = makePart({
      id: "bb-400",
      name: "400-pt Breadboard",
      type: "Communication Module",
      electricalCatalogueId: "elec-breadboard-400",
      size: [0.082, 0.0085, 0.055],
    });
    const bbIn = resolveWorldConnectorAnchor(bb400, "bb400-pwr-in");
    const bbGnd = resolveWorldConnectorAnchor(bb400, "bb400-gnd", "bb400-gnd-1");
    expect(bbIn.usedFallback).toBe(false);
    expect(bbIn.plugKind).toBe("dupont");
    expect(bbIn.exitNormal[1]).toBeCloseTo(1, 4);
    expect(bbGnd.position[2]).toBeGreaterThan(0);
    expect(bbIn.position[2]).toBeLessThan(0);

    // Terminal block 4-screw pitch spacing
    const tb = makePart({
      id: "tb-1",
      name: "Terminal Block",
      type: "Communication Module",
      electricalCatalogueId: "elec-terminal-block",
      size: [0.048, 0.016, 0.022],
    });
    const g1 = resolveWorldConnectorAnchor(tb, "tb-gnd-bus", "tb-g1");
    const g4 = resolveWorldConnectorAnchor(tb, "tb-gnd-bus", "tb-g4");
    expect(g1.usedFallback).toBe(false);
    expect(g1.plugKind).toBe("ferrule");
    expect(g4.position[0]).toBeGreaterThan(g1.position[0]);

    // Jumper ribbon housing ends
    const jmp = makePart({
      id: "jmp-1",
      name: "Dupont Harness",
      type: "Communication Module",
      electricalCatalogueId: "elec-jumper-wires",
    });
    const jmpIn = resolveWorldConnectorAnchor(jmp, "jmp-in");
    const jmpOut = resolveWorldConnectorAnchor(jmp, "jmp-out");
    expect(jmpIn.plugKind).toBe("dupont");
    expect(jmpIn.exitNormal[0]).toBeCloseTo(-1, 4);
    expect(jmpOut.exitNormal[0]).toBeCloseTo(1, 4);
  });

  it("rotates local connector anchors accurately and provides deterministic face-edge fallback", () => {
    const rotated = makePart({
      id: "bat-rot",
      name: "Rotated LiPo",
      type: "Battery",
      batteryCatalogueId: "standard-lipo",
      rotation: [0, Math.PI / 2, 0],
    });
    const anchor = resolveWorldConnectorAnchor(rotated, "bat-power-out");
    // Local [-1,0,0] rotated +90 deg around Y -> [0,0,1]
    expect(anchor.exitNormal[0]).toBeCloseTo(0, 4);
    expect(anchor.exitNormal[2]).toBeCloseTo(1, 4);

    const unknown = makePart({
      id: "custom-mystery",
      name: "Custom Box",
      type: "Structural Block",
      position: [0, 0.1, 0],
    });
    const mate = makePart({
      id: "mate",
      name: "Mate",
      type: "Controller",
      position: [0.2, 0.1, 0],
    });
    const fallback = resolveWorldConnectorAnchor(unknown, "any-if", undefined, mate);
    expect(fallback.usedFallback).toBe(true);
    expect(fallback.exitNormal[0]).toBeCloseTo(1, 4);
    expect(fallback.position[0]).toBeCloseTo(0.03, 4);
  });

  it("builds bundled, deck-aware wire paths and resolves realistic vs diagnostic colors and AWG radii", () => {
    const deck = {
      deckWorldY: 0.12,
      halfSpanU: 0.1,
      halfSpanV: 0.08,
      centerX: 0,
      centerZ: 0,
      includeTopPlate: true,
    };

    // Parallel bundle offset separation
    const ptsA = buildWireControlPoints({
      start: [-0.04, 0.13, 0],
      startNormal: [0, 1, 0],
      end: [0.04, 0.13, 0],
      endNormal: [0, 1, 0],
      radiusM: 0.0015,
      bundleIndex: 0,
      bundleCount: 2,
      deckBounds: deck,
    });
    const ptsB = buildWireControlPoints({
      start: [-0.04, 0.13, 0],
      startNormal: [0, 1, 0],
      end: [0.04, 0.13, 0],
      endNormal: [0, 1, 0],
      radiusM: 0.0015,
      bundleIndex: 1,
      bundleCount: 2,
      deckBounds: deck,
    });
    expect(ptsA[1][1]).toBeGreaterThan(ptsA[0][1]); // tangent stub exits +Y
    expect(Math.abs(ptsA[2][2] - ptsB[2][2])).toBeGreaterThan(0.003);

    // Cross-tier routing swings outward past the deck edge
    const crossTier = buildWireControlPoints({
      start: [0, 0.15, 0],
      startNormal: [0, 1, 0],
      end: [0, 0.06, 0],
      endNormal: [0, -1, 0],
      radiusM: 0.0018,
      bundleIndex: 0,
      bundleCount: 1,
      deckBounds: deck,
    });
    const swungOutside = crossTier.some(
      (pt) => Math.abs(pt[0]) > deck.halfSpanU || Math.abs(pt[2]) > deck.halfSpanV
    );
    expect(swungOutside).toBe(true);

    const pwrConn: ElectricalConnection = {
      id: "w-1",
      sourcePartId: "a",
      sourceInterfaceId: "out",
      targetPartId: "b",
      targetInterfaceId: "in",
      connectionType: "power",
      wireMetadata: { wireGaugeAwg: 14 },
      validationStatus: "incompatible",
      provenance: { method: "user-supplied" },
    };
    const sigConn: ElectricalConnection = {
      ...pwrConn,
      id: "w-2",
      connectionType: "signal",
      wireMetadata: { wireGaugeAwg: 28 },
      validationStatus: "compatible",
    };
    expect(resolveWireRadiusM(pwrConn)).toBeGreaterThan(resolveWireRadiusM(sigConn));
    expect(
      resolveWireColor({ connection: pwrConn, displayMode: "realistic" }).color
    ).toBe("#dc2626");
    expect(
      resolveWireColor({
        connection: { ...pwrConn, wireMetadata: { color: "#2563eb" } },
        displayMode: "realistic",
      }).color
    ).toBe("#2563eb");
    expect(
      resolveWireColor({ connection: pwrConn, displayMode: "diagnostic" }).color
    ).toBe("#ef4444");
  });

  it("renders wire color picker and swatches in ElectricalWiringPanel", () => {
    const bat = makePart({
      id: "bat-1",
      name: "2S LiPo",
      type: "Battery",
      batteryCatalogueId: "compact-lipo",
    });
    const ctrl = makePart({
      id: "ctrl-1",
      name: "Arduino Uno",
      type: "Controller",
      controllerCatalogueId: "arduino-uno",
    });
    const conn: ElectricalConnection = {
      id: "conn-1",
      sourcePartId: bat.id,
      sourceInterfaceId: "bat-power-out",
      targetPartId: ctrl.id,
      targetInterfaceId: "ctrl-power-in",
      connectionType: "power",
      wireMetadata: { wireGaugeAwg: 18, color: "#dc2626" },
      provenance: { method: "user-supplied" },
    };

    const html = renderToStaticMarkup(
      createElement(ElectricalWiringPanel, {
        parts: [bat, ctrl],
        electricalConnections: [conn],
        connectionResults: {},
        selectedConnectionId: conn.id,
        draft: {
          sourcePartId: "",
          sourceInterfaceId: "",
          sourcePinId: "",
          targetPartId: "",
          targetInterfaceId: "",
          targetPinId: "",
          connectionType: "power",
          signalProtocol: "",
          wireGaugeAwg: "",
          wireColor: "",
          notes: "",
        },
        onDraftChange: () => {},
        onCreateConnection: () => null,
        onUpdateConnection: () => {},
        onAssignPin: () => {},
        onAssignConnector: () => {},
        onRemoveConnection: () => {},
        onSelectConnection: () => {},
        onSelectPart: () => {},
      })
    );

    expect(html).toContain('aria-label="Wire color picker"');
    expect(html).toContain('aria-label="Wire color swatches"');
    expect(html).toContain('aria-label="Wire color Red"');
    expect(html).toContain('aria-label="Wire color Auto"');
  });

  it("Phase 4: resolves selectedElectricalPinId, computes open-pin markers only in diagnostic mode, and maps wave-two anchors", () => {
    const bat = makePart({
      id: "bat-p4",
      name: "2S LiPo",
      type: "Battery",
      batteryCatalogueId: "compact-lipo",
      position: [-0.06, 0.1, 0],
    });
    const ctrl = makePart({
      id: "ctrl-p4",
      name: "Arduino Nano",
      type: "Controller",
      controllerCatalogueId: "arduino-nano",
      position: [0.06, 0.1, 0],
    });
    const conn: ElectricalConnection = {
      id: "conn-p4",
      sourcePartId: bat.id,
      sourceInterfaceId: "bat-power-out",
      sourcePinId: "bat-pos",
      targetPartId: ctrl.id,
      targetInterfaceId: "ctrl-power-in",
      targetPinId: "ctrl-vin",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    };

    const selectedPos = resolveSelectedPinWorldPosition({
      parts: [bat, ctrl],
      electricalConnections: [conn],
      selectedPinId: "bat-pos",
    });
    const expectedBat = resolveWorldConnectorAnchor(bat, "bat-power-out", "bat-pos", ctrl);
    expect(selectedPos?.position[0]).toBeCloseTo(expectedBat.position[0], 5);

    const realisticMarkers = computeUnconnectedPinMarkers({
      parts: [bat, ctrl],
      electricalConnections: [conn],
      displayMode: "realistic",
    });
    expect(realisticMarkers).toEqual([]);

    const hiddenMarkers = computeUnconnectedPinMarkers({
      parts: [bat, ctrl],
      electricalConnections: [conn],
      displayMode: "hidden",
    });
    expect(hiddenMarkers).toEqual([]);

    const diagMarkers = computeUnconnectedPinMarkers({
      parts: [bat, ctrl],
      electricalConnections: [conn],
      displayMode: "diagnostic",
    });
    expect(diagMarkers.length).toBeGreaterThan(0);
    expect(
      diagMarkers.some((m) => m.partId === bat.id && m.interfaceId === "bat-power-out")
    ).toBe(false);
    expect(
      diagMarkers.some((m) => m.partId === ctrl.id && m.interfaceId === "ctrl-power-in")
    ).toBe(false);
    expect(
      diagMarkers.some((m) => m.partId === bat.id && m.interfaceId === "bat-gnd")
    ).toBe(true);

    // Wave-two custom anchors
    const waveTwoCases = [
      { id: "n1", type: "Controller" as const, cat: "controllerCatalogueId" as const, val: "stm32-nucleo", iface: "ctrl-power-in" },
      { id: "n2", type: "Controller" as const, cat: "controllerCatalogueId" as const, val: "arduino-nano", iface: "ctrl-power-in" },
      { id: "r1", type: "Power Module" as const, cat: "powerModuleCatalogueId" as const, val: "elec-boost-12v", iface: "elec-boost-12v-pwr-out" },
      { id: "r2", type: "Power Module" as const, cat: "powerModuleCatalogueId" as const, val: "elec-reg-7805", iface: "elec-reg-7805-pwr-out" },
      { id: "p1", type: "Communication Module" as const, cat: "communicationCatalogueId" as const, val: "elec-passive-pullup", iface: "pu-bus-io" },
    ];
    for (const tc of waveTwoCases) {
      const part = makePart({
        id: tc.id,
        name: tc.val,
        type: tc.type,
        [tc.cat]: tc.val,
      });
      const resolved = resolveWorldConnectorAnchor(part, tc.iface);
      expect(resolved.usedFallback).toBe(false);
    }
  });

  it("Drone Phase 2: resolves drone plug anchors and routes center-to-arm wires along the arm centerline below prop sweep", () => {
    const droneCases = [
      {
        id: "m1",
        type: "Motor" as const,
        cat: "motorCatalogueId" as const,
        val: "brushless-2212-outrunner",
        iface: "bl-motor-drive-input",
        plug: "bullet-35" as const,
      },
      {
        id: "fc1",
        type: "Controller" as const,
        cat: "controllerCatalogueId" as const,
        val: "fc-f405-stack",
        iface: "fc-esc-sh",
        plug: "jst-sh" as const,
      },
      {
        id: "esc4",
        type: "Motor Driver" as const,
        cat: "motorDriverCatalogueId" as const,
        val: "esc-4in1-35a",
        iface: "esc4-m1-out",
        plug: "bullet-35" as const,
      },
      {
        id: "esc4-bat",
        type: "Motor Driver" as const,
        cat: "motorDriverCatalogueId" as const,
        val: "esc-4in1-35a",
        iface: "esc4-bat-in",
        plug: "xt60" as const,
      },
      {
        id: "esc4-sh",
        type: "Motor Driver" as const,
        cat: "motorDriverCatalogueId" as const,
        val: "esc-4in1-35a",
        iface: "esc4-sig-in",
        plug: "jst-sh" as const,
      },
      {
        id: "rx1",
        type: "Communication Module" as const,
        cat: "communicationCatalogueId" as const,
        val: "rc-rx-elrs-24g",
        iface: "rx-uart-out",
        plug: "dupont" as const,
      },
      {
        id: "baro1",
        type: "Sensor" as const,
        cat: "sensorCatalogueId" as const,
        val: "baro-bmp280",
        iface: "baro-bmp280-sig-out",
        plug: "dupont" as const,
      },
      {
        id: "gps1",
        type: "Sensor" as const,
        cat: "sensorCatalogueId" as const,
        val: "gps-m8n-mast",
        iface: "gps-uart-i2c",
        plug: "jst-sh" as const,
      },
    ];

    for (const tc of droneCases) {
      const part = makePart({
        id: tc.id,
        name: tc.val,
        type: tc.type,
        [tc.cat]: tc.val,
      });
      const resolved = resolveWorldConnectorAnchor(part, tc.iface);
      expect(resolved.usedFallback, `${tc.val}:${tc.iface}`).toBe(false);
      expect(resolved.plugKind, `${tc.val}:${tc.iface}`).toBe(tc.plug);
    }

    const armTipX = 0.159;
    const armTipZ = 0.159;
    const propSweepFloorY = 0.105;
    const pts = buildWireControlPoints({
      start: [0.015, 0.068, 0.015],
      startNormal: [1, 0, 0],
      end: [armTipX, 0.072, armTipZ],
      endNormal: [-1, 0, 0],
      radiusM: 0.0014,
      bundleIndex: 0,
      bundleCount: 1,
      deckBounds: {
        deckWorldY: 0.065,
        halfSpanU: 0.06,
        halfSpanV: 0.06,
        centerX: 0,
        centerZ: 0,
        includeTopPlate: false,
        multirotorArmRouting: {
          armTopWorldY: 0.062,
          propSweepFloorY,
          armTips: [
            { tipX: -armTipX, tipZ: armTipZ },
            { tipX: armTipX, tipZ: armTipZ },
            { tipX: -armTipX, tipZ: -armTipZ },
            { tipX: armTipX, tipZ: -armTipZ },
          ],
        },
      },
    });

    // Intermediate arm-routed waypoints lie along diagonal X == Z and below prop sweep
    const armWaypoints = pts.slice(2, -2);
    expect(armWaypoints.length).toBe(3);
    for (const [wx, wy, wz] of armWaypoints) {
      expect(wx).toBeCloseTo(wz, 4);
      expect(wy).toBeLessThan(propSweepFloorY);
    }
  });
});
