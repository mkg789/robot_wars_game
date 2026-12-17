import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { useDeferredResourceCleanup } from "../../../../shared/pcbMaterials";
import {
  createEsp32SilkscreenTexture,
  createEspShieldTexture,
} from "./assets/textures";

export function Esp32DevkitGraphics({
  size,
  selected = false,
}: HardwareGraphicsProps) {
  // size = [length (~51.5mm, X), height (~13mm, Y), width (~25.5mm, Z)]
  const [length, height, width] = size;

  const boardLength = length * 0.98;
  const boardWidth = width * 0.96;
  const boardThickness = Math.max(height * 0.11, 0.0012);

  // Position PCB in the upper half so downward header pins fit inside `height`
  const boardY = height * 0.18;
  const boardTop = boardY + boardThickness * 0.5;
  const boardBottom = boardY - boardThickness * 0.5;
  const silkscreenY = boardTop + Math.max(height * 0.003, 0.00018);

  const boardTexture = useMemo(() => createEsp32SilkscreenTexture(), []);
  const espShieldTexture = useMemo(() => createEspShieldTexture(), []);

  // Rounded-corner PCB along X (length) x Z (width) with 4 corner mounting holes
  const pcbGeometry = useMemo(() => {
    const halfX = boardLength * 0.5;
    const halfZ = boardWidth * 0.5;
    const radius = Math.min(boardLength, boardWidth) * 0.075;

    const shape = new THREE.Shape();
    shape.moveTo(-halfX + radius, -halfZ);
    shape.lineTo(halfX - radius, -halfZ);
    shape.quadraticCurveTo(halfX, -halfZ, halfX, -halfZ + radius);
    shape.lineTo(halfX, halfZ - radius);
    shape.quadraticCurveTo(halfX, halfZ, halfX - radius, halfZ);
    shape.lineTo(-halfX + radius, halfZ);
    shape.quadraticCurveTo(-halfX, halfZ, -halfX, halfZ - radius);
    shape.lineTo(-halfX, -halfZ + radius);
    shape.quadraticCurveTo(-halfX, -halfZ, -halfX + radius, -halfZ);

    const holeRadius = Math.min(boardLength, boardWidth) * 0.04;
    const holeOffsetX = halfX - radius * 1.1;
    const holeOffsetZ = halfZ - radius * 1.1;

    const corners: [number, number][] = [
      [-holeOffsetX, -holeOffsetZ],
      [holeOffsetX, -holeOffsetZ],
      [-holeOffsetX, holeOffsetZ],
      [holeOffsetX, holeOffsetZ],
    ];

    for (const [hx, hz] of corners) {
      const hole = new THREE.Path();
      hole.absarc(hx, hz, holeRadius, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: boardThickness,
      bevelEnabled: false,
      curveSegments: 14,
    });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, -boardThickness * 0.5, 0);
    return geom;
  }, [boardLength, boardWidth, boardThickness]);

  // ESP32-WROOM-32U notched metal shield can (oriented along X, notch at -X / -Z)
  const shieldX = length * 0.305;
  const shieldZ = width * 0.58;
  const shieldH = height * 0.21;

  const shieldCanGeometry = useMemo(() => {
    const hx = shieldX * 0.5;
    const hz = shieldZ * 0.5;
    const notchX = shieldX * 0.3;
    const notchZ = shieldZ * 0.28;

    // Shape in XY -> after rotateX(-PI/2): +X stays +X, +Y becomes -Z
    // Cutout notch at (-X, -Z) corner holds the U.FL antenna connector
    const shape = new THREE.Shape();
    shape.moveTo(-hx + notchX, hz);
    shape.lineTo(-hx + notchX, hz - notchZ);
    shape.lineTo(-hx, hz - notchZ);
    shape.lineTo(-hx, -hz);
    shape.lineTo(hx, -hz);
    shape.lineTo(hx, hz);
    shape.closePath();

    const bevel = Math.min(shieldX, shieldZ) * 0.022;
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(shieldH - bevel, 0.0005),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, [shieldX, shieldZ, shieldH]);

  // Hollow Micro-USB Type-B receptacle shell facing +X
  const usbZ = width * 0.295;
  const usbY = height * 0.19;
  const usbX = length * 0.115;

  const usbShellGeometry = useMemo(() => {
    const hz = usbZ * 0.5;
    const hy = usbY * 0.5;
    const wall = Math.min(usbZ, usbY) * 0.13;
    const bottomInset = usbZ * 0.09;

    const outer = new THREE.Shape();
    outer.moveTo(-hz, hy);
    outer.lineTo(hz, hy);
    outer.lineTo(hz, -hy * 0.25);
    outer.lineTo(hz - bottomInset, -hy);
    outer.lineTo(-hz + bottomInset, -hy);
    outer.lineTo(-hz, -hy * 0.25);
    outer.closePath();

    const inner = new THREE.Path();
    inner.moveTo(-hz + wall, hy - wall);
    inner.lineTo(hz - wall, hy - wall);
    inner.lineTo(hz - wall, -hy * 0.22);
    inner.lineTo(hz - bottomInset - wall * 0.7, -hy + wall);
    inner.lineTo(-hz + bottomInset + wall * 0.7, -hy + wall);
    inner.lineTo(-hz + wall, -hy * 0.22);
    inner.closePath();

    outer.holes.push(inner);

    const geom = new THREE.ExtrudeGeometry(outer, {
      depth: usbX,
      bevelEnabled: true,
      bevelThickness: wall * 0.35,
      bevelSize: wall * 0.25,
      bevelSegments: 2,
    });
    geom.translate(0, 0, -usbX * 0.5);
    geom.rotateY(Math.PI / 2);
    return geom;
  }, [usbZ, usbY, usbX]);

  const activeTexturesRef = useRef<{
    board: THREE.CanvasTexture | null;
    espShield: THREE.CanvasTexture | null;
  }>({ board: null, espShield: null });

  useEffect(() => {
    activeTexturesRef.current = {
      board: boardTexture,
      espShield: espShieldTexture,
    };
    return () => {
      activeTexturesRef.current = { board: null, espShield: null };
      Promise.resolve().then(() => {
        if (boardTexture && activeTexturesRef.current.board !== boardTexture) {
          boardTexture.dispose();
        }
        if (
          espShieldTexture &&
          activeTexturesRef.current.espShield !== espShieldTexture
        ) {
          espShieldTexture.dispose();
        }
      });
    };
  }, [boardTexture, espShieldTexture]);

  useDeferredResourceCleanup(pcbGeometry, (g) => g.dispose());
  useDeferredResourceCleanup(shieldCanGeometry, (g) => g.dispose());
  useDeferredResourceCleanup(usbShellGeometry, (g) => g.dispose());

  // Mounting hole positions for gold annular rings
  const cornerRadius = Math.min(boardLength, boardWidth) * 0.075;
  const holeRadius = Math.min(boardLength, boardWidth) * 0.04;
  const holeOffsetX = boardLength * 0.5 - cornerRadius * 1.1;
  const holeOffsetZ = boardWidth * 0.5 - cornerRadius * 1.1;
  const mountingCorners: [number, number][] = [
    [-holeOffsetX, -holeOffsetZ],
    [holeOffsetX, -holeOffsetZ],
    [-holeOffsetX, holeOffsetZ],
    [holeOffsetX, holeOffsetZ],
  ];

  // ESP32-WROOM-32U module coordinates (-X end)
  const moduleCenterX = -length * 0.215;
  const moduleSubX = length * 0.37;
  const moduleSubZ = width * 0.68;
  const moduleSubH = height * 0.032;
  const moduleTop = boardTop + moduleSubH;
  const shieldCenterX = moduleCenterX + length * 0.025;

  // 2 x 15 header pin coordinates along X (length)
  const pinRowZ = width * 0.415;
  const pinXStart = -length * 0.355;
  const pinXEnd = length * 0.355;
  const headerPlasticH = height * 0.185;
  const pinDownLength = height * 0.44;

  return (
    <group>
      {/* Main Matte Black PCB with Exposed Olive-Tan FR4 Edge */}
      <mesh geometry={pcbGeometry} position={[0, boardY, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          attach="material-0"
          color="#15181e"
          metalness={0.14}
          roughness={0.48}
        />
        <meshStandardMaterial
          attach="material-1"
          color="#6c694b"
          metalness={0.08}
          roughness={0.68}
        />
      </mesh>

      {/* Gold-Plated Corner Mounting Hole Rings */}
      {mountingCorners.map(([hx, hz], idx) => (
        <mesh
          key={`mount-ring-${idx}`}
          position={[hx, boardTop + 0.00015, hz]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[holeRadius * 0.98, holeRadius * 1.55, 20]} />
          <meshStandardMaterial color="#d8b558" metalness={0.86} roughness={0.25} />
        </mesh>
      ))}

      {/* Top Silkscreen Labels (Rotated +90° around Y so antenna is -X and USB is +X) */}
      {boardTexture && (
        <mesh
          position={[0, silkscreenY, 0]}
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        >
          <planeGeometry args={[boardWidth * 0.96, boardLength * 0.96]} />
          <meshBasicMaterial
            map={boardTexture}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* ESP32-WROOM-32U Module Sub-PCB, Castellations, Notched Shield & U.FL Connector */}
      <group>
        {/* Module Dark Substrate */}
        <mesh
          position={[moduleCenterX, boardTop + moduleSubH * 0.5, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[moduleSubX, moduleSubH, moduleSubZ]} />
          <meshStandardMaterial color="#16191f" metalness={0.18} roughness={0.52} />
        </mesh>

        {/* Castellated Half-Moon Solder Fillets along -Z and +Z Edges */}
        {[-1, 1].flatMap((side) =>
          Array.from({ length: 12 }, (_, i) => {
            const cx =
              moduleCenterX - moduleSubX * 0.42 + (moduleSubX * 0.84 * i) / 11;
            return (
              <mesh
                key={`cast-side-${side}-${i}`}
                position={[
                  cx,
                  boardTop + moduleSubH * 0.55,
                  side * (moduleSubZ * 0.5 + width * 0.004),
                ]}
              >
                <cylinderGeometry
                  args={[width * 0.009, width * 0.011, moduleSubH * 1.1, 8]}
                />
                <meshStandardMaterial
                  color="#d6dbe0"
                  metalness={0.9}
                  roughness={0.22}
                />
              </mesh>
            );
          })
        )}

        {/* Castellated Solder Fillets along Inner +X Edge */}
        {Array.from({ length: 10 }, (_, i) => {
          const cz = -moduleSubZ * 0.42 + (moduleSubZ * 0.84 * i) / 9;
          return (
            <mesh
              key={`cast-inner-${i}`}
              position={[
                moduleCenterX + moduleSubX * 0.5 + length * 0.002,
                boardTop + moduleSubH * 0.55,
                cz,
              ]}
            >
              <cylinderGeometry
                args={[width * 0.009, width * 0.011, moduleSubH * 1.1, 8]}
              />
              <meshStandardMaterial
                color="#d6dbe0"
                metalness={0.9}
                roughness={0.22}
              />
            </mesh>
          );
        })}

        {/* Notched Brushed-Nickel RF Shield Can */}
        <mesh
          geometry={shieldCanGeometry}
          position={[shieldCenterX, moduleTop, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#c7c3b8"
            metalness={0.86}
            roughness={0.26}
          />
        </mesh>

        {/* Shield Laser-Etched Markings */}
        {espShieldTexture && (
          <mesh
            position={[
              shieldCenterX + shieldX * 0.03,
              moduleTop + shieldH + 0.00025,
              shieldZ * 0.04,
            ]}
            rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          >
            <planeGeometry args={[shieldZ * 0.82, shieldX * 0.84]} />
            <meshBasicMaterial
              map={espShieldTexture}
              transparent
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
        )}

        {/* Gold U.FL / IPEX Coaxial Antenna Connector in Shield Cutout (-X, -Z corner) */}
        <group
          position={[
            shieldCenterX - shieldX * 0.34,
            moduleTop,
            -shieldZ * 0.355,
          ]}
        >
          <mesh position={[0, height * 0.013, 0]}>
            <boxGeometry args={[width * 0.088, height * 0.026, width * 0.088]} />
            <meshStandardMaterial color="#e5e0d3" metalness={0.1} roughness={0.4} />
          </mesh>
          <mesh position={[0, height * 0.035, 0]} castShadow>
            <cylinderGeometry
              args={[width * 0.033, width * 0.035, height * 0.026, 16]}
            />
            <meshStandardMaterial color="#d8b24c" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0, height * 0.04, 0]}>
            <cylinderGeometry
              args={[width * 0.009, width * 0.009, height * 0.03, 10]}
            />
            <meshStandardMaterial color="#e8c86b" metalness={0.92} roughness={0.18} />
          </mesh>
        </group>
      </group>

      {/* Micro-USB Type-B Receptacle (+X end) */}
      <group position={[length * 0.442, boardTop + usbY * 0.5, 0]}>
        <mesh geometry={usbShellGeometry} castShadow receiveShadow>
          <meshStandardMaterial
            color="#d6dbe0"
            metalness={0.9}
            roughness={0.2}
          />
        </mesh>
        {/* Dark Recessed Cavity & Contact Tongue */}
        <mesh position={[-usbX * 0.12, 0, 0]}>
          <boxGeometry args={[usbX * 0.7, usbY * 0.68, usbZ * 0.72]} />
          <meshStandardMaterial color="#0d0f13" metalness={0.2} roughness={0.7} />
        </mesh>
        <mesh position={[usbX * 0.08, -usbY * 0.05, 0]}>
          <boxGeometry args={[usbX * 0.65, usbY * 0.13, usbZ * 0.54]} />
          <meshStandardMaterial color="#232730" metalness={0.3} roughness={0.5} />
        </mesh>
        {/* Side Solder Anchor Tabs */}
        {[-1, 1].map((side) => (
          <mesh
            key={`usb-tab-${side}`}
            position={[-usbX * 0.15, -usbY * 0.42, side * (usbZ * 0.5 + width * 0.016)]}
          >
            <boxGeometry args={[usbX * 0.45, height * 0.025, width * 0.032]} />
            <meshStandardMaterial color="#cfd5dc" metalness={0.88} roughness={0.24} />
          </mesh>
        ))}
      </group>

      {/* EN (-Z) & BOOT (+Z) Tactile Pushbuttons */}
      {[-0.285, 0.285].map((zRatio, idx) => (
        <group
          key={`esp-btn-${idx}`}
          position={[length * 0.422, boardTop, width * zRatio]}
        >
          {/* Black Switch Base */}
          <mesh position={[0, height * 0.024, 0]} castShadow>
            <boxGeometry args={[length * 0.068, height * 0.048, width * 0.115]} />
            <meshStandardMaterial color="#1a1d24" metalness={0.18} roughness={0.55} />
          </mesh>
          {/* Stamped Silver Metal Retainer Frame */}
          <mesh position={[0, height * 0.054, 0]} castShadow>
            <boxGeometry args={[length * 0.07, height * 0.018, width * 0.118]} />
            <meshStandardMaterial color="#d2d7de" metalness={0.86} roughness={0.24} />
          </mesh>
          {/* Gull-Wing Side Solder Legs */}
          {[-1, 1].map((side) => (
            <mesh
              key={`btn-leg-${side}`}
              position={[0, height * 0.015, side * width * 0.066]}
            >
              <boxGeometry args={[length * 0.05, height * 0.03, width * 0.018]} />
              <meshStandardMaterial color="#cfd5dc" metalness={0.88} roughness={0.25} />
            </mesh>
          ))}
          {/* Round Black Plunger */}
          <mesh position={[0, height * 0.078, 0]} castShadow>
            <cylinderGeometry
              args={[width * 0.032, width * 0.032, height * 0.038, 14]}
            />
            <meshStandardMaterial color="#14171c" metalness={0.15} roughness={0.48} />
          </mesh>
        </group>
      ))}

      {/* AMS1117-3.3 Voltage Regulator (SOT-223, +Z / BOOT side near USB) */}
      <group position={[length * 0.245, boardTop, width * 0.165]}>
        <mesh position={[0, height * 0.034, 0]} castShadow>
          <boxGeometry args={[length * 0.085, height * 0.068, width * 0.13]} />
          <meshStandardMaterial color="#1a1d24" metalness={0.22} roughness={0.46} />
        </mesh>
        {/* Wide Silver Heatsink Tab (+Z) */}
        <mesh position={[0, height * 0.019, width * 0.08]}>
          <boxGeometry args={[length * 0.048, height * 0.026, width * 0.034]} />
          <meshStandardMaterial color="#d4d9e0" metalness={0.9} roughness={0.22} />
        </mesh>
        {/* 3 Gull-Wing Leads (-Z) */}
        {[-0.026, 0, 0.026].map((dx, idx) => (
          <mesh
            key={`ams-pin-${idx}`}
            position={[length * dx, height * 0.016, -width * 0.078]}
          >
            <boxGeometry args={[length * 0.012, height * 0.024, width * 0.032]} />
            <meshStandardMaterial color="#d4d9e0" metalness={0.9} roughness={0.22} />
          </mesh>
        ))}
      </group>

      {/* Chunky Tan/Brown Filter Capacitor next to AMS1117 */}
      <group position={[length * 0.13, boardTop, width * 0.175]}>
        <mesh position={[0, height * 0.042, 0]} castShadow>
          <boxGeometry args={[length * 0.042, height * 0.084, width * 0.076]} />
          <meshStandardMaterial color="#8c6244" metalness={0.12} roughness={0.38} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={`cap-end-${side}`}
            position={[0, height * 0.042, side * width * 0.039]}
          >
            <boxGeometry args={[length * 0.043, height * 0.085, width * 0.008]} />
            <meshStandardMaterial color="#d4d9e0" metalness={0.88} roughness={0.24} />
          </mesh>
        ))}
      </group>

      {/* CP2102 USB-to-UART Bridge IC (QFN-28, -Z / EN side near USB) */}
      <group position={[length * 0.23, boardTop, -width * 0.165]}>
        <mesh position={[0, height * 0.024, 0]} castShadow>
          <boxGeometry args={[length * 0.095, height * 0.048, length * 0.095]} />
          <meshStandardMaterial color="#181b21" metalness={0.22} roughness={0.44} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => {
          const offset = -length * 0.034 + (length * 0.068 * i) / 6;
          return (
            <group key={`qfn-pins-${i}`}>
              <mesh position={[offset, height * 0.011, length * 0.05]}>
                <boxGeometry args={[length * 0.005, height * 0.018, length * 0.009]} />
                <meshStandardMaterial color="#d2d7de" metalness={0.9} roughness={0.22} />
              </mesh>
              <mesh position={[offset, height * 0.011, -length * 0.05]}>
                <boxGeometry args={[length * 0.005, height * 0.018, length * 0.009]} />
                <meshStandardMaterial color="#d2d7de" metalness={0.9} roughness={0.22} />
              </mesh>
              <mesh position={[length * 0.05, height * 0.011, offset]}>
                <boxGeometry args={[length * 0.009, height * 0.018, length * 0.005]} />
                <meshStandardMaterial color="#d2d7de" metalness={0.9} roughness={0.22} />
              </mesh>
              <mesh position={[-length * 0.05, height * 0.011, offset]}>
                <boxGeometry args={[length * 0.009, height * 0.018, length * 0.005]} />
                <meshStandardMaterial color="#d2d7de" metalness={0.9} roughness={0.22} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Dual SOT-23 Auto-Reset Transistors */}
      {[
        [0.155, 0.015],
        [0.105, -0.095],
      ].map(([rx, rz], idx) => (
        <group
          key={`sot23-${idx}`}
          position={[length * rx, boardTop, width * rz]}
        >
          <mesh position={[0, height * 0.022, 0]} castShadow>
            <boxGeometry args={[length * 0.03, height * 0.044, width * 0.07]} />
            <meshStandardMaterial color="#181b21" metalness={0.2} roughness={0.48} />
          </mesh>
          <mesh position={[length * 0.018, height * 0.013, 0]}>
            <boxGeometry args={[length * 0.011, height * 0.02, width * 0.048]} />
            <meshStandardMaterial color="#d2d7de" metalness={0.88} roughness={0.24} />
          </mesh>
        </group>
      ))}

      {/* Bank of 0603 SMD Resistors, Ceramic Capacitors & Status LEDs */}
      {[
        { x: 0.085, z: 0.045, color: "#1c2026" },
        { x: 0.085, z: 0.0, color: "#9c7853" },
        { x: 0.085, z: -0.045, color: "#1c2026" },
        { x: 0.085, z: 0.09, color: "#9c7853" },
        { x: 0.095, z: -0.15, color: "#1c2026" },
        { x: 0.095, z: -0.195, color: "#9c7853" },
        { x: 0.23, z: -0.02, color: "#1c2026" },
        { x: 0.295, z: -0.02, color: "#e8d29c" }, // PWR LED
        { x: 0.295, z: -0.25, color: "#e8d29c" }, // IO2 LED
      ].map((smd, idx) => (
        <group
          key={`smd-${idx}`}
          position={[length * smd.x, boardTop, width * smd.z]}
        >
          <mesh position={[0, height * 0.015, 0]}>
            <boxGeometry args={[length * 0.018, height * 0.03, width * 0.038]} />
            <meshStandardMaterial
              color={smd.color}
              metalness={0.18}
              roughness={0.42}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={`smd-cap-${side}`}
              position={[0, height * 0.015, side * width * 0.019]}
            >
              <boxGeometry args={[length * 0.019, height * 0.031, width * 0.008]} />
              <meshStandardMaterial
                color="#d4d9e0"
                metalness={0.88}
                roughness={0.22}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* 2 × 15 Through-Hole Header Pins along Long Edges (±Z) */}
      {[-1, 1].flatMap((side) =>
        Array.from({ length: 15 }, (_, i) => {
          const x = pinXStart + ((pinXEnd - pinXStart) * i) / 14;
          return (
            <group key={`esp-pin-${side}-${i}`} position={[x, 0, side * pinRowZ]}>
              {/* Top Through-Hole Gold Pad Ring */}
              <mesh
                position={[0, boardTop + 0.0002, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[length * 0.009, length * 0.0165, 16]} />
                <meshStandardMaterial
                  color="#d8b558"
                  metalness={0.86}
                  roughness={0.25}
                />
              </mesh>

              {/* Top Conical Solder Fillet */}
              <mesh position={[0, boardTop + height * 0.015, 0]}>
                <cylinderGeometry
                  args={[length * 0.007, length * 0.013, height * 0.03, 12]}
                />
                <meshStandardMaterial
                  color="#dce0e5"
                  metalness={0.92}
                  roughness={0.18}
                />
              </mesh>

              {/* Short Silver Pin Tip Protruding Above PCB */}
              <mesh position={[0, boardTop + height * 0.036, 0]} castShadow>
                <boxGeometry
                  args={[length * 0.011, height * 0.044, length * 0.011]}
                />
                <meshStandardMaterial
                  color="#d6d8d0"
                  metalness={0.9}
                  roughness={0.2}
                />
              </mesh>

              {/* Underside Black Plastic Header Block */}
              <mesh
                position={[0, boardBottom - headerPlasticH * 0.5, 0]}
                castShadow
              >
                <boxGeometry
                  args={[length * 0.042, headerPlasticH, width * 0.095]}
                />
                <meshStandardMaterial
                  color="#16191f"
                  metalness={0.14}
                  roughness={0.58}
                />
              </mesh>

              {/* Long Downward Male Header Pin */}
              <mesh
                position={[
                  0,
                  boardBottom - headerPlasticH - pinDownLength * 0.5,
                  0,
                ]}
                castShadow
              >
                <boxGeometry
                  args={[length * 0.011, pinDownLength, length * 0.011]}
                />
                <meshStandardMaterial
                  color="#cfd2c8"
                  metalness={0.88}
                  roughness={0.22}
                />
              </mesh>
            </group>
          );
        })
      )}

      {selected && (
        <mesh>
          <boxGeometry args={[length * 1.03, height * 1.03, width * 1.04]} />
          <meshBasicMaterial color="#fbbf24" wireframe transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}