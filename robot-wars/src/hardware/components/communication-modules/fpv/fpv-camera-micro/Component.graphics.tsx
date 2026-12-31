import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Procedural fine M12×0.5 horizontal thread bump & color map. */
function createThreadTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;

  const w = 128;
  const h = 256;
  const cCanvas = document.createElement("canvas");
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext("2d");

  const bCanvas = document.createElement("canvas");
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext("2d");

  if (!cCtx || !bCtx) return null;

  const threads = 16;
  for (let y = 0; y < h; y++) {
    const phase = ((y / h) * threads) % 1;
    const ridge = Math.sin(phase * Math.PI);
    const shade = Math.round(18 + ridge * 38);
    const bump = Math.round(ridge * 255);
    cCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
    cCtx.fillRect(0, y, w, 1);

    bCtx.fillStyle = `rgb(${bump}, ${bump}, ${bump})`;
    bCtx.fillRect(0, y, w, 1);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/** Procedural axial CNC knurl texture for M12 lock ring and focus grip band. */
function createKnurlTextures(ridges = 64): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;

  const w = 512;
  const h = 64;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext("2d");

  const rCanvas = document.createElement("canvas");
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext("2d");

  if (!bCtx || !rCtx) return null;

  for (let x = 0; x < w; x++) {
    const phase = ((x / w) * ridges) % 1;
    const flute = Math.pow(Math.max(0, Math.sin(phase * Math.PI)), 0.75);
    const bump = Math.round(flute * 255);
    // Satin crests (~0.28) vs matte valleys (~0.62)
    const rough = Math.round(158 - flute * 86);
    bCtx.fillStyle = `rgb(${bump}, ${bump}, ${bump})`;
    bCtx.fillRect(x, 0, 1, h);

    rCtx.fillStyle = `rgb(${rough}, ${rough}, ${rough})`;
    rCtx.fillRect(x, 0, 1, h);
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { bumpMap, roughnessMap };
}

/** Circular laser-etched markings on the flat front face of the M12 lens bezel. */
function createLensBezelTexture(
  innerR: number,
  outerR: number,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 512;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#111419";
  ctx.fillRect(0, 0, size, size);

  const midR = ((innerR + outerR) * 0.5 / outerR) * (size * 0.5);
  const bandPx = ((outerR - innerR) / outerR) * (size * 0.5);

  // Subtle concentric lathe rings
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, midR + bandPx * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, midR - bandPx * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  const drawArcText = (
    text: string,
    startAngle: number,
    stepAngle: number,
    bottom = false,
  ) => {
    ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
    ctx.font = `700 ${Math.max(16, Math.round(bandPx * 0.44))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const ang = startAngle + i * stepAngle;
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * midR, cy + Math.sin(ang) * midR);
      ctx.rotate(ang + (bottom ? -Math.PI * 0.5 : Math.PI * 0.5));
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
  };

  // Top arc: "2.1mm F2.0"
  drawArcText("2.1mm F2.0", -Math.PI * 0.72, 0.095, false);
  // Bottom arc: "1/1.8\" CMOS"
  drawArcText("1/1.8\" CMOS", Math.PI * 0.73, -0.086, true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Transparent white laser-etched side decal that sits cleanly over any casing `color`. */
function createSideBrandingTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = "rgba(241, 245, 249, 0.74)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 28px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("MICRO 19", w * 0.5, h * 0.22);

  ctx.fillStyle = "rgba(226, 232, 240, 0.58)";
  ctx.font = "600 17px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("1200TVL  •  HDR", w * 0.5, h * 0.79);

  // Subtle chamfer pinstripe accent
  ctx.fillStyle = "rgba(245, 158, 11, 0.78)";
  ctx.fillRect(w * 0.18, h * 0.3, w * 0.64, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Rear backplate texture with JST-GH 3-pin silkscreen labels & heatsink hash marks. */
function createBackPlateTexture(
  pinOffsetsZ: number[],
  bodyW: number,
  bodyH: number,
  jstCenterY: number,
  jstH: number,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const cw = 512;
  const ch = 512;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#161a21";
  ctx.fillRect(0, 0, cw, ch);

  // Subtle hairline frame border
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, cw - 40, ch - 40);

  // Faint horizontal brushed-aluminum micro-grain
  for (let y = 0; y < ch; y += 3) {
    ctx.fillStyle =
      y % 6 === 0 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(0, y, cw, 1);
  }

  // Upper spec markings
  ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 34px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("MICRO CMOS", cw * 0.5, ch * 0.24);

  ctx.fillStyle = "rgba(148, 163, 184, 0.75)";
  ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("DC 5–36V  •  NTSC/PAL", cw * 0.5, ch * 0.34);

  // Decorative recessed cooling vent hashes
  ctx.fillStyle = "rgba(10, 12, 16, 0.72)";
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(cw * (0.24 + i * 0.095), ch * 0.42, cw * 0.052, ch * 0.04);
  }

  // 3-pin JST silkscreen labels directly above connector cavity (back plane: +Z -> right)
  const labelY =
    (0.5 - (jstCenterY + jstH * 0.78) / bodyH) * ch;
  const labels = ["+", "-", "V"];
  ctx.font = "700 28px ui-monospace, SFMono-Regular, Menlo, monospace";
  pinOffsetsZ.forEach((pz, idx) => {
    const px = (0.5 + pz / bodyW) * cw;
    ctx.fillStyle =
      idx === 0 ? "#f87171" : idx === 2 ? "#fbbf24" : "#e2e8f0";
    ctx.fillText(labels[idx] ?? "", px, labelY);
  });

  ctx.fillStyle = "rgba(148, 163, 184, 0.65)";
  ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("5V   GND   VID", cw * 0.5, ch * 0.89);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Creates a rounded-square extruded shell strictly bounded to [lengthX, heightY, widthZ]. */
function buildRoundedBodyGeometry(
  lengthX: number,
  heightY: number,
  widthZ: number,
  cornerR: number,
  bevelSize: number,
  bevelDepth: number,
): THREE.ExtrudeGeometry {
  const hw = widthZ * 0.5 - bevelSize;
  const hh = heightY * 0.5 - bevelSize;
  const r = Math.min(cornerR, hw * 0.4, hh * 0.4);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const innerDepth = Math.max(0.0002, lengthX - bevelDepth * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelDepth > 0.00001,
    bevelThickness: bevelDepth,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface MicroScrewProps {
  position: [number, number, number];
  rotation: [number, number, number];
  radius: number;
  preview: boolean;
  opacity: number;
}

function MicroHexScrew({
  position,
  rotation,
  radius,
  preview,
  opacity,
}: MicroScrewProps) {
  const headH = radius * 0.55;
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, headH * 0.5, 0]}>
        <cylinderGeometry args={[radius * 0.85, radius, headH, 12]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.28}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, headH * 1.03, 0]}>
        <cylinderGeometry args={[radius * 0.44, radius * 0.44, headH * 0.14, 6]} />
        <meshStandardMaterial
          color="#090b0f"
          roughness={0.92}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}

/**
 * 19 mm micro CMOS FPV camera with chamfered heatsink body, flush M2 brass inserts,
 * stepped knurled M12 lens barrel pointing along +X forward, coated meniscus optics,
 * and rear 3-pin JST connector.
 */
export function FpvCameraMicroGraphics({
  size,
  color = "#1f2937",
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [rawL, rawH, rawW] = size ?? [0.022, 0.019, 0.019];
  const l = Math.max(0.008, rawL);
  const h = Math.max(0.008, rawH);
  const w = Math.max(0.008, rawW);

  const opacity = preview ? 0.5 : 1;
  const emissive = selected ? "#f59e0b" : "#000000";
  const emissiveIntensity = selected ? 0.22 : 0;

  // Strictly bounded layout along X: JST [-0.500..-0.405], Body [-0.405..+0.115], Lens [+0.115..+0.500]
  const bodyBackX = -l * 0.405;
  const bodyFrontX = l * 0.115;
  const bodyL = bodyFrontX - bodyBackX;
  const bodyCenterX = (bodyBackX + bodyFrontX) * 0.5;
  const lensTotalL = l * 0.5 - bodyFrontX;

  // Core slightly inset on top/bottom so raised CNC cooling fins finish flush at ±h/2
  const finH = clamp(h * 0.032, 0.00035, 0.0008);
  const coreH = h - finH * 2;
  const bodyBevel = clamp(Math.min(h, w) * 0.032, 0.0003, 0.0008);

  // Rear 3-pin JST-GH 1.25mm socket centered near original [-l * 0.46, -h * 0.22, 0]
  const jstDepth = l * 0.095;
  const jstCenterX = bodyBackX - jstDepth * 0.5;
  const jstCenterY = -h * 0.22;
  const jstH = Math.min(h * 0.24, 0.0046);
  const jstW = Math.min(w * 0.38, 0.0074);
  const pinPitch = jstW * 0.255;
  const pinOffsetsZ = useMemo(() => [-pinPitch, 0, pinPitch], [pinPitch]);

  // Stepped M12 lens radii
  const m12ThreadR = h * 0.318;
  const lockRingR = h * 0.376;
  const outerBarrelR = h * 0.388;
  const bezelOuterR = h * 0.365;
  const bezelInnerR = h * 0.256;
  const screwR = clamp(Math.min(h, w) * 0.038, 0.0005, 0.001);

  const threadTex = useMemo(() => createThreadTextures(), []);
  const knurlTex = useMemo(() => createKnurlTextures(64), []);
  const bezelTex = useMemo(
    () => createLensBezelTexture(bezelInnerR, bezelOuterR),
    [bezelInnerR, bezelOuterR],
  );
  const sideBrandingTex = useMemo(() => createSideBrandingTexture(), []);
  const backPlateTex = useMemo(
    () => createBackPlateTexture(pinOffsetsZ, w, coreH, jstCenterY, jstH),
    [pinOffsetsZ, w, coreH, jstCenterY, jstH],
  );

  // Chamfered 19×19mm camera housing core
  const bodyGeo = useMemo(
    () =>
      buildRoundedBodyGeometry(
        bodyL,
        coreH,
        w,
        Math.min(coreH, w) * 0.09,
        bodyBevel,
        bodyBevel,
      ),
    [bodyL, coreH, w, bodyBevel],
  );

  // Slightly smaller pedestal holder base bolted onto the front face for the M12 neck
  const pedestalGeo = useMemo(
    () =>
      buildRoundedBodyGeometry(
        lensTotalL * 0.165,
        h * 0.84,
        w * 0.84,
        Math.min(h, w) * 0.14,
        bodyBevel * 0.5,
        bodyBevel * 0.45,
      ),
    [lensTotalL, h, w, bodyBevel],
  );

  // Stepped M12 outer lens barrel + recessed inner anti-glare baffle rings (origin x=0 at bodyFrontX)
  const lensBarrelGeo = useMemo(() => {
    const L = lensTotalL;
    const pts = [
      // Base mounting collar shoulder
      new THREE.Vector2(m12ThreadR * 0.98, L * 0.36),
      new THREE.Vector2(outerBarrelR * 0.88, L * 0.38),
      new THREE.Vector2(outerBarrelR * 0.88, L * 0.46),
      // Step out to main barrel body
      new THREE.Vector2(outerBarrelR, L * 0.505),
      new THREE.Vector2(outerBarrelR, L * 0.86),
      // Chamfered front hood taper
      new THREE.Vector2(bezelOuterR, L * 0.955),
      new THREE.Vector2(bezelOuterR, L * 0.962),
      // Flat front bezel face inward to aperture
      new THREE.Vector2(bezelInnerR, L * 0.962),
      // Stepped matte-black anti-glare stray-light ridges inside bore
      new THREE.Vector2(bezelInnerR, L * 0.925),
      new THREE.Vector2(bezelInnerR * 0.945, L * 0.915),
      new THREE.Vector2(bezelInnerR * 0.945, L * 0.86),
      new THREE.Vector2(bezelInnerR * 0.895, L * 0.85),
      new THREE.Vector2(bezelInnerR * 0.895, L * 0.72),
    ];
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, [lensTotalL, m12ThreadR, outerBarrelR, bezelOuterR, bezelInnerR]);

  // Convex wide-angle front optical glass meniscus cap (apex exact at x = lensTotalL)
  const lensDomeGeo = useMemo(() => {
    const rMax = bezelInnerR * 0.96;
    const yBase = lensTotalL * 0.88;
    const domeRise = lensTotalL * 0.12;
    const steps = 16;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const rad = THREE.MathUtils.lerp(rMax, 0.00005 * rMax, t);
      const y = yBase + domeRise * Math.sin(t * Math.PI * 0.5);
      pts.push(new THREE.Vector2(rad, y));
    }
    const geo = new THREE.LatheGeometry(pts, 40);
    geo.computeVertexNormals();
    return geo;
  }, [bezelInnerR, lensTotalL]);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
      pedestalGeo.dispose();
      lensBarrelGeo.dispose();
      lensDomeGeo.dispose();
    };
  }, [bodyGeo, pedestalGeo, lensBarrelGeo, lensDomeGeo]);

  useEffect(() => {
    return () => {
      threadTex?.map.dispose();
      threadTex?.bumpMap.dispose();
    };
  }, [threadTex]);

  useEffect(() => {
    return () => {
      knurlTex?.bumpMap.dispose();
      knurlTex?.roughnessMap.dispose();
    };
  }, [knurlTex]);

  useEffect(() => {
    return () => {
      bezelTex?.dispose();
    };
  }, [bezelTex]);

  useEffect(() => {
    return () => {
      sideBrandingTex?.dispose();
    };
  }, [sideBrandingTex]);

  useEffect(() => {
    return () => {
      backPlateTex?.dispose();
    };
  }, [backPlateTex]);

  const sideMountXs = [
    bodyCenterX - bodyL * 0.24,
    bodyCenterX + bodyL * 0.2,
  ];
  const m2OuterR = Math.min(bodyL * 0.155, h * 0.105);
  const m2BoreR = m2OuterR * 0.56;
  const finPositionsX = [-0.26, -0.09, 0.08, 0.25];
  const finDepthX = bodyL * 0.11;
  const finWidthZ = w * 0.78;
  const jstWall = Math.min(jstH * 0.16, jstDepth * 0.22);

  return (
    <group>
      {/* 1. Chamfered 19×19mm Anodized Housing Core */}
      <mesh
        position={[bodyCenterX, 0, 0]}
        geometry={bodyGeo}
        castShadow={!preview}
        receiveShadow={!preview}
      >
        <meshStandardMaterial
          color={color}
          roughness={0.44}
          metalness={0.42}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
          transparent={preview}
          opacity={opacity}
          depthWrite={!preview}
        />
      </mesh>

      {/* Top & bottom CNC cooling rib fins (strictly flush with ±h/2) */}
      {([-1, 1] as const).map((sy) =>
        finPositionsX.map((fx, idx) => (
          <mesh
            key={`fin-${sy}-${idx}`}
            position={[
              bodyCenterX + fx * bodyL,
              sy * (coreH * 0.5 + finH * 0.5),
              0,
            ]}
            castShadow={!preview}
          >
            <boxGeometry args={[finDepthX, finH, finWidthZ]} />
            <meshStandardMaterial
              color={color}
              roughness={0.38}
              metalness={0.5}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
              transparent={preview}
              opacity={opacity}
              depthWrite={!preview}
            />
          </mesh>
        )),
      )}

      {/* Side laser-etched branding decals (+Z and -Z) */}
      {sideBrandingTex &&
        ([-1, 1] as const).map((sz) => (
          <mesh
            key={`brand-${sz}`}
            position={[bodyCenterX, 0, sz * (w * 0.5 + 0.00004)]}
            rotation={[0, sz > 0 ? 0 : Math.PI, 0]}
          >
            <planeGeometry args={[bodyL * 0.9, coreH * 0.88]} />
            <meshStandardMaterial
              map={sideBrandingTex}
              transparent
              opacity={preview ? opacity * 0.8 : 1}
              roughness={0.52}
              metalness={0.18}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
            />
          </mesh>
        ))}

      {/* Dual flush knurled M2 brass threaded mounting inserts on both ±Z walls */}
      {([-1, 1] as const).map((sz) =>
        sideMountXs.map((mx, idx) => (
          <group
            key={`m2-${sz}-${idx}`}
            position={[mx, 0, sz * (w * 0.5 - 0.00002)]}
          >
            {/* Outer brushed brass insert collar */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry
                args={[m2OuterR, m2OuterR, 0.00035, 20]}
              />
              <meshStandardMaterial
                color="#d4af57"
                metalness={0.9}
                roughness={0.28}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
            {/* Dark threaded bore */}
            <mesh
              position={[0, 0, sz * 0.00018]}
              rotation={[sz > 0 ? 0 : Math.PI, 0, 0]}
            >
              <circleGeometry args={[m2BoreR, 18]} />
              <meshStandardMaterial
                color="#090b0f"
                roughness={0.94}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
          </group>
        )),
      )}

      {/* Four front corner faceplate screws */}
      {([-1, 1] as const).map((sy) =>
        ([-1, 1] as const).map((sz) => (
          <MicroHexScrew
            key={`fscrew-${sy}-${sz}`}
            position={[
              bodyFrontX + 0.00002,
              sy * (coreH * 0.39),
              sz * (w * 0.39),
            ]}
            rotation={[0, 0, -Math.PI / 2]}
            radius={screwR}
            preview={preview}
            opacity={opacity}
          />
        )),
      )}

      {/* 2. Rear Backplate (-X) with Silkscreen Legend & 4 Screws */}
      <mesh
        position={[bodyBackX - 0.00004, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <planeGeometry args={[w * 0.9, coreH * 0.9]} />
        <meshStandardMaterial
          color="#ffffff"
          map={backPlateTex ?? null}
          roughness={0.56}
          metalness={0.22}
          transparent={preview}
          opacity={opacity}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      {([-1, 1] as const).map((sy) =>
        ([-1, 1] as const).map((sz) => (
          <MicroHexScrew
            key={`rscrew-${sy}-${sz}`}
            position={[
              bodyBackX - 0.00002,
              sy * (coreH * 0.39),
              sz * (w * 0.39),
            ]}
            rotation={[0, 0, Math.PI / 2]}
            radius={screwR * 0.92}
            preview={preview}
            opacity={opacity}
          />
        )),
      )}

      {/* 3. Open-Cavity Rear 3-Pin JST Socket (5V, GND, VID) */}
      <group position={[jstCenterX, jstCenterY, 0]}>
        {/* Front mounting wall flush with backplate */}
        <mesh position={[jstDepth * 0.5 - jstWall * 0.5, 0, 0]}>
          <boxGeometry args={[jstWall, jstH, jstW]} />
          <meshStandardMaterial
            color="#e7e4db"
            roughness={0.5}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>
        {/* Top & bottom walls */}
        {([-1, 1] as const).map((sy) => (
          <mesh
            key={`jst-tb-${sy}`}
            position={[0, sy * (jstH * 0.5 - jstWall * 0.5), 0]}
            castShadow={!preview}
          >
            <boxGeometry args={[jstDepth, jstWall, jstW]} />
            <meshStandardMaterial
              color="#eceae2"
              roughness={0.5}
              transparent={preview}
              opacity={opacity}
              depthWrite={!preview}
            />
          </mesh>
        ))}
        {/* Left & right walls + metal anchor ears */}
        {([-1, 1] as const).map((sz) => (
          <group key={`jst-lr-${sz}`}>
            <mesh position={[0, 0, sz * (jstW * 0.5 - jstWall * 0.5)]}>
              <boxGeometry args={[jstDepth, jstH, jstWall]} />
              <meshStandardMaterial
                color="#eceae2"
                roughness={0.5}
                transparent={preview}
                opacity={opacity}
                depthWrite={!preview}
              />
            </mesh>
            <mesh
              position={[
                jstDepth * 0.3,
                -jstH * 0.25,
                sz * (jstW * 0.5 + jstWall * 0.25),
              ]}
            >
              <boxGeometry args={[jstDepth * 0.36, jstH * 0.36, jstWall * 0.6]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.9}
                roughness={0.26}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
          </group>
        ))}
        {/* Polarization key notch ribs on top edge */}
        {([-1, 1] as const).map((sz) => (
          <mesh
            key={`jst-key-${sz}`}
            position={[-jstDepth * 0.14, jstH * 0.5 + jstWall * 0.22, sz * jstW * 0.25]}
          >
            <boxGeometry args={[jstDepth * 0.55, jstWall * 0.44, jstWall * 0.7]} />
            <meshStandardMaterial
              color="#e7e4db"
              roughness={0.52}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        ))}
        {/* Dark interior recess backdrop */}
        <mesh position={[jstDepth * 0.5 - jstWall * 1.08, 0, 0]}>
          <boxGeometry args={[jstWall * 0.2, jstH - jstWall * 1.9, jstW - jstWall * 1.9]} />
          <meshStandardMaterial
            color="#111419"
            roughness={0.95}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
        {/* 3 brass/gold contact pins */}
        {pinOffsetsZ.map((pz, idx) => (
          <mesh key={idx} position={[-jstDepth * 0.06, 0, pz]}>
            <boxGeometry args={[jstDepth * 0.64, jstH * 0.13, jstW * 0.075]} />
            <meshStandardMaterial
              color="#e0be63"
              metalness={0.92}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        ))}
      </group>

      {/* 4. Stepped M12×0.5 Lens Assembly (+X Forward) */}
      <group position={[bodyFrontX, 0, 0]}>
        {/* Rounded-square M12 lens holder pedestal flange */}
        <mesh
          position={[lensTotalL * 0.082, 0, 0]}
          geometry={pedestalGeo}
          castShadow={!preview}
          receiveShadow={!preview}
        >
          <meshStandardMaterial
            color="#13161c"
            roughness={0.5}
            metalness={0.22}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>
        {/* Two diagonal holder mounting screws */}
        {([-1, 1] as const).map((d) => (
          <MicroHexScrew
            key={`ped-screw-${d}`}
            position={[
              lensTotalL * 0.165,
              d * h * 0.32,
              d * w * 0.32,
            ]}
            rotation={[0, 0, -Math.PI / 2]}
            radius={screwR * 0.85}
            preview={preview}
            opacity={opacity}
          />
        ))}

        {/* Exposed fine-threaded M12×0.5 mount neck */}
        <mesh
          position={[lensTotalL * 0.22, 0, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          castShadow={!preview}
        >
          <cylinderGeometry
            args={[m12ThreadR, m12ThreadR, lensTotalL * 0.18, 40]}
          />
          <meshStandardMaterial
            color="#cbd5e1"
            map={threadTex?.map ?? null}
            bumpMap={threadTex?.bumpMap ?? null}
            bumpScale={m12ThreadR * 0.04}
            metalness={0.78}
            roughness={0.34}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>

        {/* Knurled aluminum locking collar ring */}
        <mesh
          position={[lensTotalL * 0.31, 0, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          castShadow={!preview}
        >
          <cylinderGeometry
            args={[lockRingR, lockRingR, lensTotalL * 0.125, 48]}
          />
          <meshStandardMaterial
            color="#1a1f28"
            bumpMap={knurlTex?.bumpMap ?? null}
            bumpScale={lockRingR * 0.045}
            roughnessMap={knurlTex?.roughnessMap ?? null}
            roughness={knurlTex ? 1 : 0.38}
            metalness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>

        {/* Main lathe-profiled stepped lens barrel + anti-glare internal baffles */}
        <mesh
          geometry={lensBarrelGeo}
          rotation={[0, 0, -Math.PI / 2]}
          castShadow={!preview}
          receiveShadow={!preview}
        >
          <meshStandardMaterial
            color="#12151b"
            roughness={0.36}
            metalness={0.62}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>

        {/* Thin anodized optical accent beauty ring */}
        <mesh
          position={[lensTotalL * 0.482, 0, 0]}
          rotation={[0, 0, -Math.PI / 2]}
        >
          <cylinderGeometry
            args={[outerBarrelR * 0.91, outerBarrelR * 0.91, lensTotalL * 0.042, 48]}
          />
          <meshStandardMaterial
            color="#dc2626"
            metalness={0.82}
            roughness={0.28}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>

        {/* Axial knurled focus grip sleeve wrapping wide outer barrel */}
        <mesh
          position={[lensTotalL * 0.665, 0, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          castShadow={!preview}
        >
          <cylinderGeometry
            args={[outerBarrelR * 1.012, outerBarrelR * 1.012, lensTotalL * 0.25, 48, 1, true]}
          />
          <meshStandardMaterial
            color="#181c23"
            bumpMap={knurlTex?.bumpMap ?? null}
            bumpScale={outerBarrelR * 0.045}
            roughnessMap={knurlTex?.roughnessMap ?? null}
            roughness={knurlTex ? 1 : 0.4}
            metalness={0.58}
            transparent={preview}
            opacity={opacity}
            depthWrite={!preview}
          />
        </mesh>

        {/* Flat front bezel marking ring ("2.1mm F2.0 / 1/1.8\" CMOS") */}
        <mesh
          position={[lensTotalL * 0.963, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <ringGeometry args={[bezelInnerR, bezelOuterR * 0.995, 48]} />
          <meshStandardMaterial
            color="#ffffff"
            map={bezelTex ?? null}
            roughness={0.44}
            metalness={0.28}
            transparent={preview}
            opacity={opacity}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        {/* 5. Multi-Element Optical Stack */}
        {/* Deep matte-black sensor chamber floor */}
        <mesh
          position={[lensTotalL * 0.72, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <circleGeometry args={[bezelInnerR * 0.9, 32]} />
          <meshStandardMaterial
            color="#06080d"
            roughness={0.96}
            metalness={0.05}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>

        {/* Internal CMOS IR-cut purple-emerald tinted glass element */}
        <mesh
          position={[lensTotalL * 0.755, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <circleGeometry args={[bezelInnerR * 0.62, 32]} />
          <meshPhysicalMaterial
            color="#0f766e"
            emissive="#1e1b4b"
            emissiveIntensity={0.35}
            roughness={0.08}
            metalness={0.65}
            clearcoat={0.9}
            clearcoatRoughness={0.05}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>

        {/* Dark 6-blade internal iris aperture mask */}
        <mesh
          position={[lensTotalL * 0.805, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <ringGeometry args={[bezelInnerR * 0.54, bezelInnerR * 0.88, 6]} />
          <meshStandardMaterial
            color="#101318"
            roughness={0.86}
            metalness={0.18}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>

        {/* Outer convex meniscus coated glass element with subtle AR iridescence */}
        <mesh
          geometry={lensDomeGeo}
          rotation={[0, 0, -Math.PI / 2]}
        >
          <meshPhysicalMaterial
            color="#0c1d46"
            roughness={0.04}
            metalness={0.22}
            clearcoat={1}
            clearcoatRoughness={0.03}
            reflectivity={1}
            iridescence={0.95}
            iridescenceIOR={1.42}
            iridescenceThicknessRange={[190, 460]}
            transparent
            opacity={preview ? 0.42 : 0.76}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}