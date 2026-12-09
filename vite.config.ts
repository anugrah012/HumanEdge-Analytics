import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// every asset inlined as a data URL: the deliverable is one self-contained HTML file (export.mjs)
export default defineConfig({ plugins: [react()], build: { assetsInlineLimit: () => true } });
