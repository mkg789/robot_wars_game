import * as THREE from "three";

export function createStm32NucleoSilkscreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 512);

  ctx.fillStyle = "#2b7de9";
  ctx.strokeStyle = "#2b7de9";

  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 155);
  ctx.lineTo(492, 155);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Nucleo", 26, 95);
  ctx.font = "bold 14px monospace";
  ctx.fillText("MB1136", 88, 195);
  ctx.fillText("rev C", 88, 212);

  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.fillText("USER", 190, 185);
  ctx.fillText("RESET", 330, 185);

  ctx.font = "italic bold 42px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("ST", 412, 456);

  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("www.st.com/stm32nucleo", 225, 480);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
