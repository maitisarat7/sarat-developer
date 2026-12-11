# CleanSlate Studio — Image & Video Cleanup Tools

A React + Vite + Tailwind CSS web application with client-side image and video cleanup tools:

1. **Version 1 — Auto-Select (`AutoWatermarkRemover.jsx`)**: Automatically scans corner and edge regions for high-contrast logos, overlays, and text watermarks, previews the detected mask, and reconstructs pixels across images or video frames.
2. **Version 2 — Manual Select (`ManualWatermarkRemover.jsx`)**: Interactive HTML5 canvas with **Rectangle Box** and **Freehand Brush** tools to mark exact watermark regions on images or videos (applying the static mask across every video frame).
3. **Background Remover (`BackgroundRemover.jsx`)**: Sample a background color and remove matching pixels to transparency, with a full-resolution PNG export. This works best on solid or uniformly colored backgrounds.

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL shown in your terminal (usually `http://localhost:5173`).

## Project Structure

- `src/App.jsx` — Main application shell with switcher between Auto-Select and Manual Select versions
- `src/components/AutoWatermarkRemover.jsx` — Automatic detection & removal workflow
- `src/components/ManualWatermarkRemover.jsx` — Interactive bounding box & brush mask editor
- `src/components/BackgroundRemover.jsx` — Sampled-color background removal with transparent PNG export
- `src/utils/inpaint.js` — Auto-detection heuristics, mask builders, and boundary-inward diffusion inpainting engine
- `src/utils/backgroundRemoval.js` — Full-resolution sampled-color transparency processing

Run the focused utility tests with `npm test`.
