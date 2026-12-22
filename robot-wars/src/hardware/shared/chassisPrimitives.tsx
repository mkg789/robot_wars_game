import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MountingPatternOverlay } from "../../components/viewport/CustomMeshModel";
import {
  getFoundationGeometryDescriptor,
  TOP_PLATE_LENGTH_RATIO,
  TOP_PLATE_STANDOFF_GAP_M,
  TOP_PLATE_WIDTH_RATIO,
} from "../../features/robot-builder/logic/geometryAdapters";
import type {
  FoundationConfig,
  MountingPatternConfig,
} from "../../features/robot-builder/types/robot.types";

type ChassisGraphicsBaseProps = {
  size: [number, number, number];
  color: string;
  selected?: boolean;
  preview?: boolean;
  proceduralDatumOnly?: boolean;
  mountingPatterns?: readonly MountingPatternConfig[];
  foundation?: FoundationConfig | null;
};

function getMaterialProps(preview: boolean) {
  return {
    transparent: preview,
    opacity: preview ? 0.48 : 1,
    depthWrite: !preview,
  };
}

function useDeferredDispose<T extends { dispose: () => void }>(
  resource: T | null
) {
  const timersRef = useRef(new Map<T, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (!resource) return;
    const timers = timersRef.current;
    const pending = timers.get(resource);
    if (pending !== undefined) {
      clearTimeout(pending);
      timers.delete(resource);
    }
    return () => {
      timers.set(
        resource,
        setTimeout(() => {
          resource.dispose();
          timers.delete(resource);
        }, 0)
      );
    };
  }, [resource]);
}

function traceRoundedRect2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

function addRoundedRectShapePath(
  target: THREE.Shape | THREE.Path,
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number,
  clockwise: boolean
) {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  if (clockwise) {
    target.moveTo(cx - hw + r, cy - hh);
    target.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + r);
    target.lineTo(cx - hw, cy + hh - r);
    target.quadraticCurveTo(cx - hw, cy + hh, cx - hw + r, cy + hh);
    target.lineTo(cx + hw - r, cy + hh);
    target.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - r);
    target.lineTo(cx + hw, cy - hh + r);
    target.quadraticCurveTo(cx + hw, cy - hh, cx + hw - r, cy - hh);
    target.closePath();
  } else {
    target.moveTo(cx - hw + r, cy - hh);
    target.lineTo(cx + hw - r, cy - hh);
    target.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + r);
    target.lineTo(cx + hw, cy + hh - r);
    target.quadraticCurveTo(cx + hw, cy + hh, cx + hw - r, cy + hh);
    target.lineTo(cx - hw + r, cy + hh);
    target.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - r);
    target.lineTo(cx - hw, cy - hh + r);
    target.quadraticCurveTo(cx - hw, cy - hh, cx - hw + r, cy - hh);
    target.closePath();
  }
}

function createChassisDeckTexture(params: {
  length: number;
  width: number;
  cornerR: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { length, width, cornerR } = params;
  const px = (xM: number) => (xM / length + 0.5) * W;
  const py = (zM: number) => (zM / width + 0.5) * H;
  const crPx = (cornerR / Math.min(length, width)) * Math.min(W, H) * 0.9;

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  traceRoundedRect2D(ctx, 8, 8, W - 16, H - 16, crPx);
  ctx.clip();

  // Subtle brushed aluminum grain running longitudinally (+X)
  for (let y = 0; y < H; y += 3) {
    const shade = (y * 17) % 10 > 4 ? 255 : 15;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.025)`;
    ctx.fillRect(0, y, W, 1.5);
  }

  // Faint machined perimeter seam & internal deck grid crosshairs
  ctx.strokeStyle = "rgba(226, 232, 240, 0.22)";
  ctx.lineWidth = 2;
  traceRoundedRect2D(ctx, 26, 26, W - 52, H - 52, Math.max(8, crPx * 0.6));
  ctx.stroke();

  ctx.strokeStyle = "rgba(226, 232, 240, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(px(-length * 0.34), py(0));
  ctx.lineTo(px(length * 0.34), py(0));
  ctx.moveTo(px(0), py(-width * 0.32));
  ctx.lineTo(px(0), py(width * 0.32));
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp subtle FWD +X indicator chevron near nose edge
  ctx.fillStyle = "rgba(245, 158, 11, 0.72)";
  const ax = px(length * 0.36);
  const ay = py(0);
  ctx.beginPath();
  ctx.moveTo(ax + 16, ay);
  ctx.lineTo(ax - 8, ay - 11);
  ctx.lineTo(ax - 3, ay);
  ctx.lineTo(ax - 8, ay + 11);
  ctx.closePath();
  ctx.fill();

  ctx.font = "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(241, 245, 249, 0.62)";
  ctx.fillText("FWD +X", ax - 14, ay + 1);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createTopPlateDeckTexture(params: {
  length: number;
  width: number;
  cornerR: number;
  hasWeightReliefSlots: boolean;
  slotL: number;
  slotW: number;
  slotR: number;
  slotXs: readonly number[];
  slotZs: readonly number[];
  standoffX: number;
  standoffZ: number;
  standoffOuterR: number;
}): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const {
    length,
    width,
    cornerR,
    hasWeightReliefSlots,
    slotL,
    slotW,
    slotR,
    slotXs,
    slotZs,
    standoffX,
    standoffZ,
    standoffOuterR,
  } = params;

  // Plane rotated [-Math.PI/2, 0, 0]: px maps -X -> +X, py maps -Z -> +Z
  const px = (xM: number) => (xM / length + 0.5) * W;
  const py = (zM: number) => (zM / width + 0.5) * H;
  const sx = (dimM: number) => (dimM / length) * W;
  const sy = (dimM: number) => (dimM / width) * H;
  const crPx = (cornerR / Math.min(length, width)) * Math.min(W, H);

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  traceRoundedRect2D(ctx, 2, 2, W - 4, H - 4, crPx);
  ctx.clip();

  // Fine brushed aluminum horizontal grain
  for (let y = 0; y < H; y += 3) {
    const shade = (y * 13) % 8 > 3 ? 255 : 20;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.032)`;
    ctx.fillRect(0, y, W, 1.5);
  }

  // Subtle dashed electronics mounting bay outline inside central spine
  const bayL = length * 0.68;
  const bayW = width * 0.36;
  ctx.strokeStyle = "rgba(241, 245, 249, 0.32)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  traceRoundedRect2D(
    ctx,
    px(-bayL * 0.5),
    py(-bayW * 0.5),
    sx(bayL),
    sy(bayW),
    10
  );
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle alignment dot matrix across central solid spine
  ctx.fillStyle = "rgba(226, 232, 240, 0.25)";
  const cols = [-0.28, -0.14, 0, 0.14, 0.28];
  const rows = [-0.12, 0, 0.12];
  for (const cx of cols) {
    for (const cz of rows) {
      ctx.beginPath();
      ctx.arc(px(cx * length), py(cz * width), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp subtle FWD +X arrow near nose center
  const arrowX = px(length * 0.36);
  const arrowY = py(0);
  ctx.fillStyle = "rgba(245, 158, 11, 0.8)";
  ctx.beginPath();
  ctx.moveTo(arrowX + 16, arrowY);
  ctx.lineTo(arrowX - 7, arrowY - 10);
  ctx.lineTo(arrowX - 2, arrowY);
  ctx.lineTo(arrowX - 7, arrowY + 10);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = "800 17px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.68)";
  ctx.fillText("FWD +X", arrowX - 13, arrowY + 0.5);

  ctx.textAlign = "left";
  ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(226, 232, 240, 0.45)";
  ctx.fillText("TOP DECK", px(-length * 0.43), py(0));

  // Corner standoff crosshair rings framing the 4 M3 mounting points
  ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
  ctx.lineWidth = 1.6;
  for (const xSign of [-1, 1] as const) {
    for (const zSign of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(
        px(xSign * standoffX),
        py(zSign * standoffZ),
        sx(standoffOuterR * 1.45),
        sy(standoffOuterR * 1.45),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  }

  // Punch transparent cutouts over the machined weight-relief slots
  if (hasWeightReliefSlots) {
    ctx.globalCompositeOperation = "destination-out";
    for (const sxPos of slotXs) {
      for (const szPos of slotZs) {
        traceRoundedRect2D(
          ctx,
          px(sxPos - slotL * 0.5),
          py(szPos - slotW * 0.5),
          sx(slotL),
          sy(slotW),
          (slotR / Math.min(length, width)) * Math.min(W, H)
        );
        ctx.fill();
      }
    }
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Flush-seated socket/hex fastener stacked strictly upward from y = 0. */
function Fastener({
  radius,
  preview = false,
}: {
  radius: number;
  preview?: boolean;
}) {
  const safeR = Math.max(0.0006, radius);
  const washerH = Math.max(0.00022, safeR * 0.22);
  const headH = Math.max(0.00055, safeR * 0.58);
  const socketH = Math.max(0.00012, headH * 0.14);
  const materialProps = getMaterialProps(preview);
  const castShadow = !preview;

  return (
    <group>
      {/* Flat stainless washer flush at y = 0 */}
      <mesh position={[0, washerH * 0.5, 0]} castShadow={castShadow}>
        <cylinderGeometry
          args={[safeR * 1.15, safeR * 1.18, washerH, 20]}
        />
        <meshStandardMaterial
          color="#b8c2cc"
          metalness={0.9}
          roughness={0.26}
          {...materialProps}
        />
      </mesh>
      {/* 6-sided machined hex cap head seated directly atop washer */}
      <mesh
        position={[0, washerH + headH * 0.5, 0]}
        castShadow={castShadow}
      >
        <cylinderGeometry args={[safeR * 0.84, safeR * 0.86, headH, 6]} />
        <meshStandardMaterial
          color="#82909d"
          metalness={0.92}
          roughness={0.28}
          {...materialProps}
        />
      </mesh>
      {/* Recessed dark inner hex socket at top face */}
      <mesh position={[0, washerH + headH + 0.00003, 0]}>
        <cylinderGeometry
          args={[safeR * 0.36, safeR * 0.36, socketH, 6]}
        />
        <meshStandardMaterial
          color="#1e2935"
          metalness={0.45}
          roughness={0.62}
          {...materialProps}
        />
      </mesh>
    </group>
  );
}

/** Flush-seated stepped mounting boss stacked strictly upward from y = 0. */
function MountingPoint({
  radius,
  preview = false,
}: {
  radius: number;
  preview?: boolean;
}) {
  const safeR = Math.max(0.0012, radius);
  const flangeH = Math.max(0.00045, safeR * 0.24);
  const materialProps = getMaterialProps(preview);
  const castShadow = !preview;

  return (
    <group>
      {/* Outer anodized mounting boss flush at y = 0 */}
      <mesh position={[0, flangeH * 0.5, 0]} castShadow={castShadow}>
        <cylinderGeometry
          args={[safeR * 1.5, safeR * 1.62, flangeH, 28]}
        />
        <meshStandardMaterial
          color="#475569"
          metalness={0.8}
          roughness={0.34}
          {...materialProps}
        />
      </mesh>
      {/* Machined chamfer collar ring seated around the upper rim */}
      <mesh
        position={[0, flangeH * 0.9, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <torusGeometry args={[safeR * 1.1, safeR * 0.1, 8, 24]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.92}
          roughness={0.24}
          {...materialProps}
        />
      </mesh>
      {/* Dark threaded bore inset */}
      <mesh position={[0, flangeH + 0.00004, 0]}>
        <cylinderGeometry
          args={[safeR * 0.64, safeR * 0.64, 0.00012, 20]}
        />
        <meshStandardMaterial
          color="#161f29"
          metalness={0.5}
          roughness={0.62}
          {...materialProps}
        />
      </mesh>
    </group>
  );
}

export function ChassisBaseGraphics({
  size,
  color,
  selected = false,
  preview = false,
  proceduralDatumOnly = false,
  mountingPatterns,
}: ChassisGraphicsBaseProps) {
  const safeLength = Math.max(0.02, size[0]);
  const safeHeight = Math.max(0.01, size[1]);
  const safeWidth = Math.max(0.02, size[2]);

  if (proceduralDatumOnly) {
    return (
      <group>
        {selected && (
          <mesh>
            <boxGeometry args={[safeLength, safeHeight, safeWidth]} />
            <meshBasicMaterial
              color="#38bdf8"
              wireframe
              transparent
              opacity={0.35}
              depthWrite={false}
            />
          </mesh>
        )}
        <MountingPatternOverlay patterns={mountingPatterns} />
      </group>
    );
  }

  const materialProps = getMaterialProps(preview);
  const castShadow = !preview;
  const receiveShadow = !preview;

  const chassisDescriptor = getFoundationGeometryDescriptor({
    length: safeLength,
    width: safeWidth,
    height: safeHeight,
  });
  const edgeRailWidth = chassisDescriptor.baseDeckEdgeRail.width;
  const edgeRailHeight = chassisDescriptor.baseDeckEdgeRail.height;
  const endPlateThickness = Math.min(0.024, safeLength * 0.042);
  const boltRadius = chassisDescriptor.baseDeckBoltRadius;
  const bodyRadius = Math.min(
    0.024,
    safeHeight * 0.16,
    safeLength * 0.04,
    safeWidth * 0.04
  );
  // Shorten main tub slightly along X so end plates never share coplanar ±X faces
  const tubLength = Math.max(0.01, safeLength - 0.0014);
  const railColor = selected ? "#d6a55a" : "#cbd5e1";

  const deckTexture = useMemo(
    () =>
      createChassisDeckTexture({
        length: tubLength,
        width: safeWidth,
        cornerR: bodyRadius,
      }),
    [bodyRadius, safeWidth, tubLength]
  );
  useDeferredDispose(deckTexture);

  const boltPositions = chassisDescriptor.baseDeckBolts.map(
    (b) => [b.x, safeHeight * 0.5, b.z] as [number, number, number]
  );

  const mountingPositions = ([-1, 1] as const).flatMap((xSide) =>
    ([-1, 1] as const).map(
      (zSide) =>
        [
          xSide * safeLength * 0.29,
          safeHeight * 0.5,
          zSide * safeWidth * 0.27,
        ] as [number, number, number]
    )
  );

  const railGrooveDepth = Math.min(0.0018, edgeRailHeight * 0.22);
  const railShoulderW = edgeRailWidth * 0.28;
  const railCoreH = Math.max(0.001, edgeRailHeight - railGrooveDepth);
  const railLen = chassisDescriptor.baseDeckEdgeRail.length;
  const endPlateH = safeHeight * 0.82;
  const endPlateW = safeWidth * 0.88;
  const endPlateRadius = Math.min(
    0.012,
    endPlateH * 0.12,
    endPlateW * 0.03,
    endPlateThickness * 0.28
  );

  return (
    <group>
      {/* Main structural chassis tub */}
      <RoundedBox
        args={[tubLength, safeHeight, safeWidth]}
        radius={bodyRadius}
        smoothness={4}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.74}
          roughness={0.32}
          emissive={selected ? "#754b1b" : "#000000"}
          emissiveIntensity={selected ? 0.14 : 0}
          {...materialProps}
        />
      </RoundedBox>

      {/* Brushed top-deck seam markings & FWD +X indicator */}
      {deckTexture && (
        <mesh
          position={[0, safeHeight * 0.5 + 0.00008, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[tubLength, safeWidth]} />
          <meshStandardMaterial
            map={deckTexture}
            transparent
            opacity={preview ? 0.35 : 0.92}
            roughness={0.55}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Side cooling louver accents along ±Z lower flanks */}
      {([-1, 1] as const).map((zSide) =>
        ([-0.16, -0.08, 0, 0.08, 0.16] as const).map((xFrac, idx) => (
          <mesh
            key={`louver-${zSide}-${idx}`}
            position={[
              xFrac * safeLength,
              -safeHeight * 0.06,
              zSide * (safeWidth * 0.5 + 0.0002),
            ]}
          >
            <boxGeometry
              args={[safeLength * 0.042, safeHeight * 0.42, 0.0005]}
            />
            <meshStandardMaterial
              color="#1e293b"
              metalness={0.3}
              roughness={0.68}
              {...materialProps}
            />
          </mesh>
        ))
      )}

      {/* Raised machined ±Z side rails with recessed top slot channels */}
      {([-1, 1] as const).map((side) => {
        const railZ = side * (safeWidth * 0.5 - edgeRailWidth * 0.5);
        return (
          <group key={`side-rail-${side}`}>
            <RoundedBox
              args={[railLen, railCoreH, edgeRailWidth]}
              position={[0, safeHeight * 0.5 + railCoreH * 0.5, railZ]}
              radius={Math.min(
                edgeRailWidth * 0.22,
                railCoreH * 0.28,
                railLen * 0.02
              )}
              smoothness={3}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <meshStandardMaterial
                color={railColor}
                metalness={0.82}
                roughness={0.28}
                {...materialProps}
              />
            </RoundedBox>
            {/* Dark recessed T-slot floor strip down rail center */}
            <mesh
              position={[0, safeHeight * 0.5 + railCoreH + 0.00004, railZ]}
            >
              <boxGeometry
                args={[railLen * 0.96, 0.00012, edgeRailWidth * 0.36]}
              />
              <meshStandardMaterial
                color="#1f2937"
                metalness={0.4}
                roughness={0.72}
                {...materialProps}
              />
            </mesh>
            {/* Twin machined shoulder lips flanking the rail slot */}
            {([-1, 1] as const).map((lipSide) => (
              <mesh
                key={`rail-lip-${lipSide}`}
                position={[
                  0,
                  safeHeight * 0.5 + railCoreH + railGrooveDepth * 0.5,
                  railZ + lipSide * (edgeRailWidth * 0.5 - railShoulderW * 0.5),
                ]}
                castShadow={castShadow}
              >
                <boxGeometry
                  args={[railLen * 0.98, railGrooveDepth, railShoulderW]}
                />
                <meshStandardMaterial
                  color={railColor}
                  metalness={0.86}
                  roughness={0.26}
                  {...materialProps}
                />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Beveled front (+X) and rear (-X) armor end plates with recessed fasteners */}
      {([-1, 1] as const).map((side) => {
        const isFront = side > 0;
        const plateX = side * (safeLength * 0.5 - endPlateThickness * 0.5);
        return (
          <group key={`end-plate-${side}`}>
            <RoundedBox
              args={[endPlateThickness, endPlateH, endPlateW]}
              position={[plateX, 0, 0]}
              radius={endPlateRadius}
              smoothness={3}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <meshStandardMaterial
                color="#4d5b69"
                metalness={0.78}
                roughness={0.34}
                {...materialProps}
              />
            </RoundedBox>
            {/* Subtle amber front-identification bar on +X nose face */}
            {isFront && (
              <mesh
                position={[
                  safeLength * 0.5 + 0.00018,
                  endPlateH * 0.28,
                  0,
                ]}
              >
                <boxGeometry
                  args={[0.00045, Math.max(0.0022, endPlateH * 0.09), endPlateW * 0.72]}
                />
                <meshStandardMaterial
                  color="#f59e0b"
                  metalness={0.25}
                  roughness={0.42}
                  {...materialProps}
                />
              </mesh>
            )}
            {/* End-plate mounting bolts facing outward (±X) */}
            {([-0.32, 0.32] as const).map((zFrac, idx) => (
              <group
                key={`end-bolt-${idx}`}
                position={[
                  side * (safeLength * 0.5),
                  0,
                  zFrac * safeWidth,
                ]}
                rotation={[0, 0, -side * (Math.PI / 2)]}
              >
                <Fastener radius={boltRadius * 0.75} preview={preview} />
              </group>
            ))}
          </group>
        );
      })}

      {/* Seated side-rail retention fasteners */}
      {([-1, 1] as const).flatMap((side) =>
        ([-0.32, 0, 0.32] as const).map((fraction, index) => (
          <group
            key={`rail-fastener-${side}-${index}`}
            position={[
              fraction * safeLength,
              safeHeight * 0.5 + edgeRailHeight,
              side * (safeWidth * 0.5 - edgeRailWidth * 0.5),
            ]}
          >
            <Fastener radius={boltRadius * 0.76} preview={preview} />
          </group>
        ))
      )}

      {/* Corner structural deck fasteners */}
      {boltPositions.map(([x, y, z], index) => (
        <group key={`chassis-bolt-${index}`} position={[x, y, z]}>
          <Fastener radius={boltRadius} preview={preview} />
        </group>
      ))}

      {/* Internal stepped deck mounting bosses */}
      {mountingPositions.map(([x, y, z], index) => (
        <group key={`mounting-point-${index}`} position={[x, y, z]}>
          <MountingPoint radius={boltRadius * 1.5} preview={preview} />
        </group>
      ))}
    </group>
  );
}

export function TopPlateModel({
  size,
  color,
  selected = false,
  preview = false,
  foundation = null,
}: ChassisGraphicsBaseProps) {
  const safeLength = Math.max(0.01, size[0]);
  const safeThickness = Math.max(0.001, size[1]);
  const safeWidth = Math.max(0.01, size[2]);
  const materialProps = getMaterialProps(preview);
  const castShadow = !preview;
  const receiveShadow = !preview;

  const plateDescriptor = foundation
    ? getFoundationGeometryDescriptor({
        ...foundation,
        topPlateThickness: safeThickness,
      })
    : getFoundationGeometryDescriptor({
        length: safeLength / TOP_PLATE_LENGTH_RATIO,
        width: safeWidth / TOP_PLATE_WIDTH_RATIO,
        height: 0.06,
        topPlateThickness: safeThickness,
      });
  const boltRadius = plateDescriptor.topPlateBoltRadius;

  // Corner standoff positions shared verbatim between corner bolts, hex standoffs, and deck markings
  const standoffX = plateDescriptor.topPlateStandoffX;
  const standoffZ = plateDescriptor.topPlateStandoffZ;
  const standoffOuterR = plateDescriptor.topPlateStandoffs[0].outerRadius;
  const standoffH = TOP_PLATE_STANDOFF_GAP_M;
  const standoffWasherH = Math.min(0.0012, standoffH * 0.08);
  const standoffCenterY = -safeThickness * 0.5 - standoffH * 0.5;

  // Under-plate stiffener ribs tucked flush underneath the solid center spine (clear of slots)
  const ribH = Math.max(
    0.0012,
    Math.min(0.006, standoffH * 0.18, safeThickness * 1.6)
  );
  const ribW = Math.max(0.003, Math.min(0.014, safeWidth * 0.04));
  const ribL = safeLength * 0.78;
  const ribRadius = Math.min(ribH * 0.25, ribW * 0.25, ribL * 0.05);

  // Machined weight-relief slots (~10% area cutout, aligned with assemblyStoreHelpers 0.88 fill)
  const hasWeightReliefSlots = safeLength >= 0.11 && safeWidth >= 0.09;
  const bevelT = Math.min(0.0003, safeThickness * 0.14);
  const bevelS = Math.min(0.00045, Math.min(safeLength, safeWidth) * 0.004);
  const cornerR = Math.min(0.012, Math.min(safeLength, safeWidth) * 0.06);
  const slotL = safeLength * 0.18;
  const slotW = safeWidth * 0.095;
  const slotR = Math.min(slotW * 0.44, slotL * 0.25);
  const slotXSpan = safeLength * 0.28;
  const slotZOffset = safeWidth * 0.26;

  const plateGeo = useMemo(() => {
    const outerL = Math.max(0.004, safeLength - 2 * bevelS);
    const outerW = Math.max(0.004, safeWidth - 2 * bevelS);
    const shape = new THREE.Shape();
    addRoundedRectShapePath(shape, 0, 0, outerL, outerW, cornerR, false);

    if (hasWeightReliefSlots) {
      for (const sxPos of [-slotXSpan, 0, slotXSpan]) {
        for (const szPos of [-slotZOffset, slotZOffset]) {
          const hole = new THREE.Path();
          addRoundedRectShapePath(
            hole,
            sxPos,
            -szPos,
            slotL + 2 * bevelS,
            slotW + 2 * bevelS,
            slotR + bevelS,
            true
          );
          shape.holes.push(hole);
        }
      }
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.0002, safeThickness - 2 * bevelT),
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 2,
      curveSegments: 14,
    });
    geo.rotateX(-Math.PI / 2);
    // Shift vertically so plate spans exact [-safeThickness/2, +safeThickness/2]
    geo.translate(0, bevelT - safeThickness * 0.5, 0);
    return geo;
  }, [
    bevelS,
    bevelT,
    cornerR,
    hasWeightReliefSlots,
    safeLength,
    safeThickness,
    safeWidth,
    slotL,
    slotR,
    slotW,
    slotXSpan,
    slotZOffset,
  ]);
  useDeferredDispose(plateGeo);

  const deckTexture = useMemo(
    () =>
      createTopPlateDeckTexture({
        length: safeLength,
        width: safeWidth,
        cornerR,
        hasWeightReliefSlots,
        slotL,
        slotW,
        slotR,
        slotXs: [-slotXSpan, 0, slotXSpan],
        slotZs: [-slotZOffset, slotZOffset],
        standoffX,
        standoffZ,
        standoffOuterR,
      }),
    [
      cornerR,
      hasWeightReliefSlots,
      safeLength,
      safeWidth,
      slotL,
      slotR,
      slotW,
      slotXSpan,
      slotZOffset,
      standoffOuterR,
      standoffX,
      standoffZ,
    ]
  );
  useDeferredDispose(deckTexture);

  // 10 perimeter M3 fasteners with outer corners aligned directly over the 4 hex standoffs
  const fasteners = plateDescriptor.topPlateBolts.map(
    (b, index) => [b.x, safeThickness * 0.5, b.z, index] as [number, number, number, number]
  );

  return (
    <group>
      {/* CNC-beveled anodized top plate with real weight-relief slots */}
      <mesh
        geometry={plateGeo}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.82}
          roughness={0.28}
          emissive={selected ? "#754b1b" : "#000000"}
          emissiveIntensity={selected ? 0.14 : 0}
          {...materialProps}
        />
      </mesh>

      {/* Flush brushed deck overlay with central bay boundary & FWD +X marker */}
      {deckTexture && (
        <mesh
          position={[0, safeThickness * 0.5 + 0.00006, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[safeLength, safeWidth]} />
          <meshStandardMaterial
            map={deckTexture}
            transparent
            opacity={preview ? 0.36 : 0.94}
            roughness={0.5}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Perimeter M3 fasteners (corner bolts seated straight over the hex standoffs) */}
      {fasteners.map(([x, y, z, id]) => (
        <group key={`top-plate-fastener-${id}`} position={[x, y, z]}>
          <Fastener radius={boltRadius} preview={preview} />
        </group>
      ))}

      {/* Under-deck reinforcement ribs flush beneath the solid center spine */}
      {([-1, 1] as const).map((side) => (
        <RoundedBox
          key={`top-reinforcement-${side}`}
          args={[ribL, ribH, ribW]}
          position={[
            0,
            -safeThickness * 0.5 - ribH * 0.5,
            side * safeWidth * 0.175,
          ]}
          radius={ribRadius}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#5b6a78"
            metalness={0.8}
            roughness={0.34}
            {...materialProps}
          />
        </RoundedBox>
      ))}

      {/* 4 corner hexagonal aluminum standoffs spanning exact TOP_PLATE_STANDOFF_GAP_M */}
      {plateDescriptor.topPlateStandoffs.map((standoff, idx) => (
        <group
          key={`deck-standoff-${idx}`}
          position={[standoff.x, 0, standoff.z]}
        >
          {/* Hexagonal standoff column */}
          <mesh position={[0, standoffCenterY, 0]} castShadow={castShadow}>
            <cylinderGeometry
              args={[standoff.outerRadius, standoff.outerRadius, standoff.height, 6]}
            />
            <meshStandardMaterial
              color="#94a3b8"
              metalness={0.88}
              roughness={0.26}
              {...materialProps}
            />
          </mesh>
          {/* Top & bottom stainless collar washers flush against plate & chassis */}
          {([-1, 1] as const).map((endSign) => (
            <mesh
              key={`st-washer-${endSign}`}
              position={[
                0,
                standoffCenterY +
                  endSign * (standoff.height * 0.5 - standoffWasherH * 0.5),
                0,
              ]}
              castShadow={castShadow}
            >
              <cylinderGeometry
                args={[
                  standoff.outerRadius * 1.16,
                  standoff.outerRadius * 1.16,
                  standoffWasherH,
                  18,
                ]}
              />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.92}
                roughness={0.22}
                {...materialProps}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}