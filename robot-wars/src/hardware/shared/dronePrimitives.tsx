import { useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../contracts";
import { useDeferredResourceCleanup } from "./pcbMaterials";

/** Unified CW/CCW safety & orientation color tokens shared across props, sweep rings, and decals. */
export const PROPELLER_CW_COLOR = "#06b6d4"; // Cyan — clockwise viewed from +Y above
export const PROPELLER_CCW_COLOR = "#f59e0b"; // Amber — counter-clockwise viewed from +Y above

export interface PropellerProfileParams {
  readonly diameter: number;
  readonly radius: number;
  readonly totalHeight: number;
  readonly hubR: number;
  readonly hubH: number;
  readonly nutR: number;
  readonly nutH: number;
  readonly bladeRootR: number;
  readonly maxChord: number;
  readonly bladeThick: number;
  readonly tipStripeStartU: number;
  readonly rootTwistRad: number;
  readonly tipTwistRad: number;
  readonly bladeCount: 2 | 3;
  readonly spinDirection: "cw" | "ccw";
}

/**
 * Shared hub height formula so `mountingInterfaces.ts`, presets, and `PropellerGraphics`
 * always seat the bottom of the prop hub strictly flush at local `y = -hubH / 2`.
 */
export function getPropellerHubHeight(sizeY: number): number {
  const safeH = Math.max(0.008, Math.min(0.025, Number.isFinite(sizeY) ? sizeY : 0.012));
  return safeH * 0.68;
}

/**
 * Derives realistic, compact multirotor propeller dimensions strictly in horizontal X-Z
 * (spin axis = +Y), clamped against accidental axis swaps or inflated heights.
 */
export function computePropellerProfileParams(params: {
  readonly size: readonly [number, number, number];
  readonly bladeCount: 2 | 3;
  readonly spinDirection: "cw" | "ccw";
}): PropellerProfileParams {
  const { size, bladeCount, spinDirection } = params;
  const diameter = Math.max(0.05, Math.max(size[0], size[2]));
  const radius = diameter * 0.5;
  const is5InchClass = diameter <= 0.16;

  // Compact real-world hub + spinner nut envelope (never a tall spire)
  const totalHeight = is5InchClass
    ? Math.max(0.01, Math.min(0.014, size[1]))
    : Math.max(0.012, Math.min(0.018, size[1]));
  const hubH = getPropellerHubHeight(totalHeight);
  const hubR = is5InchClass
    ? Math.max(0.0062, Math.min(0.0078, radius * 0.115))
    : Math.max(0.0078, Math.min(0.0094, radius * 0.072));
  const nutR = hubR * 0.66;
  const nutH = Math.max(0.0038, Math.min(0.0065, totalHeight - hubH * 0.45));
  const maxChord = is5InchClass
    ? Math.max(0.014, Math.min(0.0175, radius * 0.25))
    : Math.max(0.022, Math.min(0.0265, radius * 0.195));
  const bladeThick = is5InchClass
    ? Math.max(0.0018, Math.min(0.0025, maxChord * 0.135))
    : Math.max(0.002, Math.min(0.003, maxChord * 0.105));

  return {
    diameter,
    radius,
    totalHeight,
    hubR,
    hubH,
    nutR,
    nutH,
    bladeRootR: hubR * 0.68,
    maxChord,
    bladeThick,
    tipStripeStartU: 0.87,
    rootTwistRad: (23 * Math.PI) / 180,
    tipTwistRad: (9.5 * Math.PI) / 180,
    bladeCount,
    spinDirection,
  };
}

/** Normalized blade chord planform (root cuff -> wide mid-blade -> rounded swept tip). */
function sampleBladeChordFactor(u: number): number {
  if (u < 0.14) {
    const t = u / 0.14;
    // Narrow reinforced root cuff flaring smoothly into the airfoil
    return 0.34 + 0.4 * (t * t * (3 - 2 * t));
  }
  if (u < 0.48) {
    const t = (u - 0.14) / 0.34;
    return 0.74 + 0.26 * Math.sin(t * Math.PI * 0.5);
  }
  if (u < 0.84) {
    const t = (u - 0.48) / 0.36;
    return 1.0 - 0.28 * Math.pow(t, 1.35);
  }
  const t = Math.min(1, (u - 0.84) / 0.16);
  // Elliptical taper into a clean rounded tip (keeps ~0.35 chord around u=0.95, closing smoothly at 1)
  return 0.72 * Math.sqrt(Math.max(0.002, 1 - t * t));
}

/** Slight backward aerodynamic tip sweep near the outer 35% of span. */
function sampleBladeSweepOffset(u: number, maxChord: number): number {
  if (u < 0.4) return 0;
  const t = (u - 0.4) / 0.6;
  return -maxChord * 0.16 * t * t;
}

/**
 * Generates a single smooth lofted airfoil blade `BufferGeometry` extending along +X.
 * Spin axis is +Y; CW blades have their raised leading edge facing +Z (moving CW from above),
 * CCW blades mirror cleanly with raised leading edge facing -Z (moving CCW from above).
 */
export function buildAirfoilBladeGeometry(
  profile: PropellerProfileParams,
  options?: {
    readonly uStart?: number;
    readonly uEnd?: number;
    readonly spanSegments?: number;
    readonly sectionSegments?: number;
    readonly shellOffsetM?: number;
    readonly capTip?: boolean;
  }
): THREE.BufferGeometry {
  const uStart = options?.uStart ?? 0;
  const uEnd = options?.uEnd ?? 1;
  const spanSegs = options?.spanSegments ?? 18;
  const secSegs = options?.sectionSegments ?? 16;
  const shellOffset = options?.shellOffsetM ?? 0;
  const capTip = options?.capTip ?? uEnd >= 0.999;
  const dirZ = profile.spinDirection === "cw" ? 1 : -1;
  const spanLen = profile.radius - profile.bladeRootR;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= spanSegs; i += 1) {
    const s = i / spanSegs;
    const u = uStart + (uEnd - uStart) * s;
    const r = profile.bladeRootR + spanLen * u;
    const chord = profile.maxChord * sampleBladeChordFactor(u) + shellOffset * 2;
    const twist =
      profile.rootTwistRad +
      (profile.tipTwistRad - profile.rootTwistRad) * Math.pow(u, 0.85);
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);

    // Root cuff is slightly thicker/rounder; outer blade is a crisp thin cambered airfoil
    const rootBlend = u < 0.18 ? 1 - u / 0.18 : 0;
    const thickness =
      profile.bladeThick * (1 + rootBlend * 0.55) * (u > 0.88 ? 1 - ((u - 0.88) / 0.12) * 0.45 : 1) +
      shellOffset * 2;
    const camberAmp = thickness * (0.28 * (1 - rootBlend));
    const sweepZ = sampleBladeSweepOffset(u, profile.maxChord) * dirZ;
    // Slight upward blade-root dihedral/cone so root stays clear of motor bell shoulder
    const coneY = profile.hubH * 0.06 * u;

    for (let j = 0; j < secSegs; j += 1) {
      // theta goes 0 (leading edge) -> PI (trailing edge) along upper surface, then back along lower
      const theta = (j / secSegs) * Math.PI * 2;
      const xc = 0.5 * (1 - Math.cos(theta)); // 0 = LE, 1 = TE
      // Positive zLocal = leading edge (+0.5c), negative = trailing edge (-0.5c)
      const zLocal = (0.5 - xc) * chord;
      const halfThick =
        thickness *
        0.5 *
        (1.45 * Math.sqrt(Math.max(0, xc)) - 0.65 * xc - 0.8 * xc * xc + 0.08 * (1 - xc));
      const signY = Math.sin(theta) >= 0 ? 1 : -1;
      const camber = camberAmp * 4 * xc * (1 - xc);
      const yLocal = camber + signY * halfThick;

      // Apply twist so leading edge (+zLocal) ALWAYS lifts UP (+Y) into the rotation tangent
      const yRot = yLocal * cosT + zLocal * sinT + coneY;
      const zRot = (zLocal * cosT - yLocal * sinT) * dirZ + sweepZ;

      positions.push(r, yRot, zRot);
    }
  }

  for (let i = 0; i < spanSegs; i += 1) {
    const rowA = i * secSegs;
    const rowB = (i + 1) * secSegs;
    for (let j = 0; j < secSegs; j += 1) {
      const nextJ = (j + 1) % secSegs;
      const a = rowA + j;
      const b = rowB + j;
      const c = rowA + nextJ;
      const d = rowB + nextJ;
      if (dirZ === 1) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  if (capTip) {
    const tipRow = spanSegs * secSegs;
    const tipCenterIdx = positions.length / 3;
    const tipR = profile.bladeRootR + spanLen * uEnd;
    const tipSweepZ = sampleBladeSweepOffset(uEnd, profile.maxChord) * dirZ;
    const tipConeY = profile.hubH * 0.06 * uEnd;
    positions.push(tipR + 0.0005, tipConeY, tipSweepZ);
    for (let j = 0; j < secSegs; j += 1) {
      const nextJ = (j + 1) % secSegs;
      if (dirZ === 1) {
        indices.push(tipRow + j, tipCenterIdx, tipRow + nextJ);
      } else {
        indices.push(tipRow + j, tipRow + nextJ, tipCenterIdx);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Shared realistic procedural multirotor propeller mesh:
 * - Horizontal disk in X-Z, spin axis strictly +Y
 * - Compact hub bottom flush at local y = -hubH / 2 seated on the motor bearing boss/collet
 * - Smooth lofted twisted airfoil blades with root cuffs & rounded swept tips
 * - Thin conformal safety tip stripes matching unified colors (CW = cyan, CCW = amber)
 * - Compact anodized aluminum hex/nyloc spinner nut + subtle CW/CCW collar ring
 */
export function PropellerGraphics({
  size,
  bladeCount,
  spinDirection,
  selected = false,
  preview = false,
}: HardwareGraphicsProps & {
  readonly bladeCount: 2 | 3;
  readonly spinDirection: "cw" | "ccw";
}) {
  const profile = useMemo(
    () => computePropellerProfileParams({ size, bladeCount, spinDirection }),
    [size, bladeCount, spinDirection]
  );

  const bladeGeometries = useMemo(() => {
    const main = buildAirfoilBladeGeometry(profile, {
      uStart: 0,
      uEnd: 1,
      spanSegments: 18,
      sectionSegments: 16,
      capTip: true,
    });
    const tipStripe = buildAirfoilBladeGeometry(profile, {
      uStart: profile.tipStripeStartU,
      uEnd: 1,
      spanSegments: 6,
      sectionSegments: 16,
      shellOffsetM: 0.00016,
      capTip: true,
    });
    return { main, tipStripe };
  }, [profile]);

  useDeferredResourceCleanup(bladeGeometries, (geoms) => {
    geoms.main.dispose();
    geoms.tipStripe.dispose();
  });

  const accentColor =
    spinDirection === "cw" ? PROPELLER_CW_COLOR : PROPELLER_CCW_COLOR;
  const bladeColor = selected ? "#e2e8f0" : "#1f2937";
  const opacity = preview ? 0.52 : 1;
  const matShared = {
    transparent: preview,
    opacity,
    depthWrite: !preview,
  };

  // Hub spans [-hubH/2, +hubH/2]; blades sit centered around y = 0; compact nut sits on top.
  const hubTopY = profile.hubH * 0.5;
  const flangeH = Math.max(0.0014, profile.hubH * 0.22);
  const nutBaseY = hubTopY + profile.nutH * 0.28;
  const nutCapY = hubTopY + profile.nutH * 0.72;

  return (
    <group name={`propeller-${bladeCount}blade-${spinDirection}`}>
      {/* Recessed mounting base flange (bottom flush at y = -hubH / 2) */}
      <mesh
        position={[0, -profile.hubH * 0.5 + flangeH * 0.5, 0]}
        castShadow={!preview}
        receiveShadow={!preview}
      >
        <cylinderGeometry args={[profile.hubR * 1.04, profile.hubR * 0.96, flangeH, 24]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.44}
          metalness={0.28}
          {...matShared}
        />
      </mesh>

      {/* Main compact beveled hub body */}
      <mesh castShadow={!preview} receiveShadow={!preview}>
        <cylinderGeometry
          args={[profile.hubR * 0.92, profile.hubR, profile.hubH, 24]}
        />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.42}
          metalness={0.22}
          emissive={selected ? "#f59e0b" : "#000000"}
          emissiveIntensity={selected ? 0.16 : 0}
          {...matShared}
        />
      </mesh>

      {/* Subtle anodized CW/CCW collar ring on upper hub shoulder */}
      <mesh position={[0, hubTopY - 0.0007, 0]}>
        <cylinderGeometry
          args={[profile.hubR * 0.95, profile.hubR * 0.95, 0.0012, 24]}
        />
        <meshStandardMaterial
          color={accentColor}
          roughness={0.28}
          metalness={0.62}
          {...matShared}
        />
      </mesh>

      {/* Compact brushed-metal hex nyloc nut */}
      <mesh position={[0, nutBaseY, 0]} castShadow={!preview}>
        <cylinderGeometry
          args={[profile.nutR * 0.95, profile.nutR, profile.nutH * 0.56, 6]}
        />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.9}
          roughness={0.22}
          {...matShared}
        />
      </mesh>

      {/* Low rounded spinner cap / nyloc dome tinted subtly by CW/CCW */}
      <mesh position={[0, nutCapY, 0]} castShadow={!preview}>
        <sphereGeometry
          args={[
            profile.nutR * 0.72,
            16,
            10,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.52,
          ]}
        />
        <meshStandardMaterial
          color={accentColor}
          metalness={0.68}
          roughness={0.26}
          {...matShared}
        />
      </mesh>

      {/* Lofted twisted airfoil blades + conformal CW/CCW safety tip stripes */}
      {Array.from({ length: bladeCount }, (_, i) => {
        const angle = (i * Math.PI * 2) / bladeCount;
        return (
          <group key={`blade-${i}`} rotation={[0, angle, 0]}>
            <mesh
              geometry={bladeGeometries.main}
              castShadow={!preview}
              receiveShadow={!preview}
            >
              <meshStandardMaterial
                color={bladeColor}
                roughness={0.48}
                metalness={0.12}
                emissive={selected ? "#f59e0b" : "#000000"}
                emissiveIntensity={selected ? 0.14 : 0}
                {...matShared}
              />
            </mesh>
            <mesh geometry={bladeGeometries.tipStripe} castShadow={!preview}>
              <meshStandardMaterial
                color={accentColor}
                roughness={0.36}
                metalness={0.08}
                {...matShared}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
