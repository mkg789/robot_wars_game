import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { useDeferredResourceCleanup } from "../../../../shared/pcbMaterials";

/**
 * Flat orange NMC Li-ion pack (ProRange 5000mAh 6-cell style).
 *
 * Axes:  x = length, y = thickness (label face is +y), z = width.
 * Suggested size (estimated from the photo): ~[0.140, 0.050, 0.085] m.
 * Leads leave the -X end near the -Z edge, are taped, run along the -Z side
 * wall, then drop to the ground where the connectors rest.
 */

/* -------------------------------------------------------------------------- */
/*  Label text                                                                 */
/* -------------------------------------------------------------------------- */
const LABEL = {
  brandA: "Pro",
  brandB: "Range",
  subtitle: "NMC Li-ion Battery Pack",
  capacity: "5000",
  unit: "mAh",
  spec: "6Cell 22.2V 3C",
  line1: "\u03A9 MATCHED",
  line2: "Protected Battery Pack",
};

function createHeavyDutyLabelTexture(aspect: number): THREE.CanvasTexture {
  const w = 2048;
  const h = Math.max(256, Math.round(w / aspect));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const roundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  };

  ctx.clearRect(0, 0, w, h);

  // Orange film border around the label
  roundRect(0, 0, w, h, h * 0.05);
  const film = ctx.createLinearGradient(0, 0, w, h);
  film.addColorStop(0, "#f9824a");
  film.addColorStop(1, "#ef5a24");
  ctx.fillStyle = film;
  ctx.fill();

  // Black label
  const m = h * 0.035;
  roundRect(m, m, w - m * 2, h - m * 2, h * 0.035);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#1a1d22");
  bg.addColorStop(1, "#0a0b0d");
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.save();
  ctx.clip();

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // Logo: Pro:Range
  const logoFont = `700 ${h * 0.105}px "Trebuchet MS", "Helvetica Neue", Arial, sans-serif`;
  ctx.font = logoFont;
  ctx.fillStyle = "#f26b21";
  const lx = w * 0.075;
  const ly = h * 0.2;
  ctx.fillText(LABEL.brandA, lx, ly);
  const proW = ctx.measureText(LABEL.brandA).width;
  const dotX = lx + proW + w * 0.01;
  ctx.beginPath();
  ctx.arc(dotX, ly - h * 0.065, h * 0.014, 0, Math.PI * 2);
  ctx.fillStyle = "#f26b21";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dotX, ly - h * 0.012, h * 0.014, 0, Math.PI * 2);
  ctx.fillStyle = "#7ac143";
  ctx.fill();
  ctx.fillStyle = "#7ac143";
  ctx.fillText(LABEL.brandB, dotX + w * 0.012, ly);

  // Subtitle
  ctx.fillStyle = "#ffffff";
  ctx.font = `italic 600 ${h * 0.05}px Arial, sans-serif`;
  ctx.fillText(LABEL.subtitle, w * 0.15, h * 0.285);

  // Big capacity, fitted to a fixed width so font fallback does not break layout
  const bigFont = `italic 900 ${h * 0.44}px "Arial Black", Impact, "Helvetica Neue", sans-serif`;
  ctx.font = bigFont;
  const natural = ctx.measureText(LABEL.capacity).width;
  const targetW = w * 0.65;
  ctx.save();
  ctx.translate(w * 0.13, h * 0.68);
  ctx.scale(targetW / natural, 1);
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = h * 0.01;
  ctx.shadowOffsetY = h * 0.008;
  ctx.fillStyle = "#ffffff";
  ctx.font = bigFont;
  ctx.fillText(LABEL.capacity, 0, 0);
  ctx.restore();

  // Unit
  ctx.fillStyle = "#ffffff";
  ctx.font = `italic 800 ${h * 0.105}px "Arial Black", Arial, sans-serif`;
  ctx.fillText(LABEL.unit, w * 0.795, h * 0.5);

  // Spec line
  ctx.fillStyle = "#cfcfcf";
  ctx.font = `italic 700 ${h * 0.045}px Arial, sans-serif`;
  ctx.fillText("\u00BB", w * 0.585, h * 0.79);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(LABEL.spec, w * 0.61, h * 0.79);

  // Bottom-left notes
  ctx.fillStyle = "#cfcfcf";
  ctx.fillText("\u00BB", w * 0.065, h * 0.845);
  ctx.fillText("\u00BB", w * 0.065, h * 0.9);
  ctx.fillStyle = "#ffffff";
  ctx.font = `italic 800 ${h * 0.045}px Arial, sans-serif`;
  ctx.fillText(LABEL.line1, w * 0.095, h * 0.845);
  ctx.font = `italic 600 ${h * 0.045}px Arial, sans-serif`;
  ctx.fillText(LABEL.line2, w * 0.095, h * 0.9);

  // Soft gloss
  const gloss = ctx.createLinearGradient(0, 0, w, h);
  gloss.addColorStop(0, "rgba(255,255,255,0.09)");
  gloss.addColorStop(0.5, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */
type WireMat = "red" | "black" | number;
type PlugId = "t" | "round" | "jst";

export function HeavyDutyLipoGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  const L = Math.max(size[0], 0.001);
  const H = Math.max(size[1], 0.001);
  const W = Math.max(size[2], 0.001);
  const minDim = Math.min(H, W);

  const r = Math.max(L * 0.0115, 0.0005); // heavy lead radius (~1.6 mm at 140 mm)
  const micro = Math.max(minDim * 0.006, 0.00025);
  const cornerRadius = minDim * 0.045;

  /* ---------------------------- Materials ---------------------------- */
  const materials = useMemo(() => {
    const glow = selected ? new THREE.Color("#b7791f") : new THREE.Color("#000000");
    return {
      shell: new THREE.MeshPhysicalMaterial({
        color: "#ee5a24",
        roughness: 0.5,
        metalness: 0,
        clearcoat: 0.25,
        clearcoatRoughness: 0.5,
        emissive: glow,
        emissiveIntensity: selected ? 0.1 : 0,
      }),
      tape: new THREE.MeshPhysicalMaterial({
        color: "#ff6a2b",
        roughness: 0.4,
        clearcoat: 0.35,
        clearcoatRoughness: 0.3,
      }),
      redWire: new THREE.MeshPhysicalMaterial({
        color: "#e0261d",
        roughness: 0.38,
        clearcoat: 0.3,
        clearcoatRoughness: 0.5,
      }),
      blackWire: new THREE.MeshPhysicalMaterial({
        color: "#14161a",
        roughness: 0.4,
        clearcoat: 0.3,
        clearcoatRoughness: 0.5,
      }),
      tRed: new THREE.MeshPhysicalMaterial({
        color: "#d2231b",
        roughness: 0.4,
        clearcoat: 0.4,
        clearcoatRoughness: 0.3,
      }),
      tRedDark: new THREE.MeshStandardMaterial({ color: "#8f1712", roughness: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: "#0c0d10", roughness: 0.6 }),
      gold: new THREE.MeshStandardMaterial({
        color: "#c9961a",
        metalness: 1,
        roughness: 0.28,
      }),
      jst: new THREE.MeshStandardMaterial({
        color: "#f1f1ec",
        roughness: 0.5,
        metalness: 0.02,
      }),
      jstSlot: new THREE.MeshStandardMaterial({ color: "#2a2a2a", roughness: 0.7 }),
      roundBody: new THREE.MeshPhysicalMaterial({
        color: "#121316",
        roughness: 0.3,
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
      }),
    };
  }, [selected]);

  const balanceMats = useMemo(
    () =>
      ["#111111", "#f2f2f2", "#eab308", "#d11a1a", "#f2f2f2", "#111111", "#d11a1a"].map(
        (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })
      ),
    []
  );

  useDeferredResourceCleanup(materials, (mats) => {
    Object.values(mats).forEach((m) => m.dispose());
  });
  useDeferredResourceCleanup(balanceMats, (mats) => {
    mats.forEach((m) => m.dispose());
  });

  /* ----------------------------- Label ----------------------------- */
  const labelLength = L * 0.9;
  const labelWidth = W * 0.9;
  const labelTexture = useMemo(
    () => createHeavyDutyLabelTexture(labelLength / labelWidth),
    [labelLength, labelWidth]
  );
  const labelMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: labelTexture,
        transparent: true,
        roughness: 0.3,
        clearcoat: 0.5,
        clearcoatRoughness: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [labelTexture]
  );
  useDeferredResourceCleanup(labelTexture, (t) => t.dispose());
  useDeferredResourceCleanup(labelMaterial, (m) => m.dispose());

  /* -------------------- Leads + connectors (built once) -------------------- */
  const build = useMemo(() => {
    const wallZ = -W / 2;
    const topY = H / 2;
    const ground = -H / 2;
    const exitX = -L / 2;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

    const mkPlug = (
      d: number,
      h: number,
      w: number,
      x: number,
      z: number,
      yaw: number
    ) => ({
      d,
      h,
      w,
      yaw,
      pos: V(x, ground + h / 2 + micro, z),
      rot: new THREE.Euler(0, yaw, 0),
    });

    const tPlug = mkPlug(L * 0.105, L * 0.055, L * 0.075, L * 0.1, wallZ - L * 0.2, 0.5);
    const rr = L * 0.04;
    const roundPlug = mkPlug(L * 0.15, rr * 2, rr * 2, -L * 0.18, wallZ - L * 0.22, 0.9);
    const jstPitch = L * 0.0167;
    const jstPlug = mkPlug(L * 0.045, L * 0.04, L * 0.133, L * 0.3, wallZ - L * 0.12, 0.2);
    const plugs: Record<PlugId, ReturnType<typeof mkPlug>> = {
      t: tPlug,
      round: roundPlug,
      jst: jstPlug,
    };
    const pinOffT = Math.max(tPlug.w * 0.27, r * 1.25);

    const specs: Array<{
      radius: number;
      mat: WireMat;
      plug: PlugId;
      localZ: number;
      turnX: number;
    }> = [
      { radius: r, mat: "red", plug: "t", localZ: -pinOffT, turnX: -L * 0.2 },
      { radius: r, mat: "black", plug: "t", localZ: pinOffT, turnX: -L * 0.2 },
      { radius: r * 0.7, mat: "black", plug: "round", localZ: -rr * 0.35, turnX: -L * 0.37 },
      { radius: r * 0.7, mat: "black", plug: "round", localZ: rr * 0.35, turnX: -L * 0.37 },
      ...Array.from({ length: 7 }, (_, i) => ({
        radius: r * 0.28,
        mat: i as WireMat,
        plug: "jst" as PlugId,
        localZ: (i - 3) * jstPitch,
        turnX: 0,
      })),
    ];

    let cursor = topY - r * 0.4;
    const wires = specs.map((s, idx) => {
      const y = cursor - s.radius;
      cursor -= s.radius * 2.15;
      const zLane = wallZ - s.radius * 1.1;
      const g = plugs[s.plug];

      const back = V(-1, 0, 0).applyEuler(g.rot);
      const end = V(-g.d / 2 + s.radius * 0.5, 0, s.localZ).applyEuler(g.rot).add(g.pos);
      const pre = end.clone().add(back.clone().multiplyScalar(L * 0.04));

      const p4 = V(s.turnX, y, zLane);
      const mid = p4.clone().lerp(pre, 0.5);
      mid.y = (p4.y + pre.y) / 2;

      const pts = [
        V(exitX + L * 0.03, y, wallZ + r * 2.8),
        V(exitX - L * 0.02, y, wallZ + r * 1.8),
        V(exitX - L * 0.04 - idx * L * 0.002, y, wallZ - r * 2.2),
        V(exitX + L * 0.04, y, zLane),
        p4,
        mid,
        pre,
        end,
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
      return {
        mat: s.mat,
        geo: new THREE.TubeGeometry(curve, 96, s.radius, 10, false),
      };
    });

    return { plugs, tPlug, roundPlug, jstPlug, rr, jstPitch, pinOffT, wires };
  }, [L, H, W, r, micro]);

  useDeferredResourceCleanup(build, (b) => {
    b.wires.forEach((w) => w.geo.dispose());
  });

  const { tPlug, roundPlug, jstPlug, rr, jstPitch, pinOffT } = build;
  const matFor = (m: WireMat) =>
    m === "red" ? materials.redWire : m === "black" ? materials.blackWire : balanceMats[m];

  return (
    <group>
      {/* Orange wrapped slab */}
      <RoundedBox
        args={[L, H, W]}
        radius={cornerRadius}
        smoothness={5}
        material={materials.shell}
        castShadow
        receiveShadow
      />

      {/* Printed label with film border */}
      <mesh
        position={[0, H / 2 + micro, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={labelMaterial}
      >
        <planeGeometry args={[labelLength, labelWidth]} />
      </mesh>

      {/* Orange tape where the leads exit (end face + side wall) */}
      <mesh
        position={[-L / 2 - micro * 1.5, 0, -W * 0.27]}
        material={materials.tape}
        castShadow
      >
        <boxGeometry args={[micro * 3, H * 0.94, W * 0.46]} />
      </mesh>
      <mesh
        position={[-L / 2 + L * 0.065, 0, -W / 2 - micro * 1.5]}
        material={materials.tape}
      >
        <boxGeometry args={[L * 0.14, H * 0.94, micro * 3]} />
      </mesh>

      {/* Leads */}
      {build.wires.map((w, i) => (
        <mesh key={`wire-${i}`} geometry={w.geo} material={matFor(w.mat)} castShadow />
      ))}

      {/* Red T-plug (Deans style) */}
      <group
        position={[tPlug.pos.x, tPlug.pos.y, tPlug.pos.z]}
        rotation={[0, tPlug.yaw, 0]}
      >
        <RoundedBox
          args={[tPlug.d, tPlug.h, tPlug.w]}
          radius={tPlug.h * 0.18}
          smoothness={3}
          material={materials.tRed}
          castShadow
          receiveShadow
        />
        {[0, 1, 2].map((i) => (
          <mesh
            key={`rib-${i}`}
            position={[-tPlug.d * 0.15 + i * tPlug.d * 0.17, tPlug.h / 2 + micro, 0]}
            material={materials.tRedDark}
          >
            <boxGeometry args={[tPlug.d * 0.06, micro * 3, tPlug.w * 0.9]} />
          </mesh>
        ))}
        <mesh position={[tPlug.d / 2 - micro * 0.5, 0, 0]} material={materials.dark}>
          <boxGeometry args={[micro * 3, tPlug.h * 0.8, tPlug.w * 0.9]} />
        </mesh>
        {([-1, 1] as const).map((s) => (
          <mesh
            key={s}
            position={[tPlug.d / 2 + micro * 0.8, 0, s * pinOffT]}
            material={materials.gold}
          >
            <boxGeometry args={[micro * 2, tPlug.h * 0.3, tPlug.w * 0.16]} />
          </mesh>
        ))}
      </group>

      {/* Round black auxiliary connector with gold ring */}
      <group
        position={[roundPlug.pos.x, roundPlug.pos.y, roundPlug.pos.z]}
        rotation={[0, roundPlug.yaw, 0]}
      >
        <mesh
          position={[-roundPlug.d * 0.09, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={materials.roundBody}
          castShadow
        >
          <cylinderGeometry args={[rr, rr, roundPlug.d * 0.82, 32]} />
        </mesh>
        <mesh
          position={[roundPlug.d * 0.34, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={materials.gold}
        >
          <cylinderGeometry args={[rr * 1.08, rr * 1.08, roundPlug.d * 0.14, 32]} />
        </mesh>
        <mesh
          position={[roundPlug.d * 0.455, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={materials.roundBody}
        >
          <cylinderGeometry args={[rr * 0.9, rr * 0.9, roundPlug.d * 0.09, 32]} />
        </mesh>
        <mesh
          position={[roundPlug.d / 2 + micro * 0.5, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          material={materials.dark}
        >
          <circleGeometry args={[rr * 0.88, 32]} />
        </mesh>
      </group>

      {/* White JST-XH 7-pin balance plug */}
      <group
        position={[jstPlug.pos.x, jstPlug.pos.y, jstPlug.pos.z]}
        rotation={[0, jstPlug.yaw, 0]}
      >
        <mesh material={materials.jst} castShadow receiveShadow>
          <boxGeometry args={[jstPlug.d, jstPlug.h, jstPlug.w]} />
        </mesh>
        <mesh
          position={[-jstPlug.d * 0.1, jstPlug.h / 2 + jstPlug.h * 0.09, 0]}
          material={materials.jst}
        >
          <boxGeometry args={[jstPlug.d * 0.5, jstPlug.h * 0.18, jstPlug.w * 0.3]} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <mesh
            key={`slot-${i}`}
            position={[jstPlug.d / 2 - micro * 0.3, 0, (i - 3) * jstPitch]}
            material={materials.jstSlot}
          >
            <boxGeometry args={[micro, jstPlug.h * 0.45, jstPitch * 0.55]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}