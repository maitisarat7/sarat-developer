export function removeSimilarColorBackground(imageData, targetColor, tolerance) {
  const { data } = imageData;
  const [targetRed, targetGreen, targetBlue] = targetColor;
  const maxDistanceSquared = tolerance * tolerance;

  for (let i = 0; i < data.length; i += 4) {
    const red = data[i] - targetRed;
    const green = data[i + 1] - targetGreen;
    const blue = data[i + 2] - targetBlue;

    if (red * red + green * green + blue * blue <= maxDistanceSquared) {
      data[i + 3] = 0;
    }
  }

  return imageData;
}
