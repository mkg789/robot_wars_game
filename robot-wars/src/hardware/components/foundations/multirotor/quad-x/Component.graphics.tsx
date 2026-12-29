import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { FoundationGraphicsProps } from "../../../../contracts/foundation.contracts";

interface CarbonMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function resolveAnodizedColor(rawColor?: string): string {
  if (!rawColor) return "#0284c7";
  const parsed = new THREE.Color(rawColor);
  const hsl = { h: 0, s: 0, l: 0 };
  parsed.getHSL(hsl);
  // If a dark carbon/slate base color is passed, keep anodized hardware vibrant
  if (hsl.l < 0.2 && hsl.s < 0.25) return "#0284c7";
  return rawColor;
}

/**
 * Generates a seamless 3K 2x2 twill carbon-fiber PBR map set.
 * One tile spans 8x8 fiber tows (2 full twill periods per axis).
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

  // Dark epoxy matrix background visible in micro-intersections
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
        // Vertical fiber bundle curving over weft crossing
        const cGrad = cCtx.createLinearGradient(x, y, x + towPx, y);
        cGrad.addColorStop(0, "#101319");
        cGrad.addColorStop(0.2, "#232832");
        cGrad.addColorStop(0.5, "#363d4a");
        cGrad.addColorStop(0.8, "#232832");
        cGrad.addColorStop(1, "#0f1217");
        cCtx.fillStyle = cGrad;
        cCtx.fillRect(x + 0.5, y, towPx - 1, towPx);

        // Micro-filaments running vertically
        for (let f = 2; f < towPx - 1; f += 3) {
          cCtx.fillStyle =
            f % 2 === 0 ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.16)";
          cCtx.fillRect(x + f, y, 1, towPx);
        }

        // Glossier satin crest (~0.24 roughness) vs rougher seam (~0.48)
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
        // Horizontal fiber bundle (slightly cooler/darker tone for twill contrast)
        const cGrad = cCtx.createLinearGradient(x, y, x, y + towPx);
        cGrad.addColorStop(0, "#0d1015");
        cGrad.addColorStop(0.22, "#191e26");
        cGrad.addColorStop(0.5, "#282e39");
        cGrad.addColorStop(0.78, "#191e26");
        cGrad.addColorStop(1, "#0c0f13");
        cCtx.fillStyle = cGrad;
        cCtx.fillRect(x, y + 0.5, towPx, towPx - 1);

        // Micro-filaments running horizontally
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

      // Subtle dark crossing crease between weave bundles
      cCtx.fillStyle = "rgba(0,0,0,0.28)";
      cCtx.fillRect(x, y, towPx, 1);
      cCtx.fillRect(x, y, 1, towPx);
    }
  }

  const repeat = 1 / Math.max(0.004, tileMeters);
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

/** Clockwise rounded-stadium cutout path (hole) rotated by `angle` around (cx, cy). */
function createSlotHole(
  cx: number,
  cy: number,
  length: number,
  width: number,
  angle = 0,
): THREE.Path {
  const path = new THREE.Path();
  const r = width * 0.5;
  const hs = Math.max(0.00001, length * 0.5 - r);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const pts: [number, number][] = [];
  const segs = 8;

  // Clockwise arc around +X end (+PI/2 down to -PI/2)
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI * 0.5 - (i / segs) * Math.PI;
    pts.push([hs + Math.cos(a) * r, Math.sin(a) * r]);
  }
  // Clockwise arc around -X end (-PI/2 down to -3*PI/2)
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
  bevelY: number,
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
  motorPadR: number,
  minSpan: number,
  thickness: number,
): THREE.ExtrudeGeometry {
  const wRoot = Math.min(motorPadR * 0.88, minSpan * 0.056);
  const wMid = Math.max(motorPadR * 0.52, minSpan * 0.034);
  const wNeck = motorPadR * 0.64;
  const rootX = clamp(Math.max(armLen * 0.18, wRoot * 1.58), 0, armLen * 0.42);
  const neckAlpha = Math.asin(Math.min(0.92, wNeck / motorPadR));
  const neckX = armLen - motorPadR * Math.cos(neckAlpha);
  const neckY = motorPadR * Math.sin(neckAlpha);
  const waistStart = rootX + (neckX - rootX) * 0.22;
  const waistEnd = rootX + (neckX - rootX) * 0.72;

  const shape = new THREE.Shape();
  shape.moveTo(rootX, -wRoot);
  shape.lineTo(waistStart, -wRoot * 0.92);
  shape.quadraticCurveTo(
    (waistStart + waistEnd) * 0.42,
    -wMid,
    waistEnd,
    -wMid,
  );
  shape.lineTo(neckX, -neckY);
  // CCW outer arc wrapping around the rounded motor mount pod
  shape.absarc(
    armLen,
    0,
    motorPadR,
    Math.PI + neckAlpha,
    Math.PI * 3 - neckAlpha,
    false,
  );
  shape.lineTo(waistEnd, wMid);
  shape.quadraticCurveTo(
    (waistStart + waistEnd) * 0.42,
    wMid,
    waistStart,
    wRoot * 0.92,
  );
  shape.lineTo(rootX, wRoot);
  shape.closePath();

  // Central shaft clearance bore
  shape.holes.push(createCircleHole(armLen, 0, motorPadR * 0.24));

  // 4 radial slotted motor mounting bores (16x16 / 16x19mm style pattern)
  const slotLen = motorPadR * 0.34;
  const slotWid = motorPadR * 0.16;
  const slotR = motorPadR * 0.59;
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI * 0.25 + i * Math.PI * 0.5;
    shape.holes.push(
      createSlotHole(
        armLen + Math.cos(ang) * slotR,
        Math.sin(ang) * slotR,
        slotLen,
        slotWid,
        ang,
      ),
    );
  }

  // Lightening milled cutout along the mid-arm beam
  const beamSpan = waistEnd - waistStart;
  if (beamSpan > wMid * 1.9) {
    shape.holes.push(
      createSlotHole(
        (waistStart + waistEnd) * 0.55,
        0,
        beamSpan * 0.58,
        wMid * 0.62,
        0,
      ),
    );
  }

  return extrudeFlatPlate(
    shape,
    thickness,
    Math.min(thickness * 0.14, 0.00045),
    Math.min(thickness * 0.14, 0.0004),
  );
}

function buildCenterPlateGeometry(
  halfL: number,
  halfW: number,
  thickness: number,
  stackOffX: number,
  stackOffZ: number,
  stackHoleR: number,
  withStrapSlots: boolean,
  isBottomDeck: boolean,
): THREE.ExtrudeGeometry {
  const ch = Math.min(halfW * 0.28, halfL * 0.16);
  const waistX = halfL * 0.34;
  const waistW = isBottomDeck ? halfW * 1.05 : halfW * 0.94;
  const endHalfW = isBottomDeck ? halfW * 0.88 : halfW * 0.84;

  const shape = new THREE.Shape();
  shape.moveTo(-halfL + ch, -endHalfW);
  shape.lineTo(-waistX, -endHalfW);
  shape.lineTo(-waistX * 0.55, -waistW);
  shape.lineTo(waistX * 0.55, -waistW);
  shape.lineTo(waistX, -endHalfW);
  shape.lineTo(halfL - ch, -endHalfW);
  shape.lineTo(halfL, -endHalfW + ch);
  shape.lineTo(halfL, endHalfW - ch);
  shape.lineTo(halfL - ch, endHalfW);
  shape.lineTo(waistX, endHalfW);
  shape.lineTo(waistX * 0.55, waistW);
  shape.lineTo(-waistX * 0.55, waistW);
  shape.lineTo(-waistX, endHalfW);
  shape.lineTo(-halfL + ch, endHalfW);
  shape.lineTo(-halfL, endHalfW - ch);
  shape.lineTo(-halfL, -endHalfW + ch);
  shape.closePath();

  if (!withStrapSlots) {
    // 30.5x30.5mm-style FC stack mounting bores
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        shape.holes.push(
          createCircleHole(sx * stackOffX, sz * stackOffZ, stackHoleR),
        );
      }
    }
    // Front/rear weight-saving chassis cutouts clear of FC stack
    const slotW = endHalfW * 0.72;
    const slotH = Math.min(halfL * 0.12, endHalfW * 0.24);
    if (halfL - stackOffX > slotH * 2.2) {
      shape.holes.push(createSlotHole(-halfL * 0.62, 0, slotW, slotH, Math.PI * 0.5));
      shape.holes.push(createSlotHole(halfL * 0.62, 0, slotW, slotH, Math.PI * 0.5));
    }
  } else {
    // Dual parallel LiPo Velcro battery strap slots
    const strapLen = halfL * 0.34;
    const strapWid = Math.max(halfW * 0.16, 0.0028);
    const strapZ = halfW * 0.54;
    for (const sz of [-1, 1]) {
      shape.holes.push(
        createSlotHole(-halfL * 0.14, sz * strapZ, strapLen, strapWid, 0),
      );
    }
    // Forward FPV airflow / zip-tie slot
    shape.holes.push(
      createSlotHole(halfL * 0.34, 0, halfW * 0.66, Math.max(halfW * 0.14, 0.0025), Math.PI * 0.5),
    );
    // Rear VTX antenna zip-tie slots
    for (const sz of [-1, 1]) {
      shape.holes.push(
        createSlotHole(-halfL * 0.58, sz * halfW * 0.34, halfL * 0.14, halfW * 0.11, 0),
      );
    }
  }

  return extrudeFlatPlate(
    shape,
    thickness,
    Math.min(thickness * 0.15, 0.0004),
    Math.min(thickness * 0.15, 0.00035),
  );
}

function buildCameraSidePlateGeometry(
  lenX: number,
  heightY: number,
  thickness: number,
): THREE.ExtrudeGeometry {
  const ch = Math.min(lenX * 0.18, heightY * 0.18);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(lenX - ch * 0.6, 0);
  shape.lineTo(lenX, ch * 0.9);
  shape.lineTo(lenX, heightY - ch * 1.1);
  shape.lineTo(lenX - ch * 0.9, heightY);
  shape.lineTo(ch * 0.6, heightY);
  shape.lineTo(0, heightY - ch * 0.7);
  shape.closePath();

  // Arched camera tilt adjustment slot near front nose
  const arcR = lenX * 0.34;
  shape.holes.push(
    createSlotHole(lenX * 0.66, heightY * 0.5, arcR * 1.15, heightY * 0.16, Math.PI * 0.52),
  );
  // Pivot bore behind tilt slot
  shape.holes.push(
    createCircleHole(lenX * 0.28, heightY * 0.5, Math.min(lenX, heightY) * 0.095),
  );

  const depth = Math.max(0.0002, thickness);
  const bevel = Math.min(thickness * 0.15, 0.0003);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0001, depth - bevel * 2),
    bevelEnabled: bevel > 0.00002,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth * 0.5 + bevel);
  geo.computeVertexNormals();
  return geo;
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
      {/* Recessed dark hex socket drive */}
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
  size,
  color,
  selected = false,
  preview = false,
}: FoundationGraphicsProps) {
  const l = Math.max(0.04, size[0]);
  const h = Math.max(0.005, size[1]);
  const w = Math.max(0.04, size[2]);
  const minSpan = Math.min(l, w);
  const opacity = preview ? 0.55 : 1;

  const anodizedColor = useMemo(() => resolveAnodizedColor(color), [color]);

  // Switch seamlessly between tall freestyle standoff frame and flat low-profile deck
  const hasUpperDeck = h >= minSpan * 0.075;
  const minY = -h * 0.5;

  const skidH = hasUpperDeck
    ? clamp(h * 0.08, 0.0015, 0.005)
    : h * 0.14;
  const botPlateT = hasUpperDeck
    ? clamp(h * 0.06, 0.0016, 0.003)
    : h * 0.2;
  const armT = hasUpperDeck
    ? clamp(h * 0.125, 0.003, 0.0055)
    : h * 0.44;
  const clampPlateT = hasUpperDeck
    ? clamp(h * 0.055, 0.0015, 0.0028)
    : h * 0.22;
  const topPlateT = hasUpperDeck ? clamp(h * 0.055, 0.0015, 0.0028) : 0;
  const gripPadT = hasUpperDeck ? clamp(h * 0.028, 0.0008, 0.0018) : 0;

  const botY0 = minY + skidH;
  const armY0 = botY0 + botPlateT;
  const armY1 = armY0 + armT;
  const clampY0 = armY1;
  const clampY1 = clampY0 + clampPlateT;
  const topY1 = h * 0.5 - gripPadT;
  const topY0 = topY1 - topPlateT;
  const standoffH = Math.max(0.0005, topY0 - clampY1);

  // Motor pad geometry tightly contained inside [l, w]
  const motorPadR = clamp(minSpan * 0.068, 0.008, 0.024);
  const mx = Math.max(motorPadR, l * 0.5 - motorPadR);
  const mz = Math.max(motorPadR, w * 0.5 - motorPadR);
  const armLen = Math.hypot(mx, mz);

  // Center deck dimensions proportional to frame class (True-X / Stretch-X / Wide-X)
  const deckHalfW = Math.min(w * 0.23, minSpan * 0.115);
  const topHalfL = Math.min(l * 0.305, armLen * 0.48);
  const botHalfL = topHalfL * 0.94;
  const topHalfW = deckHalfW * 0.95;

  // Stack holes (target 30.5x30.5mm when deck accommodates it)
  const stackOffX = Math.min(botHalfL * 0.48, deckHalfW >= 0.02 ? 0.01525 : deckHalfW * 0.62);
  const stackOffZ = Math.min(deckHalfW * 0.65, deckHalfW >= 0.02 ? 0.01525 : deckHalfW * 0.62);
  const stackHoleR = clamp(minSpan * 0.0095, 0.0014, 0.0022);

  // 4-standoff wide-open center bay leaving front nose free for camera cage
  const rearSoX = -topHalfL * 0.74;
  const frontSoX = topHalfL * 0.46;
  const standoffZ = topHalfW * 0.68;
  const standoffR = clamp(minSpan * 0.013, 0.0022, 0.0038);
  const screwR = standoffR * 0.92;

  const camPlateLen = topHalfL * 0.38;
  const camPlateT = clamp(minSpan * 0.011, 0.0018, 0.0032);
  const camPlateZ = topHalfW * 0.68;

  const carbonMaps = useMemo(
    () => createCarbonTwillMaps(Math.max(minSpan * 0.048, 0.006)),
    [minSpan],
  );
  const gripBumpMap = useMemo(() => createGripPadBumpMap(), []);

  const armGeo = useMemo(
    () => buildArmGeometry(armLen, motorPadR, minSpan, armT),
    [armLen, motorPadR, minSpan, armT],
  );

  const botPlateGeo = useMemo(
    () =>
      buildCenterPlateGeometry(
        botHalfL,
        deckHalfW,
        botPlateT,
        stackOffX,
        stackOffZ,
        stackHoleR,
        false,
        true,
      ),
    [botHalfL, deckHalfW, botPlateT, stackOffX, stackOffZ, stackHoleR],
  );

  const clampPlateGeo = useMemo(
    () =>
      buildCenterPlateGeometry(
        botHalfL * 0.94,
        deckHalfW * 0.94,
        clampPlateT,
        stackOffX,
        stackOffZ,
        stackHoleR,
        false,
        false,
      ),
    [botHalfL, deckHalfW, clampPlateT, stackOffX, stackOffZ, stackHoleR],
  );

  const topPlateGeo = useMemo(
    () =>
      hasUpperDeck
        ? buildCenterPlateGeometry(
            topHalfL,
            topHalfW,
            topPlateT,
            stackOffX,
            stackOffZ,
            stackHoleR,
            true,
            false,
          )
        : null,
    [hasUpperDeck, topHalfL, topHalfW, topPlateT, stackOffX, stackOffZ, stackHoleR],
  );

  const camPlateGeo = useMemo(
    () =>
      hasUpperDeck
        ? buildCameraSidePlateGeometry(camPlateLen, standoffH, camPlateT)
        : null,
    [hasUpperDeck, camPlateLen, standoffH, camPlateT],
  );

  // CNC knurled/stepped anodized aluminum standoff profile
  const standoffGeo = useMemo(() => {
    if (!hasUpperDeck) return null;
    const r = standoffR;
    const sh = standoffH;
    const pts = [
      new THREE.Vector2(r * 0.5, 0),
      new THREE.Vector2(r * 1.15, 0),
      new THREE.Vector2(r * 1.15, sh * 0.1),
      new THREE.Vector2(r * 0.9, sh * 0.18),
      new THREE.Vector2(r * 0.9, sh * 0.34),
      new THREE.Vector2(r * 1.03, sh * 0.38),
      new THREE.Vector2(r * 0.86, sh * 0.44),
      new THREE.Vector2(r * 1.03, sh * 0.5),
      new THREE.Vector2(r * 0.86, sh * 0.56),
      new THREE.Vector2(r * 1.03, sh * 0.62),
      new THREE.Vector2(r * 0.9, sh * 0.66),
      new THREE.Vector2(r * 0.9, sh * 0.82),
      new THREE.Vector2(r * 1.15, sh * 0.9),
      new THREE.Vector2(r * 1.15, sh),
      new THREE.Vector2(r * 0.5, sh),
    ];
    const geo = new THREE.LatheGeometry(pts, 24);
    geo.computeVertexNormals();
    return geo;
  }, [hasUpperDeck, standoffR, standoffH]);

  // Materials: woven 3K twill faces + matte cross-ply milled carbon edges
  const carbonMaterials = useMemo(() => {
    const face = new THREE.MeshStandardMaterial({
      color: selected ? "#d6e4f0" : "#ffffff",
      map: carbonMaps?.map ?? null,
      roughnessMap: carbonMaps?.roughnessMap ?? null,
      bumpMap: carbonMaps?.bumpMap ?? null,
      bumpScale: minSpan * 0.0005,
      roughness: carbonMaps ? 1 : 0.42,
      metalness: 0.24,
      emissive: selected ? "#0284c7" : "#000000",
      emissiveIntensity: selected ? 0.18 : 0,
      transparent: preview,
      opacity,
      depthWrite: !preview,
    });
    const edge = new THREE.MeshStandardMaterial({
      color: selected ? "#334155" : "#151921",
      roughness: 0.78,
      metalness: 0.12,
      transparent: preview,
      opacity,
      depthWrite: !preview,
    });
    return [face, edge];
  }, [carbonMaps, minSpan, selected, preview, opacity]);

  const anodizedMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: anodizedColor,
        metalness: 0.86,
        roughness: 0.26,
        emissive: selected ? anodizedColor : "#000000",
        emissiveIntensity: selected ? 0.22 : 0,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [anodizedColor, selected, preview, opacity],
  );

  const tpuMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1a1e25",
        roughness: 0.84,
        metalness: 0.04,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [preview, opacity],
  );

  const gripPadMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#14171c",
        bumpMap: gripBumpMap ?? null,
        bumpScale: minSpan * 0.0006,
        roughness: 0.92,
        metalness: 0.02,
        transparent: preview,
        opacity,
        depthWrite: !preview,
      }),
    [gripBumpMap, minSpan, preview, opacity],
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
      armGeo.dispose();
      botPlateGeo.dispose();
      clampPlateGeo.dispose();
      topPlateGeo?.dispose();
      camPlateGeo?.dispose();
      standoffGeo?.dispose();
    };
  }, [armGeo, botPlateGeo, clampPlateGeo, topPlateGeo, camPlateGeo, standoffGeo]);

  useEffect(() => {
    return () => {
      carbonMaterials[0].dispose();
      carbonMaterials[1].dispose();
      anodizedMat.dispose();
      tpuMat.dispose();
      gripPadMat.dispose();
    };
  }, [carbonMaterials, anodizedMat, tpuMat, gripPadMat]);

  const corners: Array<{ sx: 1 | -1; sz: 1 | -1; rotY: number }> = [
    { sx: 1, sz: -1, rotY: Math.atan2(mz, mx) }, // Front-Left (+X, -Z)
    { sx: 1, sz: 1, rotY: Math.atan2(-mz, mx) }, // Front-Right (+X, +Z)
    { sx: -1, sz: 1, rotY: Math.atan2(-mz, -mx) }, // Rear-Right (-X, +Z)
    { sx: -1, sz: -1, rotY: Math.atan2(mz, -mx) }, // Rear-Left (-X, -Z)
  ];

  const standoffCoords: [number, number][] = [
    [frontSoX, -standoffZ],
    [frontSoX, standoffZ],
    [rearSoX, -standoffZ],
    [rearSoX, standoffZ],
  ];

  const motorSkidH = skidH + botPlateT;

  return (
    <group>
      {/* 1. Bottom main 3K twill carbon plate */}
      <mesh
        position={[0, botY0, 0]}
        geometry={botPlateGeo}
        material={carbonMaterials}
        castShadow
        receiveShadow
      />

      {/* Slim TPU center skid runners flush on minY */}
      {([-1, 1] as const).map((sz) => (
        <mesh
          key={`center-skid-${sz}`}
          position={[0, minY + skidH * 0.5, sz * deckHalfW * 0.62]}
          material={tpuMat}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[botHalfL * 0.72, skidH, deckHalfW * 0.14]} />
        </mesh>
      ))}

      {/* 2. Four chamfered 3K carbon arms + TPU motor-guard landing skids */}
      {corners.map(({ sx, sz, rotY }, idx) => (
        <group key={`arm-${idx}`}>
          <mesh
            position={[0, armY0, 0]}
            rotation={[0, rotY, 0]}
            geometry={armGeo}
            material={carbonMaterials}
            castShadow
            receiveShadow
          />

          {/* TPU motor landing foot bridging minY -> armY0 cleanly */}
          <mesh
            position={[sx * mx, minY + motorSkidH * 0.5, sz * mz]}
            material={tpuMat}
            castShadow
            receiveShadow
          >
            <cylinderGeometry
              args={[motorPadR * 1.04, motorPadR * 0.94, motorSkidH, 28]}
            />
          </mesh>

          {/* Outer TPU crash bumper lip wrapping the arm tip */}
          <mesh
            position={[
              sx * (mx + motorPadR * 0.08),
              armY0 + armT * 0.18,
              sz * (mz + motorPadR * 0.08),
            ]}
            rotation={[0, rotY, 0]}
            material={tpuMat}
          >
            <cylinderGeometry
              args={[
                motorPadR * 1.06,
                motorPadR * 1.06,
                armT * 0.36,
                20,
                1,
                true,
                -Math.PI * 0.42,
                Math.PI * 0.84,
              ]}
            />
          </mesh>
        </group>
      ))}

      {/* 3. Upper arm-clamp X-plate locking the 4 arm roots */}
      <mesh
        position={[0, clampY0, 0]}
        geometry={clampPlateGeo}
        material={carbonMaterials}
        castShadow
        receiveShadow
      />

      {/* Anodized press-nut collars around the 4 FC stack bores */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <mesh
            key={`stack-collar-${sx}-${sz}`}
            position={[sx * stackOffX, clampY1 + clampPlateT * 0.25, sz * stackOffZ]}
            material={anodizedMat}
          >
            <cylinderGeometry
              args={[stackHoleR * 1.65, stackHoleR * 1.65, clampPlateT * 0.5, 16]}
            />
          </mesh>
        )),
      )}

      {/* Arm-root hex bolts & anodized washers on the clamp plate corners */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <HexButtonScrew
            key={`root-bolt-${sx}-${sz}`}
            position={[sx * botHalfL * 0.72, clampY1, sz * deckHalfW * 0.56]}
            radius={screwR * 0.88}
            anodizedColor={anodizedColor}
            preview={preview}
            opacity={opacity}
          />
        )),
      )}

      {/* 4. Upper freestyle deck, knurled standoffs, camera cage & TPU antenna mount */}
      {hasUpperDeck && topPlateGeo && standoffGeo && camPlateGeo && (
        <group>
          {/* 4 CNC knurled anodized aluminum standoffs */}
          {standoffCoords.map(([sxPos, szPos], idx) => (
            <group key={`so-${idx}`}>
              <mesh
                position={[sxPos, clampY1, szPos]}
                geometry={standoffGeo}
                material={anodizedMat}
                castShadow
                receiveShadow
              />
              <HexButtonScrew
                position={[sxPos, topY1, szPos]}
                radius={screwR}
                anodizedColor={anodizedColor}
                preview={preview}
                opacity={opacity}
              />
              <HexButtonScrew
                position={[sxPos, botY0, szPos]}
                rotation={[Math.PI, 0, 0]}
                radius={screwR * 0.9}
                anodizedColor={anodizedColor}
                withWasher={false}
                preview={preview}
                opacity={opacity}
              />
            </group>
          ))}

          {/* Top 3K twill carbon deck plate with LiPo strap & airflow slots */}
          <mesh
            position={[0, topY0, 0]}
            geometry={topPlateGeo}
            material={carbonMaterials}
            castShadow
            receiveShadow
          />

          {/* Non-slip diamond-textured silicone LiPo battery pad */}
          <mesh
            position={[-topHalfL * 0.14, topY1 + gripPadT * 0.5, 0]}
            material={gripPadMat}
            receiveShadow
          >
            <boxGeometry
              args={[topHalfL * 0.82, gripPadT, topHalfW * 0.84]}
            />
          </mesh>

          {/* Subtle anodized +X forward nose indicator stripe */}
          <mesh
            position={[topHalfL * 0.78, topY1 + gripPadT * 0.16, 0]}
            material={anodizedMat}
          >
            <boxGeometry
              args={[topHalfL * 0.08, Math.max(0.0003, gripPadT * 0.32), topHalfW * 0.56]}
            />
          </mesh>

          {/* Front CNC anodized aluminum FPV camera side plates (+X nose) */}
          {([-1, 1] as const).map((sz) => (
            <group key={`cam-${sz}`}>
              <mesh
                position={[
                  topHalfL * 0.56,
                  clampY1,
                  sz * camPlateZ,
                ]}
                geometry={camPlateGeo}
                material={anodizedMat}
                castShadow
                receiveShadow
              />
              {/* Side-mounted pivot & tilt hex screws */}
              <HexButtonScrew
                position={[
                  topHalfL * 0.56 + camPlateLen * 0.28,
                  clampY1 + standoffH * 0.5,
                  sz * (camPlateZ + camPlateT * 0.5),
                ]}
                rotation={[sz * Math.PI * 0.5, 0, 0]}
                radius={screwR * 0.76}
                anodizedColor={anodizedColor}
                withWasher={false}
                preview={preview}
                opacity={opacity}
              />
            </group>
          ))}

          {/* Rear TPU VTX antenna / XT60 retainer block tucked between rear standoffs (-X) */}
          <group position={[rearSoX + standoffR * 0.6, clampY1 + standoffH * 0.32, 0]}>
            <mesh material={tpuMat} castShadow receiveShadow>
              <boxGeometry
                args={[standoffR * 2.8, standoffH * 0.64, standoffZ * 1.88]}
              />
            </mesh>
            {/* Twin angled VTX antenna tube collars */}
            {([-1, 1] as const).map((sz) => (
              <mesh
                key={`ant-${sz}`}
                position={[-standoffR * 1.25, standoffH * 0.22, sz * standoffZ * 0.48]}
                rotation={[sz * -0.35, 0, 0.52]}
                material={tpuMat}
                castShadow
              >
                <cylinderGeometry
                  args={[standoffR * 0.62, standoffR * 0.78, standoffH * 0.85, 16]}
                />
              </mesh>
            ))}
          </group>
        </group>
      )}
    </group>
  );
}