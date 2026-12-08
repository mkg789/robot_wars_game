import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbChip,
  PcbHeaderPins,
  PcbLed,
  PcbMountingHole,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function ImuMpu6050Graphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);

  const materials = usePcbMaterials();
  const pcbRadius = Math.min(sx, sy, sz) * 0.09;
  const boardY = sy * 0.24;

  return (
    <group>
      <RoundedBox
        args={[sx, sy * 0.42, sz]}
        radius={pcbRadius}
        smoothness={4}
        material={materials.navyPcb}
        castShadow
        receiveShadow
      />
      <PcbChip
        position={[sx * 0.06, sy * 0.35, 0]}
        size={[sx * 0.35, sy * 0.3, sz * 0.36]}
        materials={materials}
      />
      <PcbChip
        position={[-sx * 0.3, boardY, -sz * 0.25]}
        size={[sx * 0.13, sy * 0.13, sz * 0.17]}
        materials={materials}
      />
      <PcbChip
        position={[sx * 0.31, boardY, -sz * 0.2]}
        size={[sx * 0.12, sy * 0.14, sz * 0.14]}
        materials={materials}
      />
      {([-1, 1] as const).map((side) => (
        <mesh
          key={side}
          position={[side * sx * 0.32, boardY, sz * 0.26]}
          material={materials.silver}
          castShadow
        >
          <boxGeometry args={[sx * 0.09, sy * 0.12, sz * 0.09]} />
        </mesh>
      ))}
      <PcbHeaderPins
        count={4}
        x={-sx * 0.4}
        y={-sy * 0.18}
        spread={sz * 0.55}
        pinRadius={Math.min(sx, sz) * 0.04}
        pinLength={sy * 0.42}
        materials={materials}
      />
      {(
        [
          [-sx * 0.41, -sz * 0.36],
          [sx * 0.41, -sz * 0.36],
          [-sx * 0.41, sz * 0.36],
          [sx * 0.41, sz * 0.36],
        ] as const
      ).map(([hx, hz], index) => (
        <PcbMountingHole
          key={index}
          position={[hx, 0, hz]}
          radius={Math.min(sx, sz) * 0.055}
          materials={materials}
        />
      ))}
      <PcbLed
        position={[sx * 0.36, sy * 0.24, sz * 0.34]}
        size={Math.min(sx, sz) * 0.055}
        material={materials.led}
      />
      <mesh
        position={[-sx * 0.28, sy * 0.215, sz * 0.1]}
        material={materials.whiteSilk}
      >
        <boxGeometry args={[sx * 0.14, sy * 0.015, sz * 0.24]} />
      </mesh>
    </group>
  );
}
