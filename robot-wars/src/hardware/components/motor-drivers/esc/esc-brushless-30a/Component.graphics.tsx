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

  // After rotateY(Math.PI / 2): flat (+) edge lands at +Z, chamfered (−) edge at −Z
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

function createBrushlessEscLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);

  // Central dark-navy printed vinyl strip leaving brushed-silver strips visible along ±Z
  ctx.fillStyle = "rgba(12, 24, 38, 0.88)";
  ctx.fillRect(22, H * 0.19, W - 44, H * 0.62);

  ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
  ctx.lineWidth = 3;
  ctx.strokeRect(22, H * 0.19, W - 44, H * 0.62);

  // Subtle accent stripe under title
  ctx.fillStyle = "#0ea5e9";
  ctx.fillRect(46, H * 0.51, W - 92, 3);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#f8fafc";
  ctx.font = "900 35px system-ui, -apple-system, sans-serif";
  ctx.fillText("BRUSHLESS • 30A", W * 0.5, H * 0.37);

  ctx.fillStyle = "#bae6fd";
  ctx.font = "700 19px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("2S–4S (6–16.8V) • 5V/2A BEC", W * 0.5, H * 0.63);

  ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("BLHeli / SimonK • 3-PHASE", W * 0.5, H * 0.75);

  // Terminal legends aligned to actual wire positions (plane -PI/2 X: left=-X center/FC, right=+X motor)
  ctx.font = "800 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "left";
  ctx.fillStyle = "#1e293b";
  ctx.fillText("BAT−", 28, H * 0.1);
  ctx.fillStyle = "#0f172a";
  ctx.fillText("SIG/BEC", 28, H * 0.42);
  ctx.fillStyle = "#b91c1c";
  ctx.fillText("BAT+", 28, H * 0.9);

  ctx.textAlign = "right";
  ctx.fillStyle = "#dc2626";
  ctx.fillText("U", W - 24, H * 0.89);
  ctx.fillStyle = "#a16207";
  ctx.fillText("V", W - 52, H * 0.89);
  ctx.fillStyle = "#0f172a";
  ctx.fillText("W", W - 80, H * 0.89);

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

export function EscBrushless30aGraphics({
  size,
  color,
  selected = false,
  preview = false,
  connectedInterfaceIds,
  isMated = false,
}: HardwareGraphicsProps) {
  const batMated =
    isMated ||
    Boolean(
      connectedInterfaceIds?.includes("bl-esc-bat-in") ||
        connectedInterfaceIds?.includes("bl-esc-gnd")
    );
  const motorMated =
    isMated || Boolean(connectedInterfaceIds?.includes("bl-esc-motor-out"));
  const sigMated =
    isMated ||
    Boolean(
      connectedInterfaceIds?.includes("bl-esc-pwm-in") ||
        connectedInterfaceIds?.includes("bl-esc-bec-out")
    );
  const l = Math.max(0.02, size[0]); // 0.045 m (-X = XT60 + SIG/BEC center/FC side, +X = 3-phase U/V/W motor side)
  const h = Math.max(0.006, size[1]); // 0.010 m
  const w = Math.max(0.012, size[2]); // 0.024 m
  const minDim = Math.min(l, h, w);

  const bottomY = -h * 0.5;

  // Slim wrapped body + flat brushed-aluminum thermal spreader capped strictly under +h/2
  const wrapL = l * 0.94;
  const bodyL = l * 0.88;
  const wrapH = h * 0.91;
  const wrapCenterY = bottomY + wrapH * 0.5;
  const wrapTopY = bottomY + wrapH;

  const spreaderL = l * 0.78;
  const spreaderW = w * 0.86;
  const spreaderH = Math.max(0.00055, h * 0.075);

  // Heavy silicone battery & 3-phase motor wires
  const pwrWireR = Math.max(0.00072, Math.min(minDim * 0.098, 0.00105));
  const batLeadZ = w * 0.22;
  const motorZs = [w * 0.28, w * 0.05, -w * 0.18] as const; // U (+Z), V (center), W (−Z)
  const pwrExitY = bottomY + wrapH * 0.44;
  const collarL = l * 0.055;

  // Battery input leads (-X -> male yellow XT60 plug)
  const batReach = Math.max(0.015, l * 0.38);
  const xt60L = Math.min(l * 0.32, 0.0145);
  const xt60W = Math.min(w * 0.64, 0.0154);
  const xt60H = Math.min(h * 0.78, 0.0078);
  const xt60WallT = Math.min(xt60H * 0.15, xt60W * 0.08);
  const xt60ShroudDepth = xt60L * 0.62;
  const xt60BackDepth = xt60L - xt60ShroudDepth;
  const xt60RearX = -l * 0.5 - batReach;
  const xt60FrontX = xt60RearX - xt60L;
  const xt60CavityBackX = xt60FrontX + xt60ShroudDepth;
  const xt60Y = bottomY + xt60H * 0.5 + 0.0003;
  const xt60PinHalfZ = xt60W * 0.22;
  const xt60PinR = Math.min(xt60H * 0.22, xt60W * 0.11);
  const xt60PinLen = xt60ShroudDepth * 0.77;

  // 3-phase motor output leads (+X -> female gold 3.5mm bullet sockets)
  const motorReach = Math.max(0.016, l * 0.4);
  const bulletSleeveL = Math.max(0.0046, l * 0.12);
  const bulletSocketL = Math.max(0.0048, l * 0.125);
  const bulletPinR = pwrWireR * 1.24;
  const bulletSleeveR = bulletPinR * 1.24;
  const motorEndX = l * 0.5 + motorReach;
  const motorEndY = bottomY + bulletSleeveR + 0.0004;
  const motorEndZs = [w * 0.28, w * 0.06, -w * 0.16] as const;

  // 3-wire RC PWM + 5V BEC ribbon pigtail & 3-pin JR receiver plug (-X, center/FC-facing end)
  const sigWireR = Math.max(0.00032, pwrWireR * 0.42);
  const sigReach = Math.max(0.019, l * 0.46);
  const jrL = Math.max(0.0095, l * 0.23);
  const jrW = Math.max(0.0062, w * 0.285);
  const jrH = Math.max(0.0022, h * 0.25);
  const jrPitch = jrW / 3;
  const jrStartX = -l * 0.5 - sigReach;
  const jrCenterZ = w * 0.42;
  const jrY = bottomY + jrH * 0.5 + 0.0004;

  const opacity = preview ? 0.48 : 1;
  const depthWrite = !preview;
  const castShadow = !preview;
  const receiveShadow = !preview;
  const emissive = selected ? "#b7791f" : "#000000";

  // Darker edge tint derived from base wrap color for cuffs/recesses
  const cuffColor = useMemo(() => {
    const c = new THREE.Color(color);
    return `#${c.multiplyScalar(0.68).getHexString()}`;
  }, [color]);

  // Hollow male XT60 front shroud & solid rear housing block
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
      new THREE.Vector3(-bodyL * 0.5 + 0.001, pwrExitY, batLeadZ),
      new THREE.Vector3(-l * 0.5 - batReach * 0.32, pwrExitY, batLeadZ * 0.86),
      new THREE.Vector3(-l * 0.5 - batReach * 0.72, xt60Y, xt60PinHalfZ * 1.24),
      new THREE.Vector3(xt60RearX + 0.0004, xt60Y, xt60PinHalfZ),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [batLeadZ, batReach, bodyL, l, pwrExitY, pwrWireR, xt60PinHalfZ, xt60RearX, xt60Y]);
  useDeferredDispose(batPosLeadGeo);

  const batNegLeadGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-bodyL * 0.5 + 0.001, pwrExitY, -batLeadZ),
      new THREE.Vector3(-l * 0.5 - batReach * 0.32, pwrExitY, -batLeadZ * 0.86),
      new THREE.Vector3(-l * 0.5 - batReach * 0.72, xt60Y, -xt60PinHalfZ * 1.24),
      new THREE.Vector3(xt60RearX + 0.0004, xt60Y, -xt60PinHalfZ),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [batLeadZ, batReach, bodyL, l, pwrExitY, pwrWireR, xt60PinHalfZ, xt60RearX, xt60Y]);
  useDeferredDispose(batNegLeadGeo);

  // 3-phase motor output leads: U (red), V (yellow), W (black)
  const motorLeadU = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bodyL * 0.5 - 0.001, pwrExitY, motorZs[0]),
      new THREE.Vector3(l * 0.5 + motorReach * 0.35, pwrExitY, motorZs[0] * 1.04),
      new THREE.Vector3(l * 0.5 + motorReach * 0.72, motorEndY, motorEndZs[0]),
      new THREE.Vector3(motorEndX, motorEndY, motorEndZs[0]),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [bodyL, l, motorEndX, motorEndY, motorEndZs, motorReach, motorZs, pwrExitY, pwrWireR]);
  const motorLeadV = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bodyL * 0.5 - 0.001, pwrExitY, motorZs[1]),
      new THREE.Vector3(l * 0.5 + motorReach * 0.35, pwrExitY, motorZs[1]),
      new THREE.Vector3(l * 0.5 + motorReach * 0.72, motorEndY, motorEndZs[1]),
      new THREE.Vector3(motorEndX, motorEndY, motorEndZs[1]),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [bodyL, l, motorEndX, motorEndY, motorEndZs, motorReach, motorZs, pwrExitY, pwrWireR]);
  const motorLeadW = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bodyL * 0.5 - 0.001, pwrExitY, motorZs[2]),
      new THREE.Vector3(l * 0.5 + motorReach * 0.35, pwrExitY, motorZs[2] * 0.96),
      new THREE.Vector3(l * 0.5 + motorReach * 0.72, motorEndY, motorEndZs[2]),
      new THREE.Vector3(motorEndX, motorEndY, motorEndZs[2]),
    ]);
    return new THREE.TubeGeometry(curve, 18, pwrWireR, 10, false);
  }, [bodyL, l, motorEndX, motorEndY, motorEndZs, motorReach, motorZs, pwrExitY, pwrWireR]);
  useDeferredDispose(motorLeadU);
  useDeferredDispose(motorLeadV);
  useDeferredDispose(motorLeadW);

  // 3-wire RC PWM + 5V BEC servo ribbon pigtail (GND, 5V, SIG) exiting -X toward FC / center plate
  const makeSigLeadGeo = (lane: -1 | 0 | 1) => {
    const exitZ = w * 0.36;
    const exitY = bottomY + wrapH * 0.32;
    const startZ = exitZ + lane * (sigWireR * 2.05);
    const endZ = jrCenterZ + lane * jrPitch;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-bodyL * 0.5 + 0.001, exitY, startZ),
      new THREE.Vector3(-l * 0.5 - sigReach * 0.34, exitY - h * 0.08, startZ + w * 0.04),
      new THREE.Vector3(-l * 0.5 - sigReach * 0.7, jrY, endZ + w * 0.012),
      new THREE.Vector3(jrStartX - 0.0004, jrY, endZ),
    ]);
    return new THREE.TubeGeometry(curve, 18, sigWireR, 8, false);
  };
  const sigLeadGnd = useMemo(
    () => makeSigLeadGeo(-1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bodyL, h, jrCenterZ, jrPitch, jrStartX, jrY, l, sigReach, sigWireR, w, wrapH, bottomY]
  );
  const sigLead5v = useMemo(
    () => makeSigLeadGeo(0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bodyL, h, jrCenterZ, jrPitch, jrStartX, jrY, l, sigReach, sigWireR, w, wrapH, bottomY]
  );
  const sigLeadPwm = useMemo(
    () => makeSigLeadGeo(1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bodyL, h, jrCenterZ, jrPitch, jrStartX, jrY, l, sigReach, sigWireR, w, wrapH, bottomY]
  );
  useDeferredDispose(sigLeadGnd);
  useDeferredDispose(sigLead5v);
  useDeferredDispose(sigLeadPwm);

  const labelTex = useMemo(() => createBrushlessEscLabelTexture(), []);
  useDeferredDispose(labelTex);

  const phaseBullets = [
    { z: motorEndZs[0], geo: motorLeadU, sleeveColor: "#dc2626", exitZ: motorZs[0] }, // U
    { z: motorEndZs[1], geo: motorLeadV, sleeveColor: "#eab308", exitZ: motorZs[1] }, // V
    { z: motorEndZs[2], geo: motorLeadW, sleeveColor: "#334155", exitZ: motorZs[2] }, // W
  ] as const;

  const grooveCount = 4;

  return (
    <group>
      {/* Sleek blue PVC heat-shrunk ESC body seated flush at y = -h/2 */}
      <RoundedBox
        args={[wrapL, wrapH, w]}
        position={[0, wrapCenterY, 0]}
        radius={Math.min(0.0014, wrapH * 0.16)}
        smoothness={3}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      >
        <meshStandardMaterial
          color={color}
          metalness={0.12}
          roughness={0.28}
          emissive={emissive}
          emissiveIntensity={selected ? 0.18 : 0}
          transparent={preview}
          opacity={opacity}
          depthWrite={depthWrite}
        />
      </RoundedBox>

      {/* Rolled darker PVC cuff collars framing open ±X ends */}
      {([-1, 1] as const).map((xSide) => (
        <group key={`end-cuff-${xSide}`}>
          <RoundedBox
            args={[l * 0.045, wrapH * 0.99, w * 1.008]}
            position={[xSide * (wrapL * 0.5 - l * 0.018), wrapCenterY, 0]}
            radius={Math.min(0.001, wrapH * 0.12)}
            smoothness={2}
            castShadow={castShadow}
          >
            <meshStandardMaterial
              color={cuffColor}
              metalness={0.1}
              roughness={0.34}
              emissive={emissive}
              emissiveIntensity={selected ? 0.14 : 0}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </RoundedBox>

          {/* Dark recessed interior cavity peeking inside open heat-shrink sleeve */}
          <mesh position={[xSide * (wrapL * 0.5 + 0.0001), wrapCenterY, 0]}>
            <boxGeometry args={[0.0004, wrapH * 0.78, w * 0.86]} />
            <meshStandardMaterial
              color="#0b1118"
              roughness={0.92}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>

          {/* Internal green FR-4 PCB edge exposed inside cuff */}
          <mesh
            position={[
              xSide * (wrapL * 0.5 - 0.0002),
              bottomY + h * 0.16,
              0,
            ]}
          >
            <boxGeometry args={[0.0012, Math.max(0.001, h * 0.14), w * 0.84]} />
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

      {/* Dual compact horizontal electrolytic input filter capacitors inside -X cuff */}
      {([-0.14, 0.14] as const).map((zRatio, idx) => (
        <group
          key={`in-cap-${idx}`}
          position={[-wrapL * 0.5 - 0.0004, bottomY + wrapH * 0.62, w * zRatio]}
        >
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow={castShadow}>
            <cylinderGeometry
              args={[wrapH * 0.21, wrapH * 0.21, 0.0032, 16]}
            />
            <meshStandardMaterial
              color="#1e293b"
              metalness={0.22}
              roughness={0.34}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[-0.00165, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry
              args={[wrapH * 0.17, wrapH * 0.17, 0.0002, 16]}
            />
            <meshStandardMaterial
              color="#cbd5e1"
              metalness={0.92}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* Subtle internal MOSFET ridge contours along ±Z flanks */}
      {([-1, 1] as const).map((zSide) =>
        ([-0.22, 0, 0.22] as const).map((xRatio, idx) => (
          <RoundedBox
            key={`mosfet-bump-${zSide}-${idx}`}
            args={[l * 0.12, h * 0.055, w * 0.08]}
            position={[l * xRatio, wrapTopY - h * 0.01, zSide * (w * 0.435)]}
            radius={0.00025}
            smoothness={2}
          >
            <meshStandardMaterial
              color={color}
              metalness={0.14}
              roughness={0.26}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </RoundedBox>
        ))
      )}

      {/* Flat machined brushed-aluminum top thermal spreader plate (sleek, non-finned) */}
      <group position={[0, wrapTopY, 0]}>
        <RoundedBox
          args={[spreaderL, spreaderH, spreaderW]}
          position={[0, spreaderH * 0.5, 0]}
          radius={Math.min(0.0003, spreaderH * 0.28)}
          smoothness={2}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        >
          <meshStandardMaterial
            color="#cbd5e1"
            metalness={0.88}
            roughness={0.26}
            emissive={emissive}
            emissiveIntensity={selected ? 0.12 : 0}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </RoundedBox>

        {/* Subtle shallow longitudinal relief grooves along silver border edges */}
        {([-1, 1] as const).map((zSide) =>
          Array.from({ length: grooveCount }, (_, i) => (
            <mesh
              key={`groove-${zSide}-${i}`}
              position={[
                (i - (grooveCount - 1) * 0.5) * (spreaderL * 0.21),
                spreaderH + 0.00002,
                zSide * (spreaderW * 0.42),
              ]}
            >
              <boxGeometry args={[spreaderL * 0.16, 0.00008, 0.00045]} />
              <meshStandardMaterial
                color="#64748b"
                metalness={0.7}
                roughness={0.44}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))
        )}

        {/* Crisp thermal-printed ESC nameplate aligned to wire lanes */}
        {labelTex && (
          <mesh
            position={[0, spreaderH + 0.00006, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[spreaderL * 0.96, spreaderW * 0.92]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              opacity={preview ? 0.45 : 0.96}
              roughness={0.48}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* Strain-relief exit collars & exposed 3-phase solder domes on +X */}
      {([-1, 1] as const).map((zSign) => (
        <mesh
          key={`bat-collar-${zSign}`}
          position={[-wrapL * 0.5 - collarL * 0.25, pwrExitY, zSign * batLeadZ]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={castShadow}
        >
          <cylinderGeometry
            args={[pwrWireR * 1.32, pwrWireR * 1.42, collarL, 12]}
          />
          <meshStandardMaterial
            color={zSign > 0 ? "#b91c1c" : "#111827"}
            roughness={0.72}
            transparent={preview}
            opacity={opacity}
            depthWrite={depthWrite}
          />
        </mesh>
      ))}
      {phaseBullets.map((b, idx) => (
        <group key={`phase-exit-${idx}`}>
          <mesh
            position={[wrapL * 0.5 + collarL * 0.25, pwrExitY, b.exitZ]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={castShadow}
          >
            <cylinderGeometry
              args={[pwrWireR * 1.32, pwrWireR * 1.42, collarL, 12]}
            />
            <meshStandardMaterial
              color={b.sleeveColor}
              roughness={0.68}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
          <mesh position={[wrapL * 0.5 + 0.00025, bottomY + h * 0.22, b.exitZ]}>
            <sphereGeometry args={[pwrWireR * 0.9, 10, 8]} />
            <meshStandardMaterial
              color="#d5dbe3"
              metalness={0.94}
              roughness={0.2}
              transparent={preview}
              opacity={opacity}
              depthWrite={depthWrite}
            />
          </mesh>
        </group>
      ))}

      {/* ─── Battery Input Leads + Male Yellow XT60 Plug (-X, hidden when mated) ─── */}
      {!batMated && (
        <>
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
        </>
      )}

      {/* ─── 3-Phase Motor Leads (U/V/W, dark silicone) + Gold 3.5mm Bullet Sockets (+X) ── */}
      {!motorMated &&
        phaseBullets.map((b, idx) => (
          <group key={`phase-lead-${idx}`}>
            <mesh geometry={b.geo} castShadow={castShadow}>
              <meshStandardMaterial
                color="#18181b"
                metalness={0.04}
                roughness={0.56}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>

            <group position={[motorEndX - 0.0004, motorEndY, b.z]}>
              {/* Color-coded heat-shrink crimp sleeve (U=red, V=yellow, W=slate) */}
              <mesh
                position={[bulletSleeveL * 0.5, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow={castShadow}
              >
                <cylinderGeometry
                  args={[bulletSleeveR, bulletSleeveR, bulletSleeveL, 14]}
                />
                <meshStandardMaterial
                  color={b.sleeveColor}
                  roughness={0.65}
                  emissive={emissive}
                  emissiveIntensity={selected ? 0.1 : 0}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
              {/* Female gold 3.5mm bullet socket barrel */}
              <mesh
                position={[bulletSleeveL + bulletSocketL * 0.48, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow={castShadow}
              >
                <cylinderGeometry
                  args={[bulletPinR, bulletPinR, bulletSocketL, 16]}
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
              {/* Dark recessed inner socket bore facing +X (mates with 2212 male pins) */}
              <mesh
                position={[bulletSleeveL + bulletSocketL + 0.00004, 0, 0]}
                rotation={[0, Math.PI / 2, 0]}
              >
                <circleGeometry args={[bulletPinR * 0.66, 14]} />
                <meshStandardMaterial
                  color="#1c1506"
                  roughness={0.92}
                  transparent={preview}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            </group>
          </group>
        ))}

      {/* ─── RC PWM + 5V BEC 3-Wire Ribbon & JR Receiver Plug (-X center/FC-facing) ─── */}
      {!sigMated && (
        <>
          {[
            { geo: sigLeadGnd, color: "#171b22" }, // GND (black)
            { geo: sigLead5v, color: "#dc2626" }, // 5V BEC (red)
            { geo: sigLeadPwm, color: "#f8fafc" }, // PWM SIG (white)
          ].map((wire, idx) => (
            <mesh key={`sig-wire-${idx}`} geometry={wire.geo} castShadow={castShadow}>
              <meshStandardMaterial
                color={wire.color}
                metalness={0.04}
                roughness={0.54}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
          ))}

          <group position={[jrStartX - jrL * 0.5, jrY, jrCenterZ]}>
            <RoundedBox
              args={[jrL, jrH, jrW]}
              radius={Math.min(0.00032, jrH * 0.16)}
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
            <mesh position={[0, jrH * 0.5 + 0.00016, 0]}>
              <boxGeometry args={[jrL * 0.92, 0.00032, jrW * 0.6]} />
              <meshStandardMaterial
                color="#272e3a"
                roughness={0.6}
                transparent={preview}
                opacity={opacity}
                depthWrite={depthWrite}
              />
            </mesh>
            {([-1, 0, 1] as const).map((lane) => (
              <group key={`jr-pin-${lane}`} position={[0, 0, lane * jrPitch]}>
                <mesh position={[jrL * 0.06, jrH * 0.5 + 0.00034, 0]}>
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
                <mesh position={[-jrL * 0.5 - 0.00004, 0, 0]}>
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
        </>
      )}
    </group>
  );
}