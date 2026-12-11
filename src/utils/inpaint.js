/**
 * Client-side Telea-inspired Fast Marching / Diffusion Inpainting Engine
 * Works on HTML5 ImageData for both Images and real-time Video frames.
 */

export function autoDetectWatermark(imageData) {
  const { width, height, data } = imageData;
  const mask = new Uint8Array(width * height);

  // Heuristic: Detect high-contrast bright/translucent overlays typically located
  // in corners or edges (top-left, top-right, bottom-left, bottom-right, or center strip)
  const cornerMarginX = Math.floor(width * 0.35);
  const cornerMarginY = Math.floor(height * 0.25);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inCornerX = x < cornerMarginX || x > width - cornerMarginX;
      const inCornerY = y < cornerMarginY || y > height - cornerMarginY;

      if (!inCornerX || !inCornerY) continue;

      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // Calculate luminance and local edge variance
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (x > 1 && x < width - 2 && y > 1 && y < height - 2) {
        const leftIdx = (y * width + (x - 1)) * 4;
        const rightIdx = (y * width + (x + 1)) * 4;
        const topIdx = ((y - 1) * width + x) * 4;
        const botIdx = ((y + 1) * width + x) * 4;

        const lumL = 0.299 * data[leftIdx] + 0.587 * data[leftIdx + 1] + 0.114 * data[leftIdx + 2];
        const lumR = 0.299 * data[rightIdx] + 0.587 * data[rightIdx + 1] + 0.114 * data[rightIdx + 2];
        const lumT = 0.299 * data[topIdx] + 0.587 * data[topIdx + 1] + 0.114 * data[topIdx + 2];
        const lumB = 0.299 * data[botIdx] + 0.587 * data[botIdx + 1] + 0.114 * data[botIdx + 2];

        const gradient = Math.abs(lumL - lumR) + Math.abs(lumT - lumB);

        // Detect sharp text/logo edges or high-brightness semi-transparent overlays
        if ((lum > 185 && gradient > 35) || gradient > 95) {
          // Dilate slightly around detected watermark pixels
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              const ny = y + dy;
              const nx = x + dx;
              if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
                mask[ny * width + nx] = 1;
              }
            }
          }
        }
      }
    }
  }

  return mask;
}

export function createMaskFromBoxes(width, height, boxes) {
  const mask = new Uint8Array(width * height);
  for (const box of boxes) {
    const startX = Math.max(0, Math.floor(Math.min(box.x, box.x + box.w)));
    const endX = Math.min(width - 1, Math.ceil(Math.max(box.x, box.x + box.w)));
    const startY = Math.max(0, Math.floor(Math.min(box.y, box.y + box.h)));
    const endY = Math.min(height - 1, Math.ceil(Math.max(box.y, box.y + box.h)));

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

export function createMaskFromBrush(width, height, strokes) {
  const mask = new Uint8Array(width * height);
  for (const stroke of strokes) {
    const r = Math.ceil(stroke.size / 2);
    const rSq = r * r;
    for (const pt of stroke.points) {
      const cx = Math.round(pt.x);
      const cy = Math.round(pt.y);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= rSq) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              mask[ny * width + nx] = 1;
            }
          }
        }
      }
    }
  }
  return mask;
}

/**
 * Boundary-inward diffusion inpainting
 * Reconstructs masked regions cleanly from surrounding unmasked pixels.
 */
export function inpaintImageData(imageData, mask, iterations = 35) {
  const { width, height, data } = imageData;
  const currentMask = new Uint8Array(mask);
  const out = new Uint8ClampedArray(data);

  let maskPixels = 0;
  for (let i = 0; i < currentMask.length; i++) {
    if (currentMask[i] === 1) maskPixels++;
  }
  if (maskPixels === 0) return imageData;

  const dirs = [
    [-1, 0, 1.0],
    [1, 0, 1.0],
    [0, -1, 1.0],
    [0, 1, 1.0],
    [-1, -1, 0.707],
    [1, -1, 0.707],
    [-1, 1, 0.707],
    [1, 1, 0.707],
  ];

  const queue = new Uint32Array(maskPixels);
  let queueEnd = 0;

  for (let pIdx = 0; pIdx < currentMask.length; pIdx++) {
    if (currentMask[pIdx] !== 1) continue;
    const x = pIdx % width;
    const y = Math.floor(pIdx / width);
    for (let d = 0; d < dirs.length; d++) {
      const nx = x + dirs[d][0];
      const ny = y + dirs[d][1];
      if (
        nx >= 0 &&
        nx < width &&
        ny >= 0 &&
        ny < height &&
        currentMask[ny * width + nx] === 0
      ) {
        currentMask[pIdx] = 2;
        queue[queueEnd++] = pIdx;
        break;
      }
    }
  }

  let layerStart = 0;
  let layerEnd = queueEnd;
  while (layerStart < layerEnd) {
    for (let i = layerStart; i < layerEnd; i++) {
      const pIdx = queue[i];
      const x = pIdx % width;
      const y = Math.floor(pIdx / width);
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;

      for (let d = 0; d < dirs.length; d++) {
        const nx = x + dirs[d][0];
        const ny = y + dirs[d][1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;

        const nIdx = ny * width + nx;
        if (currentMask[nIdx] !== 0) continue;

        const cIdx = nIdx * 4;
        const weight = dirs[d][2];
        rSum += out[cIdx] * weight;
        gSum += out[cIdx + 1] * weight;
        bSum += out[cIdx + 2] * weight;
        wSum += weight;
      }

      if (wSum > 0) {
        const cIdx = pIdx * 4;
        out[cIdx] = Math.round(rSum / wSum);
        out[cIdx + 1] = Math.round(gSum / wSum);
        out[cIdx + 2] = Math.round(bSum / wSum);
        out[cIdx + 3] = 255;
      }
    }

    for (let i = layerStart; i < layerEnd; i++) {
      currentMask[queue[i]] = 0;
    }

    const nextLayerStart = queueEnd;
    for (let i = layerStart; i < layerEnd; i++) {
      const pIdx = queue[i];
      const x = pIdx % width;
      const y = Math.floor(pIdx / width);
      for (let d = 0; d < dirs.length; d++) {
        const nx = x + dirs[d][0];
        const ny = y + dirs[d][1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;

        const nIdx = ny * width + nx;
        if (currentMask[nIdx] === 1) {
          currentMask[nIdx] = 2;
          queue[queueEnd++] = nIdx;
        }
      }
    }
    layerStart = nextLayerStart;
    layerEnd = queueEnd;
  }

  const smoothingPasses = Math.max(1, Math.min(5, Math.round(iterations / 15)));
  for (let pass = 0; pass < smoothingPasses; pass++) {
    const copy = new Uint8ClampedArray(out);
    for (let i = 0; i < queueEnd; i++) {
      const pIdx = queue[i];
      const x = pIdx % width;
      const y = Math.floor(pIdx / width);
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) continue;

      const cIdx = pIdx * 4;
      for (let ch = 0; ch < 3; ch++) {
        const avg =
          (copy[((y - 1) * width + x) * 4 + ch] +
            copy[((y + 1) * width + x) * 4 + ch] +
            copy[(y * width + (x - 1)) * 4 + ch] +
            copy[(y * width + (x + 1)) * 4 + ch] +
            copy[cIdx + ch] * 2) /
          6;
        out[cIdx + ch] = Math.round(avg);
      }
    }
  }

  return new ImageData(out, width, height);
}
