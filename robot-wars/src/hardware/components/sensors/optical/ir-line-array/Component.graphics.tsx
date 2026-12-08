import { RoundedBox } from "@react-three/drei";
import type { HardwareGraphicsProps } from "../../../../contracts";
import {
  PcbChip,
  PcbHeaderPins,
  PcbLed,
  PcbMountingHole,
} from "../../../../shared/graphicsPrimitives";
import { usePcbMaterials } from "../../../../shared/pcbMaterials";

export function IrLineArrayGraphics({ size }: HardwareGraphicsProps) {
  const sx = Math.max(0.001, size[0]);
  const sy = Math.max(0.001, size[1]);
  const sz = Math.max(0.001, size[2]);
  const materials = usePcbMaterials();
  const pcbRadius = Math.min(sx, sy, sz) * 0.09;
  const channelCount = 5;

  return (
    <group>
      <RoundedBox
        args={[sx, sy * 0.48, sz]}
        radius={pcbRadius}
        smoothness={4}
        material={materials.redPcb}
        castShadow
        receiveShadow
      />
      {Array.from({ length: channelCount }, (_, i) => {
        const z = -sz * 0.38 + (i / (channelCount - 1)) * (sz * 0.76);
        return (
          <group key={i} position={[sx * 0.2, sy * 0.25, z]}>
            <mesh material={materials.darkHousing} castShadow>
              <boxGeometry args={[sx * 0.38, sy * 0.42, sz * 0.11]} />
            </mesh>
            <mesh
              position={[0, sy * 0.18, -sz * 0.025]}
              material={materials.opticalLens}
            >
              <cylinderGeometry
                args={[
                  Math.min(sx, sz) * 0.04,
                  Math.min(sx, sz) * 0.04,
                  sy * 0.14,
                  10,
                ]}
              />
            </mesh>
            <mesh
              position={[0, sy * 0.18, sz * 0.025]}
              material={materials.icEpoxy}
            >
              <cylinderGeometry
                args={[
                  Math.min(sx, sz) * 0.04,
                  Math.min(sx, sz) * 0.04,
                  sy * 0.14,
                  10,
                ]}
              />
            </mesh>
            <PcbLed
              position={[-sx * 0.35, sy * 0.04, 0]}
              size={Math.min(sx, sz) * 0.04}
              material={materials.led}
            />
          </group>
        );
      })}
      <PcbChip
        position={[-sx * 0.16, sy * 0.3, 0]}
        size={[sx * 0.18, sy * 0.18, sz * 0.14]}
        materials={materials}
      />
      <PcbHeaderPins
        count={4}
        x={-sx * 0.45}
        y={-sy * 0.18}
        spread={sz * 0.45}
        pinRadius={Math.min(sx, sz) * 0.045}
        pinLength={sy * 0.44}
        materials={materials}
      />
      {(
        [
          [0, -sz * 0.45],
          [0, sz * 0.45],
        ] as const
      ).map(([hx, hz], index) => (
        <PcbMountingHole
          key={index}
          position={[hx, 0, hz]}
          radius={Math.min(sx, sz) * 0.06}
          materials={materials}
        />
      ))}
    </group>
  );
}
