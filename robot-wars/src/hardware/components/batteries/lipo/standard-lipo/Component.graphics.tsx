import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { HardwareGraphicsProps } from "../../../../contracts";
import { useDeferredResourceCleanup } from "../../../../shared/pcbMaterials";

/* -------------------------------------------------------------------------- */
/*  Label text – edit these to change what is printed on the pack              */
/* -------------------------------------------------------------------------- */
const LABEL = {
  brand: "A8SD",
  title: "Lipo Battery",
  sub: "High rate lithium polymer battery pack",
  capacity: "2200",
  unit: "mAh",
  cRating: "70C",
  cert: "CE RoHS",
};

/* -------------------------------------------------------------------------- */
/*  Procedural label texture (black label, green bolts, big white capacity)    */
/* -------------------------------------------------------------------------- */
function createLipoLabelTexture(aspect: number): THREE.CanvasTexture {
  const w = 2048;
  const h = Math.max(256, Math.round(w / aspect));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const roundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  };

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  roundRect(0, 0, w, h, h * 0.07);
  ctx.clip();

  // Base black label
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#161a20");
  bg.addColorStop(1, "#07090b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Green hex pattern fading out from the bottom-right corner
  const hr = h * 0.05;
  const hexW = hr * Math.sqrt(3);
  for (let row = 0; row * hr * 1.5 < h + hr; row++) {
    for (let col = 0; col * hexW < w + hexW; col++) {
      const cx = col * hexW + (row % 2 ? hexW / 2 : 0);
      const cy = row * hr * 1.5;
      const fade = 1 - Math.hypot(w - cx, h - cy) / (w * 0.36);
      if (fade <= 0) continue;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * hr * 0.88;
        const py = cy + Math.sin(a) * hr * 0.88;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(22,163,74,${fade * 0.5})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(74,222,128,${fade * 0.55})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Lightning bolts
  const bolt = (x0: number, y0: number, len: number, amp: number, lw: number) => {
    const pts: Array<[number, number]> = [
      [0, 0],
      [0.18, -1],
      [0.3, 0.6],
      [0.5, -0.9],
      [0.62, 0.5],
      [0.82, -0.8],
      [1, 0],
    ];
    ctx.save();
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const X = x0 + px * len;
      const Y = y0 + py * amp;
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.strokeStyle = "#e8fff0";
    ctx.lineWidth = lw;
    ctx.lineJoin = "miter";
    ctx.shadowColor = "#22c55e";
    ctx.shadowBlur = lw * 4;
    ctx.stroke();
    ctx.restore();
  };
  bolt(w * 0.07, h * 0.31, w * 0.3, h * 0.05, h * 0.012);
  bolt(w * 0.5, h * 0.8, w * 0.3, h * 0.05, h * 0.012);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // Title + small print
  ctx.fillStyle = "#ffffff";
  ctx.font = `italic 600 ${h * 0.075}px "Helvetica Neue", Arial, sans-serif`;
  ctx.fillText(LABEL.title, w * 0.12, h * 0.17);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = `italic 400 ${h * 0.032}px Arial, sans-serif`;
  ctx.fillText(LABEL.sub, w * 0.12, h * 0.23);

  // Logo mark + brand
  ctx.save();
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = h * 0.014;
  ctx.beginPath();
  ctx.arc(w * 0.065, h * 0.17, h * 0.05, 0, Math.PI * 2);
  ctx.moveTo(w * 0.04, h * 0.17);
  ctx.lineTo(w * 0.09, h * 0.17);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#38bdf8";
  ctx.font = `italic 800 ${h * 0.11}px Arial, sans-serif`;
  ctx.fillText(LABEL.brand, w * 0.06, h * 0.9);

  // Big capacity
  const bigFont = `italic 900 ${h * 0.4}px Impact, "Arial Black", sans-serif`;
  const unitFont = `italic 900 ${h * 0.17}px Impact, "Arial Black", sans-serif`;
  ctx.font = bigFont;
  const capW = ctx.measureText(LABEL.capacity).width;
  ctx.font = unitFont;
  const unitW = ctx.measureText(LABEL.unit).width;
  const gap = w * 0.008;
  const x0 = w * 0.5 - (capW + gap + unitW) / 2 - w * 0.02;
  const base = h * 0.66;

  const glowText = (text: string, font: string, x: number, y: number) => {
    ctx.save();
    ctx.font = font;
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(34,197,94,0.9)";
    ctx.shadowBlur = h * 0.04;
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = h * 0.016;
    ctx.strokeText(text, x, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x, y);
    ctx.restore();
  };
  glowText(LABEL.capacity, bigFont, x0, base);
  glowText(LABEL.unit, unitFont, x0 + capW + gap, base);

  // C rating
  ctx.save();
  const cFont = `italic 900 ${h * 0.2}px Impact, "Arial Black", sans-serif`;
  ctx.font = cFont;
  const cW = ctx.measureText(LABEL.cRating).width;
  const cX = Math.min(w * 0.8, w * 0.955 - cW);
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0a0c0f";
  ctx.lineWidth = h * 0.012;
  ctx.strokeText(LABEL.cRating, cX, h * 0.36);
  ctx.fillStyle = "#fb923c";
  ctx.fillText(LABEL.cRating, cX, h * 0.36);
  ctx.restore();

  // Certification
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${h * 0.065}px Arial, sans-serif`;
  ctx.fillText(LABEL.cert, w * 0.8, h * 0.91);

  // Gloss + edge highlight
  const gloss = ctx.createLinearGradient(0, 0, w, h);
  gloss.addColorStop(0, "rgba(255,255,255,0.10)");
  gloss.addColorStop(0.45, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  ctx.save();
  roundRect(1, 1, w - 2, h - 2, h * 0.07);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */
export function StandardLipoGraphics({
  size,
  selected = false,
  connectedInterfaceIds,
  isMated = false,
}: HardwareGraphicsProps) {
  const xt60Mated =
    isMated ||
    Boolean(
      connectedInterfaceIds?.includes("bat-power-out") ||
        connectedInterfaceIds?.includes("bat-gnd")
    );
  const L = Math.max(size[0], 0.001); // length (x)
  const H = Math.max(size[1], 0.001); // height (y)
  const W = Math.max(size[2], 0.001); // width  (z)
  const minDim = Math.min(H, W);

  const wireRadius = Math.max(minDim * 0.062, 0.0005);
  const micro = Math.max(minDim * 0.008, 0.00025);
  const cornerRadius = minDim * 0.16;

  /* ---------------------------- Materials ---------------------------- */
  const materials = useMemo(() => {
    const glow = selected ? new THREE.Color("#b7791f") : new THREE.Color("#000000");

    return {
      shell: new THREE.MeshPhysicalMaterial({
        color: "#ee8b12",
        metalness: 0,
        roughness: 0.34,
        clearcoat: 0.75,
        clearcoatRoughness: 0.22,
        emissive: glow,
        emissiveIntensity: selected ? 0.1 : 0,
      }),
      shellDark: new THREE.MeshPhysicalMaterial({
        color: "#c96f0a",
        roughness: 0.45,
        clearcoat: 0.3,
        clearcoatRoughness: 0.4,
      }),
      tape: new THREE.MeshStandardMaterial({
        color: "#0d0f12",
        roughness: 0.6,
        metalness: 0.05,
      }),
      redWire: new THREE.MeshPhysicalMaterial({
        color: "#d11a1a",
        roughness: 0.38,
        clearcoat: 0.3,
        clearcoatRoughness: 0.5,
      }),
      blackWire: new THREE.MeshPhysicalMaterial({
        color: "#15171b",
        roughness: 0.4,
        clearcoat: 0.3,
        clearcoatRoughness: 0.5,
      }),
      xt60: new THREE.MeshPhysicalMaterial({
        color: "#f5c400",
        roughness: 0.42,
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
        emissive: glow,
        emissiveIntensity: selected ? 0.12 : 0,
      }),
      gold: new THREE.MeshStandardMaterial({
        color: "#d4a017",
        metalness: 1,
        roughness: 0.25,
      }),
      hole: new THREE.MeshBasicMaterial({ color: "#050403" }),
      jst: new THREE.MeshStandardMaterial({
        color: "#efefe9",
        roughness: 0.5,
        metalness: 0.02,
      }),
      jstSlot: new THREE.MeshStandardMaterial({
        color: "#2a2a2a",
        roughness: 0.7,
      }),
    };
  }, [selected]);

  const balanceMats = useMemo(
    () =>
      ["#111111", "#d11a1a", "#eab308", "#2563eb"].map(
        (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })
      ),
    []
  );

  useDeferredResourceCleanup(materials, (mats) => {
    Object.values(mats).forEach((m) => m.dispose());
  });
  useDeferredResourceCleanup(balanceMats, (mats) => {
    mats.forEach((m) => m.dispose());
  });

  /* ---------------------------- Label ---------------------------- */
  const labelLength = L * 0.74;
  const labelWidth = W * 0.8;

  const labelTexture = useMemo(
    () => createLipoLabelTexture(labelLength / labelWidth),
    [labelLength, labelWidth]
  );
  const labelMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: labelTexture,
        transparent: true,
        roughness: 0.28,
        clearcoat: 0.5,
        clearcoatRoughness: 0.2,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [labelTexture]
  );
  useDeferredResourceCleanup(labelTexture, (t) => t.dispose());
  useDeferredResourceCleanup(labelMaterial, (m) => m.dispose());

  /* ------------------- Leads, XT60 and JST (all exit the -X end) ------------------- */
  const build = useMemo(() => {
    const exitX = -L / 2;
    const pinHalf = Math.max(L * 0.031, wireRadius * 1.15);
    const tapR = Math.max(wireRadius * 0.3, 0.0002);

    // XT60 (local +Z = mating face, local X = pin spacing, local Y = height)
    const xt = {
      w: L * 0.137,
      h: L * 0.07,
      d: L * 0.14,
      pos: new THREE.Vector3(exitX - L * 0.3, -H * 0.2, -W * 0.02),
      rot: new THREE.Euler(0, -Math.PI / 2 + 0.12, -0.05),
    };
    const bevT = xt.d * 0.03;
    const faceZ = xt.d / 2 + bevT;

    // JST-XH 4-pin balance plug tucked neatly along the battery side flank
    // (protective horizontal orientation flush with the pack side wall)
    const jst = {
      w: L * 0.108,
      h: L * 0.05,
      d: L * 0.056,
      pitch: L * 0.0217,
      pos: new THREE.Vector3(exitX + L * 0.09, -H * 0.18, W * 0.5 + L * 0.032),
      rot: new THREE.Euler(0, Math.PI / 2, 0),
    };

    const toWorld = (v: THREE.Vector3, pos: THREE.Vector3, rot: THREE.Euler) =>
      v.clone().applyEuler(rot).add(pos);

    const makeWire = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      backDir: THREE.Vector3,
      radius: number,
      sag: number,
      lead: number
    ) => {
      const out = start.clone().add(new THREE.Vector3(-L * 0.06, -H * 0.005, 0));
      const pre = end.clone().add(backDir.clone().multiplyScalar(lead));
      const mid = out.clone().lerp(pre, 0.5);
      mid.y -= sag;
      const curve = new THREE.CatmullRomCurve3(
        [start, out, mid, pre, end],
        false,
        "centripetal"
      );
      return new THREE.TubeGeometry(curve, 64, radius, 12, false);
    };

    // Main power leads: red (-Z side) and black (+Z side)
    const xtBack = new THREE.Vector3(0, 0, -1).applyEuler(xt.rot);
    const xtEndLocalZ = -xt.d / 2 + wireRadius * 0.5;
    const redEnd = toWorld(new THREE.Vector3(-pinHalf, 0, xtEndLocalZ), xt.pos, xt.rot);
    const blackEnd = toWorld(new THREE.Vector3(pinHalf, 0, xtEndLocalZ), xt.pos, xt.rot);

    const redGeo = makeWire(
      new THREE.Vector3(exitX + L * 0.04, H * 0.1, -pinHalf),
      redEnd,
      xtBack,
      wireRadius,
      H * 0.05,
      L * 0.05
    );
    const blackGeo = makeWire(
      new THREE.Vector3(exitX + L * 0.04, H * 0.1, pinHalf),
      blackEnd,
      xtBack,
      wireRadius,
      H * 0.05,
      L * 0.05
    );

    // Balance leads
    const jstBack = new THREE.Vector3(1, 0, 0).applyEuler(jst.rot);
    const balanceGeos = [0, 1, 2, 3].map((i) => {
      const start = new THREE.Vector3(
        exitX + L * 0.04,
        -H * 0.2,
        W * 0.2 + (i - 1.5) * tapR * 2.3
      );
      const end = toWorld(
        new THREE.Vector3(jst.d / 2 - tapR, 0, (i - 1.5) * jst.pitch),
        jst.pos,
        jst.rot
      );
      return makeWire(start, end, jstBack, tapR, H * 0.06, L * 0.04);
    });

    // Chamfered, keyed XT60 housing
    const big = xt.h * 0.42;
    const small = xt.h * 0.1;
    const shape = new THREE.Shape();
    shape.moveTo(-xt.w / 2 + big, -xt.h / 2);
    shape.lineTo(xt.w / 2 - big, -xt.h / 2);
    shape.lineTo(xt.w / 2, -xt.h / 2 + big);
    shape.lineTo(xt.w / 2, xt.h / 2 - small);
    shape.lineTo(xt.w / 2 - small, xt.h / 2);
    shape.lineTo(-xt.w / 2 + small, xt.h / 2);
    shape.lineTo(-xt.w / 2, xt.h / 2 - small);
    shape.lineTo(-xt.w / 2, -xt.h / 2 + big);
    shape.closePath();
    const xtBody = new THREE.ExtrudeGeometry(shape, {
      depth: xt.d,
      bevelEnabled: true,
      bevelThickness: bevT,
      bevelSize: Math.min(xt.w, xt.h) * 0.04,
      bevelSegments: 3,
    });
    xtBody.center();

    return {
      pinHalf,
      xt,
      jst,
      faceZ,
      redGeo,
      blackGeo,
      balanceGeos,
      xtBody,
    };
  }, [L, H, W, wireRadius]);

  useDeferredResourceCleanup(build, (b) => {
    b.redGeo.dispose();
    b.blackGeo.dispose();
    b.xtBody.dispose();
    b.balanceGeos.forEach((g) => g.dispose());
  });

  const { xt, jst, faceZ, pinHalf } = build;
  const socketR = L * 0.0155;
  const socketLen = xt.d * 0.1;

  return (
    <group>
      {/* Orange shrink-wrapped pack */}
      <RoundedBox
        args={[L, H, W]}
        radius={cornerRadius}
        smoothness={6}
        material={materials.shell}
        castShadow
        receiveShadow
      />

      {/* Folded shrink-wrap ends */}
      <RoundedBox
        args={[L * 0.012, H * 0.8, W * 0.92]}
        position={[L / 2 - L * 0.004, 0, 0]}
        radius={minDim * 0.05}
        smoothness={3}
        material={materials.shellDark}
      />
      <RoundedBox
        args={[L * 0.012, H * 0.8, W * 0.92]}
        position={[-L / 2 + L * 0.004, 0, 0]}
        radius={minDim * 0.05}
        smoothness={3}
        material={materials.shellDark}
      />

      {/* Black pad where the leads leave the pack */}
      <RoundedBox
        args={[L * 0.014, H * 0.5, W * 0.62]}
        position={[-L / 2 - L * 0.002, -H * 0.05, 0]}
        radius={minDim * 0.03}
        smoothness={3}
        material={materials.tape}
        castShadow
      />

      {/* Printed label */}
      <mesh
        position={[L * 0.05, H / 2 + micro, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={labelMaterial}
      >
        <planeGeometry args={[labelLength, labelWidth]} />
      </mesh>

      {/* Power leads & floating XT60 plug (hidden when mated via WireHarnessLayer) */}
      {!xt60Mated && (
        <>
          <mesh geometry={build.redGeo} material={materials.redWire} castShadow />
          <mesh geometry={build.blackGeo} material={materials.blackWire} castShadow />

          <group
            position={[xt.pos.x, xt.pos.y, xt.pos.z]}
            rotation={[xt.rot.x, xt.rot.y, xt.rot.z]}
          >
            <mesh
              geometry={build.xtBody}
              material={materials.xt60}
              castShadow
              receiveShadow
            />
            {([-1, 1] as const).map((s) => (
              <group key={s} position={[s * pinHalf, 0, faceZ]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.gold}>
                  <cylinderGeometry args={[socketR, socketR, socketLen, 20]} />
                </mesh>
                <mesh
                  position={[0, 0, socketLen / 2 + micro * 0.2]}
                  material={materials.hole}
                >
                  <circleGeometry args={[socketR * 0.55, 20]} />
                </mesh>
              </group>
            ))}
          </group>
        </>
      )}

      {/* Balance leads */}
      {build.balanceGeos.map((geo, i) => (
        <mesh key={`bal-${i}`} geometry={geo} material={balanceMats[i]} />
      ))}

      {/* JST-XH balance plug */}
      <group
        position={[jst.pos.x, jst.pos.y, jst.pos.z]}
        rotation={[jst.rot.x, jst.rot.y, jst.rot.z]}
      >
        <mesh material={materials.jst} castShadow receiveShadow>
          <boxGeometry args={[jst.d, jst.h, jst.w]} />
        </mesh>
        {/* Latch bump */}
        <mesh
          position={[jst.d * 0.1, jst.h / 2 + jst.h * 0.09, 0]}
          material={materials.jst}
        >
          <boxGeometry args={[jst.d * 0.5, jst.h * 0.18, jst.w * 0.3]} />
        </mesh>
        {/* Pin slots on the mating face */}
        {[0, 1, 2, 3].map((i) => (
          <mesh
            key={`slot-${i}`}
            position={[-jst.d / 2 + micro * 0.3, 0, (i - 1.5) * jst.pitch]}
            material={materials.jstSlot}
          >
            <boxGeometry args={[micro, jst.h * 0.45, jst.pitch * 0.55]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}