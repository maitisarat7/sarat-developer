import test from 'node:test';
import assert from 'node:assert/strict';
import { inpaintImageData } from './inpaint.js';

globalThis.ImageData = class ImageData {
  constructor(data, width, height) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
};

test('fills a marked area beyond the old fixed iteration depth', () => {
  const width = 7;
  const height = 7;
  const data = new Uint8ClampedArray(width * height * 4);
  const mask = new Uint8Array(width * height);

  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 200;
    data[i * 4 + 1] = 200;
    data[i * 4 + 2] = 200;
    data[i * 4 + 3] = 255;
  }
  for (let y = 1; y <= 5; y++) {
    for (let x = 1; x <= 5; x++) {
      mask[y * width + x] = 1;
      data[(y * width + x) * 4] = 0;
      data[(y * width + x) * 4 + 1] = 0;
      data[(y * width + x) * 4 + 2] = 0;
    }
  }

  const result = inpaintImageData({ width, height, data }, mask, 1);
  const center = (3 * width + 3) * 4;

  assert.equal(result.data[center], 200);
  assert.equal(result.data[center + 1], 200);
  assert.equal(result.data[center + 2], 200);
});
