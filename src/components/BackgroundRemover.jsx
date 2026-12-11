import React, { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, Loader2, Pipette, Upload } from 'lucide-react';
import { removeSimilarColorBackground } from '../utils/backgroundRemoval';

export default function BackgroundRemover() {
  const [file, setFile] = useState(null);
  const [image, setImage] = useState(null);
  const [mediaUrl, setMediaUrl] = useState(null);
  const [resultUrl, setResultUrl] = useState(null);
  const [backgroundColor, setBackgroundColor] = useState(null);
  const [tolerance, setTolerance] = useState(35);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const canvasRef = useRef(null);

  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [mediaUrl, resultUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
  }, [image]);

  const handleFileUpload = (event) => {
    const selected = event.target.files?.[0];
    if (!selected) return;

    if (!selected.type.startsWith('image/')) {
      setError('Choose an image file to remove its background.');
      event.target.value = '';
      return;
    }

    const url = URL.createObjectURL(selected);
    const nextImage = new Image();
    nextImage.onload = () => {
      setFile(selected);
      setImage(nextImage);
      setMediaUrl(url);
      setBackgroundColor(null);
      setResultUrl(null);
      setError('');
      setTolerance(35);
    };
    nextImage.onerror = () => {
      URL.revokeObjectURL(url);
      setError('The selected image could not be opened.');
    };
    nextImage.src = url;
    event.target.value = '';
  };

  const handlePickColor = (event) => {
    if (!image) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(
      image.naturalWidth - 1,
      Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * image.naturalWidth))
    );
    const y = Math.min(
      image.naturalHeight - 1,
      Math.max(0, Math.floor(((event.clientY - rect.top) / rect.height) * image.naturalHeight))
    );
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 1;
    sampleCanvas.height = 1;
    const sampleContext = sampleCanvas.getContext('2d', { willReadFrequently: true });

    try {
      sampleContext.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
      const [red, green, blue] = sampleContext.getImageData(0, 0, 1, 1).data;
      setBackgroundColor([red, green, blue]);
      setError('');
    } catch (processingError) {
      setError(`Could not sample that pixel: ${processingError.message}`);
    }
  };

  const handleRemoveBackground = async () => {
    if (!image || !backgroundColor) return;

    setIsProcessing(true);
    setError('');

    try {
      const outputCanvas = document.createElement('canvas');
      outputCanvas.width = image.naturalWidth;
      outputCanvas.height = image.naturalHeight;
      const context = outputCanvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Your browser could not create an image-processing canvas.');

      context.drawImage(image, 0, 0);
      const imageData = context.getImageData(0, 0, outputCanvas.width, outputCanvas.height);
      removeSimilarColorBackground(imageData, backgroundColor, tolerance);
      context.putImageData(imageData, 0, 0);

      const blob = await new Promise((resolve, reject) => {
        outputCanvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('The transparent PNG could not be generated.'));
        }, 'image/png');
      });

      const nextResultUrl = URL.createObjectURL(blob);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      setResultUrl(nextResultUrl);
      const previewContext = canvasRef.current.getContext('2d');
      previewContext.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
      previewContext.drawImage(outputCanvas, 0, 0);
    } catch (processingError) {
      setError(`Background removal failed: ${processingError.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-4 space-y-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-lg text-white">Background Remover</h2>
            <p className="text-xs text-slate-400">Remove a sampled color from full-resolution images</p>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-emerald-500 rounded-xl p-6 cursor-pointer transition bg-slate-950/50">
          <Upload className="w-8 h-8 text-emerald-400 mb-2" />
          <span className="text-sm font-medium text-slate-200">
            {file ? file.name : 'Upload an Image'}
          </span>
          <span className="text-xs text-slate-500 mt-1">PNG, JPG, or WEBP</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>

        {image && (
          <div className="space-y-4 rounded-xl bg-slate-950 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Image resolution</span>
              <span className="font-mono text-slate-200">
                {image.naturalWidth.toLocaleString()} × {image.naturalHeight.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Pipette className="w-4 h-4 text-emerald-400" />
              {backgroundColor ? (
                <>
                  <span>Selected background</span>
                  <span
                    className="w-5 h-5 rounded border border-slate-600"
                    style={{
                      backgroundColor: `rgb(${backgroundColor.join(',')})`,
                    }}
                    aria-label={`Selected color rgb(${backgroundColor.join(', ')})`}
                  />
                </>
              ) : (
                <span>Click the background color in the image preview</span>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <label htmlFor="background-tolerance">Color tolerance</label>
                <span>{tolerance}</span>
              </div>
              <input
                id="background-tolerance"
                type="range"
                min="0"
                max="180"
                value={tolerance}
                onChange={(event) => setTolerance(Number(event.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Removes pixels matching the selected color, preserving full image dimensions and transparency.
              Best for solid or uniformly colored backgrounds.
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleRemoveBackground}
            disabled={!image || !backgroundColor || isProcessing}
            className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Removing Background...
              </>
            ) : (
              'Remove Selected Color'
            )}
          </button>
          {resultUrl && (
            <a
              href={resultUrl}
              download={`background-removed-${file?.name?.replace(/\.[^.]+$/, '') || 'image'}.png`}
              className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 text-white transition"
            >
              <Download className="w-4 h-4" />
              Download Transparent PNG
            </a>
          )}
        </div>
      </section>

      <section className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-col min-h-[480px]">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Click the background color to sample it
          </span>
          {resultUrl && <span className="text-xs font-medium text-emerald-400">Transparent PNG ready</span>}
        </div>
        <div className="relative flex-1 flex items-center justify-center checkerboard-bg rounded-xl overflow-hidden border border-slate-800 p-4">
          {!image && (
            <div className="text-center text-slate-500 space-y-2">
              <ImageIcon className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-sm">Upload an image to start removing its background</p>
            </div>
          )}
          <canvas
            ref={canvasRef}
            onClick={handlePickColor}
            className={`max-h-[560px] max-w-full object-contain rounded-lg shadow-2xl ${!image ? 'hidden' : 'cursor-crosshair'}`}
          />
        </div>
      </section>
    </div>
  );
}
