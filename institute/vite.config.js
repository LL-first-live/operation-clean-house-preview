import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [{
    name: 'mercy-inline-skin',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('arms.glb?packed')) return;
      const raw = readFileSync(id.split('?')[0]);
      const data = gzipSync(raw,{level:9}).toString('base64');
      return 'export default '+JSON.stringify(data);
    },
  },viteSingleFile()],
  build: {
    target: 'esnext',
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 5000,
    cssCodeSplit: false,
  },
});
