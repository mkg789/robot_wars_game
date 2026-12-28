import type { HardwareGraphicsProps } from "../../../../contracts";

export function FcF405StackGraphics({
  size,
  selected = false,
  preview = false,
}: HardwareGraphicsProps) {
  const [l, h, w] = size;
  const opacity = preview ? 0.55 : 1;
  const pcbH = h * 0.34;
  const grommetOff = l * 0.42; // ~30.5 mm / 36 mm
  const grommetR = Math.min(0.0032, l * 0.088);

  return (
    <group>
      {/* 36x36 mm matte black PCB */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[l, pcbH, w]} />
        <meshStandardMaterial
          color={selected ? "#334155" : "#0f172a"}
          roughness={0.58}
          metalness={0.1}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* 4 corner soft-mount rubber grommets (30.5x30.5 mm) */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <mesh
            key={`gr-${sx}-${sz}`}
            position={[sx * grommetOff, 0, sz * grommetOff]}
          >
            <cylinderGeometry args={[grommetR, grommetR, h * 0.72, 16]} />
            <meshStandardMaterial
              color="#0284c7"
              roughness={0.78}
              transparent={preview}
              opacity={opacity}
            />
          </mesh>
        ))
      )}

      {/* STM32F405 LQFP-64 chip */}
      <mesh position={[0, pcbH * 0.5 + h * 0.14, 0]} castShadow>
        <boxGeometry args={[l * 0.28, h * 0.28, w * 0.28]} />
        <meshStandardMaterial
          color="#1f2937"
          roughness={0.42}
          metalness={0.2}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* USB-C receptacle (-X edge) */}
      <mesh position={[-l * 0.44, pcbH * 0.5 + h * 0.22, 0]} castShadow>
        <boxGeometry args={[l * 0.2, h * 0.4, w * 0.25]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.86}
          roughness={0.25}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* 8-pin JST-SH ESC harness socket (+X edge) */}
      <mesh position={[l * 0.36, pcbH * 0.5 + h * 0.18, 0]}>
        <boxGeometry args={[l * 0.14, h * 0.32, w * 0.34]} />
        <meshStandardMaterial
          color="#f1f5f9"
          roughness={0.48}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>

      {/* Silkscreen +X forward nose indicator */}
      <mesh position={[l * 0.22, pcbH * 0.5 + 0.0003, 0]}>
        <boxGeometry args={[l * 0.16, 0.0006, w * 0.08]} />
        <meshStandardMaterial
          color="#f59e0b"
          roughness={0.4}
          transparent={preview}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}
