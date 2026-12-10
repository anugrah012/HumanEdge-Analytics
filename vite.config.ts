import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// EXPORT=1 (npm run export): every asset inlined as a data URL, so the deliverable is one self-contained HTML file.
// Web build (Vercel): media stays as real files, since Safari can't play <video>/<audio> from big data: URLs (no range requests).
export default defineConfig({ plugins: [react()], build: { assetsInlineLimit: process.env.EXPORT ? () => true : undefined } });
