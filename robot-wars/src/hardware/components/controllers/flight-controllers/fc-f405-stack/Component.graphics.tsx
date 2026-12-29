import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

interface PcbMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
}

interface BoardMetrics {
  l: number;
  h: number;
  w: number;
  pcbT: number;
  gx: number;
  gz: number;
  cornerR: number;
  holeR: number;
}

function drawGoldPad(
  cCtx: CanvasRenderingContext2D,
  rCtx: CanvasRenderingContext2D,
  mCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pw: number,
  ph: number,
  withHole = false,
) {
  const rad = Math.min(pw, ph) * 0.25;
  const traceRoundRect = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.roundRect(cx - pw * 0.5, cy - ph * 0.5, pw, ph, rad);
  };

  cCtx.fillStyle = "#d9b45a";
  traceRoundRect(cCtx);
  cCtx.fill();

  // Polished gold ENIG roughness (~0.24) & metalness (~0.94)
  rCtx.fillStyle = "#3d3d3d";
  traceRoundRect(rCtx);
  rCtx.fill();

  mCtx.fillStyle = "#f0f0f0";
  traceRoundRect(mCtx);
  mCtx.fill();

  if (withHole) {
    const hr = Math.min(pw, ph) * 0.26;
    cCtx.fillStyle = "#080a0d";
    cCtx.beginPath();
    cCtx.arc(cx, cy, hr, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = "#e0e0e0";
    rCtx.beginPath();
    rCtx.arc(cx, cy, hr, 0, Math.PI * 2);
    rCtx.fill();

    mCtx.fillStyle = "#121212";
    mCtx.beginPath();
    mCtx.arc(cx, cy, hr, 0, Math.PI * 2);
    mCtx.fill();
  }
}

function drawSilkText(
  cCtx: CanvasRenderingContext2D,
  rCtx: CanvasRenderingContext2D,
  mCtx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color = "#eef2f6",
  align: CanvasTextAlign = "center",
  angle = 0,
) {
  const apply = (ctx: CanvasRenderingContext2D, fill: string) => {
    ctx.save();
    ctx.translate(x, y);
    if (angle !== 0) ctx.rotate(angle);
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = fill;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  apply(cCtx, color);
  apply(rCtx, "#d6d6d6"); // Matte silkscreen ink
  apply(mCtx, "#000000"); // Non-metallic
}

function drawVia(
  cCtx: CanvasRenderingContext2D,
  rCtx: CanvasRenderingContext2D,
  mCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
) {
  cCtx.fillStyle = "#b89a56";
  cCtx.beginPath();
  cCtx.arc(x, y, r, 0, Math.PI * 2);
  cCtx.fill();

  rCtx.fillStyle = "#525252";
  rCtx.beginPath();
  rCtx.arc(x, y, r, 0, Math.PI * 2);
  rCtx.fill();

  mCtx.fillStyle = "#d8d8d8";
  mCtx.beginPath();
  mCtx.arc(x, y, r, 0, Math.PI * 2);
  mCtx.fill();

  cCtx.fillStyle = "#090b0f";
  cCtx.beginPath();
  cCtx.arc(x, y, r * 0.48, 0, Math.PI * 2);
  cCtx.fill();

  mCtx.fillStyle = "#0a0a0a";
  mCtx.beginPath();
  mCtx.arc(x, y, r * 0.48, 0, Math.PI * 2);
  mCtx.fill();
}

function createPcbTextures(
  side: "top" | "bottom",
  metrics: BoardMetrics,
): PcbMapSet | null {
  if (typeof document === "undefined") return null;

  const cw = 1024;
  const ch = Math.max(256, Math.round(cw * (metrics.w / metrics.l)));

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = cw;
  colorCanvas.height = ch;
  const cCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = cw;
  roughCanvas.height = ch;
  const rCtx = roughCanvas.getContext("2d");

  const metalCanvas = document.createElement("canvas");
  metalCanvas.width = cw;
  metalCanvas.height = ch;
  const mCtx = metalCanvas.getContext("2d");

  if (!cCtx || !rCtx || !mCtx) return null;

  // Base matte-black FR-4 solder mask (roughness ~0.64, metalness ~0.06)
  cCtx.fillStyle = "#14181f";
  cCtx.fillRect(0, 0, cw, ch);

  rCtx.fillStyle = "#a3a3a3";
  rCtx.fillRect(0, 0, cw, ch);

  mCtx.fillStyle = "#101010";
  mCtx.fillRect(0, 0, cw, ch);

  // Subtle FR-4 weave micro-texture
  cCtx.fillStyle = "rgba(255,255,255,0.015)";
  for (let i = 0; i < cw; i += 8) {
    cCtx.fillRect(i, 0, 2, ch);
  }
  for (let j = 0; j < ch; j += 8) {
    cCtx.fillRect(0, j, cw, 2);
  }

  // Coordinate mappers matching exact Three.js Plane/ShapeGeometry UV orientation:
  // Top face rotated [-PI/2, 0, 0]: u=0->-X, u=1->+X, v=1(y=0)->-Z, v=0(y=ch)->+Z
  // Bottom face rotated [+PI/2, 0, 0]: u=0->-X, u=1->+X, v=1(y=0)->+Z, v=0(y=ch)->-Z
  const px = (xr: number) => (xr + 0.5) * cw;
  const pz = (zr: number) =>
    side === "top" ? (zr + 0.5) * ch : (0.5 - zr) * ch;

  // Ground-pour copper planes beneath matte black solder mask
  const drawCopperZone = (x0: number, z0: number, x1: number, z1: number) => {
    const x = Math.min(px(x0), px(x1));
    const y = Math.min(pz(z0), pz(z1));
    const rw = Math.abs(px(x1) - px(x0));
    const rh = Math.abs(pz(z1) - pz(z0));

    cCtx.fillStyle = "#1c222c";
    cCtx.fillRect(x, y, rw, rh);
    rCtx.fillStyle = "#767676";
    rCtx.fillRect(x, y, rw, rh);
    mCtx.fillStyle = "#262626";
    mCtx.fillRect(x, y, rw, rh);
  };

  drawCopperZone(-0.34, -0.32, 0.34, 0.32);

  // Thin routed signal traces under solder mask
  const drawTrace = (points: [number, number][], widthPx = 4) => {
    const trace = (ctx: CanvasRenderingContext2D, stroke: string) => {
      ctx.beginPath();
      points.forEach(([xr, zr], idx) => {
        if (idx === 0) ctx.moveTo(px(xr), pz(zr));
        else ctx.lineTo(px(xr), pz(zr));
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = widthPx;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    trace(cCtx, "#252e3b");
    trace(rCtx, "#626262");
    trace(mCtx, "#2f2f2f");
  };

  const gxR = metrics.gx / metrics.l;
  const gzR = metrics.gz / metrics.w;
  const holeRRatio = metrics.holeR / metrics.l;

  // Gold plated annular rings surrounding the 4 corner mounting holes
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = px(sx * gxR);
      const cy = pz(sz * gzR);
      const outerR = holeRRatio * cw * 1.24;

      cCtx.fillStyle = "#c9a452";
      cCtx.beginPath();
      cCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
      cCtx.fill();

      rCtx.fillStyle = "#484848";
      rCtx.beginPath();
      rCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
      rCtx.fill();

      mCtx.fillStyle = "#e8e8e8";
      mCtx.beginPath();
      mCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
      mCtx.fill();
    }
  }

  if (side === "top") {
    // Signal fanout traces from MCU toward all 4 board edges
    for (let i = -3; i <= 3; i++) {
      drawTrace(
        [
          [0.14, i * 0.032],
          [0.24, i * 0.032],
          [0.31, i * 0.028],
        ],
        3.5,
      );
      drawTrace(
        [
          [-0.14, i * 0.028],
          [-0.24, i * 0.028],
          [-0.31, i * 0.02],
        ],
        3.5,
      );
      drawTrace(
        [
          [i * 0.03, 0.14],
          [i * 0.03, 0.28],
          [i * 0.034 - 0.02, 0.36],
        ],
        3.5,
      );
      drawTrace(
        [
          [i * 0.03, -0.14],
          [i * 0.03, -0.27],
          [i * 0.034 + 0.03, -0.36],
        ],
        3.5,
      );
    }

    // Scattered PCB vias
    [
      [-0.17, -0.16],
      [-0.18, 0.15],
      [0.16, 0.14],
      [0.17, -0.15],
      [-0.31, 0.16],
      [-0.31, -0.16],
      [0.32, 0.16],
      [0.32, -0.16],
      [-0.08, -0.22],
      [0.08, -0.22],
      [-0.08, 0.22],
      [0.08, 0.22],
      [0.28, 0.31],
      [-0.29, -0.31],
      [0.14, 0.29],
      [-0.14, -0.29],
    ].forEach(([vx, vz]) => drawVia(cCtx, rCtx, mCtx, px(vx), pz(vz), 7.5));

    // Crisp amber-gold forward chevron nose arrow pointing +X
    const drawChevron = (xTip: number, halfH: number, strokeW: number) => {
      cCtx.beginPath();
      cCtx.moveTo(px(xTip - 0.055), pz(-halfH));
      cCtx.lineTo(px(xTip), pz(0));
      cCtx.lineTo(px(xTip - 0.055), pz(halfH));
      cCtx.strokeStyle = "#f59e0b";
      cCtx.lineWidth = strokeW;
      cCtx.lineCap = "round";
      cCtx.lineJoin = "round";
      cCtx.stroke();

      rCtx.beginPath();
      rCtx.moveTo(px(xTip - 0.055), pz(-halfH));
      rCtx.lineTo(px(xTip), pz(0));
      rCtx.lineTo(px(xTip - 0.055), pz(halfH));
      rCtx.strokeStyle = "#888888";
      rCtx.lineWidth = strokeW;
      rCtx.stroke();

      mCtx.beginPath();
      mCtx.moveTo(px(xTip - 0.055), pz(-halfH));
      mCtx.lineTo(px(xTip), pz(0));
      mCtx.lineTo(px(xTip - 0.055), pz(halfH));
      mCtx.strokeStyle = "#000000";
      mCtx.lineWidth = strokeW;
      mCtx.stroke();
    };
    drawChevron(0.28, 0.068, 12);
    drawChevron(0.242, 0.048, 8.5);
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "FWD",
      px(0.184),
      pz(0),
      "700 18px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#f59e0b",
      "center",
      Math.PI / 2,
    );

    // MCU silkscreen outline & pin-1 dot
    cCtx.strokeStyle = "rgba(238,242,246,0.7)";
    cCtx.lineWidth = 3;
    cCtx.strokeRect(px(-0.15), pz(-0.15), cw * 0.3, ch * 0.3);
    cCtx.fillStyle = "#eef2f6";
    cCtx.beginPath();
    cCtx.arc(px(-0.168), pz(-0.152), 5.5, 0, Math.PI * 2);
    cCtx.fill();

    // Peripheral edge ENIG gold solder pads (clear of sockets & grommets)
    const topPosPads: { xr: number; label: string }[] = [
      { xr: -0.275, label: "5V" },
      { xr: -0.215, label: "G" },
      { xr: 0.155, label: "T2" },
      { xr: 0.215, label: "R2" },
      { xr: 0.275, label: "LED" },
    ];
    topPosPads.forEach((p) => {
      drawGoldPad(cCtx, rCtx, mCtx, px(p.xr), pz(0.452), cw * 0.042, ch * 0.062, true);
      drawSilkText(
        cCtx,
        rCtx,
        mCtx,
        p.label,
        px(p.xr),
        pz(0.398),
        "700 15px ui-monospace, SFMono-Regular, Menlo, monospace",
      );
    });

    const topNegPads: { xr: number; label: string }[] = [
      { xr: -0.275, label: "B-" },
      { xr: -0.215, label: "B+" },
      { xr: -0.155, label: "T3" },
      { xr: 0.215, label: "R3" },
      { xr: 0.275, label: "G" },
    ];
    topNegPads.forEach((p) => {
      drawGoldPad(cCtx, rCtx, mCtx, px(p.xr), pz(-0.452), cw * 0.042, ch * 0.062, true);
      drawSilkText(
        cCtx,
        rCtx,
        mCtx,
        p.label,
        px(p.xr),
        pz(-0.398),
        "700 15px ui-monospace, SFMono-Regular, Menlo, monospace",
      );
    });

    // Component designator labels
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "F405",
      px(0.365),
      pz(0.24),
      "700 28px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#f1f5f9",
      "center",
      Math.PI / 2,
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "HD",
      px(0.42),
      pz(0.24),
      "700 18px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#38bdf8",
      "center",
      Math.PI / 2,
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "BOOT",
      px(-0.23),
      pz(-0.128),
      "700 15px ui-monospace, SFMono-Regular, Menlo, monospace",
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "BARO",
      px(-0.22),
      pz(-0.282),
      "700 14px ui-monospace, SFMono-Regular, Menlo, monospace",
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "GYRO",
      px(0.21),
      pz(-0.292),
      "700 14px ui-monospace, SFMono-Regular, Menlo, monospace",
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "FLASH",
      px(-0.245),
      pz(0.302),
      "700 14px ui-monospace, SFMono-Regular, Menlo, monospace",
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "ESC",
      px(0.282),
      pz(0),
      "700 14px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#cbd5e1",
      "center",
      Math.PI / 2,
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "5V  3V  ST  TX",
      px(0.435),
      pz(-0.245),
      "700 12px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#cbd5e1",
      "center",
      Math.PI / 2,
    );
  } else {
    // Bottom face power & motor bus traces
    for (let i = -3; i <= 3; i++) {
      drawTrace(
        [
          [-0.36, i * 0.04],
          [0.18, i * 0.04],
          [0.42, i * 0.055],
        ],
        6,
      );
    }

    // Large gold ENIG pads along ESC/Battery edge (+X)
    const escPads = [
      { zr: -0.26, label: "M4" },
      { zr: -0.175, label: "M3" },
      { zr: -0.09, label: "M2" },
      { zr: 0, label: "M1" },
      { zr: 0.09, label: "CUR" },
      { zr: 0.175, label: "GND" },
      { zr: 0.26, label: "BAT+" },
    ];
    escPads.forEach((p) => {
      drawGoldPad(cCtx, rCtx, mCtx, px(0.44), pz(p.zr), cw * 0.068, ch * 0.052, false);
      drawSilkText(
        cCtx,
        rCtx,
        mCtx,
        p.label,
        px(0.355),
        pz(p.zr),
        "700 16px ui-monospace, SFMono-Regular, Menlo, monospace",
        "#eef2f6",
        "right",
      );
    });

    // Edge pads mirroring top side along +Z / -Z
    const sidePadsBot = ["5V", "G", "9V", "TX1", "RX1", "TX4", "RX4"];
    sidePadsBot.forEach((label, idx) => {
      const xr = -0.27 + idx * 0.09;
      drawGoldPad(cCtx, rCtx, mCtx, px(xr), pz(0.452), cw * 0.042, ch * 0.062, true);
      drawSilkText(
        cCtx,
        rCtx,
        mCtx,
        label,
        px(xr),
        pz(0.39),
        "700 13px ui-monospace, SFMono-Regular, Menlo, monospace",
      );
    });

    const sidePadsTop = ["SDA", "SCL", "SBUS", "CAM", "VTX", "RSSI"];
    sidePadsTop.forEach((label, idx) => {
      const xr = -0.25 + idx * 0.1;
      drawGoldPad(cCtx, rCtx, mCtx, px(xr), pz(-0.452), cw * 0.042, ch * 0.062, true);
      drawSilkText(
        cCtx,
        rCtx,
        mCtx,
        label,
        px(xr),
        pz(-0.39),
        "700 13px ui-monospace, SFMono-Regular, Menlo, monospace",
      );
    });

    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "F405 FLIGHT CONTROLLER",
      px(-0.04),
      pz(-0.27),
      "700 22px ui-monospace, SFMono-Regular, Menlo, monospace",
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "30.5×30.5mm   •   3-6S LiPo",
      px(-0.04),
      pz(-0.215),
      "600 16px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#94a3b8",
    );
    drawSilkText(
      cCtx,
      rCtx,
      mCtx,
      "◄ MICRO SD",
      px(-0.33),
      pz(0.02),
      "700 17px ui-monospace, SFMono-Regular, Menlo, monospace",
      "#cbd5e1",
      "center",
      Math.PI / 2,
    );
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.anisotropy = 4;

  return { map, roughnessMap, metalnessMap };
}

function createMcuLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#191d24";
  ctx.fillRect(0, 0, size, size);

  // Subtle molded chamfer frame
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Pin-1 recessed corner dimple
  ctx.fillStyle = "#0b0d11";
  ctx.beginPath();
  ctx.arc(36, 36, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(180,192,210,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Laser-etched chip marking
  ctx.fillStyle = "rgba(205,213,225,0.72)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "italic 800 38px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("ST", size * 0.5, size * 0.34);

  ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("STM32F405", size * 0.5, size * 0.56);
  ctx.fillText("RGT6", size * 0.5, size * 0.7);

  ctx.fillStyle = "rgba(165,175,190,0.52)";
  ctx.font = "600 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("ARM  99V", size * 0.5, size * 0.84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createInductorTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#262930";
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "rgba(218,224,232,0.75)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 44px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("4R7", size * 0.5, size * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface JstShSocketProps {
  position: [number, number, number];
  rotationY?: number;
  pinCount: number;
  height: number;
  pitch: number;
  depth: number;
  preview: boolean;
  opacity: number;
}

function JstShSocket({
  position,
  rotationY = 0,
  pinCount,
  height,
  pitch,
  depth,
  preview,
  opacity,
}: JstShSocketProps) {
  const innerW = (pinCount - 1) * pitch + pitch * 1.15;
  const wallT = Math.max(pitch * 0.34, depth * 0.14);
  const outerW = innerW + wallT * 2;
  const pinH = height * 0.48;
  const pinSize = pitch * 0.24;

  const pinOffsets = useMemo(
    () =>
      Array.from(
        { length: pinCount },
        (_, i) => (i - (pinCount - 1) * 0.5) * pitch,
      ),
    [pinCount, pitch],
  );

  // Local orientation: opening faces +X
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Bottom floor */}
      <mesh position={[0, wallT * 0.5, 0]} castShadow>
        <boxGeometry args={[depth, wallT, outerW]} />
        <meshStandardMaterial
          color="#ebe8df"
          roughness={0.5}
          metalness={0.02}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>
      {/* Top roof */}
      <mesh position={[0, height - wallT * 0.5, 0]} castShadow>
        <boxGeometry args={[depth, wallT, outerW]} />
        <meshStandardMaterial
          color="#ebe8df"
          roughness={0.5}
          metalness={0.02}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>
      {/* Back wall (-X) */}
      <mesh position={[-depth * 0.5 + wallT * 0.5, height * 0.5, 0]}>
        <boxGeometry args={[wallT, height, outerW]} />
        <meshStandardMaterial
          color="#dfdcd2"
          roughness={0.55}
          metalness={0.02}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>
      {/* Left & Right shroud side walls (±Z) */}
      {([-1, 1] as const).map((sz) => (
        <group key={sz}>
          <mesh
            position={[0, height * 0.5, sz * (outerW * 0.5 - wallT * 0.5)]}
            castShadow
          >
            <boxGeometry args={[depth, height, wallT]} />
            <meshStandardMaterial
              color="#ebe8df"
              roughness={0.5}
              metalness={0.02}
              transparent={preview}
              opacity={opacity}
              depthWrite={!preview}
            />
          </mesh>
          {/* Metallic side anchor solder tab */}
          <mesh
            position={[
              -depth * 0.14,
              wallT * 0.45,
              sz * (outerW * 0.5 + wallT * 0.35),
            ]}
          >
            <boxGeometry args={[depth * 0.42, wallT * 0.85, wallT * 0.9]} />
            <meshStandardMaterial
              color="#d4d9df"
              metalness={0.88}
              roughness={0.24}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        </group>
      ))}
      {/* Dark interior recess backdrop */}
      <mesh position={[-depth * 0.5 + wallT * 1.05, height * 0.5, 0]}>
        <boxGeometry args={[wallT * 0.18, height - wallT * 1.9, innerW]} />
        <meshStandardMaterial
          color="#16181e"
          roughness={0.95}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      {/* Individual brass/tin contact pins inside cavity + rear solder feet */}
      {pinOffsets.map((pz, idx) => (
        <group key={idx} position={[0, 0, pz]}>
          <mesh position={[depth * 0.08, height * 0.48, 0]}>
            <boxGeometry args={[depth * 0.62, pinSize * 0.9, pinSize]} />
            <meshStandardMaterial
              color="#e2c26e"
              metalness={0.92}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
          <mesh position={[-depth * 0.56, pinH * 0.12, 0]}>
            <boxGeometry args={[depth * 0.22, pinH * 0.22, pinSize * 1.25]} />
            <meshStandardMaterial
              color="#cfd5dc"
              metalness={0.9}
              roughness={0.25}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface SmdPassive3DProps {
  position: [number, number, number];
  len: number;
  wid: number;
  hgt: number;
  rotateY?: boolean;
  isCap?: boolean;
  preview: boolean;
  opacity: number;
}

function SmdPassive3D({
  position,
  len,
  wid,
  hgt,
  rotateY = false,
  isCap = false,
  preview,
  opacity,
}: SmdPassive3DProps) {
  const capL = len * 0.25;
  return (
    <group position={position} rotation={[0, rotateY ? Math.PI / 2 : 0, 0]}>
      <mesh position={[0, hgt * 0.5, 0]} castShadow>
        <boxGeometry args={[len * 0.54, hgt, wid]} />
        <meshStandardMaterial
          color={isCap ? "#ad7d4c" : "#181b21"}
          roughness={isCap ? 0.45 : 0.62}
          metalness={isCap ? 0.08 : 0.04}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>
      {([-1, 1] as const).map((end) => (
        <mesh
          key={end}
          position={[end * (len * 0.5 - capL * 0.5), hgt * 0.5, 0]}
        >
          <boxGeometry args={[capL, hgt * 1.03, wid * 1.03]} />
          <meshStandardMaterial
            color="#d0d6dc"
            metalness={0.9}
            roughness={0.24}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      ))}
    </group>
  );
}

export function FcF405StackGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.001, size[0]);
  const h = Math.max(0.001, size[1]);
  const w = Math.max(0.001, size[2]);
  const opacity = preview ? 0.55 : 1;

  // Authentic 36x36mm F405 proportions (~1.6mm FR-4, 30.5x30.5mm mounting pattern)
  const pcbT = Math.min(h * 0.24, Math.min(l, w) * 0.045);
  const topY = pcbT * 0.5;
  const botY = -pcbT * 0.5;

  const gx = l * (15.25 / 36);
  const gz = w * (15.25 / 36);
  const cornerR = Math.min(l * 0.5 - gx, w * 0.5 - gz);
  const holeR = Math.min(cornerR * 0.75, Math.min(l, w) * 0.057);

  const metrics = useMemo<BoardMetrics>(
    () => ({ l, h, w, pcbT, gx, gz, cornerR, holeR }),
    [l, h, w, pcbT, gx, gz, cornerR, holeR],
  );

  // Rounded-corner PCB outline with 4 real punched mounting holes
  const { pcbBodyGeo, pcbFaceGeo } = useMemo(() => {
    const hl = l * 0.5;
    const hw = w * 0.5;
    const r = cornerR;

    const shape = new THREE.Shape();
    shape.moveTo(-hl + r, -hw);
    shape.lineTo(hl - r, -hw);
    shape.quadraticCurveTo(hl, -hw, hl, -hw + r);
    shape.lineTo(hl, hw - r);
    shape.quadraticCurveTo(hl, hw, hl - r, hw);
    shape.lineTo(-hl + r, hw);
    shape.quadraticCurveTo(-hl, hw, -hl, hw - r);
    shape.lineTo(-hl, -hw + r);
    shape.quadraticCurveTo(-hl, -hw, -hl + r, -hw);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const hole = new THREE.Path();
        hole.absarc(sx * gx, sz * gz, holeR, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }

    const body = new THREE.ExtrudeGeometry(shape, {
      depth: pcbT,
      bevelEnabled: false,
      curveSegments: 20,
    });
    body.translate(0, 0, -pcbT * 0.5);
    body.computeVertexNormals();

    const face = new THREE.ShapeGeometry(shape, 20);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) + hl) / l, (uv.getY(i) + hw) / w);
    }
    uv.needsUpdate = true;

    return { pcbBodyGeo: body, pcbFaceGeo: face };
  }, [l, w, pcbT, gx, gz, cornerR, holeR]);

  // Lathe-profiled hourglass silicone soft-mount grommet with open M3 bore
  const grommetGeo = useMemo(() => {
    const rIn = holeR * 0.74;
    const rNeck = holeR * 0.99;
    const rFlange = Math.min(cornerR * 1.14, holeR * 1.54);
    const yHalf = h * 0.36;
    const ySeat = pcbT * 0.51;

    const pts = [
      new THREE.Vector2(rIn, -yHalf),
      new THREE.Vector2(rFlange * 0.88, -yHalf),
      new THREE.Vector2(rFlange, -yHalf * 0.82),
      new THREE.Vector2(rFlange, -ySeat * 1.15),
      new THREE.Vector2(rNeck, -ySeat),
      new THREE.Vector2(rNeck, ySeat),
      new THREE.Vector2(rFlange, ySeat * 1.15),
      new THREE.Vector2(rFlange, yHalf * 0.82),
      new THREE.Vector2(rFlange * 0.88, yHalf),
      new THREE.Vector2(rIn, yHalf),
      new THREE.Vector2(rIn, -yHalf),
    ];

    const geo = new THREE.LatheGeometry(pts, 32);
    geo.computeVertexNormals();
    return geo;
  }, [holeR, cornerR, h, pcbT]);

  // Hollow brushed stainless steel USB-C stadium receptacle shell
  const usbWidthZ = w * 0.25;
  const usbHeightY = Math.min(h * 0.4, w * 0.092);
  const usbDepthX = l * 0.205;
  const usbShellGeo = useMemo(() => {
    const createStadium = (
      totalW: number,
      totalH: number,
      clockwise: boolean,
    ) => {
      const p = clockwise ? new THREE.Path() : new THREE.Shape();
      const rad = totalH * 0.48;
      const straight = Math.max(0.0001, totalW * 0.5 - rad);

      if (!clockwise) {
        p.absarc(-straight, 0, rad, Math.PI * 0.5, Math.PI * 1.5, false);
        p.lineTo(straight, -rad);
        p.absarc(straight, 0, rad, Math.PI * 1.5, Math.PI * 2.5, false);
        p.closePath();
      } else {
        p.absarc(-straight, 0, rad, Math.PI * 1.5, Math.PI * 0.5, true);
        p.lineTo(straight, rad);
        p.absarc(straight, 0, rad, Math.PI * 0.5, -Math.PI * 0.5, true);
        p.closePath();
      }
      return p;
    };

    const wall = Math.max(usbHeightY * 0.13, 0.00025);
    const outer = createStadium(usbWidthZ, usbHeightY, false) as THREE.Shape;
    const inner = createStadium(
      usbWidthZ - wall * 2,
      usbHeightY - wall * 2,
      true,
    ) as THREE.Path;
    outer.holes.push(inner);

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: usbDepthX,
      bevelEnabled: true,
      bevelThickness: wall * 0.16,
      bevelSize: wall * 0.12,
      bevelSegments: 2,
      curveSegments: 20,
    });
    geo.translate(0, 0, -usbDepthX * 0.5);
    geo.rotateY(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, [usbWidthZ, usbHeightY, usbDepthX]);

  const topMaps = useMemo(() => createPcbTextures("top", metrics), [metrics]);
  const botMaps = useMemo(
    () => createPcbTextures("bottom", metrics),
    [metrics],
  );
  const mcuLabelTex = useMemo(() => createMcuLabelTexture(), []);
  const inductorTex = useMemo(() => createInductorTexture(), []);

  useEffect(() => {
    return () => {
      pcbBodyGeo.dispose();
      pcbFaceGeo.dispose();
    };
  }, [pcbBodyGeo, pcbFaceGeo]);

  useEffect(() => {
    return () => {
      grommetGeo.dispose();
    };
  }, [grommetGeo]);

  useEffect(() => {
    return () => {
      usbShellGeo.dispose();
    };
  }, [usbShellGeo]);

  useEffect(() => {
    return () => {
      topMaps?.map.dispose();
      topMaps?.roughnessMap.dispose();
      topMaps?.metalnessMap.dispose();
    };
  }, [topMaps]);

  useEffect(() => {
    return () => {
      botMaps?.map.dispose();
      botMaps?.roughnessMap.dispose();
      botMaps?.metalnessMap.dispose();
    };
  }, [botMaps]);

  useEffect(() => {
    return () => {
      mcuLabelTex?.dispose();
    };
  }, [mcuLabelTex]);

  useEffect(() => {
    return () => {
      inductorTex?.dispose();
    };
  }, [inductorTex]);

  // Component sizing constants
  const mcuW = l * 0.278;
  const mcuH = Math.min(h * 0.2, l * 0.045);
  const mcuPinPitch = (mcuW * 0.88) / 15;
  const mcuLeadOffsets = useMemo(
    () => Array.from({ length: 16 }, (_, i) => (i - 7.5) * mcuPinPitch),
    [mcuPinPitch],
  );

  const jstPitch = Math.min(w * 0.0285, l * 0.0285);
  const jstHeight = Math.min(h * 0.34, w * 0.082);
  const jstDepth = Math.min(l * 0.125, w * 0.125);

  const flashL = l * 0.135;
  const flashW = w * 0.108;
  const flashH = Math.min(h * 0.22, l * 0.048);

  const smdL = l * 0.045;
  const smdW = w * 0.025;
  const smdH = Math.min(h * 0.09, l * 0.022);

  const sdCardH = Math.min(h * 0.21, l * 0.048);

  const statusLeds: { zr: number; color: string; emissive: string }[] = [
    { zr: -0.285, color: "#22c55e", emissive: "#16a34a" }, // 5V Green
    { zr: -0.25, color: "#f59e0b", emissive: "#d97706" }, // 3.3V Amber
    { zr: -0.215, color: "#38bdf8", emissive: "#0284c7" }, // FC Status Blue
    { zr: -0.18, color: "#ef4444", emissive: "#dc2626" }, // Telemetry Red
  ];

  return (
    <group>
      {/* 1. Matte-black rounded FR-4 core PCB with real punched mounting holes */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={pcbBodyGeo}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={selected ? "#334155" : "#283038"}
          roughness={0.72}
          metalness={0.08}
          emissive={selected ? "#1d4ed8" : "#000000"}
          emissiveIntensity={selected ? 0.22 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>

      {/* Top (+Y) PBR decal (solder mask + copper traces + silkscreen + gold ENIG pads) */}
      <mesh
        position={[0, topY + pcbT * 0.012, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={pcbFaceGeo}
        receiveShadow
      >
        <meshStandardMaterial
          color="#ffffff"
          map={topMaps?.map ?? null}
          roughnessMap={topMaps?.roughnessMap ?? null}
          metalnessMap={topMaps?.metalnessMap ?? null}
          roughness={topMaps ? 1 : 0.62}
          metalness={topMaps ? 1 : 0.1}
          emissive={selected ? "#1e3a8a" : "#000000"}
          emissiveIntensity={selected ? 0.28 : 0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>

      {/* Bottom (-Y) PBR decal */}
      <mesh
        position={[0, botY - pcbT * 0.012, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={pcbFaceGeo}
        receiveShadow
      >
        <meshStandardMaterial
          color="#ffffff"
          map={botMaps?.map ?? null}
          roughnessMap={botMaps?.roughnessMap ?? null}
          metalnessMap={botMaps?.metalnessMap ?? null}
          roughness={botMaps ? 1 : 0.62}
          metalness={botMaps ? 1 : 0.1}
          emissive={selected ? "#1e3a8a" : "#000000"}
          emissiveIntensity={selected ? 0.28 : 0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>

      {/* 2. Four corner blue silicone soft-mount damping grommets (30.5×30.5mm) */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <mesh
            key={`gr-${sx}-${sz}`}
            position={[sx * gx, 0, sz * gz]}
            geometry={grommetGeo}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color="#0284c7"
              roughness={0.74}
              metalness={0.02}
              transparent={preview}
              opacity={opacity}
              depthWrite={!preview}
            />
          </mesh>
        )),
      )}

      {/* 3. STM32F405RGT6 LQFP-64 Microcontroller with 64 metallic gull-wing leads */}
      <group position={[0, topY, 0]}>
        <mesh position={[0, mcuH * 0.5, 0]} castShadow>
          <boxGeometry args={[mcuW, mcuH, mcuW]} />
          <meshStandardMaterial
            color="#191d24"
            roughness={0.48}
            metalness={0.14}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>
        {/* Laser-etched top marking */}
        {mcuLabelTex && (
          <mesh
            position={[0, mcuH + pcbT * 0.015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[mcuW * 0.96, mcuW * 0.96]} />
            <meshStandardMaterial
              map={mcuLabelTex}
              roughness={0.55}
              metalness={0.1}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        )}
        {/* 16 leads × 4 sides */}
        {([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2] as const).map(
          (rot, sideIdx) => (
            <group key={sideIdx} rotation={[0, rot, 0]}>
              {mcuLeadOffsets.map((offset, pinIdx) => (
                <group key={pinIdx} position={[mcuW * 0.5, 0, offset]}>
                  <mesh position={[mcuW * 0.04, mcuH * 0.24, 0]}>
                    <boxGeometry
                      args={[mcuW * 0.08, mcuH * 0.14, mcuPinPitch * 0.44]}
                    />
                    <meshStandardMaterial
                      color="#cfd5dc"
                      metalness={0.9}
                      roughness={0.26}
                      transparent={preview}
                      opacity={opacity}
                    />
                  </mesh>
                  <mesh position={[mcuW * 0.075, mcuH * 0.08, 0]}>
                    <boxGeometry
                      args={[mcuW * 0.045, mcuH * 0.16, mcuPinPitch * 0.48]}
                    />
                    <meshStandardMaterial
                      color="#d8dde4"
                      metalness={0.92}
                      roughness={0.22}
                      transparent={preview}
                      opacity={opacity}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          ),
        )}
      </group>

      {/* 4. Hollow stainless-steel USB-C receptacle (-X edge) */}
      <group position={[-l * 0.415, topY + usbHeightY * 0.5, 0]}>
        <mesh geometry={usbShellGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color="#d1d6dc"
            metalness={0.92}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>
        {/* Dark rear cap closing cavity */}
        <mesh position={[usbDepthX * 0.44, 0, 0]}>
          <boxGeometry
            args={[usbDepthX * 0.12, usbHeightY * 0.78, usbWidthZ * 0.84]}
          />
          <meshStandardMaterial
            color="#0e1116"
            roughness={0.92}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {/* Centered contact tongue visible inside hollow opening */}
        <mesh position={[-usbDepthX * 0.08, 0, 0]}>
          <boxGeometry
            args={[usbDepthX * 0.72, usbHeightY * 0.16, usbWidthZ * 0.7]}
          />
          <meshStandardMaterial
            color="#1e242e"
            roughness={0.58}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {/* Subtle gold contact strips on tongue */}
        <mesh position={[-usbDepthX * 0.12, usbHeightY * 0.085, 0]}>
          <boxGeometry
            args={[usbDepthX * 0.52, usbHeightY * 0.025, usbWidthZ * 0.6]}
          />
          <meshStandardMaterial
            color="#d9b45a"
            metalness={0.9}
            roughness={0.22}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {/* 4 side ground shield solder tabs */}
        {([-1, 1] as const).map((sz) =>
          ([-1, 1] as const).map((sx) => (
            <mesh
              key={`usb-tab-${sx}-${sz}`}
              position={[
                sx * usbDepthX * 0.25,
                -usbHeightY * 0.44,
                sz * (usbWidthZ * 0.51),
              ]}
            >
              <boxGeometry
                args={[usbDepthX * 0.2, usbHeightY * 0.18, usbWidthZ * 0.06]}
              />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.9}
                roughness={0.25}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
          )),
        )}
      </group>

      {/* 5. Shrouded JST-SH 1.0mm sockets */}
      {/* Primary 8-pin ESC harness socket (+X edge) */}
      <JstShSocket
        position={[l * 0.375, topY, 0]}
        rotationY={0}
        pinCount={8}
        height={jstHeight}
        pitch={jstPitch}
        depth={jstDepth}
        preview={preview}
        opacity={opacity}
      />
      {/* 6-pin HD VTX socket (+Z edge) */}
      <JstShSocket
        position={[-l * 0.02, topY, w * 0.365]}
        rotationY={-Math.PI / 2}
        pinCount={6}
        height={jstHeight}
        pitch={jstPitch}
        depth={jstDepth}
        preview={preview}
        opacity={opacity}
      />
      {/* 4-pin GPS / RX socket (-Z edge) */}
      <JstShSocket
        position={[l * 0.06, topY, -w * 0.365]}
        rotationY={Math.PI / 2}
        pinCount={4}
        height={jstHeight}
        pitch={jstPitch}
        depth={jstDepth}
        preview={preview}
        opacity={opacity}
      />

      {/* 6. Supporting top-side FPV IC packages & hardware */}
      {/* ICM-42688-P IMU Gyro (LGA-14 dark ceramic) */}
      <group position={[l * 0.208, topY, -w * 0.217]}>
        <mesh position={[0, mcuH * 0.32, 0]} castShadow>
          <boxGeometry args={[l * 0.083, mcuH * 0.64, w * 0.07]} />
          <meshStandardMaterial
            color="#20252d"
            roughness={0.44}
            metalness={0.18}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        <mesh position={[-l * 0.028, mcuH * 0.645, -w * 0.02]}>
          <boxGeometry args={[l * 0.01, mcuH * 0.04, w * 0.01]} />
          <meshStandardMaterial
            color="#cbd5e1"
            roughness={0.4}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      </group>

      {/* BMP280 / DPS310 Barometer (brushed nickel shield + pressure pinhole) */}
      <group position={[-l * 0.22, topY, -w * 0.205]}>
        <mesh position={[0, mcuH * 0.38, 0]} castShadow>
          <boxGeometry args={[l * 0.07, mcuH * 0.76, w * 0.056]} />
          <meshStandardMaterial
            color="#d0d6dc"
            metalness={0.9}
            roughness={0.26}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        <mesh position={[l * 0.014, mcuH * 0.765, 0]}>
          <cylinderGeometry
            args={[w * 0.0085, w * 0.0085, mcuH * 0.04, 16]}
          />
          <meshStandardMaterial
            color="#0b0d11"
            roughness={0.95}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      </group>

      {/* W25Q128 16MB Blackbox Flash (SOIC-8) */}
      <group position={[-l * 0.25, topY, w * 0.215]}>
        <mesh position={[0, flashH * 0.5, 0]} castShadow>
          <boxGeometry args={[flashL, flashH, flashW]} />
          <meshStandardMaterial
            color="#191d24"
            roughness={0.5}
            metalness={0.12}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {([-1, 1] as const).map((sz) =>
          [-0.35, -0.115, 0.115, 0.35].map((fx, idx) => (
            <mesh
              key={`fl-${sz}-${idx}`}
              position={[fx * flashL, flashH * 0.16, sz * flashW * 0.62]}
            >
              <boxGeometry
                args={[flashL * 0.11, flashH * 0.24, flashW * 0.28]}
              />
              <meshStandardMaterial
                color="#cfd5dc"
                metalness={0.9}
                roughness={0.24}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
          )),
        )}
      </group>

      {/* Molded 4R7 power inductor (BEC) */}
      <group position={[l * 0.24, topY, w * 0.215]}>
        <mesh position={[0, mcuH * 0.56, 0]} castShadow>
          <boxGeometry args={[l * 0.116, mcuH * 1.12, w * 0.116]} />
          <meshStandardMaterial
            color="#262930"
            roughness={0.58}
            metalness={0.15}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {inductorTex && (
          <mesh
            position={[0, mcuH * 1.13, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[l * 0.105, w * 0.105]} />
            <meshStandardMaterial
              map={inductorTex}
              roughness={0.55}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        )}
        {([-1, 1] as const).map((sx) => (
          <mesh
            key={`ind-pad-${sx}`}
            position={[sx * l * 0.056, mcuH * 0.24, 0]}
          >
            <boxGeometry args={[l * 0.015, mcuH * 0.44, w * 0.072]} />
            <meshStandardMaterial
              color="#cfd5dc"
              metalness={0.92}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        ))}
      </group>

      {/* Tactile BOOT button (DFU mode) */}
      <group position={[-l * 0.23, topY, -w * 0.06]}>
        <mesh position={[0, mcuH * 0.36, 0]} castShadow>
          <boxGeometry args={[l * 0.088, mcuH * 0.72, w * 0.072]} />
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.86}
            roughness={0.28}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        <mesh position={[0, mcuH * 0.8, 0]}>
          <cylinderGeometry
            args={[w * 0.022, w * 0.024, mcuH * 0.26, 20]}
          />
          <meshStandardMaterial
            color="#e7e5e4"
            roughness={0.48}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      </group>

      {/* 3225 SMD Quartz Crystal */}
      <group position={[-l * 0.23, topY, w * 0.075]}>
        <mesh position={[0, mcuH * 0.24, 0]}>
          <boxGeometry args={[l * 0.086, mcuH * 0.48, w * 0.068]} />
          <meshStandardMaterial
            color="#1b1f27"
            roughness={0.55}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        <mesh position={[0, mcuH * 0.48, 0]}>
          <boxGeometry args={[l * 0.076, mcuH * 0.14, w * 0.058]} />
          <meshStandardMaterial
            color="#d6c69c"
            metalness={0.85}
            roughness={0.26}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      </group>

      {/* 4× 0603 Status LEDs (5V, 3.3V, FC Status, Telemetry) */}
      {statusLeds.map((led, idx) => (
        <group key={idx} position={[l * 0.37, topY, led.zr * w]}>
          <mesh position={[0, smdH * 0.45, 0]}>
            <boxGeometry args={[smdL * 0.9, smdH * 0.9, smdW * 0.95]} />
            <meshStandardMaterial
              color={led.color}
              emissive={led.emissive}
              emissiveIntensity={preview ? 0.25 : 0.75}
              roughness={0.28}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        </group>
      ))}

      {/* Top-side decoupling SMD capacitors & resistors */}
      {[
        { x: -0.175, z: -0.02, r: true, c: true },
        { x: -0.175, z: 0.06, r: true, c: false },
        { x: -0.175, z: 0.11, r: true, c: true },
        { x: -0.09, z: -0.22, r: false, c: true },
        { x: -0.03, z: -0.22, r: false, c: false },
        { x: 0.03, z: -0.22, r: false, c: true },
        { x: 0.09, z: -0.22, r: false, c: false },
        { x: -0.09, z: 0.22, r: false, c: true },
        { x: -0.03, z: 0.22, r: false, c: true },
        { x: 0.03, z: 0.22, r: false, c: false },
        { x: 0.09, z: 0.22, r: false, c: true },
        { x: 0.18, z: 0.125, r: true, c: true },
        { x: 0.18, z: -0.125, r: true, c: true },
      ].map((p, idx) => (
        <SmdPassive3D
          key={`top-smd-${idx}`}
          position={[p.x * l, topY, p.z * w]}
          len={smdL}
          wid={smdW}
          hgt={smdH}
          rotateY={p.r}
          isCap={p.c}
          preview={preview}
          opacity={opacity}
        />
      ))}

      {/* 7. Bottom-side (-Y) stamped stainless microSD blackbox slot & passives */}
      <group position={[-l * 0.06, botY, w * 0.03]}>
        <mesh position={[0, -sdCardH * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[l * 0.34, sdCardH, w * 0.36]} />
          <meshStandardMaterial
            color="#cfd5dc"
            metalness={0.9}
            roughness={0.28}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>
        {/* Dark card-entry slot facing -X (rear) */}
        <mesh position={[-l * 0.171, -sdCardH * 0.52, 0]}>
          <boxGeometry args={[l * 0.01, sdCardH * 0.55, w * 0.31]} />
          <meshStandardMaterial
            color="#0b0d11"
            roughness={0.94}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {/* Stamped retention cutout grooves */}
        <mesh position={[l * 0.04, -sdCardH - pcbT * 0.01, 0]}>
          <boxGeometry args={[l * 0.18, pcbT * 0.02, w * 0.16]} />
          <meshStandardMaterial
            color="#94a3b8"
            metalness={0.8}
            roughness={0.38}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      </group>

      {/* Bottom-side decoupling SMD caps */}
      {[
        { x: 0.21, z: -0.18, r: false, c: true },
        { x: 0.21, z: -0.12, r: false, c: true },
        { x: 0.21, z: 0.18, r: false, c: false },
        { x: 0.21, z: 0.24, r: false, c: true },
        { x: -0.22, z: 0.26, r: true, c: true },
        { x: -0.14, z: 0.26, r: true, c: false },
      ].map((p, idx) => (
        <SmdPassive3D
          key={`bot-smd-${idx}`}
          position={[p.x * l, botY - smdH, p.z * w]}
          len={smdL * 1.15}
          wid={smdW * 1.2}
          hgt={smdH}
          rotateY={p.r}
          isCap={p.c}
          preview={preview}
          opacity={opacity}
        />
      ))}
    </group>
  );
}