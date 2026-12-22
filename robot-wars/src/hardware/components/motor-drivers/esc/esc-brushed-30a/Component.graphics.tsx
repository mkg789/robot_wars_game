import { RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";

function createXt60CrossSectionShape(
  width: number,
  height: number,
  inset = 0
): THREE.Shape {
  const hw = Math.max(0.001, width * 0.5 - inset);
  const hh = Math.max(0.0008, height * 0.5 - inset);
  const cut = Math.min(hh * 0.4, hw * 0.22);
  const r = Math.min(hh * 0.16, hw * 0.08);

  // Built so rotateY(Math.PI / 2) places flat (+) edge at +Z and chamfered (−) edge at −Z
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - cut, -hh);
  shape.lineTo(hw, -hh + cut);
  shape.lineTo(hw, hh - cut);
  shape.lineTo(hw - cut, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createEscHeatsinkLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);

  // Subtle dark nameplate strip across center of finned heatsink
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(28, H * 0.22, W - 56, H * 0.56);

  ctx.strokeStyle = "rgba(248, 250, 252, 0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(28, H * 0.22, W - 56, H * 0.56);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Main rating title
  ctx.fillStyle = "#f8fafc";
  ctx.font = "900 34px system-ui, -apple-system, sans-serif";
  ctx.fillText("BRUSHED ESC • 30A", W * 0.5, H * 0.42);

  // Sub-specs line
  ctx.fillStyle = "#fed7aa";
  ctx.font = "700 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("2S–3S (6–12.6V) • 5V/1A BEC", W * 0.5, H * 0.64);

  // Input (-X) and Output (+X) terminal legends
  ctx.font = "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  ctx.textAlign = "left";
  ctx.fillText("BAT+", 36, H * 0.88);
  ctx.fillText("BAT−", 36, H * 0.12);

  ctx.textAlign = "right";
  ctx.fillText("M+ / BEC", W - 36, H * 0.88);
  ctx.fillText("M− / SIG", W - 36, H * 0.12);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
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

export function EscBrushed30aGraphics({
  size,
  color,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const l = Math.max(0.02, size[0]); // 0.045 m (-X = battery XT60, +X = motor + BEC/PWM)
  const h = Math.max(0.008, size[1]); // 0.015 m
  const w = Math.max(0.014, size[2]); // 0.028 m
  const minDim = Math.min(l, h, w);

  // Main ESC body budget seated flush on y = -h/2 and capped at +h/2
  const sleeveL = l * 0.92;
  const bodyL = l * 0.84;
  const lowerH = h * 0.62;
  const lowerCenterY = -h * 0.5 + lowerH * 0.5;
  const lowerTopY = -h * 0.5 + lowerH;

  // Anodized finned aluminum top heatsink plate spanning lowerTopY -> +h/2
  const hsL = l * 0.78;
  const hsW = w * 0.88;
  const hsBaseH = h * 0.14;
  const finH = Math.max(0.001, h * 0.5 - (lowerTopY + hsBaseH) - 0.0002);

  // Heavy silicone power & motor leads (14/16 AWG)
  const pwrWireR = Math.max(0.00085, Math.min(minDim * 0.078, 0.00135));
  const pwrLeadZ = w * 0.22;
  const pwrExitY = -h * 0.5 + lowerH * 0.45;
  const grommetL = l * 0.065;

  // Yellow male XT60 input plug on -X
  const batReach = Math.max(0.022, l * 0.56);
  const xt60L = Math.min(l * 0.34, 0.0155);
  const xt60W = Math.min(w * 0.52, 0.015);
  const xt60H = Math.min(h * 0.54, 0.0081);
  const xt60WallT = Math.min(xt60H * 0.15, xt60W * 0.08);
  const xt60ShroudDepth = xt60L * 0.62;
  const xt60BackDepth = xt60L - xt60ShroudDepth;
  const xt60RearX = -l * 0.5 - batReach;
  const xt60FrontX = xt60RearX - xt60L;
  const xt60CavityBackX = xt60FrontX + xt60ShroudDepth;
  const xt60Y = -h * 0.5 + xt60H * 0.5 + 0.0004;
  const xt60PinHalfZ = xt60W * 0.22;
  const xt60PinR = Math.min(xt60H * 0.22, xt60W * 0.11);
  const xt60PinLen = xt60ShroudDepth * 0.77;

  // Gold 3.5mm motor bullet plugs on +X
  const motorReach = Math.max(0.024, l * 0.62);
  const bulletSleeveL = Math.max(0.006, l * 0.14);
  const bulletPinL = Math.max(0.0055, l * 0.13);
  const bulletPinR = pwrWireR * 1.18;
  const motorEndX = l * 0.5 + motorReach;
  const motorEndY = -h * 0.5 + bulletPinR * 1.55 + 0.0004;

  // 3-wire RC PWM + 5V BEC servo pigtail & JR/Dupont 3-pin plug (+X, -Z side)
  const sigWireR = Math.max(0.00038, pwrWireR * 0.44);
  const sigReach = Math.max(0.028, l * 0.72);
  const jrL = Math.max(0.011, l * 0.26);
  const jrW = Math.max(0.0068, w * 0.26);
  const jrH = Math.max(0.0024, h * 0.17);
  const jrPitch = jrW / 3;
  const jrStartX = l * 0.5 + sigReach;
  const jrY = -h * 0.5 + jrH * 0.5 + 0.0004;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Hollow male XT60 front shroud (extruded along +X, Y ∈ [-xt60H/2, +xt60H/2])
  const xt60ShroudGeo = useMemo(() => {
    const outer = createXt60CrossSectionShape(xt60W, xt60H, 0);
    const innerPts = createXt60CrossSectionShape(xt60W, xt60H, xt60WallT)
      .getPoints(16)
      .reverse();
    outer.holes.push(new THREE.Path(innerPts));
    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: xt60ShroudDepth,
      bevelEnabled: false,
      curveSegments: 12,
    });
    geo.rotateY(Math.PI / 2);
    return geo;
  }, [xt60H, xt60ShroudDepth, xt60W, xt60WallT]);
  useDeferredDispose(xt60ShroudGeo);

  const xt60BackGeo = useMemo(() => {
    const shape = createXt60CrossSectionShape(xt60W, xt60H, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: xt60BackDepth,
      bevelEnabled: false,
      curveSegments: 12,
    });
    geo.rotateY(Math.PI / 2);
    return geo;
  }, [xt60BackDepth, xt60H, xt60W]);
  useDeferredDispose(xt60BackGeo);

  // Curved battery input leads (-X -> XT60 rear)
  const batPosLeadGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-l * 0.5 + 0.001, pwrExitY, pwrLeadZ),
      new THREE.Vector3(-l * 0.5 - batReach * 0.35, pwrExitY, pwrLeadZ * 0.86),
      new THREE.Vector3(-l * 0.5 - batReach * 0.72, xt60Y, xt60PinHalfZ * 1.25),
      new THREE.Vector3(xt60RearX + 0.0004, xt60Y, xt60PinHalfZ),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [batReach, l, pwrExitY, pwrLeadZ, pwrWireR, xt60PinHalfZ, xt60RearX, xt60Y]);
  useDeferredDispose(batPosLeadGeo);

  const batNegLeadGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-l * 0.5 + 0.001, pwrExitY, -pwrLeadZ),
      new THREE.Vector3(-l * 0.5 - batReach * 0.35, pwrExitY, -pwrLeadZ * 0.86),
      new THREE.Vector3(-l * 0.5 - batReach * 0.72, xt60Y, -xt60PinHalfZ * 1.25),
      new THREE.Vector3(xt60RearX + 0.0004, xt60Y, -xt60PinHalfZ),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [batReach, l, pwrExitY, pwrLeadZ, pwrWireR, xt60PinHalfZ, xt60RearX, xt60Y]);
  useDeferredDispose(batNegLeadGeo);

  // Curved motor output leads (+X -> gold 3.5mm bullets)
  const motorPosLeadGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(l * 0.5 - 0.001, pwrExitY, pwrLeadZ * 1.05),
      new THREE.Vector3(l * 0.5 + motorReach * 0.36, pwrExitY, pwrLeadZ * 1.18),
      new THREE.Vector3(l * 0.5 + motorReach * 0.72, motorEndY, pwrLeadZ * 1.15),
      new THREE.Vector3(motorEndX, motorEndY, pwrLeadZ * 1.1),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [l, motorEndX, motorEndY, motorReach, pwrExitY, pwrLeadZ, pwrWireR]);
  useDeferredDispose(motorPosLeadGeo);

  const motorNegLeadGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(l * 0.5 - 0.001, pwrExitY, -pwrLeadZ * 0.55),
      new THREE.Vector3(l * 0.5 + motorReach * 0.36, pwrExitY, -pwrLeadZ * 0.35),
      new THREE.Vector3(l * 0.5 + motorReach * 0.72, motorEndY, -pwrLeadZ * 0.25),
      new THREE.Vector3(motorEndX, motorEndY, -pwrLeadZ * 0.2),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [l, motorEndX, motorEndY, motorReach, pwrExitY, pwrLeadZ, pwrWireR]);
  useDeferredDispose(motorNegLeadGeo);

  // 3-wire RC PWM + 5V BEC ribbon pigtail (SIG, 5V, GND)
  const sigLeadGeos = useMemo(() => {
    const exitZ = -w * 0.34;
    const exitY = -h * 0.5 + lowerH * 0.34;
    return ([-1, 0, 1] as const).map((lane) => {
      const startZ = exitZ + lane * (sigWireR * 2.05);
      const endZ = -w * 0.34 + lane * jrPitch;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(l * 0.5 - 0.001, exitY, startZ),
        new THREE.Vector3(l * 0.5 + sigReach * 0.34, exitY - h * 0.05, startZ - w * 0.04),
        new THREE.Vector3(l * 0.5 + sigReach * 0.7, jrY, endZ - w * 0.02),
        new THREE.Vector3(jrStartX + 0.0003, jrY, endZ),
      ]);
      return new THREE.TubeGeometry(curve, 18, sigWireR, 8, false);
    });
  }, [h, jrPitch, jrStartX, jrY, l, lowerH, sigReach, sigWireR, w]);
  useDeferredDispose(sigLeadGeos[0]);
  useDeferredDispose(sigLeadGeos[1]);
  useDeferredDispose(sigLeadGeos[2]);

  const labelTex = useMemo(() => createEscHeatsinkLabelTexture(), []);
  useDeferredDispose(labelTex);

  const finCount = 6;
  const finThick = (hsW / (finCount * 2 - 1)) * 0.92;
  const finPitch = (hsW - finThick) / (finCount - 1);

  return (
    <group>
      {/* Lower molded charcoal ESC electronics housing seated flush at y = -h/2 */}
      <RoundedBox
        args={[bodyL, lowerH, w * 0.96]}
        position={[0, lowerCenterY, 0]}
        radius={Math.min(0.0015, lowerH * 0.16)}
        smoothness={3}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color="#171d26"
          metalness={0.08}
          roughness={0.62}
          emissive={emissive}
          emissiveIntensity={selected ? 0.14 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Internal bulk electrolytic capacitor & MOSFET bank visible inside open ends */}
      {([-1, 1] as const).map((xSide) => (
        <group key={`end-internals-${xSide}`}>
          {/* Bulk 35V 470µF radial filter capacitor lying horizontally at -X end */}
          {xSide === -1 && (
            <group position={[-bodyL * 0.48, lowerCenterY + lowerH * 0.08, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow={castShadow}>
                <cylinderGeometry
                  args={[lowerH * 0.34, lowerH * 0.34, bodyL * 0.14, 18]}
                />
                <meshStandardMaterial
                  color="#1e293b"
                  metalness={0.22}
                  roughness={0.35}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              <mesh
                position={[-bodyL * 0.072, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
              >
                <cylinderGeometry
                  args={[lowerH * 0.28, lowerH * 0.28, 0.0003, 18]}
                />
                <meshStandardMaterial
                  color="#cbd5e1"
                  metalness={0.9}
                  roughness={0.24}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            </group>
          )}
          {/* Green FR-4 PCB edge peeking out both ends of the heat-shrink sleeve */}
          <mesh position={[xSide * (bodyL * 0.5 + 0.0004), -h * 0.5 + 0.0014, 0]}>
            <boxGeometry args={[0.0012, 0.0014, w * 0.88]} />
            <meshStandardMaterial
              color="#15803d"
              roughness={0.45}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* Clear protective PVC heat-shrink outer sleeve */}
      <RoundedBox
        args={[sleeveL, lowerH * 1.04, w]}
        position={[0, lowerCenterY, 0]}
        radius={Math.min(0.0018, lowerH * 0.18)}
        smoothness={3}
      >
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.1}
          roughness={0.18}
          transparent
          opacity={preview ? 0.16 : 0.24}
          depthWrite={false}
        />
      </RoundedBox>

      {/* Anodized finned aluminum top heatsink plate (color prop, default #ea580c) */}
      <group position={[0, lowerTopY, 0]}>
        <RoundedBox
          args={[hsL, hsBaseH, hsW]}
          position={[0, hsBaseH * 0.5, 0]}
          radius={Math.min(0.0006, hsBaseH * 0.25)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color={color}
            metalness={0.55}
            roughness={0.32}
            emissive={emissive}
            emissiveIntensity={selected ? 0.18 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Longitudinal cooling fins */}
        {Array.from({ length: finCount }, (_, i) => {
          const z = -hsW * 0.5 + finThick * 0.5 + i * finPitch;
          return (
            <mesh
              key={`hs-fin-${i}`}
              position={[0, hsBaseH + finH * 0.5, z]}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
            >
              <boxGeometry args={[hsL, finH, finThick]} />
              <meshStandardMaterial
                color={color}
                metalness={0.62}
                roughness={0.28}
                emissive={emissive}
                emissiveIntensity={selected ? 0.18 : 0}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          );
        })}

        {/* Crisp ESC spec nameplate seated cleanly across the heatsink fins */}
        {labelTex && (
          <mesh
            position={[0, hsBaseH + finH + 0.00008, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[hsL * 0.94, hsW * 0.92]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              opacity={preview ? 0.45 : 0.95}
              roughness={0.52}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* Side 2-pin F/B/R mode jumper header with black shunt (+Z flank) */}
      <group position={[l * 0.12, lowerCenterY + lowerH * 0.1, w * 0.5 + 0.0006]}>
        <mesh>
          <boxGeometry args={[0.0048, 0.0024, 0.0014]} />
          <meshStandardMaterial
            color="#111827"
            roughness={0.55}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {([-0.0012, 0.0012] as const).map((dx, idx) => (
          <mesh key={`jmp-pin-${idx}`} position={[dx, 0, 0.00085]}>
            <boxGeometry args={[0.0006, 0.0006, 0.0012]} />
            <meshStandardMaterial
              color="#d4af37"
              metalness={0.94}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))}
      </group>

      {/* Heat-shrink wire-exit strain-relief collars on -X and +X */}
      {([-1, 1] as const).map((xSide) =>
        ([-1, 1] as const).map((zSide) => (
          <mesh
            key={`collar-${xSide}-${zSide}`}
            position={[
              xSide * (l * 0.48),
              pwrExitY,
              xSide < 0
                ? zSide * pwrLeadZ
                : zSide > 0
                  ? pwrLeadZ * 1.05
                  : -pwrLeadZ * 0.55,
            ]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={castShadow}
          >
            <cylinderGeometry
              args={[pwrWireR * 1.28, pwrWireR * 1.35, grommetL, 12]}
            />
            <meshStandardMaterial
              color={zSide > 0 ? "#b91c1c" : "#111827"}
              roughness={0.75}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        ))
      )}

      {/* ─── Battery Input Leads + Male Yellow XT60 Plug (-X) ─────────────── */}
      <mesh geometry={batPosLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#dc2626"
          metalness={0.04}
          roughness={0.5}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh geometry={batNegLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#171b22"
          metalness={0.04}
          roughness={0.62}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      <group>
        <mesh
          geometry={xt60ShroudGeo}
          position={[xt60FrontX, xt60Y, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#eab308"
            metalness={0.05}
            roughness={0.38}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh
          geometry={xt60BackGeo}
          position={[xt60CavityBackX, xt60Y, 0]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#eab308"
            metalness={0.05}
            roughness={0.36}
            emissive={emissive}
            emissiveIntensity={selected ? 0.14 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        <mesh position={[xt60CavityBackX - 0.00018, xt60Y, 0]}>
          <boxGeometry
            args={[0.0003, xt60H - xt60WallT * 2.2, xt60W - xt60WallT * 2.6]}
          />
          <meshStandardMaterial
            color="#3d2c06"
            roughness={0.85}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {([-1, 1] as const).map((zSign) => (
          <group
            key={`xt60-pin-${zSign}`}
            position={[
              xt60CavityBackX - xt60PinLen * 0.5,
              xt60Y,
              zSign * xt60PinHalfZ,
            ]}
          >
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[xt60PinR, xt60PinR, xt60PinLen, 16]} />
              <meshStandardMaterial
                color="#e0b83e"
                metalness={0.95}
                roughness={0.18}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[-xt60PinLen * 0.5, 0, 0]}>
              <sphereGeometry args={[xt60PinR * 0.96, 12, 10]} />
              <meshStandardMaterial
                color="#e0b83e"
                metalness={0.95}
                roughness={0.18}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* ─── Motor Output Leads + Gold 3.5mm Bullet Connectors (+X) ──────── */}
      <mesh geometry={motorPosLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#dc2626"
          metalness={0.04}
          roughness={0.5}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>
      <mesh geometry={motorNegLeadGeo} castShadow={castShadow}>
        <meshStandardMaterial
          color="#171b22"
          metalness={0.04}
          roughness={0.62}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </mesh>

      {[
        { z: pwrLeadZ * 1.1, sleeveColor: "#dc2626" }, // M+
        { z: -pwrLeadZ * 0.2, sleeveColor: "#171b22" }, // M−
      ].map((bullet, idx) => (
        <group
          key={`bullet-${idx}`}
          position={[motorEndX, motorEndY, bullet.z]}
        >
          {/* Heat-shrink crimp sleeve */}
          <mesh
            position={[bulletSleeveL * 0.45, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={castShadow}
          >
            <cylinderGeometry
              args={[bulletPinR * 1.24, bulletPinR * 1.24, bulletSleeveL, 14]}
            />
            <meshStandardMaterial
              color={bullet.sleeveColor}
              roughness={0.68}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          {/* Gold-plated 3.5mm banana/bullet contact barrel & rounded nose */}
          <mesh
            position={[bulletSleeveL + bulletPinL * 0.48, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={castShadow}
          >
            <cylinderGeometry
              args={[bulletPinR, bulletPinR, bulletPinL, 16]}
            />
            <meshStandardMaterial
              color="#e0b83e"
              metalness={0.95}
              roughness={0.18}
              emissive={emissive}
              emissiveIntensity={selected ? 0.12 : 0}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[bulletSleeveL + bulletPinL, 0, 0]}>
            <sphereGeometry args={[bulletPinR * 0.96, 12, 10]} />
            <meshStandardMaterial
              color="#e0b83e"
              metalness={0.95}
              roughness={0.18}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* ─── RC PWM + 5V BEC 3-Wire Ribbon & JR Receiver Plug (+X) ─────────── */}
      {[
        { geo: sigLeadGeos[0], color: "#171b22" }, // GND
        { geo: sigLeadGeos[1], color: "#dc2626" }, // 5V BEC
        { geo: sigLeadGeos[2], color: "#f8fafc" }, // PWM SIG
      ].map((wire, idx) => (
        <mesh key={`sig-wire-${idx}`} geometry={wire.geo} castShadow={castShadow}>
          <meshStandardMaterial
            color={wire.color}
            metalness={0.04}
            roughness={0.55}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}

      <group position={[jrStartX + jrL * 0.5, jrY, -w * 0.34]}>
        <RoundedBox
          args={[jrL, jrH, jrW]}
          radius={Math.min(0.00035, jrH * 0.16)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#1b2029"
            metalness={0.08}
            roughness={0.56}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>
        {/* Chamfered polarization rib along +Y edge */}
        <mesh position={[0, jrH * 0.5 + 0.00018, 0]}>
          <boxGeometry args={[jrL * 0.92, 0.00036, jrW * 0.62]} />
          <meshStandardMaterial
            color="#272e3a"
            roughness={0.6}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
        {/* 3 exposed gold female crimp contact windows & front pin wells */}
        {([-1, 0, 1] as const).map((lane) => (
          <group key={`jr-pin-${lane}`} position={[0, 0, lane * jrPitch]}>
            <mesh position={[-jrL * 0.06, jrH * 0.5 + 0.00037, 0]}>
              <boxGeometry args={[jrL * 0.24, 0.00008, jrPitch * 0.48]} />
              <meshStandardMaterial
                color="#d4af37"
                metalness={0.94}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            <mesh position={[jrL * 0.5 + 0.00004, 0, 0]}>
              <boxGeometry args={[0.0002, jrH * 0.44, jrPitch * 0.46]} />
              <meshStandardMaterial
                color="#090d12"
                roughness={0.95}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}