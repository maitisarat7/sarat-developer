# CleanSlate Studio — Image & Video Cleanup Tools

A React + Vite + Tailwind CSS web application with client-side image and video cleanup tools:

1. **Version 1 — Auto-Select (`AutoWatermarkRemover.jsx`)**: Automatically scans corner and edge regions for high-contrast logos, overlays, and text watermarks, previews the detected mask, and reconstructs pixels across images or video frames.
2. **Version 2 — Manual Select (`ManualWatermarkRemover.jsx`)**: Interactive HTML5 canvas with **Rectangle Box** and **Freehand Brush** tools to mark exact watermark regions on images or videos (applying the static mask across every video frame). Processed videos show an in-page WebM preview, and downloads are offered only after the browser confirms the recording can be opened.
3. **Background Remover (`BackgroundRemover.jsx`)**: Runs a browser-local MODNet model for portrait foreground segmentation, previews a transparent result, and offers remove/restore brush editing before full-resolution PNG export. The model downloads on first use; media stays in the browser.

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
- `src/components/BackgroundRemover.jsx` — AI background preview, manual refinement, and image/video export
- `src/utils/backgroundModel.js` — Lazy-loaded browser model for local foreground segmentation
- `src/utils/inpaint.js` — Auto-detection heuristics, mask builders, and boundary-inward diffusion inpainting engine
- `src/utils/backgroundRemoval.js` — Edge-connected background detection and color-based transparency processing

Run the focused utility tests with `npm test`.
