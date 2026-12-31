import * as THREE from 'three';

export interface PBRTextureSet {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for procedural texture');
  }
  return [canvas, ctx];
}

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff;
}

function configureTexture(tex: THREE.CanvasTexture, repeatX: number, repeatY: number): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createRockTextures(
  baseHex: string,
  repeatX = 4,
  repeatY = 4,
  seed = 42,
): PBRTextureSet {
  const size = 256;
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  const baseColor = new THREE.Color(baseHex);
  const rBase = Math.round(baseColor.r * 255);
  const gBase = Math.round(baseColor.g * 255);
  const bBase = Math.round(baseColor.b * 255);

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const coarse = hash2D(x >> 4, y >> 4, seed);
      const med = hash2D(x >> 2, y >> 2, seed + 17);
      const fine = hash2D(x, y, seed + 53);
      const strata = Math.sin((y / size) * Math.PI * 12 + coarse * 2.5) * 0.5 + 0.5;

      const height = coarse * 0.45 + med * 0.3 + fine * 0.15 + strata * 0.1;
      const shade = 0.65 + height * 0.55;

      aImg.data[idx] = Math.min(255, Math.round(rBase * shade));
      aImg.data[idx + 1] = Math.min(255, Math.round(gBase * shade));
      aImg.data[idx + 2] = Math.min(255, Math.round(bBase * shade));
      aImg.data[idx + 3] = 255;

      const bumpVal = Math.round(height * 255);
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      const roughVal = Math.round((0.72 + (1 - height) * 0.25) * 255);
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(albedoCanvas), repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = configureTexture(new THREE.CanvasTexture(bumpCanvas), repeatX, repeatY);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), repeatX, repeatY);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createWoodTextures(repeatX = 2, repeatY = 2): PBRTextureSet {
  const size = 256;
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const plankEdge = y % 64 < 3 ? 0.45 : 1.0;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const grain = Math.sin(y * 0.35 + hash2D(x >> 3, y >> 5, 91) * 4.0) * 0.5 + 0.5;
      const noise = hash2D(x, y, 105) * 0.15;
      const factor = (0.72 + grain * 0.22 + noise) * plankEdge;

      aImg.data[idx] = Math.min(255, Math.round(115 * factor));
      aImg.data[idx + 1] = Math.min(255, Math.round(78 * factor));
      aImg.data[idx + 2] = Math.min(255, Math.round(48 * factor));
      aImg.data[idx + 3] = 255;

      const bump = Math.round((grain * 0.6 + plankEdge * 0.4) * 255);
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      const rough = Math.round((0.75 + (1 - grain) * 0.2) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(albedoCanvas), repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = configureTexture(new THREE.CanvasTexture(bumpCanvas), repeatX, repeatY);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), repeatX, repeatY);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
