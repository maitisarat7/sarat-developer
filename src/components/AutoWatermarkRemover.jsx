import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Upload,
  Download,
  Play,
  RotateCcw,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  Film,
  Eye
} from 'lucide-react';
import { autoDetectWatermark, inpaintImageData } from '../utils/inpaint';

export default function AutoWatermarkRemover() {
  const [file, setFile] = useState(null);
  const [mediaType, setMediaType] = useState(null); // 'image' | 'video'
  const [mediaUrl, setMediaUrl] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState(null);
  const [detectedCount, setDetectedCount] = useState(0);
  const [showOverlayPreview, setShowOverlayPreview] = useState(true);
  const [sensitivity, setSensitivity] = useState(3);
  const [error, setError] = useState('');

  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const sourceImageRef = useRef(null);

  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [mediaUrl, resultUrl]);

  const handleFileUpload = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    sourceImageRef.current = null;
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);

    const url = URL.createObjectURL(selected);
    const isVideo = selected.type.startsWith('video/');
    setFile(selected);
    setMediaType(isVideo ? 'video' : 'image');
    setMediaUrl(url);
    setResultUrl(null);
    setProgress(0);
    setDetectedCount(0);
    setError('');

    if (!isVideo) {
      const img = new Image();
      img.onload = () => {
        sourceImageRef.current = img;
        drawInitialPreview(img);
      };
      img.onerror = () => setError('The selected image could not be opened.');
      img.src = url;
    }
  };

  const drawInitialPreview = (source, widthOverride, heightOverride, showOverlay = showOverlayPreview) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = widthOverride || source.naturalWidth || source.videoWidth;
    const h = heightOverride || source.naturalHeight || source.videoHeight;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0, w, h);

    // Run automatic detection preview
    const imgData = ctx.getImageData(0, 0, w, h);
    const mask = autoDetectWatermark(imgData);

    let pixels = 0;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] === 1) pixels++;
    }
    setDetectedCount(pixels);

    if (showOverlay && pixels > 0) {
      const overlay = ctx.createImageData(w, h);
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] === 1) {
          overlay.data[i * 4] = 168;     // Purple highlight
          overlay.data[i * 4 + 1] = 85;
          overlay.data[i * 4 + 2] = 247;
          overlay.data[i * 4 + 3] = 140;
        }
      }
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = w;
      tempCanvas.height = h;
      tempCanvas.getContext('2d').putImageData(overlay, 0, 0);
      ctx.drawImage(tempCanvas, 0, 0);
    }
  };

  const processImage = async () => {
    setIsProcessing(true);
    setProgress(20);
    setError('');

    try {
      const img = sourceImageRef.current;
      if (!img) throw new Error('The image is not ready yet.');

      const canvas = canvasRef.current;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Your browser could not create an image-processing canvas.');
      ctx.drawImage(img, 0, 0);

      setProgress(50);
      await new Promise((resolve) => setTimeout(resolve, 0));

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const mask = autoDetectWatermark(imgData);
      const cleaned = inpaintImageData(imgData, mask, sensitivity * 15);
      ctx.putImageData(cleaned, 0, 0);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('The cleaned PNG could not be generated.'));
        }, 'image/png');
      });
      const url = URL.createObjectURL(blob);
      setResultUrl((previousUrl) => {
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        return url;
      });
      setProgress(100);
    } catch (processingError) {
      setError(`Image cleanup failed: ${processingError.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const processVideo = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    setIsProcessing(true);
    setProgress(0);

    const w = video.videoWidth;
    const h = video.videoHeight;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm',
    });

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setIsProcessing(false);
      setProgress(100);
    };

    video.currentTime = 0;
    await new Promise((r) => (video.onseeked = r));

    recorder.start();
    video.play();

    const renderLoop = () => {
      if (video.paused || video.ended) {
        if (recorder.state === 'recording') recorder.stop();
        return;
      }

      ctx.drawImage(video, 0, 0, w, h);
      const frame = ctx.getImageData(0, 0, w, h);
      const mask = autoDetectWatermark(frame);
      const cleaned = inpaintImageData(frame, mask, Math.min(sensitivity * 15, 25));
      ctx.putImageData(cleaned, 0, 0);

      if (video.duration) {
        setProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
      }
      requestAnimationFrame(renderLoop);
    };

    requestAnimationFrame(renderLoop);
  };

  const handleAutoRemove = () => {
    if (!file) return;
    if (mediaType === 'image') {
      processImage();
    } else {
      processVideo();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Control Panel */}
      <div className="lg:col-span-4 space-y-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/30">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-lg text-white">Auto-Detect Version</h2>
            <p className="text-xs text-slate-400">Automatic corner and edge detection</p>
          </div>
        </div>

        {/* Upload Zone */}
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-purple-500 rounded-xl p-6 cursor-pointer transition bg-slate-950/50">
          <Upload className="w-8 h-8 text-purple-400 mb-2" />
          <span className="text-sm font-medium text-slate-200">
            {file ? file.name : 'Upload Image or Video'}
          </span>
          <span className="text-xs text-slate-500 mt-1">PNG, JPG, WEBP, MP4, WEBM</span>
          <input
            type="file"
            accept="image/*,video/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>

        {/* Auto Detection Stats */}
        {file && (
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 flex items-center gap-1.5">
                {mediaType === 'video' ? <Film className="w-3.5 h-3.5" /> : <ImageIcon className="w-3.5 h-3.5" />}
                Detected Watermark Pixels
              </span>
              <span className="font-mono text-purple-400 font-semibold">
                {detectedCount.toLocaleString()} px
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Reconstruction Smoothing</span>
                <span>{sensitivity} passes</span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                value={sensitivity}
                onChange={(e) => setSensitivity(Number(e.target.value))}
                className="w-full accent-purple-500"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={showOverlayPreview}
                onChange={(e) => {
                  const showOverlay = e.target.checked;
                  setShowOverlayPreview(showOverlay);
                  if (mediaType === 'image' && sourceImageRef.current) {
                    drawInitialPreview(sourceImageRef.current, undefined, undefined, showOverlay);
                  }
                }}
                className="rounded accent-purple-500"
              />
              <Eye className="w-3.5 h-3.5 text-purple-400" />
              Highlight auto-detected mask
            </label>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          <button
            onClick={handleAutoRemove}
            disabled={!file || isProcessing}
            className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-purple-900/30 transition"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Auto-Removing ({progress}%)...
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Auto-Detect & Remove Watermark
              </>
            )}
          </button>

          {resultUrl && (
            <a
              href={resultUrl}
              download={`cleaned-auto-${file?.name?.split('.')[0] || 'media'}.${mediaType === 'video' ? 'webm' : 'png'}`}
              className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition"
            >
              <Download className="w-4 h-4" />
              Download Clean {mediaType === 'video' ? 'Video' : 'Image'}
            </a>
          )}
          {error && (
            <p role="alert" className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* Right Preview Canvas */}
      <div className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between min-h-[480px]">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Live Auto-Scan Viewport
          </span>
          {resultUrl && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Watermark Removed
            </span>
          )}
        </div>

        <div className="relative flex-1 flex items-center justify-center checkerboard-bg rounded-xl overflow-hidden border border-slate-800 p-4">
          {!file && (
            <div className="text-center text-slate-500 space-y-2">
              <Sparkles className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-sm">Upload an image or video to run automatic watermark detection</p>
            </div>
          )}

          {mediaType === 'video' && (
            <video
              ref={videoRef}
              src={mediaUrl}
              muted
              playsInline
              onLoadedData={(e) => drawInitialPreview(e.target)}
              className="hidden"
            />
          )}

          <canvas
            ref={canvasRef}
            className={`max-h-[440px] max-w-full object-contain rounded-lg shadow-2xl ${!file ? 'hidden' : ''}`}
          />
        </div>
      </div>
    </div>
  );
}
