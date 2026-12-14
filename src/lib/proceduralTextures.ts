import * as THREE from 'three';

export interface ProceduralPbrMapSet {
  albedoMap?: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for procedural texture synthesis.');
  }
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = 2,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Synthesizes brushed titanium metalness/roughness & micro-machined seam bump maps.
 */
export function createBrushedMetalMaps(maxAnisotropy = 4): ProceduralPbrMapSet {
  const [roughCanvas, rCtx] = makeCanvas(256);
  const [bumpCanvas, bCtx] = makeCanvas(256);

  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  // Deterministic horizontal brushed micro-grooves
  for (let y = 0; y < 256; y++) {
    const shade = 124 + Math.round(Math.sin(y * 1.73) * 18 + Math.cos(y * 0.47) * 10);
    rCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rCtx.fillRect(0, y, 256, 1);

    const bShade = 122 + Math.round(Math.sin(y * 2.1) * 14);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(0, y, 256, 1);
  }

  // Panel chamfer seam & fastener dimples
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 2;
  bCtx.strokeRect(8, 8, 240, 240);
  rCtx.strokeStyle = '#c8c8c8';
  rCtx.lineWidth = 2;
  rCtx.strokeRect(8, 8, 240, 240);

  const corners = [
    [22, 22],
    [234, 22],
    [22, 234],
    [234, 234],
  ];
  for (const [cx, cy] of corners) {
    bCtx.fillStyle = '#222222';
    bCtx.beginPath();
    bCtx.arc(cx, cy, 4, 0, Math.PI * 2);
    bCtx.fill();
  }

  const roughnessMap = configureTexture(roughCanvas, false, maxAnisotropy, 1);
  const bumpMap = configureTexture(bumpCanvas, false, maxAnisotropy, 1);

  return {
    roughnessMap,
    bumpMap,
    dispose: () => {
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Synthesizes high-contrast industrial PCB trace albedo, bump, and roughness maps.
 */
export function createCircuitPcbMaps(maxAnisotropy = 4): ProceduralPbrMapSet {
  const [albedoCanvas, aCtx] = makeCanvas(256);
  const [roughCanvas, rCtx] = makeCanvas(256);
  const [bumpCanvas, bCtx] = makeCanvas(256);

  aCtx.fillStyle = '#072b3a';
  aCtx.fillRect(0, 0, 256, 256);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, 256, 256);

  // Subtle substrate weave
  aCtx.strokeStyle = 'rgba(20, 90, 115, 0.35)';
  aCtx.lineWidth = 1;
  for (let i = 0; i < 256; i += 16) {
    aCtx.beginPath();
    aCtx.moveTo(i, 0);
    aCtx.lineTo(i, 256);
    aCtx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(0, i);
    aCtx.lineTo(256, i);
    aCtx.stroke();
  }

  // Copper/cyan diagnostic bus traces
  const drawTrace = (pts: Array<[number, number]>, width = 3) => {
    aCtx.strokeStyle = '#18a4c4';
    aCtx.lineWidth = width;
    aCtx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? aCtx.moveTo(x, y) : aCtx.lineTo(x, y)));
    aCtx.stroke();

    rCtx.strokeStyle = '#484848';
    rCtx.lineWidth = width;
    rCtx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? rCtx.moveTo(x, y) : rCtx.lineTo(x, y)));
    rCtx.stroke();

    bCtx.strokeStyle = '#d4d4d4';
    bCtx.lineWidth = width;
    bCtx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? bCtx.moveTo(x, y) : bCtx.lineTo(x, y)));
    bCtx.stroke();
  };

  for (let lane = 0; lane < 5; lane++) {
    const y = 32 + lane * 44;
    drawTrace(
      [
        [16, y],
        [96 + lane * 8, y],
        [124 + lane * 8, y + 18],
        [240, y + 18],
      ],
      2.5,
    );
    // Gold-plated solder pads
    for (const [px, py] of [
      [16, y],
      [240, y + 18],
    ]) {
      aCtx.fillStyle = '#fbbf24';
      aCtx.beginPath();
      aCtx.arc(px, py, 4.5, 0, Math.PI * 2);
      aCtx.fill();

      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.arc(px, py, 4.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const albedoMap = configureTexture(albedoCanvas, true, maxAnisotropy, 2);
  const roughnessMap = configureTexture(roughCanvas, false, maxAnisotropy, 2);
  const bumpMap = configureTexture(bumpCanvas, false, maxAnisotropy, 2);

  return {
    albedoMap,
    roughnessMap,
    bumpMap,
    dispose: () => {
      albedoMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Synthesizes subtle micro-pebbled carbon composite polymer bump/roughness maps.
 */
export function createCarbonPolymerMaps(maxAnisotropy = 4): ProceduralPbrMapSet {
  const [roughCanvas, rCtx] = makeCanvas(128);
  const [bumpCanvas, bCtx] = makeCanvas(128);

  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const parity = ((x + y) / 8) % 2 === 0;
      rCtx.fillStyle = parity ? '#9e9e9e' : '#787878';
      rCtx.fillRect(x, y, 8, 8);
      bCtx.fillStyle = parity ? '#9c9c9c' : '#686868';
      bCtx.fillRect(x, y, 8, 8);
    }
  }

  const roughnessMap = configureTexture(roughCanvas, false, maxAnisotropy, 4);
  const bumpMap = configureTexture(bumpCanvas, false, maxAnisotropy, 4);

  return {
    roughnessMap,
    bumpMap,
    dispose: () => {
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}
