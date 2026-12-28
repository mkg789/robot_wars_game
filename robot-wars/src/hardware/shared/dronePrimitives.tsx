import type { HardwareGraphicsProps } from "../contracts";

/**
 * Shared procedural multirotor propeller mesh with twisted airfoil blades,
 * central spinner hub, and color-coded safety tip stripes (CW = cyan, CCW = amber).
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
  const diameter = Math.max(size[0], size[2]);
  const radius = diameter * 0.5;
  const hubR = Math.max(0.005, radius * 0.13);
  const hubH = Math.max(0.005, size[1] * 0.72);
  const bladeLen = radius - hubR * 0.6;
  const bladeChord = Math.max(0.009, radius * (bladeCount === 3 ? 0.22 : 0.2));
  const bladeThick = Math.max(0.0014, size[1] * 0.18);
  const tipStripeLen = Math.max(0.008, bladeLen * 0.14);
  const tipColor = spinDirection === "cw" ? "#38bdf8" : "#f59e0b";
  const bodyColor = selected ? "#e2e8f0" : "#1e293b";
  const pitchRad = spinDirection === "cw" ? 0.26 : -0.26;
  const opacity = preview ? 0.55 : 1;

  return (
    <group>
      {/* Central hub & spinner nut */}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[hubR * 0.92, hubR, hubH, 18]} />
        <meshStandardMaterial
          color={spinDirection === "cw" ? "#0f172a" : "#475569"}
          roughness={0.38}
          metalness={0.35}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, hubH * 0.62, 0]}>
        <cylinderGeometry args={[hubR * 0.35, hubR * 0.55, hubH * 0.35, 14]} />
        <meshStandardMaterial
          color={spinDirection === "cw" ? "#94a3b8" : "#eab308"}
          metalness={0.85}
          roughness={0.22}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Twisted airfoil blades + CW/CCW tip stripes */}
      {Array.from({ length: bladeCount }, (_, i) => {
        const angle = (i * Math.PI * 2) / bladeCount;
        return (
          <group key={`blade-${i}`} rotation={[0, angle, 0]}>
            <group rotation={[pitchRad, 0, 0]}>
              <mesh
                position={[hubR * 0.6 + bladeLen * 0.44, 0, 0]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[bladeLen * 0.88, bladeThick, bladeChord]} />
                <meshStandardMaterial
                  color={bodyColor}
                  roughness={0.42}
                  metalness={0.08}
                  transparent={preview}
                  opacity={opacity}
                />
              </mesh>
              <mesh
                position={[hubR * 0.6 + bladeLen - tipStripeLen * 0.5, 0, 0]}
                castShadow
              >
                <boxGeometry args={[tipStripeLen, bladeThick * 1.08, bladeChord * 0.88]} />
                <meshStandardMaterial
                  color={tipColor}
                  roughness={0.35}
                  metalness={0.05}
                  transparent={preview}
                  opacity={opacity}
                />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}
