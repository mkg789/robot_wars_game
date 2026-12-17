import { useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { useDeferredResourceCleanup } from "../../../../shared/pcbMaterials";
import { rpiPicoAssetManifest } from "./assets/model";

function createPicoSilkscreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 424;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  // Subtle lighter-green underlying copper traces
  ctx.strokeStyle = "rgba(64, 224, 128, 0.26)";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const rpCenterX = w * 0.465;
  const rpCenterY = h * 0.48;

  for (let i = 0; i < 20; i++) {
    const pinX = w * (0.075 + (0.85 * i) / 19);
    // Top row (-Z) traces
    ctx.beginPath();
    ctx.moveTo(pinX, h * 0.11);
    ctx.lineTo(pinX, h * 0.19);
    ctx.lineTo(rpCenterX + (pinX - rpCenterX) * 0.28, rpCenterY - h * 0.14);
    ctx.stroke();

    // Bottom row (+Z) traces
    ctx.beginPath();
    ctx.moveTo(pinX, h * 0.89);
    ctx.lineTo(pinX, h * 0.81);
    ctx.lineTo(rpCenterX + (pinX - rpCenterX) * 0.28, rpCenterY + h * 0.14);
    ctx.stroke();
  }

  // White silkscreen styling
  ctx.fillStyle = "rgba(245, 250, 246, 0.94)";
  ctx.strokeStyle = "rgba(245, 250, 246, 0.92)";

  // Pin number labels along top (-Z) and bottom (+Z) headers
  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const topLabels: Record<number, string> = {
    0: "1",
    1: "2",
    3: "4",
    4: "5",
    5: "6",
    11: "13",
    16: "18",
  };
  const bottomLabels: Record<number, string> = {
    1: "39",
    4: "36",
    7: "33",
    12: "28",
    17: "23",
  };

  for (let i = 0; i < 20; i++) {
    const px = w * (0.075 + (0.85 * i) / 19);
    if (topLabels[i]) {
      ctx.fillText(topLabels[i], px, h * 0.185);
    }
    if (bottomLabels[i]) {
      ctx.fillText(bottomLabels[i], px, h * 0.815);
    }
  }

  // Component & functional silkscreen text
  ctx.font = "bold 12px sans-serif";
  ctx.fillText("LED", w * 0.155, h * 0.23);
  ctx.fillText("USB", w * 0.145, h * 0.72);
  ctx.fillText("BOOTSEL", w * 0.305, h * 0.235);

  // White silkscreen component outlines
  ctx.lineWidth = 1.6;
  // RP2040 outline box
  ctx.strokeRect(rpCenterX - 66, rpCenterY - 66, 132, 132);
  // Crystal outline box
  ctx.strokeRect(w * 0.565, h * 0.56, 36, 30);
  // Flash IC outline box
  ctx.strokeRect(w * 0.365, h * 0.34, 28, 36);

  // Raspberry Pi Berry Emblem (+X side of RP2040)
  const logoX = w * 0.675;
  const logoY = h * 0.5;
  ctx.save();
  ctx.translate(logoX, logoY);
  // Rotate -90 deg so the crown/leaves face toward USB (-X), matching Pico H silkscreen
  ctx.rotate(-Math.PI / 2);
  ctx.lineWidth = 3.2;

  // Two top leaves
  ctx.beginPath();
  ctx.ellipse(-11, -24, 11, 6, -0.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(11, -24, 11, 6, 0.45, 0, Math.PI * 2);
  ctx.stroke();

  // Berry drupelets
  const drupelets: [number, number, number, number][] = [
    [0, -11, 8, 6.5],
    [-13, -5, 7.5, 6.5],
    [13, -5, 7.5, 6.5],
    [-7, 4, 8.5, 7],
    [7, 4, 8.5, 7],
    [-16, 11, 7, 6.5],
    [16, 11, 7, 6.5],
    [0, 17, 9, 7.5],
    [-11, 22, 6.5, 5.5],
    [11, 22, 6.5, 5.5],
  ];
  for (const [dx, dy, rx, ry] of drupelets) {
    ctx.beginPath();
    ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // "Raspberry Pi / Pico H / © 2021" text next to the logo
  ctx.save();
  ctx.translate(w * 0.775, h * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(245, 250, 246, 0.95)";
  ctx.font = "600 18px sans-serif";
  ctx.fillText("Raspberry Pi", 0, -18);
  ctx.font = "600 17px sans-serif";
  ctx.fillText("Pico H", 0, 4);
  ctx.font = "600 16px sans-serif";
  ctx.fillText("© 2021", 0, 26);
  ctx.restore();

  // Three gold circular test pads (TP1, TP2, TP3) near power/USB section
  ctx.fillStyle = "#dfb856";
  const testPads: [number, number][] = [
    [w * 0.145, h * 0.33],
    [w * 0.145, h * 0.62],
    [w * 0.255, h * 0.72],
  ];
  for (const [tx, ty] of testPads) {
    ctx.beginPath();
    ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function createRp2040ChipTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Matte dark charcoal epoxy package
  ctx.fillStyle = "#262930";
  ctx.fillRect(0, 0, 256, 256);

  // Subtle surface grain
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }

  // Pin 1 index dot
  ctx.fillStyle = "rgba(180, 186, 196, 0.45)";
  ctx.beginPath();
  ctx.arc(28, 228, 6, 0, Math.PI * 2);
  ctx.fill();

  // Laser-etched Raspberry Pi berry logo on upper half of RP2040
  ctx.save();
  ctx.translate(128, 86);
  ctx.rotate(-Math.PI / 2);
  ctx.strokeStyle = "rgba(175, 182, 192, 0.58)";
  ctx.lineWidth = 3.5;

  ctx.beginPath();
  ctx.ellipse(-13, -28, 13, 7, -0.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(13, -28, 13, 7, 0.45, 0, Math.PI * 2);
  ctx.stroke();

  const dots: [number, number, number][] = [
    [0, -12, 9],
    [-15, -5, 8.5],
    [15, -5, 8.5],
    [-8, 6, 9.5],
    [8, 6, 9.5],
    [-18, 14, 8],
    [18, 14, 8],
    [0, 20, 10],
  ];
  for (const [dx, dy, r] of dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Laser-etched part markings
  ctx.save();
  ctx.translate(128, 176);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "rgba(182, 188, 198, 0.62)";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "center";
  ctx.fillText("RP2-B2  21/39", 0, -10);
  ctx.font = "18px monospace";
  ctx.fillText("P6M729.00", 0, 16);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function RpiPicoGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  // size = [length (~51mm, X), height (~13mm, Y), width (~21mm, Z)]
  const [length, height, width] = size;

  const boardLength = length * 0.98;
  const boardWidth = width * 0.98;
  const boardThickness = Math.max(height * 0.085, 0.0011);

  // Position PCB in the upper zone so downward header pins and top USB both fit within `height`
  const boardY = height * 0.22;
  const boardTop = boardY + boardThickness * 0.5;
  const boardBottom = boardY - boardThickness * 0.5;
  const silkscreenY = boardTop + Math.max(height * 0.0025, 0.00015);

  const matProps = { transparent: preview, opacity: preview ? 0.48 : 1 };

  const silkscreenTexture = useMemo(() => createPicoSilkscreenTexture(), []);
  const rp2040Texture = useMemo(() => createRp2040ChipTexture(), []);

  // Rounded-corner green PCB with 4 corner mounting holes
  const pcbGeometry = useMemo(() => {
    const halfX = boardLength * 0.5;
    const halfZ = boardWidth * 0.5;
    const radius = Math.min(boardLength, boardWidth) * 0.075;

    const shape = new THREE.Shape();
    shape.moveTo(-halfX + radius, -halfZ);
    shape.lineTo(halfX - radius, -halfZ);
    shape.quadraticCurveTo(halfX, -halfZ, halfX, -halfZ + radius);
    shape.lineTo(halfX, halfZ - radius);
    shape.quadraticCurveTo(halfX, halfZ, halfX - radius, halfZ);
    shape.lineTo(-halfX + radius, halfZ);
    shape.quadraticCurveTo(-halfX, halfZ, -halfX, halfZ - radius);
    shape.lineTo(-halfX, -halfZ + radius);
    shape.quadraticCurveTo(-halfX, -halfZ, -halfX + radius, -halfZ);

    // 4 corner mounting holes (matching Pico H hole positions)
    const holeRadius = Math.min(boardLength, boardWidth) * 0.048;
    const holeOffsetX = halfX - length * 0.04;
    const holeOffsetZ = halfZ - width * 0.23;

    const corners: [number, number][] = [
      [-holeOffsetX, -holeOffsetZ],
      [holeOffsetX, -holeOffsetZ],
      [-holeOffsetX, holeOffsetZ],
      [holeOffsetX, holeOffsetZ],
    ];

    for (const [hx, hz] of corners) {
      const hole = new THREE.Path();
      hole.absarc(hx, hz, holeRadius, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: boardThickness,
      bevelEnabled: false,
      curveSegments: 14,
    });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, -boardThickness * 0.5, 0);
    return geom;
  }, [boardLength, boardWidth, boardThickness, length, width]);

  // Hollow Micro-USB Type-B receptacle shell facing -X
  const usbZ = width * 0.365;
  const usbY = height * 0.21;
  const usbX = length * 0.115;

  const usbShellGeometry = useMemo(() => {
    const hz = usbZ * 0.5;
    const hy = usbY * 0.5;
    const wall = Math.min(usbZ, usbY) * 0.13;
    const bottomInset = usbZ * 0.095;

    const outer = new THREE.Shape();
    outer.moveTo(-hz, hy);
    outer.lineTo(hz, hy);
    outer.lineTo(hz, -hy * 0.25);
    outer.lineTo(hz - bottomInset, -hy);
    outer.lineTo(-hz + bottomInset, -hy);
    outer.lineTo(-hz, -hy * 0.25);
    outer.closePath();

    const inner = new THREE.Path();
    inner.moveTo(-hz + wall, hy - wall);
    inner.lineTo(hz - wall, hy - wall);
    inner.lineTo(hz - wall, -hy * 0.22);
    inner.lineTo(hz - bottomInset - wall * 0.7, -hy + wall);
    inner.lineTo(-hz + bottomInset + wall * 0.7, -hy + wall);
    inner.lineTo(-hz + wall, -hy * 0.22);
    inner.closePath();

    outer.holes.push(inner);

    const geom = new THREE.ExtrudeGeometry(outer, {
      depth: usbX,
      bevelEnabled: true,
      bevelThickness: wall * 0.35,
      bevelSize: wall * 0.25,
      bevelSegments: 2,
    });
    geom.translate(0, 0, -usbX * 0.5);
    geom.rotateY(-Math.PI / 2);
    return geom;
  }, [usbZ, usbY, usbX]);

  useDeferredResourceCleanup(silkscreenTexture, (t) => t?.dispose());
  useDeferredResourceCleanup(rp2040Texture, (t) => t?.dispose());
  useDeferredResourceCleanup(pcbGeometry, (g) => g.dispose());
  useDeferredResourceCleanup(usbShellGeometry, (g) => g.dispose());

  // Mounting hole positions for gold annular rings
  const holeRadius = Math.min(boardLength, boardWidth) * 0.048;
  const holeOffsetX = boardLength * 0.5 - length * 0.04;
  const holeOffsetZ = boardWidth * 0.5 - width * 0.23;
  const mountingCorners: [number, number][] = [
    [-holeOffsetX, -holeOffsetZ],
    [holeOffsetX, -holeOffsetZ],
    [-holeOffsetX, holeOffsetZ],
    [holeOffsetX, holeOffsetZ],
  ];

  // 2 x 20 header pin coordinates along X (length)
  const pinRowZ = width * 0.415;
  const pinXStart = -length * 0.418;
  const pinXEnd = length * 0.418;
  const headerPlasticH = height * 0.195;
  const pinDownLength = height * 0.47;

  // RP2040 coordinates
  const rpX = -length * 0.032;
  const rpSize = width * 0.34;
  const rpHeight = height * 0.068;

  return (
    <group>
      {/* Main Glossy Green PCB with Exposed Olive-Green FR4 Edge */}
      <mesh geometry={pcbGeometry} position={[0, boardY, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          attach="material-0"
          color={rpiPicoAssetManifest.pcbColor || "#009944"}
          metalness={0.14}
          roughness={0.36}
          {...matProps}
        />
        <meshStandardMaterial
          attach="material-1"
          color="#7fa358"
          metalness={0.08}
          roughness={0.62}
          {...matProps}
        />
      </mesh>

      {/* Gold ENIG Corner Mounting Hole Rings */}
      {mountingCorners.map(([hx, hz], idx) => (
        <mesh
          key={`pico-mount-${idx}`}
          position={[hx, boardTop + 0.00015, hz]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[holeRadius * 0.98, holeRadius * 1.55, 20]} />
          <meshStandardMaterial
            color="#dfb856"
            metalness={0.86}
            roughness={0.24}
            {...matProps}
          />
        </mesh>
      ))}

      {/* Top Copper Trace & White Silkscreen Layer */}
      {silkscreenTexture && (
        <mesh position={[0, silkscreenY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[boardLength * 0.98, boardWidth * 0.98]} />
          <meshBasicMaterial
            map={silkscreenTexture}
            transparent
            opacity={preview ? 0.48 : 1}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Micro-USB Type-B Receptacle (-X front edge) */}
      <group position={[-length * 0.445, boardTop + usbY * 0.5, 0]}>
        <mesh geometry={usbShellGeometry} castShadow receiveShadow>
          <meshStandardMaterial
            color={rpiPicoAssetManifest.usbColor || "#d8dde3"}
            metalness={0.9}
            roughness={0.2}
            {...matProps}
          />
        </mesh>
        {/* Dark Recessed Cavity */}
        <mesh position={[usbX * 0.1, 0, 0]}>
          <boxGeometry args={[usbX * 0.72, usbY * 0.68, usbZ * 0.72]} />
          <meshStandardMaterial
            color="#0e1014"
            metalness={0.2}
            roughness={0.7}
            {...matProps}
          />
        </mesh>
        {/* Internal USB Tongue */}
        <mesh position={[-usbX * 0.06, -usbY * 0.05, 0]}>
          <boxGeometry args={[usbX * 0.66, usbY * 0.13, usbZ * 0.54]} />
          <meshStandardMaterial
            color="#242830"
            metalness={0.3}
            roughness={0.48}
            {...matProps}
          />
        </mesh>
        {/* 5 Fine Gull-Wing SMD Pins on Rear (+X) Side of USB */}
        {[-0.08, -0.04, 0, 0.04, 0.08].map((dz, idx) => (
          <mesh
            key={`usb-smd-pin-${idx}`}
            position={[usbX * 0.5 + length * 0.012, -usbY * 0.43, width * dz]}
          >
            <boxGeometry args={[length * 0.024, height * 0.022, width * 0.014]} />
            <meshStandardMaterial
              color="#d6dbe0"
              metalness={0.9}
              roughness={0.22}
              {...matProps}
            />
          </mesh>
        ))}
        {/* Side Solder Anchor Tabs */}
        {[-1, 1].map((side) => (
          <mesh
            key={`pico-usb-tab-${side}`}
            position={[
              usbX * 0.14,
              -usbY * 0.42,
              side * (usbZ * 0.5 + width * 0.018),
            ]}
          >
            <boxGeometry args={[usbX * 0.48, height * 0.025, width * 0.036]} />
            <meshStandardMaterial
              color="#d0d6dd"
              metalness={0.88}
              roughness={0.24}
              {...matProps}
            />
          </mesh>
        ))}
      </group>

      {/* White BOOTSEL Tactile Pushbutton */}
      <group position={[-length * 0.195, boardTop, -width * 0.115]}>
        {/* White/Cream Switch Housing */}
        <mesh position={[0, height * 0.036, 0]} castShadow>
          <boxGeometry args={[length * 0.062, height * 0.072, width * 0.165]} />
          <meshStandardMaterial
            color="#f0efe9"
            metalness={0.08}
            roughness={0.38}
            {...matProps}
          />
        </mesh>
        {/* Stamped Silver Metal Bezel */}
        <mesh position={[0, height * 0.075, 0]} castShadow>
          <boxGeometry args={[length * 0.064, height * 0.014, width * 0.168]} />
          <meshStandardMaterial
            color="#d2d7de"
            metalness={0.86}
            roughness={0.24}
            {...matProps}
          />
        </mesh>
        {/* Gull-Wing Side Legs */}
        {[-1, 1].map((side) => (
          <mesh
            key={`bootsel-leg-${side}`}
            position={[0, height * 0.016, side * width * 0.092]}
          >
            <boxGeometry args={[length * 0.044, height * 0.032, width * 0.022]} />
            <meshStandardMaterial
              color="#cfd5dc"
              metalness={0.88}
              roughness={0.24}
              {...matProps}
            />
          </mesh>
        ))}
        {/* Round White Plunger Button */}
        <mesh position={[0, height * 0.1, 0]} castShadow>
          <cylinderGeometry
            args={[width * 0.046, width * 0.046, height * 0.045, 16]}
          />
          <meshStandardMaterial
            color="#f7f6f0"
            metalness={0.05}
            roughness={0.35}
            {...matProps}
          />
        </mesh>
      </group>

      {/* RP2040 Microcontroller (QFN-56) */}
      <group position={[rpX, boardTop, 0]}>
        <mesh position={[0, rpHeight * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[rpSize, rpHeight, rpSize]} />
          <meshStandardMaterial
            color={rpiPicoAssetManifest.chipColor || "#262930"}
            metalness={0.22}
            roughness={0.42}
            {...matProps}
          />
        </mesh>

        {/* Laser-Etched Raspberry Pi Logo & RP2040 Markings on Chip Top */}
        {rp2040Texture && (
          <mesh
            position={[0, rpHeight + 0.0002, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[rpSize * 0.96, rpSize * 0.96]} />
            <meshBasicMaterial
              map={rp2040Texture}
              transparent={preview}
              opacity={preview ? 0.48 : 1}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
        )}

        {/* 56 Fine Perimeter QFN Leads (14 per side) */}
        {Array.from({ length: 14 }, (_, i) => {
          const offset = -rpSize * 0.42 + (rpSize * 0.84 * i) / 13;
          const leadLen = rpSize * 0.07;
          const leadWid = rpSize * 0.026;
          const leadH = rpHeight * 0.36;
          return (
            <group key={`rp-lead-${i}`}>
              <mesh position={[offset, leadH * 0.5, rpSize * 0.5 + leadLen * 0.4]}>
                <boxGeometry args={[leadWid, leadH, leadLen]} />
                <meshStandardMaterial
                  color="#d2d7de"
                  metalness={0.9}
                  roughness={0.22}
                  {...matProps}
                />
              </mesh>
              <mesh position={[offset, leadH * 0.5, -rpSize * 0.5 - leadLen * 0.4]}>
                <boxGeometry args={[leadWid, leadH, leadLen]} />
                <meshStandardMaterial
                  color="#d2d7de"
                  metalness={0.9}
                  roughness={0.22}
                  {...matProps}
                />
              </mesh>
              <mesh position={[rpSize * 0.5 + leadLen * 0.4, leadH * 0.5, offset]}>
                <boxGeometry args={[leadLen, leadH, leadWid]} />
                <meshStandardMaterial
                  color="#d2d7de"
                  metalness={0.9}
                  roughness={0.22}
                  {...matProps}
                />
              </mesh>
              <mesh position={[-rpSize * 0.5 - leadLen * 0.4, leadH * 0.5, offset]}>
                <boxGeometry args={[leadLen, leadH, leadWid]} />
                <meshStandardMaterial
                  color="#d2d7de"
                  metalness={0.9}
                  roughness={0.22}
                  {...matProps}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* W25Q16 2MB QSPI Flash IC (between RP2040 and BOOTSEL) */}
      <group position={[-length * 0.125, boardTop, -width * 0.04]}>
        <mesh position={[0, height * 0.026, 0]} castShadow>
          <boxGeometry args={[length * 0.052, height * 0.052, width * 0.13]} />
          <meshStandardMaterial
            color="#20232a"
            metalness={0.22}
            roughness={0.44}
            {...matProps}
          />
        </mesh>
        {[-0.036, -0.012, 0.012, 0.036].map((dz, idx) => (
          <group key={`flash-pin-${idx}`}>
            <mesh position={[-length * 0.031, height * 0.012, width * dz]}>
              <boxGeometry args={[length * 0.014, height * 0.02, width * 0.012]} />
              <meshStandardMaterial
                color="#d2d7de"
                metalness={0.9}
                roughness={0.22}
                {...matProps}
              />
            </mesh>
            <mesh position={[length * 0.031, height * 0.012, width * dz]}>
              <boxGeometry args={[length * 0.014, height * 0.02, width * 0.012]} />
              <meshStandardMaterial
                color="#d2d7de"
                metalness={0.9}
                roughness={0.22}
                {...matProps}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* 12 MHz SMD Crystal Oscillator (+X, +Z side of RP2040) */}
      <group position={[length * 0.088, boardTop, width * 0.135]}>
        <mesh position={[0, height * 0.018, 0]} castShadow>
          <boxGeometry args={[length * 0.048, height * 0.036, width * 0.105]} />
          <meshStandardMaterial
            color="#2a2d34"
            metalness={0.2}
            roughness={0.5}
            {...matProps}
          />
        </mesh>
        <mesh position={[0, height * 0.042, 0]} castShadow>
          <boxGeometry args={[length * 0.044, height * 0.016, width * 0.098]} />
          <meshStandardMaterial
            color="#d8cfb8"
            metalness={0.85}
            roughness={0.25}
            {...matProps}
          />
        </mesh>
      </group>

      {/* Buck-Boost Power Stage Components (-X, +Z quadrant near USB) */}
      {/* Shielded Power Inductor */}
      <mesh position={[-length * 0.255, boardTop + height * 0.042, width * 0.145]} castShadow>
        <boxGeometry args={[length * 0.056, height * 0.084, width * 0.135]} />
        <meshStandardMaterial
          color="#262930"
          metalness={0.2}
          roughness={0.55}
          {...matProps}
        />
      </mesh>
      {/* RT6150 Buck-Boost Converter IC */}
      <mesh position={[-length * 0.325, boardTop + height * 0.024, width * 0.135]} castShadow>
        <boxGeometry args={[length * 0.044, height * 0.048, width * 0.105]} />
        <meshStandardMaterial
          color="#1e2128"
          metalness={0.22}
          roughness={0.44}
          {...matProps}
        />
      </mesh>
      {/* Tan/Brown MLCC Power Decoupling Capacitors */}
      {[
        [-0.255, 0.025],
        [-0.315, 0.24],
        [-0.2, 0.22],
      ].map(([cx, cz], idx) => (
        <group
          key={`pico-cap-${idx}`}
          position={[length * cx, boardTop, width * cz]}
        >
          <mesh position={[0, height * 0.036, 0]} castShadow>
            <boxGeometry args={[length * 0.024, height * 0.072, width * 0.072]} />
            <meshStandardMaterial
              color="#9a6f4b"
              metalness={0.12}
              roughness={0.38}
              {...matProps}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={`pico-cap-end-${side}`}
              position={[0, height * 0.036, side * width * 0.037]}
            >
              <boxGeometry args={[length * 0.025, height * 0.073, width * 0.008]} />
              <meshStandardMaterial
                color="#d4d9e0"
                metalness={0.88}
                roughness={0.24}
                {...matProps}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Onboard Green User LED (GP25) + 0402 SMD Passives */}
      <mesh position={[-length * 0.34, boardTop + height * 0.018, -width * 0.185]}>
        <boxGeometry args={[length * 0.022, height * 0.036, width * 0.042]} />
        <meshStandardMaterial
          color="#a7e86b"
          metalness={0.1}
          roughness={0.3}
          {...matProps}
        />
      </mesh>
      {[
        [-0.285, -0.175],
        [-0.25, -0.175],
        [-0.195, 0.095],
        [-0.145, 0.12],
        [-0.115, 0.16],
        [0.035, 0.21],
        [0.055, -0.18],
      ].map(([rx, rz], idx) => (
        <mesh
          key={`pico-smd-${idx}`}
          position={[length * rx, boardTop + height * 0.013, width * rz]}
        >
          <boxGeometry args={[length * 0.015, height * 0.026, width * 0.032]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? "#1b1e24" : "#9c7853"}
            metalness={0.2}
            roughness={0.44}
            {...matProps}
          />
        </mesh>
      ))}

      {/* 3-Pin JST SH (1.0mm Pitch) Debug Header (+X tail edge) */}
      <group position={[length * 0.442, boardTop, 0]}>
        {/* Cream/Off-White Outer Shroud */}
        <mesh position={[0, height * 0.058, 0]} castShadow receiveShadow>
          <boxGeometry args={[length * 0.088, height * 0.116, width * 0.23]} />
          <meshStandardMaterial
            color="#f2efe4"
            metalness={0.06}
            roughness={0.4}
            {...matProps}
          />
        </mesh>
        {/* Dark Recessed Cavity facing +X */}
        <mesh position={[length * 0.016, height * 0.058, 0]}>
          <boxGeometry args={[length * 0.064, height * 0.072, width * 0.175]} />
          <meshStandardMaterial
            color="#2b2a26"
            metalness={0.1}
            roughness={0.75}
            {...matProps}
          />
        </mesh>
        {/* 3 Internal Horizontal Contact Pins + Side Anchor Tabs */}
        {[-0.048, 0, 0.048].map((dz, idx) => (
          <mesh
            key={`jst-pin-${idx}`}
            position={[length * 0.018, height * 0.052, width * dz]}
          >
            <boxGeometry args={[length * 0.055, height * 0.014, width * 0.014]} />
            <meshStandardMaterial
              color="#d8be6a"
              metalness={0.9}
              roughness={0.22}
              {...matProps}
            />
          </mesh>
        ))}
        {[-1, 1].map((side) => (
          <mesh
            key={`jst-tab-${side}`}
            position={[
              -length * 0.01,
              height * 0.018,
              side * (width * 0.115 + width * 0.014),
            ]}
          >
            <boxGeometry args={[length * 0.036, height * 0.032, width * 0.028]} />
            <meshStandardMaterial
              color="#d4d9e0"
              metalness={0.88}
              roughness={0.24}
              {...matProps}
            />
          </mesh>
        ))}
      </group>

      {/* 2 × 20 Pre-Soldered Through-Hole Pin Headers */}
      {[-1, 1].flatMap((side) =>
        Array.from({ length: 20 }, (_, i) => {
          const x = pinXStart + ((pinXEnd - pinXStart) * i) / 19;
          return (
            <group key={`pico-pin-${side}-${i}`} position={[x, 0, side * pinRowZ]}>
              {/* Top Gold ENIG Pad Ring */}
              <mesh
                position={[0, boardTop + 0.0002, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[length * 0.0085, length * 0.0155, 16]} />
                <meshStandardMaterial
                  color="#dfb856"
                  metalness={0.86}
                  roughness={0.24}
                  {...matProps}
                />
              </mesh>

              {/* Top Conical Solder Fillet */}
              <mesh position={[0, boardTop + height * 0.016, 0]}>
                <cylinderGeometry
                  args={[length * 0.0065, length * 0.0125, height * 0.032, 12]}
                />
                <meshStandardMaterial
                  color="#dce0e5"
                  metalness={0.92}
                  roughness={0.18}
                  {...matProps}
                />
              </mesh>

              {/* Short Silver Pin Tip Above Solder */}
              <mesh position={[0, boardTop + height * 0.038, 0]} castShadow>
                <boxGeometry
                  args={[length * 0.0095, height * 0.044, length * 0.0095]}
                />
                <meshStandardMaterial
                  color="#d6d8d0"
                  metalness={0.9}
                  roughness={0.2}
                  {...matProps}
                />
              </mesh>

              {/* Underside Black Plastic Header Block */}
              <mesh
                position={[0, boardBottom - headerPlasticH * 0.5, 0]}
                castShadow
              >
                <boxGeometry
                  args={[length * 0.038, headerPlasticH, width * 0.11]}
                />
                <meshStandardMaterial
                  color="#16191f"
                  metalness={0.14}
                  roughness={0.58}
                  {...matProps}
                />
              </mesh>

              {/* Long Downward Male Header Pin */}
              <mesh
                position={[
                  0,
                  boardBottom - headerPlasticH - pinDownLength * 0.5,
                  0,
                ]}
                castShadow
              >
                <boxGeometry
                  args={[length * 0.0095, pinDownLength, length * 0.0095]}
                />
                <meshStandardMaterial
                  color="#cfd2c8"
                  metalness={0.88}
                  roughness={0.22}
                  {...matProps}
                />
              </mesh>
            </group>
          );
        })
      )}

      {selected && (
        <mesh>
          <boxGeometry args={[length * 1.03, height * 1.03, width * 1.04]} />
          <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}