import React, { useState, useRef, useEffect } from 'react';
import {
  SquareDashedMousePointer,
  Paintbrush,
  Download,
  Eraser,
  Undo2,
  Trash2,
  Play,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import {
  createMaskFromBoxes,
  createMaskFromBrush,
  inpaintImageData
} from '../utils/inpaint';

const verifyVideoBlob = (blob) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    const timeout = window.setTimeout(() => {
      cleanup();
      URL.revokeObjectURL(url);
      reject(new Error('The processed video could not be opened for preview.'));
    }, 10000);
    const cleanup = () => {
      window.clearTimeout(timeout);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    video.onloadedmetadata = () => {
      if (
        !video.videoWidth ||
        !video.videoHeight ||
        !Number.isFinite(video.duration) ||
        video.duration <= 0
      ) {
        cleanup();
        URL.revokeObjectURL(url);
        reject(new Error('The processed video has invalid playback data.'));
        return;
      }
      cleanup();
      resolve(url);
    };
    video.onerror = () => {
      cleanup();
      URL.revokeObjectURL(url);
      reject(new Error('The processed video could not be opened for preview.'));
    };
    video.preload = 'metadata';
    video.src = url;
  });

export default function ManualWatermarkRemover({ file, mediaUrl }) {
  const [mediaType, setMediaType] = useState(null); // 'image' | 'video'
  const [tool, setTool] = useState('box'); // 'box' | 'brush'
  const [brushSize, setBrushSize] = useState(24);
  const [boxes, setBoxes] = useState([]);
  const [strokes, setStrokes] = useState([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentBox, setCurrentBox] = useState(null);
  const [currentStroke, setCurrentStroke] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState(null);
  const [error, setError] = useState('');
  const [mediaDims, setMediaDims] = useState({ width: 0, height: 0 });

  const displayCanvasRef = useRef(null);
  const sourceImageRef = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  // Redraw canvas whenever boxes, strokes, or source changes
  useEffect(() => {
    redrawCanvas();
  }, [boxes, strokes, currentBox, currentStroke, mediaDims, resultUrl]);

  useEffect(() => {
    sourceImageRef.current = null;
    setMediaDims({ width: 0, height: 0 });
    setBoxes([]);
    setStrokes([]);
    setResultUrl(null);
    setProgress(0);
    setError('');
    if (!file || !mediaUrl) {
      setMediaType(null);
      return undefined;
    }

    const isVideo = file.type.startsWith('video/');
    let active = true;
    setMediaType(isVideo ? 'video' : 'image');

    if (!isVideo) {
      const img = new Image();
      img.onload = () => {
        if (!active) return;
        sourceImageRef.current = img;
        setMediaDims({ width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        if (active) setMediaDims({ width: 0, height: 0 });
      };
      img.src = mediaUrl;
    }

    return () => {
      active = false;
    };
  }, [file, mediaUrl]);

  const getCanvasCoords = (e) => {
    const canvas = displayCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const redrawCanvas = () => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !mediaDims.width) return;

    canvas.width = mediaDims.width;
    canvas.height = mediaDims.height;
    const ctx = canvas.getContext('2d');

    if (mediaType === 'image' && sourceImageRef.current) {
      ctx.drawImage(sourceImageRef.current, 0, 0);
    } else if (mediaType === 'video' && videoRef.current) {
      ctx.drawImage(videoRef.current, 0, 0, mediaDims.width, mediaDims.height);
    }

    // Draw saved + active boxes
    const allBoxes = currentBox ? [...boxes, currentBox] : boxes;
    allBoxes.forEach((b) => {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.32)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = Math.max(2, mediaDims.width / 400);
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    });

    // Draw saved + active brush strokes
    const allStrokes = currentStroke ? [...strokes, currentStroke] : strokes;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    allStrokes.forEach((s) => {
      if (s.points.length < 1) return;
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    });
  };

  const handlePointerDown = (e) => {
    if (!file || isProcessing) return;
    const pt = getCanvasCoords(e);
    setIsDrawing(true);

    if (tool === 'box') {
      setCurrentBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
    } else {
      setCurrentStroke({ size: brushSize, points: [pt] });
    }
  };

  const handlePointerMove = (e) => {
    if (!isDrawing) return;
    const pt = getCanvasCoords(e);

    if (tool === 'box' && currentBox) {
      setCurrentBox({
        ...currentBox,
        w: pt.x - currentBox.x,
        h: pt.y - currentBox.y,
      });
    } else if (tool === 'brush' && currentStroke) {
      setCurrentStroke({
        ...currentStroke,
        points: [...currentStroke.points, pt],
      });
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    if (tool === 'box' && currentBox) {
      if (Math.abs(currentBox.w) > 4 && Math.abs(currentBox.h) > 4) {
        setBoxes((prev) => [...prev, currentBox]);
      }
      setCurrentBox(null);
    } else if (tool === 'brush' && currentStroke) {
      setStrokes((prev) => [...prev, currentStroke]);
      setCurrentStroke(null);
    }
  };

  const buildCombinedMask = (w, h) => {
    const boxMask = createMaskFromBoxes(w, h, boxes);
    const brushMask = createMaskFromBrush(w, h, strokes);
    const combined = new Uint8Array(w * h);
    for (let i = 0; i < combined.length; i++) {
      combined[i] = boxMask[i] || brushMask[i] ? 1 : 0;
    }
    return combined;
  };

  const handleManualRemove = async () => {
    if (!file || (boxes.length === 0 && strokes.length === 0)) return;
    setIsProcessing(true);
    setProgress(15);

    const { width: w, height: h } = mediaDims;
    const mask = buildCombinedMask(w, h);

    if (mediaType === 'image') {
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d');
      ctx.drawImage(sourceImageRef.current, 0, 0);

      setProgress(55);
      await new Promise((r) => setTimeout(r, 40));

      const imgData = ctx.getImageData(0, 0, w, h);
      const cleaned = inpaintImageData(imgData, mask, 45);
      ctx.putImageData(cleaned, 0, 0);

      // Show cleaned output on display canvas
      const dispCtx = displayCanvasRef.current.getContext('2d');
      dispCtx.putImageData(cleaned, 0, 0);

      offscreen.toBlob((blob) => {
        setResultUrl(URL.createObjectURL(blob));
        setIsProcessing(false);
        setProgress(100);
      }, 'image/png');
    } else {
      const video = videoRef.current;
      const canvas = displayCanvasRef.current;
      const ctx = canvas.getContext('2d');
      let stream;
      let recorder;
      let recordingFinished;
      setResultUrl(null);
      setError('');
      const chunks = [];
      const renderCleanFrame = () => {
        ctx.drawImage(video, 0, 0, w, h);
        const frame = ctx.getImageData(0, 0, w, h);
        ctx.putImageData(inpaintImageData(frame, mask, 28), 0, 0);
      };

      try {
        if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
          throw new Error('Your browser does not support recording the processed video.');
        }

        if (video.currentTime > 0) {
          await new Promise((resolve, reject) => {
            const onSeeked = () => {
              cleanup();
              resolve();
            };
            const onError = () => {
              cleanup();
              reject(new Error('The video could not be rewound for processing.'));
            };
            const cleanup = () => {
              video.removeEventListener('seeked', onSeeked);
              video.removeEventListener('error', onError);
            };
            video.addEventListener('seeked', onSeeked, { once: true });
            video.addEventListener('error', onError, { once: true });
            video.currentTime = 0;
          });
        }

        const mimeType = ['video/webm;codecs=vp8', 'video/webm'].find((type) =>
          MediaRecorder.isTypeSupported(type)
        );
        if (!mimeType) {
          throw new Error('Your browser does not support a compatible video format.');
        }

        video.pause();
        renderCleanFrame();
        stream = canvas.captureStream(0);
        const videoTrack = stream.getVideoTracks()[0];
        const requestFrame =
          videoTrack && typeof videoTrack.requestFrame === 'function'
            ? () => videoTrack.requestFrame()
            : null;
        if (!requestFrame) {
          stream.getTracks().forEach((track) => track.stop());
          stream = canvas.captureStream(30);
        }
        recorder = new MediaRecorder(stream, { mimeType });
        recordingFinished = new Promise((resolve, reject) => {
          recorder.ondataavailable = (event) => {
            if (event.data.size > 0) chunks.push(event.data);
          };
          recorder.onerror = () => reject(new Error('The browser could not encode the processed video.'));
          recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
        });

        recorder.start(1000);
        requestFrame?.();
        await video.play();

        while (!video.ended) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          if (video.ended) break;

          renderCleanFrame();
          requestFrame?.();
          if (video.duration) {
            setProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
          }
        }

        if (recorder.state === 'recording') recorder.stop();
        const blob = await recordingFinished;
        if (!blob.size) {
          throw new Error('The browser created an empty video. Try processing the clip again.');
        }

        setResultUrl(await verifyVideoBlob(blob));
        setProgress(100);
      } catch (processingError) {
        if (recorder?.state === 'recording') recorder.stop();
        if (recordingFinished) await recordingFinished.catch(() => undefined);
        setError(`Video cleanup failed: ${processingError.message}`);
      } finally {
        video.pause();
        stream?.getTracks().forEach((track) => track.stop());
        setIsProcessing(false);
      }
    }
  };

  const handleUndo = () => {
    if (tool === 'box' && boxes.length > 0) {
      setBoxes((prev) => prev.slice(0, -1));
    } else if (strokes.length > 0) {
      setStrokes((prev) => prev.slice(0, -1));
    } else if (boxes.length > 0) {
      setBoxes((prev) => prev.slice(0, -1));
    }
  };

  const handleClearSelections = () => {
    setBoxes([]);
    setStrokes([]);
    setResultUrl(null);
  };

  const hasSelection = boxes.length > 0 || strokes.length > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Control Panel */}
      <div className="lg:col-span-4 space-y-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
            <SquareDashedMousePointer className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-lg text-white">Manual Selection Version</h2>
            <p className="text-xs text-slate-400">Draw boxes or paint exact watermark masks</p>
          </div>
        </div>

        {/* Selection Tool Switcher */}
        <div className="space-y-3">
          <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Selection Tool
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTool('box')}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition ${
                tool === 'box'
                  ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <SquareDashedMousePointer className="w-4 h-4" />
              Rectangle Box
            </button>
            <button
              type="button"
              onClick={() => setTool('brush')}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition ${
                tool === 'brush'
                  ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Paintbrush className="w-4 h-4" />
              Freehand Brush
            </button>
          </div>
        </div>

        {/* Brush Size Slider */}
        {tool === 'brush' && (
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Brush Radius</span>
              <span>{brushSize}px</span>
            </div>
            <input
              type="range"
              min="8"
              max="80"
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-rose-500"
            />
          </div>
        )}

        {/* Undo / Clear */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!hasSelection || isProcessing}
            className="flex-1 py-2 px-3 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 flex items-center justify-center gap-1.5 transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={handleClearSelections}
            disabled={!hasSelection || isProcessing}
            className="flex-1 py-2 px-3 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 flex items-center justify-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All ({boxes.length + strokes.length})
          </button>
        </div>

        {/* Process & Download */}
        <div className="space-y-3 pt-1">
          <button
            onClick={handleManualRemove}
            disabled={!file || !hasSelection || isProcessing}
            className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-sky-900/30 transition"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Removing Selected ({progress}%)...
              </>
            ) : (
              <>
                <Eraser className="w-4 h-4" />
                Remove Selected Regions
              </>
            )}
          </button>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
              {error}
            </p>
          )}

          {resultUrl && (
            <>
              <a
                href={resultUrl}
                download={`cleaned-manual-${file?.name?.replace(/\.[^.]+$/, '') || 'media'}.${mediaType === 'video' ? 'webm' : 'png'}`}
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition"
              >
                <Download className="w-4 h-4" />
                Download Clean {mediaType === 'video' ? 'Video' : 'Image'}
              </a>
              {mediaType === 'video' && (
                <button
                  type="button"
                  onClick={() => setResultUrl(null)}
                  className="w-full rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                >
                  Edit selection
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right Interactive Drawing Viewport */}
      <div className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between min-h-[480px]">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {resultUrl && mediaType === 'video'
              ? 'Processed video preview'
              : 'Interactive Mask Canvas — Drag over watermark to select'}
          </span>
          {resultUrl && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Selected Areas Cleaned
            </span>
          )}
        </div>

        <div className="relative flex-1 flex items-center justify-center checkerboard-bg rounded-xl overflow-hidden border border-slate-800 p-4 select-none">
          {!file && (
            <div className="text-center text-slate-500 space-y-2">
              <SquareDashedMousePointer className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-sm">Upload an image or video, then draw a box or brush over the watermark</p>
            </div>
          )}

          {mediaType === 'video' && (
            <video
              ref={videoRef}
              src={mediaUrl}
              muted
              playsInline
              onLoadedData={(e) => {
                setMediaDims({
                  width: e.target.videoWidth,
                  height: e.target.videoHeight,
                });
              }}
              className="hidden"
            />
          )}

          {mediaType === 'video' && resultUrl && (
            <video
              key={resultUrl}
              src={resultUrl}
              controls
              playsInline
              preload="metadata"
              className="max-h-[440px] max-w-full rounded-lg shadow-2xl"
            />
          )}
          <canvas
            ref={displayCanvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className={`max-h-[440px] max-w-full object-contain rounded-lg shadow-2xl cursor-crosshair touch-none ${
              !file || (mediaType === 'video' && resultUrl) ? 'hidden' : ''
            }`}
          />
        </div>
      </div>
    </div>
  );
}
