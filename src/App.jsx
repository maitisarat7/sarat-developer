import React, { useEffect, useState } from 'react';
import { Sparkles, SquareDashedMousePointer, ShieldCheck, Image as ImageIcon, Upload, X } from 'lucide-react';
import AutoWatermarkRemover from './components/AutoWatermarkRemover';
import ManualWatermarkRemover from './components/ManualWatermarkRemover';
import BackgroundRemover from './components/BackgroundRemover';

export default function App() {
  const [activeVersion, setActiveVersion] = useState('auto');
  const [uploadedMedia, setUploadedMedia] = useState(null);

  useEffect(() => {
    return () => {
      if (uploadedMedia?.url) URL.revokeObjectURL(uploadedMedia.url);
    };
  }, [uploadedMedia]);

  const uploadedFile = uploadedMedia ? uploadedMedia.file : null;
  const mediaUrl = uploadedMedia ? uploadedMedia.url : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2 flex flex-wrap items-center justify-between gap-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-sky-500 flex items-center justify-center font-bold text-white shadow-lg">
              CS
            </div>
            <div>
              <h1 className="font-bold text-base tracking-tight text-white">
                CleanSlate Studio
              </h1>
              <p className="text-[11px] text-slate-400">
                Image &amp; Video Watermark Remover
              </p>
            </div>
          </div>

          <div className="order-3 w-full sm:order-none sm:w-auto flex items-center justify-center bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveVersion('auto')}
              className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                activeVersion === 'auto'
                  ? 'bg-purple-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto
            </button>
            <button
              type="button"
              onClick={() => setActiveVersion('manual')}
              className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                activeVersion === 'manual'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <SquareDashedMousePointer className="w-3.5 h-3.5" />
              Manual
            </button>
            <button
              type="button"
              onClick={() => setActiveVersion('background')}
              className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition ${
                activeVersion === 'background'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Background
            </button>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            100% Client-Side Processing
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">One upload, every tool</p>
            <p className="text-xs text-slate-400 mt-1">
              Choose an image or video, then switch between cleanup modes without uploading again.
            </p>
            {uploadedFile && (
              <p className="mt-2 truncate text-xs text-emerald-300">
                {uploadedFile.name} · {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="shared-media-upload"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500"
            >
              <Upload className="h-4 w-4" />
              {uploadedFile ? 'Replace media' : 'Choose image or video'}
            </label>
            {uploadedFile && (
              <button
                type="button"
                onClick={() => setUploadedMedia(null)}
                aria-label="Clear uploaded media"
                className="rounded-xl border border-slate-700 p-2.5 text-slate-300 transition hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <input
              id="shared-media-upload"
              type="file"
              accept="image/*,video/*"
              onChange={(event) => {
                const nextFile = event.target.files?.[0];
                if (nextFile) {
                  setUploadedMedia({
                    file: nextFile,
                    url: URL.createObjectURL(nextFile),
                  });
                }
                event.target.value = '';
              }}
              className="sr-only"
            />
          </div>
        </section>

        {activeVersion === 'auto' && <AutoWatermarkRemover file={uploadedFile} mediaUrl={mediaUrl} />}
        {activeVersion === 'manual' && <ManualWatermarkRemover file={uploadedFile} mediaUrl={mediaUrl} />}
        {activeVersion === 'background' && <BackgroundRemover file={uploadedFile} mediaUrl={mediaUrl} />}
      </main>
    </div>
  );
}
