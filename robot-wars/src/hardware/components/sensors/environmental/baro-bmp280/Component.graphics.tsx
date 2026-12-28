import type { HardwareGraphicsProps } from "../../../../contracts";

export function BaroBmp280Graphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size;
  const opacity = preview ? 0.55 : 1;

  return (
    <group>
      {/* Breakout PCB */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[l, h * 0.45, w]} />
        <meshStandardMaterial
          color={selected ? "#818cf8" : "#4338ca"}
          roughness={0.48}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      {/* Metallic BMP280 LGA lid */}
      <mesh position={[0, h * 0.36, 0]} castShadow>
        <boxGeometry args={[0.004, h * 0.36, 0.004]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.88}
          roughness={0.22}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
      {/* Pressure vent port */}
      <mesh position={[0.0008, h * 0.55, 0.0008]}>
        <cylinderGeometry args={[0.0006, 0.0006, 0.0005, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.9} transparent={preview} opacity={opacity} />
      </mesh>
    </group>
  );
}
