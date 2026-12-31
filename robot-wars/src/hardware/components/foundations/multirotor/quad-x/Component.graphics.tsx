import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { resolveFoundationRideHeightM } from "../../../../../features/robot-builder/logic/geometryAdapters";
import type {
  FoundationConfig,
  RobotPart,
} from "../../../../../features/robot-builder/types/robot.types";
import type { FoundationGraphicsProps } from "../../../../contracts/foundation.contracts";
import {
  PROPELLER_CCW_COLOR,
  PROPELLER_CW_COLOR,
} from "../../../../shared/dronePrimitives";
import {
  buildQuadXFrameParts,
  resolveMultirotorFrameConfig,
  type QuadXMotorSlot,
} from "./Component.logic";

interface CarbonMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface QuadXRenderMetrics {
  readonly rootY: number;
  readonly wheelbaseM: number;
  readonly centerPlateSizeM: number;
  readonly plateThickM: number;
  readonly bottomHalfL: number;
  readonly bottomHalfW: number;
  readonly topHalfL: number;
  readonly topHalfW: number;
  readonly skidH: number;
  readonly includeLandingSkids: boolean;
  readonly skidBottomWorldY: number;
  readonly skidTopWorldY: number;
  readonly bottomPlateBottomWorldY: number;
  readonly bottomPlateWorldY: number;
  readonly bottomPlateTopWorldY: number;
  readonly armBottomWorldY: number;
  readonly armThicknessM: number;
  readonly armWidthM: number;
  readonly armTopWorldY: number;
  readonly motorPadThicknessM: number;
  readonly motorPadTopWorldY: number;
  readonly motorPadRadiusM: number;
  readonly standoffBottomWorldY: number;
  readonly standoffTopWorldY: number;
  readonly standoffH: number;
  readonly standoffPositions: readonly (readonly [number, number])[];
  readonly topPlateBottomWorldY: number;
  readonly topPlateWorldY: number;
  readonly topPlateTopWorldY: number;
  readonly noseArrowX: number;
  readonly noseArrowBaseWorldY: number;
  readonly stackOff: number;
  readonly slots: readonly QuadXMotorSlot[];
  readonly skidPositions: ReadonlyArray<{
    readonly id: QuadXMotorSlot["id"];
    readonly x: number;
    readonly z: number;
    readonly rotY: number;
  }>;
}

/**
 * Single source of truth deriving all rendered mesh coordinates strictly from
 * `resolveMultirotorFrameConfig` and `buildQuadXFrameParts` so visuals stay
 * locked to mount interfaces, collision proxies, and ground contact (Y = 0)
 * across any wheelbaseM or frame configuration.
 */
export function computeQuadXRenderMetrics(
  foundation: FoundationConfig,
  part?: Pick<RobotPart, "position">
): QuadXRenderMetrics {
  const cfg = resolveMultirotorFrameConfig(foundation);
  const rootY =
    part?.position?.[1] ??
    resolveFoundationRideHeightM(foundation) + foundation.height * 0.5;
  const quad = buildQuadXFrameParts({ foundation, rootY });
  const plateThickM = 0.003;
  const skidH = cfg.includeLandingSkids ? cfg.landingSkidHeightM : 0;

  const bottomPlateBottomWorldY = quad.bottomPlateWorldY - plateThickM * 0.5;
  const bottomPlateTopWorldY = quad.bottomPlateWorldY + plateThickM * 0.5;
  const armBottomWorldY = bottomPlateTopWorldY;
  const armTopWorldY = quad.armTopWorldY;
  const motorPadThicknessM = cfg.armThicknessM * 1.15;
  const motorPadTopWorldY = armTopWorldY + cfg.armThicknessM * 0.15;
  const topPlateBottomWorldY = quad.topPlateWorldY - plateThickM * 0.5;
  const topPlateTopWorldY = quad.topPlateWorldY + plateThickM * 0.5;
  const standoffBottomWorldY = bottomPlateTopWorldY;
  const standoffTopWorldY = topPlateBottomWorldY;
  const standoffH = Math.max(0.002, standoffTopWorldY - standoffBottomWorldY);

  const sOffX = quad.centerPlateSizeM * 0.36;
  const sOffZ = quad.centerPlateSizeM * 0.28;

  return {
    rootY,
    wheelbaseM: cfg.wheelbaseM,
    centerPlateSizeM: quad.centerPlateSizeM,
    plateThickM,
    bottomHalfL: quad.centerPlateSizeM * 0.5,
    bottomHalfW: quad.centerPlateSizeM * 0.5,
    topHalfL: quad.centerPlateSizeM * 0.92 * 0.5,
    topHalfW: quad.centerPlateSizeM * 0.72 * 0.5,
    skidH,
    includeLandingSkids: cfg.includeLandingSkids,
    skidBottomWorldY: quad.skidBottomWorldY,
    skidTopWorldY: armBottomWorldY,
    bottomPlateBottomWorldY,
    bottomPlateWorldY: quad.bottomPlateWorldY,
    bottomPlateTopWorldY,
    armBottomWorldY,
    armThicknessM: cfg.armThicknessM,
    armWidthM: cfg.armWidthM,
    armTopWorldY,
    motorPadThicknessM,
    motorPadTopWorldY,
    motorPadRadiusM: quad.motorPadRadiusM,
    standoffBottomWorldY,
    standoffTopWorldY,
    standoffH,
    standoffPositions: [
      [sOffX, sOffZ],
      [sOffX, -sOffZ],
      [-sOffX, sOffZ],
      [-sOffX, -sOffZ],
    ],
    topPlateBottomWorldY,
    topPlateWorldY: quad.topPlateWorldY,
    topPlateTopWorldY,
    noseArrowX: quad.centerPlateSizeM * 0.34,
    noseArrowBaseWorldY: topPlateTopWorldY,
    stackOff: (cfg.stackPatternMm / 1000) * 0.5,
    slots: quad.slots,
    skidPositions: quad.slots.map((slot) => ({
      id: slot.id,
      x: slot.tipX * 0.72,
      z: slot.tipZ * 0.72,
      rotY: slot.armRotationY,
    })),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function resolveAnodizedColor(rawColor?: string): string {
  if (!rawColor) return "#0284c7";
  const parsed = new THREE.Color(rawColor);
  const hsl = { h: 0, s: 0, l: 0 };
  parsed.getHSL(hsl);
  if (hsl.l < 0.2 && hsl.s < 0.25) return "#0284c7";
  return rawColor;
}

/**
 * Generates a seamless 3K 2x2 twill carbon-fiber PBR map set.
 */
function createCarbonTwillMaps(tileMeters: number): CarbonMapSet | null {
  if (typeof document === "undefined") return null;

  const size = 256;
  const tows = 8;
  const towPx = size / tows;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (!cCtx || !rCtx || !bCtx) return null;

  cCtx.fillStyle = "#0a0c10";
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#969696";
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#202020";
  bCtx.fillRect(0, 0, size, size);

  for (let row = 0; row < tows; row++) {
    for (let col = 0; col < tows; col++) {
      const x = col * towPx;
      const y = row * towPx;
      const isWarp = (col + row) % 4 < 2;

      if (isWarp) {
        const cGrad = cCtx.createLinearGradient(x, y, x + towPx, y);
        cGrad.addColorStop(0, "#101319");
        cGrad.addColorStop(0.2, "#232832");
        cGrad.addColorStop(0.5, "#363d4a");
        cGrad.addColorStop(0.8, "#232832");
        cGrad.addColorStop(1, "#0f1217");
        cCtx.fillStyle = cGrad;
        cCtx.fillRect(x + 0.5, y, towPx - 1, towPx);

        for (let f = 2; f < towPx - 1; f += 3) {
          cCtx.fillStyle =
            f % 2 === 0 ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.16)";
          cCtx.fillRect(x + f, y, 1, towPx);
        }

        const rGrad = rCtx.createLinearGradient(x, y, x + towPx, y);
        rGrad.addColorStop(0, "#7a7a7a");
        rGrad.addColorStop(0.5, "#3d3d3d");
        rGrad.addColorStop(1, "#7a7a7a");
        rCtx.fillStyle = rGrad;
        rCtx.fillRect(x, y, towPx, towPx);

        const bGrad = bCtx.createLinearGradient(x, y, x + towPx, y);
        bGrad.addColorStop(0, "#404040");
        bGrad.addColorStop(0.5, "#e0e0e0");
        bGrad.addColorStop(1, "#404040");
        bCtx.fillStyle = bGrad;
        bCtx.fillRect(x, y, towPx, towPx);
      } else {
        const cGrad = cCtx.createLinearGradient(x, y, x, y + towPx);
        cGrad.addColorStop(0, "#0d1015");
        cGrad.addColorStop(0.22, "#191e26");
        cGrad.addColorStop(0.5, "#282e39");
        cGrad.addColorStop(0.78, "#191e26");
        cGrad.addColorStop(1, "#0c0f13");
        cCtx.fillStyle = cGrad;
        cCtx.fillRect(x, y + 0.5, towPx, towPx - 1);

        for (let f = 2; f < towPx - 1; f += 3) {
          cCtx.fillStyle =
            f % 2 === 0 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.18)";
          cCtx.fillRect(x, y + f, towPx, 1);
        }

        const rGrad = rCtx.createLinearGradient(x, y, x, y + towPx);
        rGrad.addColorStop(0, "#858585");
        rGrad.addColorStop(0.5, "#545454");
        rGrad.addColorStop(1, "#858585");
        rCtx.fillStyle = rGrad;
        rCtx.fillRect(x, y, towPx, towPx);

        const bGrad = bCtx.createLinearGradient(x, y, x, y + towPx);
        bGrad.addColorStop(0, "#383838");
        bGrad.addColorStop(0.5, "#c6c6c6");
        bGrad.addColorStop(1, "#383838");
        bCtx.fillStyle = bGrad;
        bCtx.fillRect(x, y, towPx, towPx);
      }

      cCtx.fillStyle = "rgba(0,0,0,0.28)";
      cCtx.fillRect(x, y, towPx, 1);
      cCtx.fillRect(x, y, 1, towPx);
    }
  }

  const repeat = 1 / Math.max(0.008, tileMeters);
  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(colorCanvas, true),
    roughnessMap: setup(roughCanvas, false),
    bumpMap: setup(bumpCanvas, false),
  };
}

function createGripPadBumpMap(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#202020";
  ctx.fillRect(0, 0, size, size);

  const step = 16;
  ctx.fillStyle = "#e0e0e0";
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const ox = ((y / step) % 2) * (step * 0.5);
      ctx.beginPath();
      ctx.arc((x + ox) % size, y + step * 0.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  return tex;
}

/**
 * Generates a crisp circular motor-pad silkscreen decal displaying
 * radial cooling cues, 16x19 / 16x16 bolt-circle ring, and corner label
 * (e.g., "M1 CCW", "M2 CW").
 */
function createMotorPadDecalTexture(
  label: string,
  spinDirection: "cw" | "ccw",
  isFront: boolean
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Subtle CNC brushed anodized ring base
  const accent =
    spinDirection === "cw" ? PROPELLER_CW_COLOR : PROPELLER_CCW_COLOR;
  ctx.strokeStyle = isFront ? "#ef4444" : "rgba(148, 163, 184, 0.55)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.455, 0, Math.PI * 2);
  ctx.stroke();

  // Inner spin direction arc cue
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Dark bolt-circle recesses (16x19 / 16x16 layout)
  const boltPairs: ReadonlyArray<[number, number]> = [
    [0.24, 0.2],
    [-0.24, 0.2],
    [0.24, -0.2],
    [-0.24, -0.2],
  ];
  for (const [bx, by] of boltPairs) {
    ctx.fillStyle = "#090c10";
    ctx.beginPath();
    ctx.arc(cx + bx * size, cy + by * size, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Central shaft clearance bore ring
  ctx.fillStyle = "#0b0e14";
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.11, 0, Math.PI * 2);
  ctx.fill();

  // Silkscreen label ("M1 CCW", "M2 CW", etc.)
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, size * 0.17);

  ctx.fillStyle = accent;
  ctx.font = "bold 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(spinDirection.toUpperCase(), cx, size * 0.83);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Clockwise rounded-stadium cutout path (hole) rotated by `angle` around (cx, cy). */
function createSlotHole(
  cx: number,
  cy: number,
  length: number,
  width: number,
  angle = 0
): THREE.Path {
  const path = new THREE.Path();
  const r = width * 0.5;
  const hs = Math.max(0.00001, length * 0.5 - r);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const pts: [number, number][] = [];
  const segs = 8;

  for (let i = 0; i <= segs; i++) {
    const a = Math.PI * 0.5 - (i / segs) * Math.PI;
    pts.push([hs + Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 0; i <= segs; i++) {
    const a = -Math.PI * 0.5 - (i / segs) * Math.PI;
    pts.push([-hs + Math.cos(a) * r, Math.sin(a) * r]);
  }

  pts.forEach(([lx, ly], idx) => {
    const wx = cx + lx * cos - ly * sin;
    const wy = cy + lx * sin + ly * cos;
    if (idx === 0) path.moveTo(wx, wy);
    else path.lineTo(wx, wy);
  });
  path.closePath();
  return path;
}

function createCircleHole(cx: number, cy: number, radius: number): THREE.Path {
  const p = new THREE.Path();
  p.absarc(cx, cy, radius, 0, Math.PI * 2, true);
  return p;
}

/** Extrudes a 2D shape in XZ (shape Y -> -Z) so vertical Y spans strictly [0, thickness]. */
function extrudeFlatPlate(
  shape: THREE.Shape,
  thickness: number,
  bevelXY: number,
  bevelY: number
): THREE.ExtrudeGeometry {
  const bt = Math.min(bevelY, thickness * 0.24);
  const depth = Math.max(0.0001, thickness - bt * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bt > 0.00002,
    bevelThickness: bt,
    bevelSize: bevelXY,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.translate(0, 0, bt);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildArmGeometry(
  armLen: number,
  armWidth: number,
  centerPlateSizeM: number,
  motorPadR: number,
  thickness: number
): THREE.ExtrudeGeometry {
  const wRoot = Math.max(armWidth * 0.62, motorPadR * 0.62);
  const wMid = Math.max(armWidth * 0.48, 0.008);
  const wNeck = Math.min(motorPadR * 0.72, Math.max(wMid * 0.96, motorPadR * 0.56));
  const rootX = clamp(centerPlateSizeM * 0.24, 0.02, armLen * 0.35);
  const neckAlpha = Math.asin(Math.min(0.92, wNeck / motorPadR));
  const neckX = armLen - motorPadR * Math.cos(neckAlpha);
  const neckY = motorPadR * Math.sin(neckAlpha);
  const waistStart = rootX + (neckX - rootX) * 0.2;
  const waistEnd = rootX + (neckX - rootX) * 0.8;

  const shape = new THREE.Shape();
  shape.moveTo(rootX, -wRoot);
  shape.lineTo(waistStart, -wRoot * 0.92);
  shape.quadraticCurveTo((waistStart + waistEnd) * 0.5, -wMid, waistEnd, -wMid);
  shape.lineTo(neckX, -neckY);
  shape.absarc(
    armLen,
    0,
    motorPadR,
    Math.PI + neckAlpha,
    Math.PI * 3 - neckAlpha,
    false
  );
  shape.lineTo(waistEnd, wMid);
  shape.quadraticCurveTo((waistStart + waistEnd) * 0.5, wMid, waistStart, wRoot * 0.92);
  shape.lineTo(rootX, wRoot);
  shape.closePath();

  // Central motor shaft bore
  shape.holes.push(createCircleHole(armLen, 0, motorPadR * 0.22));

  // Truss lightening slots along arm span
  const span = Math.max(0.01, waistEnd - waistStart);
  const slotCount = span > 0.11 ? 2 : 1;
  const slotLen = (span * 0.72) / slotCount;
  const slotWid = Math.max(0.004, wMid * 0.62);
  for (let i = 0; i < slotCount; i++) {
    const t = (i + 0.5) / slotCount;
    const cx = waistStart + span * (0.12 + t * 0.76);
    if (slotLen > slotWid * 1.15) {
      shape.holes.push(createSlotHole(cx, 0, slotLen * 0.82, slotWid, 0));
    }
  }

  return extrudeFlatPlate(
    shape,
    thickness,
    Math.min(thickness * 0.12, 0.0005),
    Math.min(thickness * 0.14, 0.0005)
  );
}

function buildCenterPlateGeometry(
  halfL: number,
  halfW: number,
  thickness: number,
  stackOff: number,
  standoffPositions: readonly (readonly [number, number])[],
  withStrapSlots: boolean
): THREE.ExtrudeGeometry {
  const ch = Math.min(halfW * 0.24, halfL * 0.18);
  const shape = new THREE.Shape();
  shape.moveTo(-halfL + ch, -halfW);
  shape.lineTo(halfL - ch, -halfW);
  shape.lineTo(halfL, -halfW + ch);
  shape.lineTo(halfL, halfW - ch);
  shape.lineTo(halfL - ch, halfW);
  shape.lineTo(-halfL + ch, halfW);
  shape.lineTo(-halfL, halfW - ch);
  shape.lineTo(-halfL, -halfW + ch);
  shape.closePath();

  // FC stack bores (30.5x30.5 / 20x20 mm)
  const stackHoleR = 0.0018;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      if (Math.abs(stackOff) < halfL * 0.8 && Math.abs(stackOff) < halfW * 0.8) {
        shape.holes.push(createCircleHole(sx * stackOff, sz * stackOff, stackHoleR));
      }
    }
  }

  // Standoff M3 mounting holes
  for (const [soX, soZ] of standoffPositions) {
    if (Math.abs(soX) < halfL - 0.004 && Math.abs(soZ) < halfW - 0.004) {
      shape.holes.push(createCircleHole(soX, -soZ, 0.0016));
    }
  }

  if (!withStrapSlots) {
    // Bottom PDB ventilation / weight-reduction slots clear of FC stack
    const slotW = halfW * 0.62;
    const slotH = Math.min(halfL * 0.14, 0.009);
    const slotX = halfL * 0.6;
    if (slotX - stackOff > slotH * 1.4 && slotW > slotH * 1.2) {
      shape.holes.push(createSlotHole(-slotX, 0, slotW, slotH, Math.PI * 0.5));
      shape.holes.push(createSlotHole(slotX, 0, slotW, slotH, Math.PI * 0.5));
    }
  } else {
    // Top plate battery Velcro strap slots
    const strapLen = halfL * 0.52;
    const strapWid = Math.max(0.0045, halfW * 0.14);
    const strapZ = halfW * 0.64;
    if (strapLen > strapWid * 1.3 && strapZ + strapWid * 0.5 < halfW - 0.004) {
      shape.holes.push(createSlotHole(-halfL * 0.06, strapZ, strapLen, strapWid, 0));
      shape.holes.push(createSlotHole(-halfL * 0.06, -strapZ, strapLen, strapWid, 0));
    }
    // Central airflow slot behind nose arrow
    const airLen = halfW * 0.5;
    const airWid = Math.max(0.004, halfL * 0.1);
    if (airLen > airWid * 1.2) {
      shape.holes.push(createSlotHole(-halfL * 0.6, 0, airLen, airWid, Math.PI * 0.5));
    }
  }

  return extrudeFlatPlate(
    shape,
    thickness,
    Math.min(thickness * 0.14, 0.0004),
    Math.min(thickness * 0.16, 0.0004)
  );
}

function buildNoseChevronGeometry(
  lenX: number,
  widthZ: number,
  heightY: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(lenX * 0.5, 0);
  shape.lineTo(-lenX * 0.5, widthZ * 0.5);
  shape.lineTo(-lenX * 0.18, 0);
  shape.lineTo(-lenX * 0.5, -widthZ * 0.5);
  shape.closePath();

  return extrudeFlatPlate(
    shape,
    heightY,
    Math.min(heightY * 0.12, 0.0003),
    Math.min(heightY * 0.22, 0.00035)
  );
}

interface HexScrewProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  radius: number;
  anodizedColor: string;
  withWasher?: boolean;
  preview: boolean;
  opacity: number;
}

function HexButtonScrew({
  position,
  rotation = [0, 0, 0],
  radius,
  anodizedColor,
  withWasher = true,
  preview,
  opacity,
}: HexScrewProps) {
  const headH = radius * 0.62;
  return (
    <group position={position} rotation={rotation}>
      {withWasher && (
        <mesh position={[0, headH * 0.18, 0]}>
          <cylinderGeometry args={[radius * 1.38, radius * 1.56, headH * 0.36, 18]} />
          <meshStandardMaterial
            color={anodizedColor}
            metalness={0.86}
            roughness={0.28}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>
      )}
      <mesh position={[0, headH * (withWasher ? 0.66 : 0.45), 0]} castShadow>
        <cylinderGeometry args={[radius * 0.78, radius, headH * 0.78, 18]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.24}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>
      <mesh position={[0, headH * (withWasher ? 1.07 : 0.86), 0]}>
        <cylinderGeometry args={[radius * 0.42, radius * 0.42, headH * 0.14, 6]} />
        <meshStandardMaterial
          color="#0b0d11"
          roughness={0.92}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}

export function QuadXFoundationGraphics({
  foundation,
  part,
  selected = false,
  highlighted = false,
  preview = false,
}: FoundationGraphicsProps) {
  const metrics = useMemo(
    () => computeQuadXRenderMetrics(foundation, part),
    [foundation, part]
  );

  const isFocused = selected || highlighted;
  const opacity = preview ? 0.55 : 1;
  const anodizedColor = useMemo(
    () => resolveAnodizedColor(part?.color),
    [part?.color]
  );
  const armLen = metrics.slots[0]
    ? Math.hypot(metrics.slots[0].tipX, metrics.slots[0].tipZ)
    : metrics.wheelbaseM * 0.5;

  // Convert world Y directly to group-local Y (RobotObject positions foundation-chassis at rootY)
  const localY = (worldY: number) => worldY - metrics.rootY;

  const carbonMaps = useMemo(
    () => createCarbonTwillMaps(Math.max(metrics.wheelbaseM * 0.045, 0.012)),
    [metrics.wheelbaseM]
  );
  const gripBumpMap = useMemo(() => createGripPadBumpMap(), []);

  const motorPadDecals = useMemo(() => {
    const map: Partial<Record<QuadXMotorSlot["id"], THREE.CanvasTexture | null>> = {};
    for (const slot of metrics.slots) {
      map[slot.id] = createMotorPadDecalTexture(
        slot.id.toUpperCase(),
        slot.spinDirection,
        slot.tipX > 0
      );
    }
    return map;
  }, [metrics.slots]);

  const armGeo = useMemo(
    () =>
      buildArmGeometry(
        armLen,
        metrics.armWidthM,
        metrics.centerPlateSizeM,
        metrics.motorPadRadiusM,
        metrics.armThicknessM
      ),
    [armLen, metrics.armWidthM, metrics.centerPlateSizeM, metrics.motorPadRadiusM, metrics.armThicknessM]
  );

  const botPlateGeo = useMemo(
    () =>
      buildCenterPlateGeometry(
        metrics.bottomHalfL,
        metrics.bottomHalfW,
        metrics.plateThickM,
        metrics.stackOff,
        metrics.standoffPositions,
        false
      ),
    [metrics.bottomHalfL, metrics.bottomHalfW, metrics.plateThickM, metrics.stackOff, metrics.standoffPositions]
  );

  const topPlateGeo = useMemo(
    () =>
      buildCenterPlateGeometry(
        metrics.topHalfL,
        metrics.topHalfW,
        metrics.plateThickM,
        metrics.stackOff,
        metrics.standoffPositions,
        true
      ),
    [metrics.topHalfL, metrics.topHalfW, metrics.plateThickM, metrics.stackOff, metrics.standoffPositions]
  );

  const noseChevronGeo = useMemo(
    () => buildNoseChevronGeometry(0.022, 0.018, 0.0022),
    []
  );

  const standoffR = 0.0034;
  const screwR = standoffR * 0.92;
  const standoffGeo = useMemo(() => {
    const r = standoffR;
    const sh = metrics.standoffH;
    const pts = [
      new THREE.Vector2(r * 0.5, 0),
      new THREE.Vector2(r * 1.18, 0),
      new THREE.Vector2(r * 1.18, sh * 0.09),
      new THREE.Vector2(r * 0.9, sh * 0.16),
      new THREE.Vector2(r * 0.9, sh * 0.34),
      new THREE.Vector2(r * 1.06, sh * 0.39),
      new THREE.Vector2(r * 0.88, sh * 0.45),
      new THREE.Vector2(r * 1.06, sh * 0.5),
      new THREE.Vector2(r * 0.88, sh * 0.56),
      new THREE.Vector2(r * 1.06, sh * 0.62),
      new THREE.Vector2(r * 0.9, sh * 0.67),
      new THREE.Vector2(r * 0.9, sh * 0.84),
      new THREE.Vector2(r * 1.18, sh * 0.91),
      new THREE.Vector2(r * 1.18, sh),
      new THREE.Vector2(r * 0.5, sh),
    ];
    const geo = new THREE.LatheGeometry(pts, 6);
    geo.computeVertexNormals();
    return geo;
  }, [metrics.standoffH]);

  const carbonMaterials = useMemo(() => {
    const face = new THREE.MeshStandardMaterial({
      color: isFocused ? "#dbeafe" : "#ffffff",
      map: carbonMaps?.map ?? null,
      roughnessMap: carbonMaps?.roughnessMap ?? null,
      bumpMap: carbonMaps?.bumpMap ?? null,
      bumpScale: 0.0004,
      roughness: carbonMaps ? 1 : 0.42,
      metalness: 0.24,
      emissive: selected ? "#f59e0b" : highlighted ? "#0284c7" : "#000000",
      emissiveIntensity: selected ? 0.22 : highlighted ? 0.14 : 0,
      transparent: preview,
      opacity,
      depthWrite: !preview,
    });
    const edge = new THREE.MeshStandardMaterial({
      color: isFocused ? "#334155" : "#151921",
      roughness: 0.78,
      metalness: 0.12,
      emissive: selected ? "#f59e0b" : "#000000",
      emissiveIntensity: selected ? 0.12 : 0,
      transparent: preview,
      opacity,
      depthWrite: !preview,
    });
    return [face, edge];
  }, [carbonMaps, isFocused, selected, highlighted, preview, opacity]);

  const anodizedMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#b91c1c",
        metalness: 0.82,
        roughness: 0.28,
        emissive: selected ? "#f59e0b" : "#000000",
        emissiveIntensity: selected ? 0.18 : 0,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [selected, preview, opacity]
  );

  const frontArmAccentMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#dc2626",
        roughness: 0.46,
        metalness: 0.18,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [preview, opacity]
  );

  const rearArmAccentMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#334155",
        roughness: 0.62,
        metalness: 0.2,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [preview, opacity]
  );

  const motorPadMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#475569",
        metalness: 0.76,
        roughness: 0.3,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [preview, opacity]
  );

  const noseMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#f59e0b",
        roughness: 0.34,
        metalness: 0.2,
        emissive: "#b45309",
        emissiveIntensity: isFocused ? 0.35 : 0.12,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [isFocused, preview, opacity]
  );

  const skidStrutMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1e293b",
        roughness: 0.72,
        metalness: 0.12,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [preview, opacity]
  );

  const foamFootMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#111827",
        bumpMap: gripBumpMap ?? null,
        bumpScale: 0.0007,
        roughness: 0.94,
        metalness: 0.02,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [gripBumpMap, preview, opacity]
  );

  const gripPadMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#14171c",
        bumpMap: gripBumpMap ?? null,
        bumpScale: 0.0005,
        roughness: 0.92,
        metalness: 0.02,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [gripBumpMap, preview, opacity]
  );

  useEffect(() => {
    return () => {
      carbonMaps?.map.dispose();
      carbonMaps?.roughnessMap.dispose();
      carbonMaps?.bumpMap.dispose();
    };
  }, [carbonMaps]);

  useEffect(() => {
    return () => {
      gripBumpMap?.dispose();
    };
  }, [gripBumpMap]);

  useEffect(() => {
    return () => {
      for (const tex of Object.values(motorPadDecals)) {
        tex?.dispose();
      }
    };
  }, [motorPadDecals]);

  useEffect(() => {
    return () => {
      armGeo.dispose();
      botPlateGeo.dispose();
      topPlateGeo.dispose();
      noseChevronGeo.dispose();
      standoffGeo.dispose();
    };
  }, [armGeo, botPlateGeo, topPlateGeo, noseChevronGeo, standoffGeo]);

  useEffect(() => {
    return () => {
      carbonMaterials[0].dispose();
      carbonMaterials[1].dispose();
      anodizedMat.dispose();
      frontArmAccentMat.dispose();
      rearArmAccentMat.dispose();
      motorPadMat.dispose();
      noseMat.dispose();
      skidStrutMat.dispose();
      foamFootMat.dispose();
      gripPadMat.dispose();
    };
  }, [
    carbonMaterials,
    anodizedMat,
    frontArmAccentMat,
    rearArmAccentMat,
    motorPadMat,
    noseMat,
    skidStrutMat,
    foamFootMat,
    gripPadMat,
  ]);

  const foamFootH = clamp(metrics.skidH * 0.22, 0.004, 0.01);
  const strutCollarH = 0.005;
  const strutBodyH = Math.max(0.004, metrics.skidTopWorldY - foamFootH);

  return (
    <group name="quad-x-unified-frame">
      {/* 1. Bottom main 3K twill carbon PDB plate */}
      <mesh
        name="quad-x-bottom-plate"
        position={[0, localY(metrics.bottomPlateBottomWorldY), 0]}
        geometry={botPlateGeo}
        material={carbonMaterials}
        castShadow
        receiveShadow
      />

      {/* Anodized press-nut collars around the 4 FC stack bores */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <mesh
            key={`stack-collar-${sx}-${sz}`}
            position={[
              sx * metrics.stackOff,
              localY(metrics.bottomPlateTopWorldY + 0.0008),
              sz * metrics.stackOff,
            ]}
            material={anodizedMat}
          >
            <cylinderGeometry args={[0.0032, 0.0035, 0.0016, 16]} />
          </mesh>
        ))
      )}

      {/* 2. Four sculpted tapered carbon arms + orientation sleeves + CNC motor pads + landing skids */}
      {metrics.slots.map((slot) => {
        const isFront = slot.tipX > 0;
        const accentMat = isFront ? frontArmAccentMat : rearArmAccentMat;
        const sleeveLen = Math.max(0.018, slot.armLengthM * 0.34);
        const sleeveMidDist = Math.hypot(slot.zipX, slot.zipZ);
        const decalTex = motorPadDecals[slot.id] ?? null;

        return (
          <group key={slot.id} name={`quad-x-arm-group-${slot.id}`}>
            {/* Tapered 3K twill carbon arm beam */}
            <mesh
              name={`quad-x-arm-${slot.id}`}
              position={[0, localY(metrics.armBottomWorldY), 0]}
              rotation={[0, slot.armRotationY, 0]}
              geometry={armGeo}
              material={carbonMaterials}
              castShadow
              receiveShadow
            />

            {/* Orientation arm sleeves/stripes flanking truss cutouts (red front M2/M4, charcoal rear M1/M3) */}
            <group
              position={[
                Math.cos(-slot.armRotationY) * sleeveMidDist,
                localY(metrics.armBottomWorldY + metrics.armThicknessM * 0.5),
                Math.sin(-slot.armRotationY) * sleeveMidDist,
              ]}
              rotation={[0, slot.armRotationY, 0]}
            >
              {([-1, 1] as const).map((side) => (
                <mesh
                  key={`stripe-${slot.id}-${side}`}
                  position={[0, 0, side * metrics.armWidthM * 0.4]}
                  material={accentMat}
                  castShadow
                >
                  <boxGeometry
                    args={[sleeveLen, metrics.armThicknessM + 0.0008, 0.0028]}
                  />
                </mesh>
              ))}
              {/* Compact zip-tie band marking arm ESC mounting channel */}
              <mesh position={[0, 0, 0]} material={accentMat} castShadow>
                <boxGeometry
                  args={[0.008, metrics.armThicknessM + 0.0012, metrics.armWidthM * 0.94]}
                />
              </mesh>
            </group>

            {/* CNC circular motor-mount pad flush at motorPadTopWorldY */}
            <mesh
              name={`quad-x-motor-pad-${slot.id}`}
              position={[
                slot.tipX,
                localY(metrics.armBottomWorldY + metrics.motorPadThicknessM * 0.5),
                slot.tipZ,
              ]}
              material={motorPadMat}
              castShadow
              receiveShadow
            >
              <cylinderGeometry
                args={[
                  metrics.motorPadRadiusM,
                  metrics.motorPadRadiusM * 1.04,
                  metrics.motorPadThicknessM,
                  32,
                ]}
              />
            </mesh>

            {/* Silkscreen decal with M1-M4 corner label, bolt circle & spin arc */}
            {decalTex && (
              <mesh
                position={[
                  slot.tipX,
                  localY(metrics.motorPadTopWorldY + 0.00012),
                  slot.tipZ,
                ]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <circleGeometry args={[metrics.motorPadRadiusM * 0.96, 32]} />
                <meshBasicMaterial
                  map={decalTex}
                  transparent
                  opacity={preview ? 0.5 : 0.95}
                  depthWrite={false}
                />
              </mesh>
            )}

            {/* Tapered reinforced landing skid resting flush at world Y = 0 */}
            {metrics.includeLandingSkids && (
              <group
                name={`quad-x-skid-${slot.id}`}
                position={[slot.tipX * 0.72, 0, slot.tipZ * 0.72]}
              >
                {/* Upper arm-clamp saddle collar */}
                <mesh
                  position={[
                    0,
                    localY(metrics.skidTopWorldY - strutCollarH * 0.5),
                    0,
                  ]}
                  rotation={[0, slot.armRotationY, 0]}
                  material={isFront ? frontArmAccentMat : skidStrutMat}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry
                    args={[metrics.armWidthM * 0.95, strutCollarH, metrics.armWidthM * 1.18]}
                  />
                </mesh>
                {/* Tapered structural strut leg */}
                <mesh
                  position={[0, localY(foamFootH + strutBodyH * 0.5), 0]}
                  material={skidStrutMat}
                  castShadow
                  receiveShadow
                >
                  <cylinderGeometry args={[0.0068, 0.0092, strutBodyH, 12]} />
                </mesh>
                {/* Textured rubberized foam foot pad resting cleanly at Y = 0 */}
                <mesh
                  name={`quad-x-skid-foot-${slot.id}`}
                  position={[0, localY(foamFootH * 0.5), 0]}
                  material={foamFootMat}
                  castShadow
                  receiveShadow
                >
                  <cylinderGeometry args={[0.0098, 0.0112, foamFootH, 16]} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {/* 3. Four flanged CNC knurled anodized standoffs & M3 socket cap screws */}
      {metrics.standoffPositions.map(([sxPos, szPos], idx) => (
        <group key={`so-${idx}`} name={`quad-x-standoff-${idx}`}>
          <mesh
            position={[sxPos, localY(metrics.standoffBottomWorldY), szPos]}
            geometry={standoffGeo}
            material={anodizedMat}
            castShadow
            receiveShadow
          />
          <HexButtonScrew
            position={[sxPos, localY(metrics.topPlateTopWorldY), szPos]}
            radius={screwR}
            anodizedColor={anodizedColor}
            preview={preview}
            opacity={opacity}
          />
          <HexButtonScrew
            position={[sxPos, localY(metrics.bottomPlateBottomWorldY), szPos]}
            rotation={[Math.PI, 0, 0]}
            radius={screwR * 0.9}
            anodizedColor={anodizedColor}
            withWasher={false}
            preview={preview}
            opacity={opacity}
          />
        </group>
      ))}

      {/* 4. Top electronics 3K twill carbon plate with strap slots & silkscreen */}
      <mesh
        name="quad-x-top-plate"
        position={[0, localY(metrics.topPlateBottomWorldY), 0]}
        geometry={topPlateGeo}
        material={carbonMaterials}
        castShadow
        receiveShadow
      />

      {/* Ultra-thin non-slip textured silicone grip pad */}
      <mesh
        position={[
          -metrics.topHalfL * 0.14,
          localY(metrics.topPlateTopWorldY + 0.00025),
          0,
        ]}
        material={gripPadMat}
        receiveShadow
      >
        <boxGeometry args={[metrics.topHalfL * 0.95, 0.0005, metrics.topHalfW * 0.88]} />
      </mesh>

      {/* 5. Molded forward (+X) nose arrow chevron seated flush on top plate leading edge */}
      <mesh
        name="quad-x-nose-arrow"
        position={[metrics.noseArrowX, localY(metrics.noseArrowBaseWorldY), 0]}
        geometry={noseChevronGeo}
        material={noseMat}
        castShadow
      />
    </group>
  );
}
