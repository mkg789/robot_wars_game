import type { HardwareGraphicsProps } from "../../../../contracts";

export function RcRxElrs24gGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size;
  const opacity = preview ? 0.55 : 1;

  return (
    <group>
      {/* Nano PCB */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[l, h * 0.45, w]} />
        <meshStandardMaterial
          color={selected ? "#334155" : "#0f172a"}
          roughness={0.55}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      {/* RF metallic shield */}
      <mesh position={[-l * 0.08, h * 0.36, 0]} castShadow>
        <boxGeometry args={[l * 0.48, h * 0.4, w * 0.6]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.86}
          roughness={0.28}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      {/* Coaxial lead + T-dipole antenna */}
      <mesh position={[-l * 0.72, h * 0.25, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0008, 0.0008, l * 0.55, 8]} />
        <meshStandardMaterial color="#18181b" roughness={0.6} transparent={preview} opacity={opacity} />
      </mesh>
      <mesh position={[-l * 0.98, h * 0.25, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.0014, 0.0014, 0.045, 10]} />
        <meshStandardMaterial color="#111827" roughness={0.55} transparent={preview} opacity={opacity} />
      </mesh>
    </group>
  );
}
