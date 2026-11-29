import { defineConfig } from 'vite';

// The built site is written to the parent folder (photo-tex/) so that the
// existing GitHub Pages site of this repository serves it at /photo-tex/.
export default defineConfig({
  base: './',
  // 新型女性 is a bundled GLB, imported with ?inline (src/model/fixedBody.ts)
  assetsInclude: ['**/*.glb'],
  build: {
    outDir: '..',
    emptyOutDir: false,
    assetsDir: 'assets',
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 120000,
  },
});
