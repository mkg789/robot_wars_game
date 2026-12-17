import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { useDeferredResourceCleanup } from "../../../../shared/pcbMaterials";
import { createArduinoUnoSilkscreenTexture } from "./assets/textures";

export function ArduinoUnoGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  const [length, height, width] = size;
  const boardThickness = Math.max(height * 0.11, 0.0014);
  const boardY = -height * 0.36;
  const boardTop = boardY + boardThickness * 0.5;
  const silkscreenY = boardTop + Math.max(height * 0.004, 0.00015);

  const boardTexture = useMemo(() => createArduinoUnoSilkscreenTexture(), []);
  const activeTextureRef = useRef<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    activeTextureRef.current = boardTexture;
    return () => {
      activeTextureRef.current = null;
      Promise.resolve().then(() => {
        if (boardTexture && activeTextureRef.current !== boardTexture) {
          boardTexture.dispose();
        }
      });
    };
  }, [boardTexture]);

  // Authentic Arduino Uno R3 notched PCB silhouette + 4 mounting holes
  const pcbGeometry = useMemo(() => {
    const halfL = (length * 0.96) / 2;
    const halfW = (width * 0.96) / 2;
    const notchDepth = length * 0.032;

    const shape = new THREE.Shape();
    shape.moveTo(-halfL, -halfW);
    shape.lineTo(halfL - notchDepth, -halfW);
    shape.lineTo(halfL, -halfW + width * 0.08);
    shape.lineTo(halfL, width * 0.14);
    shape.lineTo(halfL - notchDepth * 0.7, width * 0.19);
    shape.lineTo(halfL - notchDepth * 0.7, width * 0.34);
    shape.lineTo(halfL, width * 0.39);
    shape.lineTo(halfL, halfW);
    shape.lineTo(-halfL, halfW);
    shape.closePath();

    // 4 standard Uno mounting holes
    const holeRadius = Math.min(length, width) * 0.026;
    const holes: [number, number][] = [
      [-halfL + length * 0.2, -halfW + width * 0.06],
      [-halfL + length * 0.21, halfW - width * 0.06],
      [halfL - length * 0.06, -halfW + width * 0.13],
      [halfL - length * 0.06, halfW - width * 0.25],
    ];

    for (const [hx, hy] of holes) {
      const holePath = new THREE.Path();
      holePath.absarc(hx, hy, holeRadius, 0, Math.PI * 2, true);
      shape.holes.push(holePath);
    }

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: boardThickness,
      bevelEnabled: true,
      bevelThickness: boardThickness * 0.06,
      bevelSize: boardThickness * 0.05,
      bevelSegments: 2,
    });
    extrude.rotateX(Math.PI / 2);
    extrude.translate(0, boardThickness / 2, 0);
    return extrude;
  }, [length, width, boardThickness]);

  useDeferredResourceCleanup(pcbGeometry, (g) => g.dispose());

  // Shared materials for realism and performance
  const materials = useMemo(
    () => ({
      pcb: new THREE.MeshStandardMaterial({
        color: "#007c84",
        metalness: 0.15,
        roughness: 0.34,
      }),
      headerPlastic: new THREE.MeshStandardMaterial({
        color: "#17191d",
        metalness: 0.08,
        roughness: 0.55,
      }),
      socketHole: new THREE.MeshStandardMaterial({
        color: "#08090b",
        metalness: 0.1,
        roughness: 0.85,
      }),
      silverMetal: new THREE.MeshStandardMaterial({
        color: "#d6dde3",
        metalness: 0.9,
        roughness: 0.2,
      }),
      goldPad: new THREE.MeshStandardMaterial({
        color: "#d4af37",
        metalness: 0.88,
        roughness: 0.24,
      }),
      icEpoxy: new THREE.MeshStandardMaterial({
        color: "#1d2026",
        metalness: 0.12,
        roughness: 0.48,
      }),
      barrelPlastic: new THREE.MeshStandardMaterial({
        color: "#15171b",
        metalness: 0.1,
        roughness: 0.46,
      }),
      ledOn: new THREE.MeshStandardMaterial({
        color: "#22c55e",
        emissive: "#16a34a",
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
      ledAmber: new THREE.MeshStandardMaterial({
        color: "#f59e0b",
        emissive: "#d97706",
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
    }),
    []
  );

  useDeferredResourceCleanup(materials, (mats) => {
    Object.values(mats).forEach((m) => m.dispose());
  });

  // Helper to render a female header bank with individual pin sockets
  const renderFemaleHeader = (
    pinCount: number,
    startX: number,
    zPos: number,
    pitch: number
  ) => {
    const bankLength = pinCount * pitch;
    const bankWidth = width * 0.048;
    const bankHeight = height * 0.44;

    return (
      <group position={[startX + bankLength / 2, boardTop, zPos]}>
        {/* Outer plastic housing */}
        <mesh
          position={[0, bankHeight / 2, 0]}
          material={materials.headerPlastic}
          castShadow
        >
          <boxGeometry args={[bankLength, bankHeight, bankWidth]} />
        </mesh>
        {/* Individual pin cavities + metallic inner contacts */}
        {Array.from({ length: pinCount }).map((_, i) => {
          const px = -bankLength / 2 + pitch * (i + 0.5);
          return (
            <group key={i} position={[px, bankHeight + 0.0001, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} material={materials.socketHole}>
                <planeGeometry args={[pitch * 0.56, bankWidth * 0.52]} />
              </mesh>
              <mesh
                position={[0, -bankHeight * 0.15, 0]}
                material={materials.goldPad}
              >
                <boxGeometry
                  args={[pitch * 0.25, bankHeight * 0.2, bankWidth * 0.22]}
                />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  };

  const pinPitch = length * 0.036;

  return (
    <group>
      {/* Notched PCB with mounting holes */}
      <mesh
        position={[0, boardY, 0]}
        geometry={pcbGeometry}
        material={materials.pcb}
        castShadow
        receiveShadow
      />

      {/* Silkscreen layer */}
      {boardTexture && (
        <mesh position={[0, silkscreenY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[length * 0.94, width * 0.94]} />
          <meshBasicMaterial
            map={boardTexture}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Gold annular rings around the 4 mounting holes */}
      {[
        [-length * 0.48 + length * 0.2, -width * 0.48 + width * 0.06],
        [-length * 0.48 + length * 0.21, width * 0.48 - width * 0.06],
        [length * 0.48 - length * 0.06, -width * 0.48 + width * 0.13],
        [length * 0.48 - length * 0.06, width * 0.48 - width * 0.25],
      ].map(([hx, hz], idx) => (
        <mesh
          key={`pad-${idx}`}
          position={[hx, boardTop + 0.0001, hz]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={materials.goldPad}
        >
          <ringGeometry
            args={[
              Math.min(length, width) * 0.026,
              Math.min(length, width) * 0.042,
              24,
            ]}
          />
        </mesh>
      ))}

      {/* USB Type-B Port with recessed cavity & inner tongue */}
      <group position={[-length * 0.44, boardTop, -width * 0.16]}>
        {/* Outer shell */}
        <mesh
          position={[0, height * 0.28, 0]}
          material={materials.silverMetal}
          castShadow
        >
          <boxGeometry args={[length * 0.23, height * 0.56, width * 0.22]} />
        </mesh>
        {/* Dark recessed port opening */}
        <mesh
          position={[-length * 0.112, height * 0.28, 0]}
          material={materials.socketHole}
        >
          <boxGeometry args={[length * 0.015, height * 0.42, width * 0.16]} />
        </mesh>
        {/* White/grey USB tongue inside */}
        <mesh position={[-length * 0.105, height * 0.26, 0]}>
          <boxGeometry args={[length * 0.02, height * 0.09, width * 0.11]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
        </mesh>
      </group>

      {/* DC Barrel Jack with cylindrical nose & center pin */}
      <group position={[-length * 0.42, boardTop, width * 0.34]}>
        <mesh
          position={[0.01 * length, height * 0.25, 0]}
          material={materials.barrelPlastic}
          castShadow
        >
          <boxGeometry args={[length * 0.18, height * 0.5, width * 0.17]} />
        </mesh>
        <mesh
          position={[-length * 0.09, height * 0.25, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={materials.barrelPlastic}
          castShadow
        >
          <cylinderGeometry
            args={[width * 0.082, width * 0.082, length * 0.06, 20]}
          />
        </mesh>
        <mesh
          position={[-length * 0.121, height * 0.25, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={materials.socketHole}
        >
          <cylinderGeometry
            args={[width * 0.052, width * 0.052, length * 0.004, 20]}
          />
        </mesh>
        <mesh
          position={[-length * 0.115, height * 0.25, 0]}
          rotation={[0, 0, Math.PI / 2]}
          material={materials.silverMetal}
        >
          <cylinderGeometry
            args={[width * 0.016, width * 0.016, length * 0.018, 12]}
          />
        </mesh>
      </group>

      {/* Tactile Reset Button with SMD gull-wing legs */}
      <group position={[-length * 0.39, boardTop, -width * 0.39]}>
        <mesh
          position={[0, height * 0.055, 0]}
          material={materials.silverMetal}
          castShadow
        >
          <boxGeometry args={[length * 0.075, height * 0.11, width * 0.085]} />
        </mesh>
        <mesh position={[0, height * 0.125, 0]} castShadow>
          <cylinderGeometry
            args={[length * 0.02, length * 0.02, height * 0.06, 16]}
          />
          <meshStandardMaterial color="#f1f5f9" roughness={0.35} />
        </mesh>
      </group>

      {/* ATmega328P DIP-28 Microcontroller + Socket + 28 Silver Pins */}
      <group position={[length * 0.14, boardTop, width * 0.16]}>
        {/* DIP Socket */}
        <mesh
          position={[0, height * 0.06, 0]}
          material={materials.headerPlastic}
          castShadow
        >
          <boxGeometry args={[length * 0.5, height * 0.12, width * 0.15]} />
        </mesh>
        {/* IC Epoxy Body */}
        <mesh
          position={[0, height * 0.16, 0]}
          material={materials.icEpoxy}
          castShadow
        >
          <boxGeometry args={[length * 0.48, height * 0.1, width * 0.13]} />
        </mesh>
        {/* Pin-1 orientation notch */}
        <mesh
          position={[-length * 0.235, height * 0.211, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={materials.socketHole}
        >
          <circleGeometry args={[width * 0.022, 16]} />
        </mesh>
        {/* 28 DIP Pins (14 per side) */}
        {Array.from({ length: 14 }).map((_, i) => {
          const px = -length * 0.22 + (i * (length * 0.44)) / 13;
          return (
            <group key={`dip-pin-${i}`}>
              <mesh
                position={[px, height * 0.09, -width * 0.072]}
                material={materials.silverMetal}
              >
                <boxGeometry
                  args={[length * 0.012, height * 0.16, width * 0.012]}
                />
              </mesh>
              <mesh
                position={[px, height * 0.09, width * 0.072]}
                material={materials.silverMetal}
              >
                <boxGeometry
                  args={[length * 0.012, height * 0.16, width * 0.012]}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* ATmega16U2 USB Interface IC */}
      <mesh
        position={[-length * 0.21, boardTop + height * 0.035, -width * 0.13]}
        rotation={[0, Math.PI / 4, 0]}
        material={materials.icEpoxy}
        castShadow
      >
        <boxGeometry args={[length * 0.075, height * 0.07, width * 0.075]} />
      </mesh>

      {/* 16 MHz Quartz Crystal Can */}
      <mesh
        position={[-length * 0.2, boardTop + height * 0.06, width * 0.02]}
        material={materials.silverMetal}
        castShadow
      >
        <boxGeometry args={[length * 0.13, height * 0.12, width * 0.065]} />
      </mesh>

      {/* Voltage Regulator (AMS1117) near barrel jack */}
      <group position={[-length * 0.28, boardTop, width * 0.23]}>
        <mesh position={[0, height * 0.04, 0]} material={materials.icEpoxy}>
          <boxGeometry args={[length * 0.08, height * 0.08, width * 0.06]} />
        </mesh>
        <mesh
          position={[0, height * 0.025, -width * 0.038]}
          material={materials.silverMetal}
        >
          <boxGeometry args={[length * 0.055, height * 0.05, width * 0.02]} />
        </mesh>
      </group>

      {/* Two Electrolytic SMD Capacitors with black polarity stripes */}
      {[-0.22, -0.12].map((xRatio, idx) => (
        <group
          key={`uno-cap-${idx}`}
          position={[length * xRatio, boardTop, width * 0.32]}
        >
          {/* Square base */}
          <mesh
            position={[0, height * 0.02, 0]}
            material={materials.headerPlastic}
          >
            <boxGeometry args={[width * 0.12, height * 0.04, width * 0.12]} />
          </mesh>
          {/* Aluminum cylinder */}
          <mesh
            position={[0, height * 0.16, 0]}
            material={materials.silverMetal}
            castShadow
          >
            <cylinderGeometry
              args={[width * 0.056, width * 0.056, height * 0.28, 20]}
            />
          </mesh>
        </group>
      ))}

      {/* Four Female Pin Header Banks (Digital 10-pin + 8-pin, Power 8-pin, Analog 6-pin) */}
      {renderFemaleHeader(10, -length * 0.22, -width * 0.43, pinPitch)}
      {renderFemaleHeader(8, length * 0.16, -width * 0.43, pinPitch)}
      {renderFemaleHeader(8, -length * 0.05, width * 0.43, pinPitch)}
      {renderFemaleHeader(6, length * 0.25, width * 0.43, pinPitch)}

      {/* 2x3 Male ICSP Header with Gold Pins */}
      <group position={[length * 0.42, boardTop, width * 0.02]}>
        <mesh
          position={[0, height * 0.05, 0]}
          material={materials.headerPlastic}
        >
          <boxGeometry args={[length * 0.065, height * 0.1, width * 0.11]} />
        </mesh>
        {[-1, 1].map((col) =>
          [-1, 0, 1].map((row) => (
            <mesh
              key={`icsp-${col}-${row}`}
              position={[
                col * length * 0.016,
                height * 0.17,
                row * width * 0.032,
              ]}
              material={materials.goldPad}
            >
              <boxGeometry
                args={[length * 0.009, height * 0.24, width * 0.009]}
              />
            </mesh>
          ))
        )}
      </group>

      {/* SMD Status LEDs (ON, L, TX, RX) */}
      <mesh
        position={[length * 0.34, boardTop + height * 0.025, -width * 0.18]}
        material={materials.ledOn}
      >
        <boxGeometry args={[length * 0.025, height * 0.04, width * 0.018]} />
      </mesh>
      {[-0.08, -0.02, 0.04].map((zOff, i) => (
        <mesh
          key={`led-${i}`}
          position={[-length * 0.05, boardTop + height * 0.025, width * zOff]}
          material={materials.ledAmber}
        >
          <boxGeometry args={[length * 0.025, height * 0.04, width * 0.018]} />
        </mesh>
      ))}

      {/* Selection Wireframe */}
      {selected && (
        <mesh>
          <boxGeometry args={[length * 1.04, height * 1.08, width * 1.04]} />
          <meshBasicMaterial
            color="#fbbf24"
            wireframe
            transparent
            opacity={0.85}
          />
        </mesh>
      )}
    </group>
  );
}