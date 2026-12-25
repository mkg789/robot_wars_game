import type { HardwareGraphicsProps } from "../../../../contracts";

/**
 * Procedural 4-position barrier-strip screw terminal block:
 * - Dark phenolic base with mounting ears at ±X
 * - 5 raised insulating barrier walls creating 4 screw bays
 * - Slotted nickel/brass clamp screws and lower bus jumper tabs
 */
export function TerminalBlockGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const opacity = preview ? 0.55 : 1;
  const baseH = height * 0.28;
  const wallH = height * 0.72;
  const baseCenterY = -height * 0.5 + baseH * 0.5;
  const wallCenterY = -height * 0.5 + baseH + wallH * 0.5;

  const activeLen = length * 0.76;
  const bayPitch = activeLen / 4;
  const wallT = Math.min(0.0024, bayPitch * 0.22);
  const screwR = Math.min(bayPitch * 0.34, width * 0.24);
  const earX = length * 0.44;
  const earHoleR = Math.min(0.0018, width * 0.11);

  return (
    <group>
      {/* Phenolic base plate */}
      <mesh position={[0, baseCenterY, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, baseH, width]} />
        <meshStandardMaterial
          color={selected ? "#334155" : "#1f242c"}
          roughness={0.55}
          metalness={0.05}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* End mounting ear holes */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`ear-${side}`}
          position={[side * earX, baseCenterY + baseH * 0.45, 0]}
        >
          <cylinderGeometry args={[earHoleR, earHoleR, baseH * 0.25, 16]} />
          <meshStandardMaterial
            color="#0b1220"
            roughness={0.9}
            transparent={preview}
            opacity={opacity}
          />
        </mesh>
      ))}

      {/* Lower brass/nickel common bus bar bridging the 4 positions */}
      <mesh
        position={[0, -height * 0.5 + baseH + height * 0.06, 0]}
        castShadow
      >
        <boxGeometry args={[activeLen * 0.9, height * 0.12, width * 0.52]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.82}
          roughness={0.28}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* 5 raised phenolic insulating barrier divider walls */}
      {[0, 1, 2, 3, 4].map((idx) => {
        const x = (idx - 2) * bayPitch;
        return (
          <mesh
            key={`wall-${idx}`}
            position={[x, wallCenterY, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[wallT, wallH, width * 0.98]} />
            <meshStandardMaterial
              color={selected ? "#475569" : "#181c23"}
              roughness={0.52}
              metalness={0.04}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        );
      })}

      {/* 4 screw terminal bays: brass saddle, slotted nickel screw, and ±Z lug tabs */}
      {[0, 1, 2, 3].map((bay) => {
        const x = (bay - 1.5) * bayPitch;
        const screwTopY = -height * 0.5 + baseH + wallH * 0.62;
        return (
          <group key={`bay-${bay}`} position={[x, 0, 0]}>
            {/* Metal clamping plate */}
            <mesh position={[0, -height * 0.5 + baseH + wallH * 0.24, 0]}>
              <boxGeometry
                args={[bayPitch - wallT * 1.15, wallH * 0.2, width * 0.72]}
              />
              <meshStandardMaterial
                color="#b8c1cc"
                metalness={0.85}
                roughness={0.3}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
            {/* Screw washer collar */}
            <mesh position={[0, screwTopY - 0.0005, 0]}>
              <cylinderGeometry
                args={[screwR * 1.05, screwR * 1.05, height * 0.14, 18]}
              />
              <meshStandardMaterial
                color="#d4af37"
                metalness={0.8}
                roughness={0.28}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
            {/* Nickel slotted screw head */}
            <mesh position={[0, screwTopY + height * 0.08, 0]} castShadow>
              <cylinderGeometry args={[screwR, screwR, height * 0.16, 20]} />
              <meshStandardMaterial
                color="#e2e8f0"
                metalness={0.88}
                roughness={0.22}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
            {/* Cross/slot recess */}
            <mesh position={[0, screwTopY + height * 0.165, 0]}>
              <boxGeometry args={[screwR * 1.55, 0.0005, screwR * 0.26]} />
              <meshStandardMaterial
                color="#334155"
                roughness={0.7}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
            <mesh position={[0, screwTopY + height * 0.165, 0]}>
              <boxGeometry args={[screwR * 0.26, 0.0005, screwR * 1.55]} />
              <meshStandardMaterial
                color="#334155"
                roughness={0.7}
                transparent={preview}
                opacity={opacity}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
