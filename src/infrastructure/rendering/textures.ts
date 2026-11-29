import * as THREE from 'three';
import type { WallStyle } from '../../domain/model/types';

function canvas(size: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  return { c, ctx };
}

export function createWallTexture(style: WallStyle): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);

  if (style === 'concrete') {
    ctx.fillStyle = '#d4d8de';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
      const v = 195 + Math.floor(Math.random() * 35);
      ctx.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  } else if (style === 'dark') {
    ctx.fillStyle = '#1f232a';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      const v = 22 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.4)`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  } else {
    ctx.fillStyle = '#2a1d15';
    ctx.fillRect(0, 0, 512, 512);
    const slat = 32;
    for (let x = 0; x < 512; x += slat) {
      ctx.fillStyle = (x / slat) % 2 === 0 ? '#3a271c' : '#312016';
      ctx.fillRect(x + 2, 0, slat - 4, 512);
      ctx.fillStyle = '#140d09';
      ctx.fillRect(x, 0, 2, 512);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas(512);
  ctx.fillStyle = '#262930';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let glowTexture: THREE.CanvasTexture | null = null;

/** Gradiente radial blanco → transparente, usado como resplandor (halo) tras las letras. */
export function getGlowTexture(): THREE.CanvasTexture {
  if (glowTexture) return glowTexture;
  const { c, ctx } = canvas(256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}
