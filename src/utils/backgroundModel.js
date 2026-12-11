let backgroundModelPromise;

async function loadBackgroundModel(onProgress) {
  if (!backgroundModelPromise) {
    backgroundModelPromise = import('@huggingface/transformers')
      .then(({ pipeline, RawImage }) =>
        pipeline('background-removal', 'Xenova/modnet', {
          dtype: 'q8',
          progress_callback: onProgress,
        }).then((segmenter) => ({ RawImage, segmenter }))
      )
      .catch((error) => {
        backgroundModelPromise = null;
        throw error;
      });
  }

  return backgroundModelPromise;
}

export async function removeBackgroundWithModel(canvas, onProgress) {
  const { RawImage, segmenter } = await loadBackgroundModel(onProgress);
  return segmenter(RawImage.fromCanvas(canvas));
}
