import type { HardwareGraphicsProps } from "../../../../contracts";

export function Esc4in135aGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size;
  const opacity = preview ? 0.55 : 1;
  const pcbH = h * 0.34;
  const padOffsets: ReadonlyArray<readonly [number, number]> = [
    [-l * 0.42, w * 0.36], // M1 Rear-Right
    [l * 0.42, w * 0.36], // M2 Front-Right
    [-l * 0.42, -w * 0.36], // M3 Rear-Left
    [l * 0.42, -w * 0.36], // M4 Front-Left
  ];

  return (
    <group>
      {/* Heavy copper PCB */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[l, pcbH, w]} />
        <meshStandardMaterial
          color={selected ? "#334155" : "#111827"}
          roughness={0.5}
          metalness={0.18}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Central aluminum MOSFET heatsink */}
      <mesh position={[0, pcbH * 0.5 + h * 0.2, 0]} castShadow>
        <boxGeometry args={[l * 0.58, h * 0.38, w * 0.52]} />
        <meshStandardMaterial
          color="#374151"
          metalness={0.78}
          roughness={0.3}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* 4x 3-phase U/V/W corner solder pad banks */}
      {padOffsets.map(([px, pz], bankIdx) =>
        [-1, 0, 1].map((slot) => (
          <mesh
            key={`pad-${bankIdx}-${slot}`}
            position={[px, pcbH * 0.5 + 0.0005, pz + slot * 0.0042]}
          >
            <boxGeometry args={[0.006, 0.001, 0.0028]} />
            <meshStandardMaterial
              color="#eab308"
              metalness={0.9}
              roughness={0.22}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        ))
      )}

      {/* Rear electrolytic filter capacitor + XT60 input pad (-X) */}
      <mesh position={[-l * 0.56, h * 0.12, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.0045, 0.0045, 0.011, 14]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.42}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Front 8-pin JST-SH FC signal header (+X) */}
      <mesh position={[l * 0.38, pcbH * 0.5 + h * 0.18, 0]}>
        <boxGeometry args={[l * 0.14, h * 0.32, w * 0.34]} />
        <meshStandardMaterial
          color="#f1f5f9"
          roughness={0.46}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}
