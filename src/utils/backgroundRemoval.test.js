import test from 'node:test';
import assert from 'node:assert/strict';
import { removeSimilarColorBackground } from './backgroundRemoval.js';

test('removes matching color pixels while preserving other pixels', () => {
  const imageData = {
    data: new Uint8ClampedArray([
      10, 20, 30, 255,
      200, 30, 40, 255,
    ]),
  };

  const result = removeSimilarColorBackground(imageData, [10, 20, 30], 0);

  assert.equal(result, imageData);
  assert.equal(imageData.data[3], 0);
  assert.equal(imageData.data[7], 255);
});

test('uses the RGB distance threshold without changing image dimensions', () => {
  const imageData = {
    width: 2,
    height: 1,
    data: new Uint8ClampedArray([
      13, 24, 30, 255,
      14, 24, 30, 255,
    ]),
  };

  removeSimilarColorBackground(imageData, [10, 20, 30], 5);

  assert.equal(imageData.data[3], 0);
  assert.equal(imageData.data[7], 255);
  assert.equal(imageData.width, 2);
  assert.equal(imageData.height, 1);
});
