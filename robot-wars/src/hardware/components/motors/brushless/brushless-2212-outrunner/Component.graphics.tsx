import { useMemo } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { useDeferredResourceCleanup } from "../../../../shared/pcbMaterials";
import { BRUSHLESS_2212_GEOMETRY } from "./Component.specs";

/**
 * Procedural 3D graphics for a 2212-class 3-phase brushless outrunner motor.
 * Coordinates: +X shaft-forward, +Y up, +Z left (Y-Z rear X-mount at -X).
 */
export function Brushless2212OutrunnerGraphics({
  size,
  color,
  preview = false,
  selected = false,
  connectedInterfaceIds,
  isMated = false,
}: HardwareGraphicsProps) {
  const phasesMated =
    isMated || Boolean(connectedInterfaceIds?.includes("bl-motor-drive-input"));
  const [rawLength, rawHeight, rawWidth] = size ?? [
    BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM,
    0.028,
    0.028,
  ];
  const length = Number.isFinite(rawLength)
    ? rawLength
    : BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM;
  const height = Number.isFinite(rawHeight) ? rawHeight : 0.028;
  const width = Number.isFinite(rawWidth) ? rawWidth : 0.028;
  const radius = Math.max(0.005, Math.min(height, width) * 0.5);
  const bodyLength = Math.max(0.01, length);

  const rRatio = radius / (BRUSHLESS_2212_GEOMETRY.bellDiameterM * 0.5);
  const xRatio = bodyLength / BRUSHLESS_2212_GEOMETRY.bodyWithBaseCollarLengthM;

  const bellRadius = BRUSHLESS_2212_GEOMETRY.bellDiameterM * 0.5 * rRatio;
  const statorRadius = BRUSHLESS_2212_GEOMETRY.statorDiameterM * 0.5 * rRatio;
  const shaftRadius = BRUSHLESS_2212_GEOMETRY.shaftDiameterM * 0.5 * rRatio;

  const xMountThickness = BRUSHLESS_2212_GEOMETRY.xMountArmThicknessM * xRatio;
  const baseCollarLen = BRUSHLESS_2212_GEOMETRY.baseCollarLengthM * xRatio;
  const bellSkirtGap = BRUSHLESS_2212_GEOMETRY.bellSkirtGapM * xRatio;
  const statorLen = BRUSHLESS_2212_GEOMETRY.statorLengthM * xRatio;
  const bellLen = BRUSHLESS_2212_GEOMETRY.bellLengthM * xRatio;
  const shaftLen = BRUSHLESS_2212_GEOMETRY.shaftProtrusionLengthM * xRatio;

  // Axial layout along +X from -bodyLength/2 (X-mount base) to +bodyLength/2 (front cap)
  const bodyStartX = -bodyLength * 0.5;
  const mountX = bodyStartX + xMountThickness * 0.5;
  const baseCollarX = bodyStartX + xMountThickness + baseCollarLen * 0.5;
  const bellStartX = bodyStartX + xMountThickness + baseCollarLen + bellSkirtGap;
  const bellCenterX = bellStartX + bellLen * 0.5;
  // Center the 12 mm copper stator cleanly inside the enclosed outer bell cavity
  const statorCenterX = bellStartX + statorLen * 0.5 + xRatio * 0.0005;
  const frontFaceX = bodyStartX + bodyLength;
  const frontCapLen = Math.max(0.001, frontFaceX - (bellStartX + bellLen));
  const frontCapCenterX = bellStartX + bellLen + frontCapLen * 0.5;
  const bearingBossX = frontFaceX + bodyLength * 0.04;
  const shaftCenterX = frontFaceX + shaftLen * 0.5;

  // Bell segmented cooling windows: solid upper shoulder + slotted mid staves + lower skirt ring
  const lowerSkirtRingLen = bellLen * 0.16;
  const upperBellBandLen = bellLen * 0.42;
  const slotWindowLen = Math.max(0.001, bellLen - lowerSkirtRingLen - upperBellBandLen);
  const lowerSkirtCenterX = bellStartX + lowerSkirtRingLen * 0.5;
  const slotWindowCenterX = bellStartX + lowerSkirtRingLen + slotWindowLen * 0.5;
  const upperBellBandCenterX = bellStartX + bellLen - upperBellBandLen * 0.5;

  // 16 x 19 mm M3 rear X-mount hole coordinates in Y-Z plane
  const holeY = BRUSHLESS_2212_GEOMETRY.xMountHoleSpacingYM * 0.5 * rRatio;
  const holeZ = BRUSHLESS_2212_GEOMETRY.xMountHoleSpacingZM * 0.5 * rRatio;
  const xArmSpan = Math.hypot(holeY * 2, holeZ * 2) + rRatio * 0.004;
  const xArmAngle = Math.atan2(holeY, holeZ);
  const boltHoleRadius = BRUSHLESS_2212_GEOMETRY.xMountBoltDiameterM * 0.5 * rRatio;

  const opacity = preview ? 0.48 : 1;
  const matShared = {
    transparent: preview,
    opacity,
    depthWrite: !preview,
  };
  const selectEmissive = selected ? "#f59e0b" : "#000000";
  const selectIntensity = selected ? 0.18 : 0;
  const accentColor = color || "#d97706";

  const statorTeeth = useMemo(() => {
    return Array.from({ length: BRUSHLESS_2212_GEOMETRY.statorToothCount }, (_, i) => {
      const angle = (i / BRUSHLESS_2212_GEOMETRY.statorToothCount) * Math.PI * 2;
      return {
        angle,
        y: Math.cos(angle) * statorRadius * 0.72,
        z: Math.sin(angle) * statorRadius * 0.72,
      };
    });
  }, [statorRadius]);

  const bellStaveAngles = useMemo(() => {
    return Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);
  }, []);

  const coolingSlots = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2);
  }, []);

  // Route 3 silicone phase leads (U, V, W) radially out of the stationary base collar
  // along local +Y so that under Quad-X rotation [0, armRotationY, +PI/2], local +X points
  // straight UP (+Y world) and local +Y points straight INWARD along the arm toward the ESC.
  const wireLeads = useMemo(() => {
    const notchX = baseCollarX;
    const minSafeX = bodyStartX + xMountThickness + bodyLength * 0.02;
    const zSpread = bellRadius * 0.24;
    const specs = [
      { id: "phase-u", sleeveHex: "#dc2626", z: -zSpread },
      { id: "phase-v", sleeveHex: "#eab308", z: 0 },
      { id: "phase-w", sleeveHex: "#334155", z: zSpread },
    ];
    const tubeRadius = Math.max(0.0005, radius * 0.048);
    return specs.map((spec) => {
      const p0 = new THREE.Vector3(notchX, statorRadius * 0.72, spec.z * 0.55);
      const p1 = new THREE.Vector3(notchX, bellRadius * 0.96, spec.z * 0.82);
      const p2 = new THREE.Vector3(
        Math.max(minSafeX, notchX - bodyLength * 0.06),
        bellRadius * 1.12,
        spec.z * 0.98
      );
      const p3 = new THREE.Vector3(
        Math.max(minSafeX, notchX - bodyLength * 0.12),
        bellRadius * 1.24,
        spec.z * 1.06
      );
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      return {
        id: spec.id,
        hex: "#18181b",
        sleeveHex: spec.sleeveHex,
        geometry: new THREE.TubeGeometry(curve, 14, tubeRadius, 8, false),
        stubPos: [p1.x, p1.y, p1.z] as [number, number, number],
        tipPos: [p3.x, p3.y + bodyLength * 0.035, p3.z] as [number, number, number],
        sleevePos: [p3.x, p3.y - bodyLength * 0.015, p3.z] as [number, number, number],
        tipRadius: tubeRadius * 1.18,
      };
    });
  }, [baseCollarX, bellRadius, bodyLength, bodyStartX, radius, statorRadius, xMountThickness]);

  useDeferredResourceCleanup(wireLeads, (leads) => {
    leads.forEach((lead) => lead.geometry.dispose());
  });

  return (
    <group>
      {/* Rear 16x19mm Aluminum X-Mount Cross Plate (Y-Z plane) */}
      <group position={[mountX, 0, 0]}>
        {[xArmAngle, -xArmAngle].map((rotX, idx) => (
          <mesh
            key={`xmount-arm-${idx}`}
            rotation={[rotX, 0, 0]}
            castShadow={!preview}
            receiveShadow={!preview}
          >
            <boxGeometry args={[xMountThickness, rRatio * 0.0046, xArmSpan]} />
            <meshStandardMaterial
              color="#cbd5e1"
              metalness={0.86}
              roughness={0.28}
              emissive={selectEmissive}
              emissiveIntensity={selectIntensity}
              {...matShared}
            />
          </mesh>
        ))}

        {/* Four M3 mounting bosses / holes */}
        {[
          [holeY, holeZ],
          [holeY, -holeZ],
          [-holeY, holeZ],
          [-holeY, -holeZ],
        ].map(([y, z], idx) => (
          <group key={`m3-hole-${idx}`} position={[0, y, z]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry
                args={[boltHoleRadius * 1.35, boltHoleRadius * 1.35, xMountThickness * 1.05, 12]}
              />
              <meshStandardMaterial
                color="#94a3b8"
                metalness={0.85}
                roughness={0.3}
                {...matShared}
              />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry
                args={[boltHoleRadius * 0.85, boltHoleRadius * 0.85, xMountThickness * 1.15, 12]}
              />
              <meshStandardMaterial color="#0f172a" roughness={0.7} {...matShared} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Stationary Anodized Stator Base Collar with Wire Exit Notch */}
      <mesh
        position={[baseCollarX, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow={!preview}
        receiveShadow={!preview}
      >
        <cylinderGeometry args={[bellRadius * 0.84, bellRadius * 0.94, baseCollarLen, 32]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.78}
          roughness={0.32}
          emissive={selectEmissive}
          emissiveIntensity={selectIntensity}
          {...matShared}
        />
      </mesh>
      {/* Side lead exit grommet collar (inward +Y side facing arm centerline / ESC) */}
      <mesh
        position={[baseCollarX, bellRadius * 0.78, 0]}
        castShadow={!preview}
      >
        <boxGeometry
          args={[baseCollarLen * 0.56, bellRadius * 0.28, bellRadius * 0.64]}
        />
        <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.2} {...matShared} />
      </mesh>

      {/* 12-Tooth Laminated Stator Core & Copper Windings Enclosed Inside Bell */}
      <group position={[statorCenterX, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow={!preview}>
          <cylinderGeometry args={[statorRadius * 0.56, statorRadius * 0.56, statorLen, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} {...matShared} />
        </mesh>
        {statorTeeth.map((tooth, idx) => (
          <mesh
            key={`coil-${idx}`}
            position={[0, tooth.y, tooth.z]}
            rotation={[tooth.angle, 0, 0]}
            castShadow={!preview}
          >
            <boxGeometry
              args={[statorLen * 0.9, statorRadius * 0.42, statorRadius * 0.26]}
            />
            <meshStandardMaterial
              color="#b87333"
              metalness={0.84}
              roughness={0.26}
              emissive={selectEmissive}
              emissiveIntensity={selectIntensity * 0.5}
              {...matShared}
            />
          </mesh>
        ))}
      </group>

      {/* Outer Anodized Aluminum Rotor Bell (Lower Rim + Slotted Cooling Staves + Upper Shoulder) */}
      <group>
        {/* Lower Machined Silver/Accent Rim Ring above 1.5 mm base collar gap */}
        <mesh
          position={[lowerSkirtCenterX, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={!preview}
          receiveShadow={!preview}
        >
          <cylinderGeometry args={[bellRadius * 1.005, bellRadius * 1.005, lowerSkirtRingLen, 40]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} {...matShared} />
        </mesh>

        {/* 8 Slotted Bell Staves framing cooling openings that keep copper stator visible inside */}
        {bellStaveAngles.map((angle, idx) => (
          <mesh
            key={`bell-stave-${idx}`}
            position={[
              slotWindowCenterX,
              Math.cos(angle) * (bellRadius * 0.955),
              Math.sin(angle) * (bellRadius * 0.955),
            ]}
            rotation={[angle, 0, 0]}
            castShadow={!preview}
            receiveShadow={!preview}
          >
            <boxGeometry
              args={[slotWindowLen * 1.02, bellRadius * 0.085, bellRadius * 0.42]}
            />
            <meshStandardMaterial
              color={accentColor}
              metalness={0.78}
              roughness={0.26}
              emissive={selectEmissive}
              emissiveIntensity={selectIntensity}
              {...matShared}
            />
          </mesh>
        ))}

        {/* Solid Upper Rotor Bell Cylinder enclosing front stator & magnet ring */}
        <mesh
          position={[upperBellBandCenterX, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow={!preview}
          receiveShadow={!preview}
        >
          <cylinderGeometry args={[bellRadius, bellRadius, upperBellBandLen, 40]} />
          <meshStandardMaterial
            color={accentColor}
            metalness={0.76}
            roughness={0.26}
            emissive={selectEmissive}
            emissiveIntensity={selectIntensity}
            {...matShared}
          />
        </mesh>

        {/* Subtle Inner Bell Reference Ring for silhouette continuity */}
        <mesh
          position={[bellCenterX, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[statorRadius * 1.06, statorRadius * 1.06, bellLen * 0.12, 32]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.35} {...matShared} />
        </mesh>
      </group>

      {/* Vented Front Rotor Cap with Radial Cooling Cutouts */}
      <mesh
        position={[frontCapCenterX, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow={!preview}
        receiveShadow={!preview}
      >
        <cylinderGeometry args={[bellRadius * 0.84, bellRadius, frontCapLen, 36]} />
        <meshStandardMaterial color="#0f172a" metalness={0.72} roughness={0.34} {...matShared} />
      </mesh>
      {coolingSlots.map((angle, idx) => (
        <mesh
          key={`vent-${idx}`}
          position={[
            frontFaceX - frontCapLen * 0.15,
            Math.cos(angle) * bellRadius * 0.56,
            Math.sin(angle) * bellRadius * 0.56,
          ]}
          rotation={[angle, 0, 0]}
        >
          <boxGeometry
            args={[frontCapLen * 0.5, bellRadius * 0.34, bellRadius * 0.14]}
          />
          <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.24} {...matShared} />
        </mesh>
      ))}

      {/* Central Bearing Boss + Circlip Shoulder */}
      <mesh
        position={[bearingBossX, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow={!preview}
      >
        <cylinderGeometry args={[shaftRadius * 2.1, shaftRadius * 2.4, bodyLength * 0.08, 24]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} {...matShared} />
      </mesh>

      {/* Stepped 3.17 mm Hardened Steel Output Shaft (+X Forward, 12 mm protrusion) */}
      <mesh
        position={[shaftCenterX, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow={!preview}
        receiveShadow={!preview}
      >
        <cylinderGeometry args={[shaftRadius, shaftRadius, shaftLen, 20]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.14} {...matShared} />
      </mesh>

      {/* 3 Silicone Phase Leads (U / V / W) Exiting Radial Base Collar Inward (+Y -> Arm Centerline) */}
      {wireLeads.map((lead) => (
        <group key={lead.id}>
          {phasesMated ? (
            /* Short strain-relief exit collar once WireHarnessLayer connects this motor */
            <mesh position={lead.stubPos}>
              <cylinderGeometry
                args={[lead.tipRadius * 1.05, lead.tipRadius * 1.15, bodyLength * 0.06, 10]}
              />
              <meshStandardMaterial color={lead.sleeveHex} roughness={0.58} {...matShared} />
            </mesh>
          ) : (
            <>
              <mesh geometry={lead.geometry} castShadow={!preview}>
                <meshStandardMaterial color={lead.hex} roughness={0.52} metalness={0.08} {...matShared} />
              </mesh>
              <mesh position={lead.sleevePos}>
                <cylinderGeometry
                  args={[lead.tipRadius * 1.18, lead.tipRadius * 1.18, bodyLength * 0.045, 10]}
                />
                <meshStandardMaterial color={lead.sleeveHex} roughness={0.6} {...matShared} />
              </mesh>
              <mesh position={lead.tipPos}>
                <cylinderGeometry
                  args={[lead.tipRadius, lead.tipRadius, bodyLength * 0.06, 12]}
                />
                <meshStandardMaterial color="#fbbf24" metalness={0.92} roughness={0.2} {...matShared} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
}
