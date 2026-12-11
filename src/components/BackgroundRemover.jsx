import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eraser,
  Image as ImageIcon,
  Loader2,
  Paintbrush,
  RotateCcw,
  Video,
} from 'lucide-react';
import { removeBackgroundWithModel } from '../utils/backgroundModel';

export default function BackgroundRemover({ file, mediaUrl }) {
  const [mediaType, setMediaType] = useState(null);
  const [image, setImage] = useState(null);
  const [videoDimensions, setVideoDimensions] = useState(null);
  const [videoResultUrl, setVideoResultUrl] = useState(null);
  const [hasPreview, setHasPreview] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editMode, setEditMode] = useState('remove');
  const [brushSize, setBrushSize] = useState(32);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [modelMessage, setModelMessage] = useState('');
  const [error, setError] = useState('');
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const sourceCanvasRef = useRef(null);
  const sourceImageDataRef = useRef(null);
  const resultImageDataRef = useRef(null);
  const isDrawingRef = useRef(false);
  const audioContextRef = useRef(null);
  const audioDestinationRef = useRef(null);

  useEffect(() => {
    return () => {
      if (videoResultUrl) URL.revokeObjectURL(videoResultUrl);
    };
  }, [videoResultUrl]);

  useEffect(() => {
    sourceCanvasRef.current = null;
    sourceImageDataRef.current = null;
    resultImageDataRef.current = null;
    setMediaType(null);
    setImage(null);
    setVideoDimensions(null);
    setVideoResultUrl(null);
    setHasPreview(false);
    setIsEditing(false);
    setProgress(0);
    setError('');
    setModelMessage('');
    if (!file || !mediaUrl) return undefined;

    let active = true;

    if (file.type.startsWith('video/')) {
      setMediaType('video');
    } else if (file.type.startsWith('image/')) {
      setMediaType('image');
      const nextImage = new Image();
      nextImage.onload = () => {
        if (!active) return;
        try {
          const sourceCanvas = document.createElement('canvas');
          sourceCanvas.width = nextImage.naturalWidth;
          sourceCanvas.height = nextImage.naturalHeight;
          const context = sourceCanvas.getContext('2d', { willReadFrequently: true });
          if (!context) throw new Error('Your browser could not read this image.');

          context.drawImage(nextImage, 0, 0);
          sourceCanvasRef.current = sourceCanvas;
          sourceImageDataRef.current = context.getImageData(
            0,
            0,
            sourceCanvas.width,
            sourceCanvas.height
          );
          setImage(nextImage);
          runAutoRemoval(sourceCanvas);
        } catch (processingError) {
          setError(`The image could not be prepared: ${processingError.message}`);
        }
      };
      nextImage.onerror = () => {
        if (active) setError('The selected image could not be opened.');
      };
      nextImage.src = mediaUrl;
    } else {
      setError('Choose an image or video file supported by your browser.');
    }

    return () => {
      active = false;
    };
  }, [file, mediaUrl]);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) audioContextRef.current.close();
    };
  }, []);

  const handleModelProgress = (event) => {
    if (event?.status === 'progress' && event.total) {
      setModelMessage(`Downloading AI model: ${Math.round((event.loaded / event.total) * 100)}%`);
    } else if (event?.status === 'done') {
      setModelMessage('AI model ready');
    } else {
      setModelMessage('Loading the AI model; first use downloads model files...');
    }
  };

  const runAutoRemoval = async (sourceCanvas = sourceCanvasRef.current) => {
    if (!sourceCanvas) return;

    setIsProcessing(true);
    setProgress(0);
    setIsEditing(false);
    setError('');
    setModelMessage('Loading the AI model; first use downloads model files...');

    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const foreground = await removeBackgroundWithModel(sourceCanvas, handleModelProgress);
      const previewCanvas = canvasRef.current;
      const context = previewCanvas?.getContext('2d');
      if (!previewCanvas || !context) {
        throw new Error('Your browser could not create an image preview.');
      }

      previewCanvas.width = foreground.width;
      previewCanvas.height = foreground.height;
      context.clearRect(0, 0, foreground.width, foreground.height);
      context.drawImage(foreground.toCanvas(), 0, 0);
      resultImageDataRef.current = context.getImageData(
        0,
        0,
        previewCanvas.width,
        previewCanvas.height
      );
      setHasPreview(true);
      setModelMessage('AI model ready');
      setProgress(100);
    } catch (processingError) {
      setError(`Background removal failed: ${processingError.message}`);
      setModelMessage('');
    } finally {
      setIsProcessing(false);
    }
  };

  const runVideoRemoval = async () => {
    const video = videoRef.current;
    const outputCanvas = canvasRef.current;
    if (!video || !outputCanvas || !video.videoWidth || !video.videoHeight) return;

    setIsProcessing(true);
    setProgress(0);
    setError('');
    setModelMessage('Loading the AI model; first use downloads model files...');

    let recorder;
    let outputStream;
    let audioContext;

    try {
      const width = video.videoWidth;
      const height = video.videoHeight;
      const outputContext = outputCanvas.getContext('2d');
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = width;
      frameCanvas.height = height;
      const frameContext = frameCanvas.getContext('2d', { willReadFrequently: true });
      if (!outputContext || !frameContext) {
        throw new Error('Your browser could not create a video-processing canvas.');
      }

      outputCanvas.width = width;
      outputCanvas.height = height;
      outputStream = outputCanvas.captureStream(24);

      if (typeof video.captureStream === 'function' && typeof AudioContext !== 'undefined') {
        if (!audioContextRef.current) {
          audioContext = new AudioContext();
          const source = audioContext.createMediaElementSource(video);
          const destination = audioContext.createMediaStreamDestination();
          source.connect(destination);
          audioContextRef.current = audioContext;
          audioDestinationRef.current = destination;
        } else {
          audioContext = audioContextRef.current;
        }

        await audioContext.resume();
        audioDestinationRef.current.stream.getAudioTracks().forEach((track) => {
          outputStream.addTrack(track);
        });
      }

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      recorder = new MediaRecorder(outputStream, { mimeType });
      const chunks = [];
      const recordingFinished = new Promise((resolve, reject) => {
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onerror = () => reject(new Error('The browser could not encode the processed video.'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      video.pause();
      if (video.currentTime > 0) {
        await new Promise((resolve) => {
          video.addEventListener('seeked', resolve, { once: true });
          video.currentTime = 0;
        });
      }

      recorder.start();
      await video.play();

      while (!video.ended) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (video.ended) break;

        frameContext.drawImage(video, 0, 0, width, height);
        const foreground = await removeBackgroundWithModel(frameCanvas, handleModelProgress);
        outputContext.clearRect(0, 0, width, height);
        outputContext.drawImage(foreground.toCanvas(), 0, 0, width, height);
        if (video.duration) {
          setProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
        }
      }

      if (recorder.state === 'recording') recorder.stop();
      const blob = await recordingFinished;
      if (!blob.size) throw new Error('The processed video was empty.');

      const resultUrl = URL.createObjectURL(blob);
      setVideoResultUrl((previousUrl) => {
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        return resultUrl;
      });
      setHasPreview(true);
      setProgress(100);
      setModelMessage('AI model ready');
    } catch (processingError) {
      if (recorder?.state === 'recording') recorder.stop();
      setError(`Video background removal failed: ${processingError.message}`);
      setModelMessage('');
    } finally {
      video.pause();
      outputStream?.getTracks().forEach((track) => track.stop());
      setIsProcessing(false);
    }
  };

  const handlePaint = (event) => {
    const canvas = canvasRef.current;
    const result = resultImageDataRef.current;
    const original = sourceImageDataRef.current;
    if (!canvas || !result || !original) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = result.width / rect.width;
    const scaleY = result.height / rect.height;
    const centerX = Math.floor((event.clientX - rect.left) * scaleX);
    const centerY = Math.floor((event.clientY - rect.top) * scaleY);
    const radiusX = Math.max(1, Math.round((brushSize / 2) * scaleX));
    const radiusY = Math.max(1, Math.round((brushSize / 2) * scaleY));

    for (let y = Math.max(0, centerY - radiusY); y <= Math.min(result.height - 1, centerY + radiusY); y++) {
      for (let x = Math.max(0, centerX - radiusX); x <= Math.min(result.width - 1, centerX + radiusX); x++) {
        const normalizedX = (x - centerX) / radiusX;
        const normalizedY = (y - centerY) / radiusY;
        if (normalizedX * normalizedX + normalizedY * normalizedY > 1) continue;

        const offset = (y * result.width + x) * 4;
        if (editMode === 'remove') {
          result.data[offset + 3] = 0;
        } else {
          result.data.set(original.data.subarray(offset, offset + 4), offset);
        }
      }
    }

    canvas.getContext('2d').putImageData(result, 0, 0);
  };

  const handlePointerDown = (event) => {
    if (!isEditing || isProcessing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    isDrawingRef.current = true;
    handlePaint(event);
  };

  const handlePointerMove = (event) => {
    if (isDrawingRef.current && isEditing) handlePaint(event);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleDownload = async () => {
    if (mediaType === 'video' && videoResultUrl) {
      const link = document.createElement('a');
      link.href = videoResultUrl;
      link.download = `background-removed-${file?.name?.replace(/\.[^.]+$/, '') || 'video'}.webm`;
      link.click();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || !hasPreview) return;

    try {
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('The transparent PNG could not be generated.'));
        }, 'image/png');
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `background-removed-${file?.name?.replace(/\.[^.]+$/, '') || 'image'}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError('');
    } catch (downloadError) {
      setError(`Download failed: ${downloadError.message}`);
    }
  };

  const handleVideoMetadata = (event) => {
    setVideoDimensions({
      width: event.currentTarget.videoWidth,
      height: event.currentTarget.videoHeight,
    });
  };

  const handleVideoFramePreview = (event) => {
    const video = event.currentTarget;
    const canvas = canvasRef.current;
    if (!canvas || !video.videoWidth || !video.videoHeight) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
  };

  const isReady = mediaType === 'image' ? Boolean(image) : Boolean(videoDimensions);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-4 space-y-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            {mediaType === 'video' ? <Video className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="font-semibold text-lg text-white">AI Background Remover</h2>
            <p className="text-xs text-slate-400">On-device foreground segmentation</p>
          </div>
        </div>

        {!file && (
          <p className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm text-slate-400">
            Choose an image or video above to create a background-removal preview.
          </p>
        )}

        {isReady && (
          <div className="space-y-3 rounded-xl bg-slate-950 border border-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Original resolution</span>
              <span className="font-mono text-slate-200">
                {(image?.naturalWidth || videoDimensions?.width)?.toLocaleString()} ×{' '}
                {(image?.naturalHeight || videoDimensions?.height)?.toLocaleString()}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              The MODNet model is optimized for people and portraits. Model files download on first use;
              your image or video is processed locally and is not uploaded.
            </p>
            {mediaType === 'video' && (
              <>
                <p className="text-[11px] leading-relaxed text-amber-300/80">
                  Video is processed frame by frame. Speed and smoothness depend on your device.
                </p>
                <button
                  type="button"
                  onClick={runVideoRemoval}
                  disabled={isProcessing}
                  className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 text-white transition"
                >
                  {isProcessing ? `Processing video (${progress}%)...` : 'Remove video background'}
                </button>
              </>
            )}
            {mediaType === 'image' && hasPreview && !isEditing && (
              <button
                type="button"
                onClick={() => runAutoRemoval()}
                disabled={isProcessing}
                className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition"
              >
                Run background removal again
              </button>
            )}
          </div>
        )}

        {isEditing && (
          <div className="space-y-4 rounded-xl bg-slate-950 border border-slate-800 p-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Refine your selection</h3>
              <p className="text-xs text-slate-400 mt-1">Paint over areas to remove or restore them.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditMode('remove')}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 border transition ${
                  editMode === 'remove'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <Eraser className="w-4 h-4" />
                Remove
              </button>
              <button
                type="button"
                onClick={() => setEditMode('restore')}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 border transition ${
                  editMode === 'restore'
                    ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                Restore
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <label htmlFor="background-brush-size">Brush size</label>
                <span>{brushSize}px</span>
              </div>
              <input
                id="background-brush-size"
                type="range"
                min="8"
                max="100"
                value={brushSize}
                onChange={(event) => setBrushSize(Number(event.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
            >
              <Check className="w-4 h-4 inline mr-1.5" />
              Done editing
            </button>
          </div>
        )}

        {hasPreview && !isEditing && (
          <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Preview ready</h3>
              <p className="text-xs text-slate-400 mt-1">
                {mediaType === 'image' ? 'Download the cutout or refine it first.' : 'Download the processed video.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition"
            >
              <Download className="w-4 h-4" />
              {mediaType === 'image' ? 'Download transparent PNG' : 'Download processed video'}
            </button>
            {mediaType === 'image' && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-100 transition"
              >
                <Paintbrush className="w-4 h-4" />
                Edit selection
              </button>
            )}
          </div>
        )}

        {isEditing && (
          <button
            type="button"
            onClick={handleDownload}
            className="w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition"
          >
            <Download className="w-4 h-4" />
            Download current PNG
          </button>
        )}

        {isProcessing && (
          <div className="space-y-2 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
            <div className="flex items-center gap-2 text-xs text-sky-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              {modelMessage || 'Running background removal locally...'}
            </div>
            {mediaType === 'video' && (
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-sky-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
            {error}
          </p>
        )}
      </section>

      <section className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-col min-h-[480px]">
        <div className="flex items-center justify-between gap-3 mb-4">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {isEditing ? 'Brush on the image to refine transparency' : 'Transparent background preview'}
          </span>
          {isProcessing && (
            <span className="text-xs text-emerald-400">{modelMessage || 'Processing locally'}</span>
          )}
          {hasPreview && !isProcessing && (
            <span className="text-xs font-medium text-emerald-400">Full resolution</span>
          )}
        </div>
        <div className="relative flex-1 flex items-center justify-center checkerboard-bg rounded-xl overflow-hidden border border-slate-800 p-4">
          {!file && (
            <div className="text-center text-slate-500 space-y-2">
              <ImageIcon className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-sm">Choose media above to create a background preview</p>
            </div>
          )}
          {mediaType === 'video' && mediaUrl && (
            <video
              ref={videoRef}
              src={mediaUrl}
              playsInline
              onLoadedMetadata={handleVideoMetadata}
              onLoadedData={handleVideoFramePreview}
              className="hidden"
            />
          )}
          {mediaType === 'video' && videoResultUrl && (
            <video
              src={videoResultUrl}
              controls
              playsInline
              className="max-h-[560px] max-w-full rounded-lg"
            />
          )}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`max-h-[560px] max-w-full object-contain rounded-lg shadow-2xl ${
              (!image && mediaType !== 'video') || videoResultUrl
                ? 'hidden'
                : isEditing
                  ? 'cursor-crosshair touch-none'
                  : ''
            }`}
          />
        </div>
      </section>
    </div>
  );
}
