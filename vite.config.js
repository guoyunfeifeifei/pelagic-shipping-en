import { defineConfig } from 'vite';
// PELAGIC — World Shipping Simulator (English edition)
// base './' + build.outDir 'docs' → deployable from any sub-path (GitHub Pages project site: /pelagic-shipping-en/)
export default defineConfig({
  base: './',
  server: { port: 5174, host: true },
  preview: { port: 4174, host: true },
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 3000, target: 'es2022' },
});
