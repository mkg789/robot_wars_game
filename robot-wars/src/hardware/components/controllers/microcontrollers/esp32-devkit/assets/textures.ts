import * as THREE from "three";

export function createEsp32SilkscreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 512);

  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(150, 62);
  for (let x = 150; x <= 350; x += 28) {
    ctx.lineTo(x, 22);
    ctx.lineTo(x + 14, 22);
    ctx.lineTo(x + 14, 62);
  }
  ctx.stroke();

  ctx.fillStyle = "#e5e7eb";
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "left";
  for (let i = 0; i < 15; i++) {
    const y = 70 + i * 26;
    ctx.fillText(`G${i}`, 68, y);
  }
  ctx.textAlign = "right";
  for (let i = 0; i < 15; i++) {
    const y = 70 + i * 26;
    ctx.fillText(`D${i}`, 444, y);
  }

  ctx.textAlign = "center";
  ctx.font = "bold 14px monospace";
  ctx.fillText("EN", 150, 442);
  ctx.fillText("BOOT", 362, 442);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createEspShieldTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#b8bec5";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "#8a929a";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 240);

  ctx.fillStyle = "#3f464e";
  ctx.font = "bold 28px monospace";
  ctx.textAlign = "center";
  ctx.fillText("ESP-32", 128, 72);

  ctx.font = "15px monospace";
  ctx.fillText("Wi-Fi + BT", 128, 108);
  ctx.fillText("FCC ID: 2AC7Z", 128, 134);

  ctx.fillStyle = "#2b3036";
  ctx.fillRect(148, 154, 62, 62);
  ctx.fillStyle = "#b8bec5";
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillRect(154 + c * 10, 160 + r * 10, 8, 8);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
