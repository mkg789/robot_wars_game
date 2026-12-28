import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

interface BoardLayout {
  pcbW: number;
  pcbH: number;
  zSpread: number;
  barrelRadius: number;
  pinPitch: number;
  padYRatio: number;
  holeZRatio: number;
  holeYRatio: number;
  holeRadiusRatio: number;
}

function createSpunAluminumTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;

  const width = 512;
  const height = 256;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext("2d");

  if (!cCtx || !bCtx) return null;

  cCtx.fillStyle = "#cfd5dc";
  cCtx.fillRect(0, 0, width, height);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, width, height);

  let seed = 8731;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Fine circumferential lathe lines wrapping horizontally along U
  for (let y = 0; y < height; y++) {
    const shade = Math.round(196 + (rand() - 0.5) * 32);
    const bump = Math.round(128 + (rand() - 0.5) * 58);
    cCtx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 7})`;
    cCtx.fillRect(0, y, width, 1);

    bCtx.fillStyle = `rgb(${bump}, ${bump}, ${bump})`;
    bCtx.fillRect(0, y, width, 1);
  }

  for (let i = 0; i < 220; i++) {
    const y = Math.floor(rand() * height);
    const x = Math.floor(rand() * width);
    const w = 40 + Math.floor(rand() * 200);
    const alpha = 0.04 + rand() * 0.1;
    cCtx.fillStyle =
      rand() > 0.45
        ? `rgba(255,255,255,${alpha})`
        : `rgba(80,88,98,${alpha})`;
    cCtx.fillRect(x, y, w, 1);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createBlackWireMeshTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;

  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (!cCtx || !bCtx) return null;

  cCtx.clearRect(0, 0, size, size);
  bCtx.fillStyle = "#000000";
  bCtx.fillRect(0, 0, size, size);

  // Fine dark woven wire screen (~24 squares across aperture, crisp open gaps)
  const cells = 24;
  const step = size / cells;
  const wireW = step * 0.28;

  for (let i = 0; i < cells; i++) {
    const pos = i * step + step * 0.5;

    cCtx.fillStyle = "#101318";
    cCtx.fillRect(pos - wireW * 0.5, 0, wireW, size);
    cCtx.fillRect(0, pos - wireW * 0.5, size, wireW);

    bCtx.fillStyle = "#888888";
    bCtx.fillRect(pos - wireW * 0.5, 0, wireW, size);
    bCtx.fillRect(0, pos - wireW * 0.5, size, wireW);
  }

  for (let ix = 0; ix < cells; ix++) {
    for (let iy = 0; iy < cells; iy++) {
      const cx = ix * step + step * 0.5;
      const cy = iy * step + step * 0.5;
      const overVert = (ix + iy) % 2 === 0;

      if (overVert) {
        const cg = cCtx.createLinearGradient(
          cx - wireW * 0.5,
          cy,
          cx + wireW * 0.5,
          cy,
        );
        cg.addColorStop(0, "#090b0f");
        cg.addColorStop(0.5, "#343b46");
        cg.addColorStop(1, "#090b0f");
        cCtx.fillStyle = cg;
        cCtx.fillRect(cx - wireW * 0.5, cy - step * 0.48, wireW, step * 0.96);

        const bg = bCtx.createLinearGradient(
          cx - wireW * 0.5,
          cy,
          cx + wireW * 0.5,
          cy,
        );
        bg.addColorStop(0, "#555555");
        bg.addColorStop(0.5, "#ffffff");
        bg.addColorStop(1, "#555555");
        bCtx.fillStyle = bg;
        bCtx.fillRect(cx - wireW * 0.5, cy - step * 0.48, wireW, step * 0.96);
      } else {
        const cg = cCtx.createLinearGradient(
          cx,
          cy - wireW * 0.5,
          cx,
          cy + wireW * 0.5,
        );
        cg.addColorStop(0, "#090b0f");
        cg.addColorStop(0.5, "#2f3540");
        cg.addColorStop(1, "#090b0f");
        cCtx.fillStyle = cg;
        cCtx.fillRect(cx - step * 0.48, cy - wireW * 0.5, step * 0.96, wireW);

        const bg = bCtx.createLinearGradient(
          cx,
          cy - wireW * 0.5,
          cx,
          cy + wireW * 0.5,
        );
        bg.addColorStop(0, "#555555");
        bg.addColorStop(0.5, "#ffffff");
        bg.addColorStop(1, "#555555");
        bCtx.fillStyle = bg;
        bCtx.fillRect(cx - step * 0.48, cy - wireW * 0.5, step * 0.96, wireW);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function drawVia(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
) {
  ctx.fillStyle = "#8aa5b8";
  ctx.beginPath();
  ctx.arc(x, y, outerR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#092a44";
  ctx.beginPath();
  ctx.arc(x, y, outerR * 0.52, 0, Math.PI * 2);
  ctx.fill();
}

function createFrontPcbTexture(layout: BoardLayout): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const w = 1024;
  const h = Math.round(w * (layout.pcbH / layout.pcbW));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Front plane rotated [0, +PI/2, 0]: +Z maps to viewer LEFT (x=0), -Z to viewer RIGHT (x=w)
  const pxZ = (zRatio: number) => (0.5 - zRatio) * w;
  const pyY = (yRatio: number) => (0.5 - yRatio) * h;

  const zSpreadRatio = layout.zSpread / layout.pcbW;
  const rWRatio = layout.barrelRadius / layout.pcbW;
  const rHRatio = layout.barrelRadius / layout.pcbH;
  const pinPitchRatio = layout.pinPitch / layout.pcbW;

  // Deep glossy marine-blue solder mask base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0b5485");
  bg.addColorStop(0.45, "#0d6097");
  bg.addColorStop(1, "#094a77");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle lighter copper-pour bands beneath solder mask
  ctx.fillStyle = "rgba(38, 128, 186, 0.22)";
  ctx.fillRect(w * 0.34, h * 0.28, w * 0.32, h * 0.34);
  ctx.fillRect(w * 0.02, h * 0.14, w * 0.12, h * 0.72);
  ctx.fillRect(w * 0.86, h * 0.14, w * 0.12, h * 0.72);

  // Fine horizontal parallel copper traces bridging between the two transducers
  ctx.strokeStyle = "rgba(62, 158, 214, 0.38)";
  ctx.lineWidth = Math.max(2.5, h * 0.009);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 0; i < 8; i++) {
    const ty = pyY(0.11 - i * 0.044);
    ctx.beginPath();
    ctx.moveTo(pxZ(0.2), ty);
    ctx.lineTo(pxZ(-0.2), ty);
    ctx.stroke();
  }

  // Diagonal fanout traces from the 4 header pads upward into the bus
  for (let i = 0; i < 4; i++) {
    const zPin = (1.5 - i) * pinPitchRatio;
    const xPin = pxZ(zPin);
    ctx.beginPath();
    ctx.moveTo(xPin, pyY(layout.padYRatio));
    ctx.lineTo(xPin, pyY(layout.padYRatio + 0.14));
    ctx.lineTo(xPin + (i < 2 ? -w * 0.05 : w * 0.05), pyY(layout.padYRatio + 0.26));
    ctx.stroke();
  }

  // Bottom flank traces leading toward outer corners & vias
  ctx.beginPath();
  ctx.moveTo(pxZ(0.24), pyY(-0.37));
  ctx.lineTo(pxZ(0.35), pyY(-0.3));
  ctx.lineTo(pxZ(0.41), pyY(-0.22));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(pxZ(-0.18), pyY(-0.42));
  ctx.lineTo(pxZ(-0.33), pyY(-0.42));
  ctx.stroke();

  // Scattered plated PCB vias matching reference photo
  const viaR = Math.max(4.5, h * 0.0155);
  [
    [0.448, 0.22],
    [0.405, -0.25],
    [0.33, -0.4],
    [-0.035, 0.145],
    [-0.195, -0.435],
    [-0.255, -0.435],
    [-0.315, -0.435],
    [-0.41, 0.28],
    [-0.425, -0.24],
  ].forEach(([vz, vy]) => drawVia(ctx, pxZ(vz), pyY(vy), viaR));

  // Crisp white silkscreen circles tightly hugging both transducer cans
  ctx.strokeStyle = "rgba(244, 248, 252, 0.88)";
  ctx.lineWidth = Math.max(3, h * 0.008);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      pxZ(dir * zSpreadRatio),
      pyY(0),
      rWRatio * w * 1.036,
      rHRatio * h * 1.036,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  // Silver annular rings around corner mounting holes (matches real tinned pads)
  const padOuterR = layout.holeRadiusRatio * h * 1.56;
  ctx.fillStyle = "#c8d0d8";
  for (const szDir of [-1, 1]) {
    for (const syDir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        pxZ(szDir * layout.holeZRatio),
        pyY(syDir * layout.holeYRatio),
        padOuterR,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // Silkscreen HC-SR04 centered horizontally in upper gap between transducers
  ctx.fillStyle = "rgba(246, 249, 252, 0.94)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 ${Math.round(h * 0.098)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText("HC-SR04", pxZ(0), pyY(0.24));

  // Corner T (bottom-left) and R (bottom-right) markings just inside mounting holes
  ctx.font = `500 ${Math.round(h * 0.135)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText("T", pxZ(0.386), pyY(-0.375));
  ctx.fillText("R", pxZ(-0.386), pyY(-0.375));

  // Vertical bottom-to-top pin labels (Vcc, Trig, Echo, Gnd) aligned to each header pin
  const pinLabels = ["Vcc", "Trig", "Echo", "Gnd"];
  ctx.font = `500 ${Math.round(h * 0.072)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  pinLabels.forEach((label, idx) => {
    const zPin = (1.5 - idx) * pinPitchRatio;
    const tx = pxZ(zPin);
    const ty = pyY(layout.padYRatio + 0.085);

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  // Oval tinned solder pads along the bottom edge for the 4 header pins
  for (let i = 0; i < 4; i++) {
    const zPin = (1.5 - i) * pinPitchRatio;
    ctx.fillStyle = "#b8c2cc";
    ctx.beginPath();
    ctx.ellipse(
      pxZ(zPin),
      pyY(layout.padYRatio),
      w * 0.0155,
      h * 0.04,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBackPcbTexture(layout: BoardLayout): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const w = 1024;
  const h = Math.round(w * (layout.pcbH / layout.pcbW));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Back plane rotated [0, -PI/2, 0]: -Z maps to rear-viewer LEFT (x=0), +Z to RIGHT (x=w)
  const pxZ = (zRatio: number) => (0.5 + zRatio) * w;
  const pyY = (yRatio: number) => (0.5 - yRatio) * h;
  const pinPitchRatio = layout.pinPitch / layout.pcbW;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0a4c7a");
  bg.addColorStop(0.5, "#0d5d93");
  bg.addColorStop(1, "#08446e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Backside routing traces
  ctx.strokeStyle = "rgba(62, 158, 214, 0.34)";
  ctx.lineWidth = Math.max(2.5, h * 0.0085);
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(pxZ(i * 0.03), pyY(0.05));
    ctx.lineTo(pxZ(i * 0.03), pyY(-0.22));
    ctx.lineTo(pxZ(i * 0.042), pyY(layout.padYRatio));
    ctx.stroke();
  }
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(pxZ(dir * 0.1), pyY(0.06));
    ctx.lineTo(pxZ(dir * 0.24), pyY(0.06));
    ctx.lineTo(pxZ(dir * 0.289), pyY(0.28));
    ctx.stroke();
  }

  // Silver corner hole pads
  const padOuterR = layout.holeRadiusRatio * h * 1.56;
  ctx.fillStyle = "#c8d0d8";
  for (const szDir of [-1, 1]) {
    for (const syDir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        pxZ(szDir * layout.holeZRatio),
        pyY(syDir * layout.holeYRatio),
        padOuterR,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // IC silkscreen outlines & designators
  const ics = [
    { name: "U2", z: 0.289, y: 0.03, rw: 0.185, rh: 0.2 },
    { name: "U1", z: 0, y: 0.06, rw: 0.185, rh: 0.2 },
    { name: "U3", z: -0.289, y: 0.03, rw: 0.185, rh: 0.2 },
  ];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ics.forEach((ic) => {
    const cx = pxZ(ic.z);
    const cy = pyY(ic.y);
    const rw = ic.rw * w;
    const rh = ic.rh * h;
    ctx.strokeStyle = "rgba(244, 248, 252, 0.78)";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - rw * 0.54, cy - rh * 0.76, rw * 1.08, rh * 1.52);

    ctx.fillStyle = "rgba(244, 248, 252, 0.9)";
    ctx.font = `600 ${Math.round(h * 0.055)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(ic.name, cx, cy - rh * 0.96);
  });

  // Mirrored vertical header labels
  const backLabels = ["Gnd", "Echo", "Trig", "Vcc"];
  ctx.fillStyle = "rgba(246, 249, 252, 0.9)";
  ctx.font = `500 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = "left";
  backLabels.forEach((label, idx) => {
    const zPin = (-1.5 + idx) * pinPitchRatio;
    ctx.save();
    ctx.translate(pxZ(zPin), pyY(layout.padYRatio + 0.085));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  // Transducer solder pad rings on back face
  for (const dz of [-0.289, 0.289]) {
    for (const dy of [-0.28, 0.28]) {
      ctx.fillStyle = "#bcc5ce";
      ctx.beginPath();
      ctx.arc(pxZ(dz), pyY(dy), h * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface SoicPackageProps {
  position: [number, number, number];
  widthZ: number;
  heightY: number;
  depthX: number;
  leadsPerSide: number;
  leadMat: THREE.Material;
  bodyMat: THREE.Material;
}

function SoicPackage({
  position,
  widthZ,
  heightY,
  depthX,
  leadsPerSide,
  leadMat,
  bodyMat,
}: SoicPackageProps) {
  const leadOffsets = useMemo(() => {
    const pitch = (widthZ * 0.86) / Math.max(1, leadsPerSide - 1);
    return Array.from(
      { length: leadsPerSide },
      (_, i) => -pitch * (leadsPerSide - 1) * 0.5 + i * pitch,
    );
  }, [widthZ, leadsPerSide]);

  const leadW = (widthZ / leadsPerSide) * 0.44;
  const leadFootY = heightY * 0.34;
  const leadSpanX = depthX * 0.82;

  return (
    <group position={position}>
      <mesh position={[-depthX * 0.5, 0, 0]} material={bodyMat} castShadow>
        <boxGeometry args={[depthX, heightY, widthZ]} />
      </mesh>
      {([-1, 1] as const).map((sideY) =>
        leadOffsets.map((lz, idx) => (
          <group
            key={`${sideY}-${idx}`}
            position={[0, sideY * heightY * 0.5, lz]}
          >
            <mesh
              position={[-leadSpanX * 0.46, sideY * leadFootY * 0.34, 0]}
              material={leadMat}
            >
              <boxGeometry args={[leadSpanX * 0.78, leadFootY * 0.34, leadW]} />
            </mesh>
            <mesh
              position={[-depthX * 0.08, sideY * leadFootY * 0.7, 0]}
              material={leadMat}
            >
              <boxGeometry
                args={[depthX * 0.24, leadFootY * 0.5, leadW * 1.15]}
              />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}

interface SmdPassiveProps {
  position: [number, number, number];
  length: number;
  width: number;
  height: number;
  vertical?: boolean;
  isCapacitor?: boolean;
  capMat: THREE.Material;
}

function SmdPassive({
  position,
  length,
  width,
  height,
  vertical = false,
  isCapacitor = false,
  capMat,
}: SmdPassiveProps) {
  const capLen = length * 0.24;
  return (
    <group
      position={position}
      rotation={vertical ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
    >
      <mesh position={[-height * 0.5, 0, 0]} castShadow>
        <boxGeometry args={[height, width, length * 0.56]} />
        <meshStandardMaterial
          color={isCapacitor ? "#a87948" : "#181b21"}
          roughness={isCapacitor ? 0.45 : 0.65}
          metalness={isCapacitor ? 0.08 : 0.04}
        />
      </mesh>
      {([-1, 1] as const).map((end) => (
        <mesh
          key={end}
          position={[-height * 0.5, 0, end * (length * 0.5 - capLen * 0.5)]}
          material={capMat}
        >
          <boxGeometry args={[height * 1.03, width * 1.03, capLen]} />
        </mesh>
      ))}
    </group>
  );
}

export function UltrasonicHcSr04Graphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);

  const materials = usePcbMaterials();

  // Authentic HC-SR04 proportions (45 × 20mm PCB, 16mm cans, 26mm c-to-c, 2.54mm header pitch)
  const pcbW = sz;
  const pcbH = Math.min(sy, sz / 2.25);
  const pcbT = Math.min(sx * 0.14, pcbH * 0.09);
  const pcbCenterY = sy > pcbH * 1.05 ? sy * 0.5 - pcbH * 0.5 : 0;
  const pcbBottomY = pcbCenterY - pcbH * 0.5;
  const pcbX = -sx * 0.36;
  const pcbFrontX = pcbX + pcbT * 0.5;
  const pcbBackX = pcbX - pcbT * 0.5;

  const barrelRadius = pcbH * 0.402;
  const barrelLength = Math.min(sx * 0.84, pcbH * 0.625);
  const zSpread = pcbW * 0.289;

  // 4-pin right-angle header exiting straight downward (-Y) along the bottom edge
  const pinPitch = pcbW * (2.54 / 45);
  const padYRatio = -0.415;
  const padY = pcbCenterY + pcbH * padYRatio;

  const holeZRatio = 0.452;
  const holeYRatio = 0.395;
  const holeRadiusRatio = 0.046;
  const holeRadius = pcbH * holeRadiusRatio;

  const layout = useMemo<BoardLayout>(
    () => ({
      pcbW,
      pcbH,
      zSpread,
      barrelRadius,
      pinPitch,
      padYRatio,
      holeZRatio,
      holeYRatio,
      holeRadiusRatio,
    }),
    [pcbW, pcbH, zSpread, barrelRadius, pinPitch],
  );

  // FR-4 PCB body shape with tiny milled corners and 4 real through-holes
  const { pcbBodyGeo, pcbFaceGeo } = useMemo(() => {
    const hw = pcbW * 0.5;
    const hh = pcbH * 0.5;
    const cr = pcbH * 0.025;

    const shape = new THREE.Shape();
    shape.moveTo(-hw + cr, -hh);
    shape.lineTo(hw - cr, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    shape.lineTo(hw, hh - cr);
    shape.quadraticCurveTo(hw, hh, hw - cr, hh);
    shape.lineTo(-hw + cr, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    shape.lineTo(-hw, -hh + cr);
    shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

    for (const szDir of [-1, 1]) {
      for (const syDir of [-1, 1]) {
        const hole = new THREE.Path();
        hole.absarc(
          szDir * holeZRatio * pcbW,
          syDir * holeYRatio * pcbH,
          holeRadius,
          0,
          Math.PI * 2,
          true,
        );
        shape.holes.push(hole);
      }
    }

    const body = new THREE.ExtrudeGeometry(shape, {
      depth: pcbT,
      bevelEnabled: false,
      curveSegments: 16,
    });
    body.translate(0, 0, -pcbT * 0.5);
    body.computeVertexNormals();

    const face = new THREE.ShapeGeometry(shape, 16);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) + hw) / pcbW, (uv.getY(i) + hh) / pcbH);
    }
    uv.needsUpdate = true;

    return { pcbBodyGeo: body, pcbFaceGeo: face };
  }, [pcbW, pcbH, pcbT, holeRadius]);

  // Spun aluminum transducer can with wide flat-chamfered bezel (inner aperture ≈ 0.76r)
  const barrelGeometry = useMemo(() => {
    const r = barrelRadius;
    const len = barrelLength;
    const pts = [
      new THREE.Vector2(r * 0.88, 0),
      new THREE.Vector2(r * 1.015, 0),
      new THREE.Vector2(r * 1.022, len * 0.045),
      new THREE.Vector2(r * 0.996, len * 0.08),
      new THREE.Vector2(r * 0.996, len * 0.925),
      new THREE.Vector2(r * 0.978, len * 0.98),
      new THREE.Vector2(r * 0.935, len),
      new THREE.Vector2(r * 0.805, len),
      new THREE.Vector2(r * 0.768, len * 0.985),
      new THREE.Vector2(r * 0.748, len * 0.945),
      new THREE.Vector2(r * 0.745, len * 0.86),
    ];
    const geo = new THREE.LatheGeometry(pts, 64);
    geo.computeVertexNormals();
    return geo;
  }, [barrelRadius, barrelLength]);

  // Gleaming internal silver domed piezo diaphragm visible through the black mesh
  const diaphragmGeometry = useMemo(() => {
    const r = barrelRadius;
    const len = barrelLength;
    const pts: THREE.Vector2[] = [];
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // outer edge -> apex so normals face forward (+X)
      const rad = THREE.MathUtils.lerp(r * 0.49, 0.0005 * r, t);
      const y = len * 0.685 + len * 0.145 * Math.pow(Math.sin(t * Math.PI * 0.5), 1.35);
      pts.push(new THREE.Vector2(rad, y));
    }
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, [barrelRadius, barrelLength]);

  // Chamfered square cell for the 2.54mm black breakaway right-angle pin header
  const headerCellSizeX = pinPitch * 0.94;
  const headerCellWidthZ = pinPitch * 0.95;
  const headerCellH = pcbH * 0.125;
  const headerCellGeo = useMemo(() => {
    const hx = headerCellSizeX * 0.5;
    const hz = headerCellWidthZ * 0.5;
    const ch = Math.min(hx, hz) * 0.28;

    const s = new THREE.Shape();
    s.moveTo(-hx + ch, -hz);
    s.lineTo(hx - ch, -hz);
    s.lineTo(hx, -hz + ch);
    s.lineTo(hx, hz - ch);
    s.lineTo(hx - ch, hz);
    s.lineTo(-hx + ch, hz);
    s.lineTo(-hx, hz - ch);
    s.lineTo(-hx, -hz + ch);
    s.closePath();

    const bevel = Math.min(ch * 0.35, headerCellH * 0.08);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.0002, headerCellH - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.5,
      bevelSegments: 2,
    });
    // Orient extrusion axis along Y
    geo.rotateX(Math.PI / 2);
    geo.translate(0, headerCellH * 0.5 - bevel, 0);
    geo.computeVertexNormals();
    return geo;
  }, [headerCellSizeX, headerCellWidthZ, headerCellH]);

  const aluTex = useMemo(() => createSpunAluminumTextures(), []);
  const meshTex = useMemo(() => createBlackWireMeshTextures(), []);
  const frontPcbTex = useMemo(() => createFrontPcbTexture(layout), [layout]);
  const backPcbTex = useMemo(() => createBackPcbTexture(layout), [layout]);

  const fr4EdgeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#7f8c96",
        metalness: 0.04,
        roughness: 0.78,
      }),
    [],
  );

  const frontPcbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: frontPcbTex ?? null,
        metalness: 0.1,
        roughness: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [frontPcbTex],
  );

  const backPcbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: backPcbTex ?? null,
        metalness: 0.1,
        roughness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [backPcbTex],
  );

  const spunAluminumMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e2e7ed",
        metalness: 0.9,
        roughness: 0.25,
        map: aluTex?.map ?? null,
        bumpMap: aluTex?.bumpMap ?? null,
        bumpScale: barrelRadius * 0.008,
      }),
    [aluTex, barrelRadius],
  );

  const diaphragmSilverMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e8edf2",
        metalness: 0.86,
        roughness: 0.26,
      }),
    [],
  );

  const blackWireMeshMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: meshTex?.map ?? null,
        bumpMap: meshTex?.bumpMap ?? null,
        bumpScale: barrelRadius * 0.014,
        metalness: 0.25,
        roughness: 0.62,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
      }),
    [meshTex, barrelRadius],
  );

  const darkCavityMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#090b0f",
        metalness: 0.04,
        roughness: 0.96,
      }),
    [],
  );

  const darkWallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#0b0d12",
        metalness: 0.05,
        roughness: 0.95,
        side: THREE.BackSide,
      }),
    [],
  );

  const headerPlasticMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#15171c",
        metalness: 0.06,
        roughness: 0.48,
      }),
    [],
  );

  const icBodyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#171a20",
        metalness: 0.06,
        roughness: 0.62,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      pcbBodyGeo.dispose();
      pcbFaceGeo.dispose();
    };
  }, [pcbBodyGeo, pcbFaceGeo]);

  useEffect(() => {
    return () => {
      barrelGeometry.dispose();
    };
  }, [barrelGeometry]);

  useEffect(() => {
    return () => {
      diaphragmGeometry.dispose();
    };
  }, [diaphragmGeometry]);

  useEffect(() => {
    return () => {
      headerCellGeo.dispose();
    };
  }, [headerCellGeo]);

  useEffect(() => {
    return () => {
      aluTex?.map.dispose();
      aluTex?.bumpMap.dispose();
    };
  }, [aluTex]);

  useEffect(() => {
    return () => {
      meshTex?.map.dispose();
      meshTex?.bumpMap.dispose();
    };
  }, [meshTex]);

  useEffect(() => {
    return () => {
      frontPcbTex?.dispose();
    };
  }, [frontPcbTex]);

  useEffect(() => {
    return () => {
      backPcbTex?.dispose();
    };
  }, [backPcbTex]);

  useEffect(() => {
    return () => {
      fr4EdgeMat.dispose();
      frontPcbMat.dispose();
      backPcbMat.dispose();
      spunAluminumMat.dispose();
      diaphragmSilverMat.dispose();
      blackWireMeshMat.dispose();
      darkCavityMat.dispose();
      darkWallMat.dispose();
      headerPlasticMat.dispose();
      icBodyMat.dispose();
    };
  }, [
    fr4EdgeMat,
    frontPcbMat,
    backPcbMat,
    spunAluminumMat,
    diaphragmSilverMat,
    blackWireMeshMat,
    darkCavityMat,
    darkWallMat,
    headerPlasticMat,
    icBodyMat,
  ]);

  const pinW = pinPitch * 0.255;
  const housingTopY = pcbBottomY + pcbH * 0.04;
  const housingCenterY = housingTopY - headerCellH * 0.5;
  const housingCenterX = pcbFrontX + headerCellSizeX * 0.52;
  const pinBottomY = housingTopY - headerCellH - pcbH * 0.3;
  const pinTipH = pinW * 0.9;
  const lowerPinLen = Math.max(0.0005, padY - pinBottomY);
  const stemBackX = pcbBackX - pcbT * 0.36;
  const stemLen = housingCenterX - stemBackX;

  const smdLen = pcbW * 0.046;
  const smdWid = pcbH * 0.056;
  const smdH = sx * 0.036;

  return (
    <group>
      {/* 1. Milled FR-4 core PCB with real punched corner holes */}
      <mesh
        position={[pcbX, pcbCenterY, 0]}
        rotation={[0, Math.PI / 2, 0]}
        geometry={pcbBodyGeo}
        material={fr4EdgeMat}
        castShadow
        receiveShadow
      />

      {/* Glossy blue front (+X) solder mask with traces, vias, and silkscreen */}
      <mesh
        position={[pcbFrontX + pcbT * 0.012, pcbCenterY, 0]}
        rotation={[0, Math.PI / 2, 0]}
        geometry={pcbFaceGeo}
        material={frontPcbMat}
        receiveShadow
      />

      {/* Glossy blue back (-X) solder mask */}
      <mesh
        position={[pcbBackX - pcbT * 0.012, pcbCenterY, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        geometry={pcbFaceGeo}
        material={backPcbMat}
        receiveShadow
      />

      {/* Plated metal inner sleeves inside the 4 corner mounting holes */}
      {([-1, 1] as const).map((szDir) =>
        ([-1, 1] as const).map((syDir) => (
          <mesh
            key={`hole-liner-${szDir}-${syDir}`}
            position={[
              pcbX,
              pcbCenterY + syDir * holeYRatio * pcbH,
              szDir * holeZRatio * pcbW,
            ]}
            rotation={[0, 0, Math.PI / 2]}
            material={materials.silver}
          >
            <cylinderGeometry
              args={[holeRadius * 1.01, holeRadius * 1.01, pcbT * 1.01, 24, 1, true]}
            />
          </mesh>
        )),
      )}

      {/* 2. Dual 16mm Spun-Aluminum Transducers (T on +Z, R on -Z) */}
      {([-1, 1] as const).map((dir) => (
        <group key={dir} position={[pcbFrontX, pcbCenterY, dir * zSpread]}>
          {/* Thick flat-beveled aluminum shell */}
          <mesh
            geometry={barrelGeometry}
            rotation={[0, 0, -Math.PI / 2]}
            material={spunAluminumMat}
            castShadow
            receiveShadow
          />

          {/* Deep matte-black inner wall lining behind bezel lip */}
          <mesh
            position={[barrelLength * 0.805, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            material={darkWallMat}
          >
            <cylinderGeometry
              args={[
                barrelRadius * 0.745,
                barrelRadius * 0.745,
                barrelLength * 0.285,
                48,
                1,
                true,
              ]}
            />
          </mesh>

          {/* Dark matte acoustic baffle floor */}
          <mesh
            position={[barrelLength * 0.68, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={darkCavityMat}
          >
            <circleGeometry args={[barrelRadius * 0.748, 48]} />
          </mesh>

          {/* Bright silver domed piezo diaphragm visible through the black mesh center */}
          <mesh
            geometry={diaphragmGeometry}
            rotation={[0, 0, -Math.PI / 2]}
            material={diaphragmSilverMat}
          />

          {/* Fine black woven wire mesh grille slightly recessed inside front lip */}
          <mesh
            position={[barrelLength * 0.942, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={blackWireMeshMat}
            castShadow
          >
            <circleGeometry args={[barrelRadius * 0.752, 48]} />
          </mesh>

          {/* Matte-black retaining edge ring sealing mesh into aluminum recess */}
          <mesh
            position={[barrelLength * 0.944, 0, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={darkCavityMat}
          >
            <torusGeometry
              args={[barrelRadius * 0.746, barrelRadius * 0.015, 10, 48]}
            />
          </mesh>

          {/* Rear transducer terminal pins & conical solder fillets */}
          {([-1, 1] as const).map((py) => (
            <group
              key={py}
              position={[-pcbT, py * pcbH * 0.28, 0]}
            >
              <mesh rotation={[0, 0, Math.PI / 2]} material={materials.silver}>
                <cylinderGeometry
                  args={[
                    barrelRadius * 0.068,
                    barrelRadius * 0.135,
                    pcbT * 0.65,
                    20,
                  ]}
                />
              </mesh>
              <mesh
                position={[-pcbT * 0.45, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
                material={materials.silver}
              >
                <cylinderGeometry
                  args={[
                    barrelRadius * 0.032,
                    barrelRadius * 0.032,
                    pcbT * 0.75,
                    12,
                  ]}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* 3. Right-Angle 4-Pin Header pointing straight downward (-Y) */}
      <group>
        {/* Connecting black plastic bridge core between adjacent cells */}
        <mesh
          position={[housingCenterX, housingCenterY, 0]}
          material={headerPlasticMat}
        >
          <boxGeometry
            args={[headerCellSizeX * 0.72, headerCellH * 0.72, pinPitch * 3.1]}
          />
        </mesh>

        {[0, 1, 2, 3].map((idx) => {
          const pz = (1.5 - idx) * pinPitch;
          return (
            <group key={idx} position={[0, 0, pz]}>
              {/* Chamfered molded black spacer cell */}
              <mesh
                position={[housingCenterX, housingCenterY, 0]}
                geometry={headerCellGeo}
                material={headerPlasticMat}
                castShadow
                receiveShadow
              />

              {/* Horizontal pin stem passing through PCB pad */}
              <mesh
                position={[stemBackX + stemLen * 0.5, padY, 0]}
                material={materials.silver}
                castShadow
              >
                <boxGeometry args={[stemLen, pinW, pinW]} />
              </mesh>

              {/* Rounded 90° bend elbow on front face */}
              <mesh
                position={[housingCenterX, padY, 0]}
                material={materials.silver}
              >
                <sphereGeometry args={[pinW * 0.58, 12, 12]} />
              </mesh>

              {/* Conical front & rear solder joints */}
              <mesh
                position={[pcbFrontX + pcbT * 0.16, padY, 0]}
                rotation={[0, 0, -Math.PI / 2]}
                material={materials.silver}
              >
                <cylinderGeometry
                  args={[pinW * 0.62, pinW * 1.45, pcbT * 0.34, 16]}
                />
              </mesh>
              <mesh
                position={[pcbBackX - pcbT * 0.16, padY, 0]}
                rotation={[0, 0, Math.PI / 2]}
                material={materials.silver}
              >
                <cylinderGeometry
                  args={[pinW * 0.62, pinW * 1.45, pcbT * 0.34, 16]}
                />
              </mesh>

              {/* Straight downward square silver header pin */}
              <mesh
                position={[housingCenterX, padY - lowerPinLen * 0.5, 0]}
                material={materials.silver}
                castShadow
              >
                <boxGeometry args={[pinW, lowerPinLen, pinW]} />
              </mesh>

              {/* Square-aligned pyramid tip */}
              <mesh
                position={[housingCenterX, pinBottomY - pinTipH * 0.5, 0]}
                rotation={[Math.PI, Math.PI / 4, 0]}
                material={materials.silver}
              >
                <coneGeometry args={[pinW * 0.7071, pinTipH, 4]} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* 4. Rear (-X) SMD Electronics */}
      <group position={[pcbBackX, pcbCenterY, 0]}>
        <SoicPackage
          position={[0, pcbH * 0.03, pcbW * 0.289]}
          widthZ={pcbW * 0.185}
          heightY={pcbH * 0.2}
          depthX={sx * 0.075}
          leadsPerSide={7}
          leadMat={materials.silver}
          bodyMat={icBodyMat}
        />
        <SoicPackage
          position={[0, pcbH * 0.06, 0]}
          widthZ={pcbW * 0.185}
          heightY={pcbH * 0.2}
          depthX={sx * 0.075}
          leadsPerSide={7}
          leadMat={materials.silver}
          bodyMat={icBodyMat}
        />
        <SoicPackage
          position={[0, pcbH * 0.03, -pcbW * 0.289]}
          widthZ={pcbW * 0.185}
          heightY={pcbH * 0.2}
          depthX={sx * 0.075}
          leadsPerSide={8}
          leadMat={materials.silver}
          bodyMat={icBodyMat}
        />

        {[
          { z: 0.145, y: 0.18, cap: true, vert: true },
          { z: 0.145, y: -0.02, cap: false, vert: true },
          { z: 0.145, y: -0.2, cap: false, vert: false },
          { z: -0.145, y: 0.18, cap: true, vert: true },
          { z: -0.145, y: -0.02, cap: false, vert: true },
          { z: -0.145, y: -0.2, cap: true, vert: false },
          { z: 0.055, y: -0.18, cap: false, vert: false },
          { z: -0.055, y: -0.18, cap: false, vert: false },
          { z: 0.255, y: -0.21, cap: true, vert: false },
          { z: -0.255, y: -0.21, cap: false, vert: false },
          { z: 0.34, y: -0.21, cap: false, vert: false },
          { z: -0.34, y: -0.21, cap: true, vert: false },
          { z: 0.06, y: 0.28, cap: true, vert: false },
          { z: -0.06, y: 0.28, cap: false, vert: false },
        ].map((p, idx) => (
          <SmdPassive
            key={idx}
            position={[0, pcbH * p.y, pcbW * p.z]}
            length={smdLen}
            width={smdWid}
            height={smdH}
            vertical={p.vert}
            isCapacitor={p.cap}
            capMat={materials.silver}
          />
        ))}
      </group>
    </group>
  );
}