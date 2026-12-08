import * as THREE from "three";

export function createArduinoUnoSilkscreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 512);

  ctx.strokeStyle = "rgba(18, 178, 184, 0.45)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(140 + i * 26, 70);
    ctx.lineTo(140 + i * 26, 220);
    ctx.lineTo(180 + i * 24, 280);
    ctx.stroke();
  }

  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 10;

  ctx.beginPath();
  ctx.arc(230, 180, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(282, 180, 26, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = "bold 28px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("-", 230, 181);
  ctx.fillText("+", 282, 181);

  ctx.fillRect(322, 162, 74, 34);
  ctx.fillStyle = "#00878f";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("UNO", 359, 180);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("ARDUINO", 256, 228);

  ctx.font = "bold 14px monospace";
  ctx.fillText("DIGITAL (PWM~)", 290, 96);
  ctx.fillText("POWER", 220, 420);
  ctx.fillText("ANALOG IN", 355, 420);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
